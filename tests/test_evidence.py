import gzip
import io
import sys
import unittest
from email.message import Message
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import evidence


URL = "https://www.chinanews.com.cn/gn/2026/12-16/123.shtml"
TITLE = "新闻发布会介绍新进展"
PAGE = f"<h1>{TITLE}</h1><p>原文内容</p>"


def article(title=TITLE, url=URL):
    return {"title": title, "eventDate": "2026-12-16", "sources": [{"url": url}]}


def check(html, *args):
    return evidence.check(article(*args), lambda url: html)


class Response(io.BytesIO):
    def __init__(self, url=URL, status=200, **headers):
        super().__init__(PAGE.encode())
        self.geturl = lambda: url
        self.status = status
        self.headers = Message()
        for key, value in {"Content-Type": "text/html", **headers}.items():
            self.headers[key] = value


class EvidenceTests(unittest.TestCase):
    def test_chinese_gbk_and_visible_publication_date(self):
        html = f"""<meta charset="gbk"><title>{TITLE}-中新网</title>
        <h1>新闻发布会<span>介绍</span>新进展</h1>
        <span id="pubtime_baidu">2026-12-16 12:41:02</span>
        <p>会议<strong>今天</strong>举行。</p><script>ignore()</script>
        <footer><p>更多报道</p></footer>"""
        self.assertEqual(
            check(html.encode("gbk")),
            {
                "ok": True,
                "reason": "matched",
                "publishedAt": "2026-12-16T12:41:02+08:00",
                "title": TITLE,
                "text": "会议今天举行。",
            },
        )

    def test_traditional_chinese_entities_and_metadata(self):
        title = "全新遊戲《夜空》發售！"
        html = """<meta charset="big5">
        <meta content="全新遊戲《夜空》發售&#33;" property="og:title">
        <meta property="article:published_time" content="2026-12-16T02:40:00Z">
        <meta property="article:modified_time" content="2026-12-20T10:00:00Z">
        <p>遊戲內容</p>"""
        out = check(html.encode("big5"), title)
        self.assertEqual(out["text"], "遊戲內容")
        self.assertEqual(out["publishedAt"], "2026-12-16T10:40:00+08:00")

    def test_film_games_and_qbit_dates(self):
        for label, date in [
            ("时间：2026.12.16", "2026-12-16"),
            ("2026-12-16 11:47:53", "2026-12-16T11:47:53+08:00"),
            ("2026-12-16", "2026-12-16"),
        ]:
            html = f"<h1>{TITLE}</h1><span>{label}</span><p>开头</p><h1>正文小标题</h1><p>结尾</p>"
            self.assertEqual(check(html)["publishedAt"], date)
            self.assertEqual(check(html)["text"], "开头 结尾")

    def test_google_jsonld_takes_priority_over_day_and_related_posts(self):
        html = """<meta property="article:published_time" content="2026-12-15">
        <script type="application/ld+json">
        {"@graph":[{"headline":"A & B","datePublished":"2026-12-15T17:30:00.000Z"}]}
        </script><p>Text</p><time datetime="2025-10-01">Oct 1, 2025</time>"""
        out = check(html, "A & B", "https://blog.google/blog/example/")
        self.assertEqual(out["publishedAt"], "2026-12-16T01:30:00+08:00")

    def test_openai_local_day_and_canonical_trailing_slash(self):
        url = "https://openai.com/index/example"
        html = """<title>Sample article | OpenAI</title><p>December 15, 2026</p>
        <h1>Sample article</h1><p>Sample text</p><time datetime="2025-12-09"></time>"""
        out = check((url + "/", html), "Sample article", url)
        self.assertEqual(out["publishedAt"], "2026-12-15")
        self.assertEqual(out["text"], "Sample text")

    def test_reject_conflicts_and_unrelated_pages(self):
        for html in [
            "<h1>本周新闻</h1><p>" + TITLE + "</p>",
            f"<title>{TITLE}</title><h1>其他新闻</h1>",
            f"<h1>{TITLE}的消息已被撤回</h1>",
            f"<h1>{TITLE}</h1><p>很抱歉，您访问的页面不存在。</p>",
            "<title>404 Not Found</title>" + PAGE,
            f"<title>{TITLE}</title><div>页面不存在</div>",
            '<meta http-equiv="refresh" content="0">' + PAGE,
            '<meta property="article:published_time" content="2026-12-15">' + PAGE,
            '<time datetime="2026-12-16T22:00:00Z"></time>' + PAGE,
            f'<script>var headline="{TITLE}"</script><p>{TITLE}</p>',
        ]:
            with self.subTest(html=html):
                self.assertFalse(check(html)["ok"])

    def test_reference_page_limited_to_article_body(self):
        html = f"""<h1>{TITLE}</h1><div class="info">来源：央视网 | 2026年12月16日 08:00:22</div>
        <script>var contentdate = '<p>新闻<strong>内容</strong></p>'</script><p>备案信息</p>"""
        out = check(html, TITLE, "https://news.cctv.com/2026/12/16/sample.shtml")
        self.assertEqual(out["text"], "新闻内容")
        self.assertEqual(out["publishedAt"], "2026-12-16T08:00:22+08:00")

    def test_xinhua_section_prefix_and_gcores_visible_blocks(self):
        page = f"<h1>新闻分析丨{TITLE}</h1><p>正文</p>"
        out = check(page, TITLE, "https://www.news.cn/world/story")
        self.assertEqual(out["title"], "新闻分析丨" + TITLE)
        self.assertFalse(check(page)["ok"])
        page = PAGE + '<span title="2026-12-16 12:00:34">刚刚</span><span data-text="true">正文</span>'
        out = check(page, TITLE, "https://www.gcores.com/articles/123")
        self.assertEqual(out["text"], "正文")
        self.assertEqual(out["publishedAt"], "2026-12-16T12:00:34+08:00")

    def test_conflicting_dates_or_version_numbers(self):
        self.assertFalse(check("<h1>模型 41 正式发布</h1>", "模型 4.1 正式发布")["ok"])
        html = '<meta name="pubdate" content="2026-12-16"><meta name="publishdate" content="2026-12-14">'
        self.assertEqual(check(html + PAGE)["reason"], "date_mismatch")

    def test_no_date_invented_and_excerpt_limited(self):
        out = check(PAGE + "<p>" + "文" * 8000 + "</p>")
        self.assertEqual(out["publishedAt"], "")
        self.assertEqual(len(out["text"]), 1200)

    def test_fetch_failures_and_expanded_limit(self):
        for data in (b"a" * (evidence.MAX_BYTES + 1), gzip.compress(b"a" * (evidence.MAX_BYTES + 1))):
            self.assertEqual(check(data)["reason"], "too_large")
        self.assertTrue(check(gzip.compress(PAGE.encode()))["ok"])
        self.assertEqual(
            evidence.check(article(), Mock(side_effect=TimeoutError()))["reason"], "fetch_failed"
        )

    def test_redirects_are_checked_before_next_request(self):
        for location in (
            "https://www.chinanews.com.cn.example.org/a",
            "/login",
            "/",
            URL + "?next=other",
            URL.replace("https:", "http:"),
            URL.replace("https://", "https://user@"),
        ):
            with self.subTest(location=location), patch.object(evidence, "build_opener") as build:
                request = build.return_value.open
                request.return_value = Response(status=302, Location=location)
                self.assertFalse(evidence.check(article())["ok"])
                self.assertEqual(request.call_count, 1)
        with patch.object(evidence, "build_opener") as build:
            request = build.return_value.open
            request.side_effect = [Response(status=308, Location=URL + "/"), Response(URL + "/")]
            self.assertTrue(evidence.check(article())["ok"])
            self.assertEqual(request.call_count, 2)

    def test_deepmind_redirect_is_limited_to_google_ai_blog(self):
        src = "https://deepmind.google/blog/example/"
        self.assertTrue(
            check(("https://blog.google/innovation-and-ai/models/example/", PAGE), TITLE, src)["ok"]
        )
        self.assertFalse(check(("https://blog.google/other/example/", PAGE), TITLE, src)["ok"])
        self.assertFalse(check(("https://blog.google/innovation-and-ai/example/", PAGE))["ok"])

    def test_block_attachments_and_invalid_final_host(self):
        with patch.object(evidence, "build_opener") as build:
            request = build.return_value.open
            for response in [
                Response(**{"Content-Type": "application/pdf"}),
                Response(**{"Content-Disposition": "attachment; filename=doc.html"}),
                Response(**{"Content-Length": str(evidence.MAX_BYTES + 1)}),
                Response("https://example.org/article"),
            ]:
                response.read1 = Mock(side_effect=AssertionError("should not read body"))
                request.return_value = response
                self.assertFalse(evidence.check(article())["ok"])
                response.read1.assert_not_called()
        fetcher = Mock()
        self.assertFalse(evidence.check(article(url=URL + ".pdf"), fetcher)["ok"])
        fetcher.assert_not_called()


if __name__ == "__main__":
    unittest.main()
