"""Offline checks for admission, corroboration, and re-evaluation of previously selected news."""

import datetime as dt
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import evidence
import review
from core import TZ

NOW = dt.datetime(2026, 12, 16, 12, tzinfo=TZ)
PUBLISHED = NOW - dt.timedelta(hours=1)
NAME = "样例新闻"
FEED = "https://press.example/news/feed"
URL = "https://press.example/news/123"
TITLE = "市政府宣布新城轨道交通二号线正式开通"
SENSITIVE = "市政府通报新城地震造成3人遇难"
DETAIL = "。本次会议还介绍了现场情况和后续工作安排，各部门将在下次新闻发布会上进一步说明行动进度。"
OTHER = "博物馆展出一批古代陶器，观众可以通过馆内的图文资料了解不同时期的烧制工艺和陶器造型的发展变化。"


def story(title=TITLE, url=URL, published=PUBLISHED, **changes):
    return {
        "id": url.rsplit("/", 1)[-1],
        "title": title,
        "summary": "",
        "company": NAME,
        "category": "国内要闻",
        "sources": [{"url": url}],
        "eventDate": published.date().isoformat(),
        "publishedAt": published.isoformat(),
        **changes,
    }


def reference(**changes):
    return story(
        **{
            "title": SENSITIVE,
            "url": "https://www.news.cn/world/20261216/789/c.html",
            "company": "新华网",
            **changes,
        }
    )


def page(row, *, title=None, body=None, published=None):
    """Run the real title/date extraction against local markup, without making requests."""
    when = row["publishedAt"] if published is None else published
    body = row["title"] + DETAIL if body is None else body
    html = (
        f'<meta property="article:published_time" content="{when}">'
        f"<h1>{title or row['title']}</h1><p>{body}</p>"
    )
    return evidence.check(row, lambda url: html)


