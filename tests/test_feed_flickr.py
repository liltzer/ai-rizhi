import datetime as dt
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import feed_flickr as feed


class FlickrFeedTests(unittest.TestCase):
    def setUp(self):
        self.photo = dict(id="120", title="Whistler Mountains", owner=dict(id="81@N02", username="Jane"),
                          url="/photos/jane/120", mediaType="photo", contentType=0, isVideo=False,
                          license=11, safetyLevel=0, systemModerated=False, needsInterstitial=False,
                          sizes=dict(l=dict(width=1024, height=683, url="//live.staticflickr.com/1/120_af_b.jpg"),
                                     w=dict(width=400, height=267, url="//live.staticflickr.com/1/120_af_w.jpg")))
        self.meta = {"id": "120", "keywords": "mountain, nature",
                     "og:image": "https://live.staticflickr.com/1/120_af_b.jpg"}
        now = dt.datetime.now(dt.timezone.utc)
        self.stats = dict(id="120", datePosted=str(int(now.timestamp())))
        self.privacy = dict(id="120", isPublic=True)
        self.licence = dict(id="11", url="https://creativecommons.org/licenses/by/4.0/")
        self.candidate = ("nature", "81@N02", "120")

    def verify(self):
        main = {key: [{"data": value}] for key, value in (
            ("photo-head-meta-models", self.meta), ("photo-stats-models", self.stats),
            ("photo-privacy-models", self.privacy), ("license-models", self.licence))}
        html = json.dumps({"photoModel": self.photo, "main": main}, separators=(",", ":"))
        with patch.object(feed, "_read", return_value=html):
            return feed._attempt(feed._verify, self.candidate)

    def test_live_credit_and_no_local_cache(self):
        row = self.verify()
        self.assertEqual(row["originalTitle"], self.photo["title"])
        self.assertEqual((row["author"], row["license"], row["id"]), ("Jane", "CC BY 4.0", "op-120"))
        self.assertEqual(row["url"], self.meta["og:image"])
        self.assertEqual(row["thumb"], "https:" + self.photo["sizes"]["w"]["url"])
        self.assertNotIn("local", row)
        self.assertNotIn("preview", row)
        self.assertRegex(row["published"], r"^\d{4}-\d\d-\d\d$")

    def test_skip_if_unsafe_or_changed(self):
        for obj, key, value in [
            (self.photo, "safetyLevel", 1), (self.photo, "safetyLevel", False), (self.photo, "safetyLevel", None),
            (self.photo, "systemModerated", True), (self.photo, "needsInterstitial", True),
            (self.photo, "license", 0), (self.photo, "title", "Mountain portrait"),
            (self.photo, "description", "NSFW photo"), (self.privacy, "isPublic", False),
            (self.licence, "url", "https://creativecommons.org/licenses/by-nc/4.0/"),
            (self.meta, "keywords", "lingerie, portrait"), (self.stats, "datePosted", "1"),
            (self.meta, "id", "999"), (self.photo["sizes"]["l"], "height", 1600),
            (self.photo["sizes"]["w"], "url", "//evil.example/120_af.jpg"),
            (self.photo["sizes"]["w"], "url", "//live.staticflickr.com/1/777_af.jpg"),
        ]:
            with self.subTest(key=key, value=value), patch.dict(obj, {key: value}):
                self.assertIsNone(self.verify())
        self.candidate = ("portrait", "81@N02", "120")
        self.assertIsNone(self.verify())

    def test_search_is_safe_recent_and_only_accepts_public_ids(self):
        photo = dict(id="120", title="Mountains", ownerNsid="81@N02", isPublic=True, license=11,
                     sizes=dict(data=dict(l=dict(data=self.photo["sizes"]["l"]))))
        items = [{"data": dict(photo, **change)} for change in (
            {}, {"id": "9/../other"}, {"isPublic": False}, {"license": 0}, {"title": "NSFW"})]
        html = json.dumps({"search-photos-lite-models": [
            dict(data=dict(photos=dict(data=dict(_data=items))))]}, separators=(",", ":"))
        with patch.object(feed, "_read", return_value=html) as read:
            self.assertEqual(feed._search(("nature", "mountains")), [self.candidate])
        query = parse_qs(urlsplit(read.call_args.args[0]).query)
        self.assertEqual(query["safe_search"], ["1"])
        self.assertEqual(query["sort"], ["date-posted-desc"])

    def test_empty_or_failed_source_raises(self):
        for response in ({"side_effect": TimeoutError()}, {"return_value": "<html>unavailable</html>"}):
            with patch.object(feed, "_read", **response) as read:
                with self.assertRaises(RuntimeError):
                    feed.fetch()
                self.assertLessEqual(read.call_count, 8)

    def test_bound_requests_and_report_newest_first(self):
        def search(topic):
            category, query = topic
            return [(category, f"{i}@N01", query + str(i)) for i in range(20)]

        def verify(candidate):
            return dict(id=candidate[2], published="2026-01-0" + str(int(candidate[2][-1]) + 1))

        with patch.object(feed, "_search", side_effect=search) as searches, \
                patch.object(feed, "_verify", side_effect=verify) as checks:
            rows = feed.fetch()
        self.assertEqual(len(rows), 24)
        self.assertEqual(len(set(r["id"] for r in rows)), 24)
        self.assertEqual(rows[0]["published"], "2026-01-04")
        self.assertEqual(searches.call_count, 8)
        self.assertEqual(checks.call_count, 32)

    def test_partial_results_are_kept_and_deduplicated(self):
        result = self.verify()
        with patch.object(feed, "_search", return_value=[self.candidate] * 20), \
                patch.object(feed, "_verify", return_value=result) as verify:
            self.assertEqual(feed.fetch(), [result])
            verify.assert_called_once_with(self.candidate)