class ReviewTests(unittest.TestCase):
    def setUp(self):
        clock = patch.multiple(review, now=lambda: NOW, stamp=lambda: NOW.isoformat())
        clock.start()
        self.addCleanup(clock.stop)

    def test_beijing_calendar_window_and_future_timestamps(self):
        earliest = NOW.replace(hour=0) - dt.timedelta(days=6)
        self.assertEqual(review.precheck(story(published=earliest), FEED), "")
        for row in (
            story(published=earliest - dt.timedelta(seconds=1)),
            story(published=NOW + dt.timedelta(minutes=1)),
            story(publishedAt=""),
            story(eventDate="2026-12-15"),
        ):
            with self.subTest(row=row):
                self.assertEqual(review.precheck(row, FEED), "date")

    def test_reject_bad_origins_and_promotions_before_fetching(self):
        fetch = Mock()
        gate = review.Gate([], [], checker=fetch)
        bad = [
            story(url=u)
            for u in (
                FEED,
                "https://press.example/",
                "http://press.example/story",
                "https://press.example.other.example/story",
                "https://user@press.example/story",
                "https://press.example:8080/story",
            )
        ]
        bad += [
            story("网传" + TITLE),
            story(url=URL + "a", summary="扫码领取优惠券"),
            story("新闻", URL + "b"),
            story("公园里的小鸟迎来冬天", URL + "c"),
        ]
        self.assertEqual(gate.select(bad, NAME, FEED), [])
        fetch.assert_not_called()
        reasons = gate.stats[NAME]["reasons"]
        self.assertEqual(reasons["domain"], 6)
        self.assertEqual(reasons["unconfirmed_or_promo"], 2)

    def test_page_title_date_and_body_are_independently_required(self):
        for override in (
            {"title": "另一场新闻发布会"},
            {"body": ""},
            {"body": TITLE},
            {"published": ""},
            {"published": "2026-12-16T13:00:00+08:00"},
            {"published": "2026-12-10"},
            {"body": TITLE + "。消息人士透露" + DETAIL},
            {"body": "付费推广。" + TITLE + DETAIL},
        ):
            with self.subTest(override=override):
                accepted, reason = review.inspect(story(), True, [], lambda row: page(row, **override))
                self.assertIsNone(accepted)
                self.assertTrue(reason)

    def test_unrelated_body_rejected_even_for_official_sources(self):
        english = story("Public transport service starts in the new district", category="行业观察")
        museum = "Glass, ceramics and bronze artefacts are on display at this museum exhibition."
        for row, body in ((story(), OTHER), (english, museum)):
            with self.subTest(title=row["title"]):
                accepted, reason = review.inspect(row, True, [], lambda a: page(a, body=body))
                self.assertIsNone(accepted)
                self.assertEqual(reason, "body_mismatch")

    def test_film_material_exception_is_specific_to_1905_and_still_requires_clean_copy(self):
        row = story(
            "电影《山海之间》发布首支预告",
            url="https://www.1905.com/news/20261216/123.shtml",
            company="1905 电影网",
            category="电影新闻",
        )
        film = (
            row["title"]
            + "。预告展现了沿海小城里三代人共同守护一座古老灯塔的故事，片中风景取自当地的真实村落。"
        )
        approved, _ = review.inspect(row, False, [], lambda a: page(a, body=film))
        self.assertEqual(approved["review"]["basis"], "film_material")
        other = {**row, "company": NAME, "sources": [{"url": URL}]}
        self.assertIsNone(review.inspect(other, False, [], lambda a: page(a, body=film))[0])
        self.assertIsNone(review.inspect(row, False, [], lambda a: page(a, body="网传" + film))[0])

    def test_media_needs_attribution_but_authors_are_identified_separately(self):
        row = story("新城轨道交通二号线正式开通")
        self.assertIsNone(review.inspect(row, False, [], page)[0])
        self.assertEqual(review.inspect(row, True, [], page)[0]["review"]["basis"], "publisher")
        author = story(company="Hugging Face", url="https://huggingface.co/blog/author/story")
        self.assertEqual(review.inspect(author, True, [], page)[0]["review"]["basis"], "author")
        admitted, reason = review.inspect(story(), False, [], page)
        self.assertEqual(reason, "")
        self.assertEqual(admitted["review"]["basis"], "attributed")
        self.assertNotIn(DETAIL, json.dumps(admitted, ensure_ascii=False))

    def test_summary_numbers_must_have_support(self):
        row = story(summary="工程节省了40%的预算")
        self.assertEqual(review.inspect(row, True, [], page)[1], "figure_mismatch")

        def revised(a):
            return page(a, body=TITLE + "，工程节省40％。" + DETAIL)

        self.assertTrue(review.inspect(row, True, [], revised)[0])
        self.assertEqual(
            review.inspect(story(summary="地震造成3人遇难"), True, [], page)[1], "figure_mismatch"
        )

    def test_sensitive_news_needs_second_report_even_for_official_source(self):
        for row, body in (
            (story(SENSITIVE), None),
            (story(summary="地震造成人员伤亡"), None),
            (story(), TITLE + "。另有3人遇难" + DETAIL),
        ):
            with self.subTest(title=row["title"], summary=row["summary"], body=body):
                outcome, reason = review.inspect(row, True, [], lambda a: page(a, body=body))
                self.assertIsNone(outcome)
                self.assertEqual(reason, "no_second_report")

    def test_independent_report_must_agree_on_dates_numbers_and_polarity(self):
        first = story(SENSITIVE)
        candidates = [
            reference(url=URL + "/copy"),
            reference(title=SENSITIVE.replace("3", "4")),
            reference(title=SENSITIVE.replace("通报", "否认")),
            reference(published=PUBLISHED - dt.timedelta(days=2)),
            reference(title="网传" + SENSITIVE),
        ]
        check = Mock(side_effect=page)
        self.assertIsNone(review.corroborate(first, candidates, check))
        check.assert_not_called()
        ref = reference()
        accepted, _ = review.inspect(first, False, [ref], check)
        record = accepted["review"]
        self.assertEqual(record["basis"], "coverage")
        self.assertEqual(record["reference"], {"title": ref["company"], "url": review.link(ref)})
        self.assertNotIn(DETAIL, json.dumps(accepted, ensure_ascii=False))

    def test_second_page_must_cover_the_risk_not_only_the_shared_headline(self):
        row = story()
        body = TITLE + "。另有3人遇难" + DETAIL
        ref = reference(title=TITLE)

        def check(a):
            return page(a, body=body if a is row else TITLE + DETAIL)

        self.assertEqual(review.inspect(row, False, [ref], check)[1], "no_second_report")

    def test_unavailable_feed_limits_reuse(self):
        old = review.Gate([], [], checker=page).select([story()], NAME, FEED)[0]
        self.assertTrue(review.keep_prior(old))
        self.assertFalse(review.keep_prior(story()))
        old["review"]["checkedAt"] = (NOW - dt.timedelta(hours=49)).isoformat()
        self.assertFalse(review.keep_prior(old))

    def test_second_report_requires_a_valid_page(self):
        for override in (
            {"title": TITLE},
            {"body": ""},
            {"published": ""},
            {"published": "2026-12-16T13:00:00+08:00"},
            {"body": "据传" + SENSITIVE + DETAIL},
            {"body": "赞助内容。" + SENSITIVE + DETAIL},
            {"body": OTHER},
        ):
            with self.subTest(override=override):
                result = review.corroborate(story(SENSITIVE), [reference()], lambda a: page(a, **override))
                self.assertIsNone(result)

    def test_reference_index_excludes_untrusted_and_old_links(self):
        html = "".join(
            f'<a href="{href}"><strong>{TITLE}</strong></a>'
            for href in (
                "/world/20261215/123/c.html",
                "https://other.example/20261215/c.html",
                "/world/20261001/456/c.html",
                "/index.html",
            )
        )
        with patch.object(review.FeedFetcher, "transport", return_value=html.encode()):
            refs = review.read_index(("新华网", "https://www.news.cn/world/"))
        self.assertEqual([review.link(r) for r in refs], ["https://www.news.cn/world/20261215/123/c.html"])

    def test_url_and_title_deduplication_before_and_after_review(self):
        check = Mock(side_effect=page)
        rows = [story(), story(url=URL + "?utm_source=rss"), story(TITLE + "！", URL + "-copy")]
        gate = review.Gate([], [], checker=check)
        selected = gate.select(rows, NAME, FEED)
        self.assertEqual(len(selected), 1)
        self.assertEqual(check.call_count, 1)
        other = {**selected[0], "company": "其他媒体", "title": TITLE + "。"}
        archive = story(published=PUBLISHED - dt.timedelta(days=40))
        self.assertEqual(list(review.deduplicate(selected + [other, archive])), selected + [archive])

    def test_recent_approval_reused_but_changed_or_redated_story_withdrawn(self):
        saved = review.Gate([], [], checker=page).select([story()], NAME, FEED)[0]
        check = Mock(side_effect=page)
        for rows in ([], [story()]):
            gate = review.Gate([saved], [], checker=check)
            self.assertEqual(gate.select(rows, NAME, FEED), [saved])
            self.assertFalse(gate.blocked)
        check.assert_not_called()
        for update in (story(summary="网传错误信息"), story(published=PUBLISHED - dt.timedelta(days=1))):
            gate = review.Gate([saved], [], checker=check)
            self.assertEqual(gate.select([update], NAME, FEED), [])
            self.assertIn(URL, gate.blocked)
        check.assert_not_called()

    def test_recheck_preserves_translation_only_for_unchanged_content(self):
        saved = review.Gate([], [], checker=page).select([story()], NAME, FEED)[0]
        saved["translation"] = {"title": "保存的译文"}
        saved["review"]["version"] = review.VERSION - 1
        checker = Mock(side_effect=page)
        fresh = review.Gate([saved], [], checker=checker).select([story()], NAME, FEED)[0]
        self.assertEqual(fresh["review"]["version"], review.VERSION)
        self.assertEqual(fresh["translation"], saved["translation"])
        changed = story(summary="市政府公布新城轨道交通二号线通车后的首周运行安排")
        revised = review.Gate([fresh], [], checker=checker).select([changed], NAME, FEED)[0]
        self.assertEqual(revised["summary"], changed["summary"])
        self.assertNotIn("translation", revised)
        self.assertEqual(checker.call_count, 2)

    def test_one_failed_check_does_not_discard_other_articles_or_publish_errors(self):
        def checker(row):
            if row["title"] == TITLE:
                raise TimeoutError("private transport detail")
            return page(row)

        other = story("市政府公布新城公共图书馆开馆时间", URL + "-other")
        gate = review.Gate([], [], checker=checker)
        result = gate.select([story(), other], NAME, FEED)
        self.assertEqual([row["title"] for row in result], [other["title"]])
        self.assertEqual(gate.stats[NAME]["kept"], 1)
        self.assertNotIn("private transport detail", json.dumps(gate.stats))

    def test_expired_review_rechecks_and_removes_wrong_page_without_affecting_archive(self):
        saved = review.Gate([], [], checker=page).select([story()], NAME, FEED)[0]
        saved["review"]["checkedAt"] = (NOW - dt.timedelta(hours=25)).isoformat()
        archive = story(url=URL + "-archive", published=PUBLISHED - dt.timedelta(days=20))
        checker = Mock(side_effect=lambda row: page(row, title="无关标题"))
        gate = review.Gate([saved, archive], [], checker=checker)
        self.assertEqual(gate.select([], NAME, FEED), [])
        checker.assert_called_once()
        self.assertEqual(gate.blocked, {URL})


if __name__ == "__main__":
    unittest.main()
