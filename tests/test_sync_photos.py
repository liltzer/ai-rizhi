import contextlib
import datetime as dt
import io
import json
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import sync_photos as sync


NOW = dt.datetime(2026, 12, 16, 3, 0, tzinfo=dt.timezone.utc)


def photo(source, n=1):
    feed = sync.FEEDS[source]
    host = feed.images[0]
    return dict(source=source, category=feed.topics[0], id=f"{feed.prefix}{n}",
                title=f"Picture {n}", author="Jane", license="CC BY 4.0",
                licenseUrl="https://creativecommons.org/licenses/by/4.0/",
                page=f"https://{feed.page}/photos/{n}", url=f"https://{host}/{n}.jpg",
                thumb=f"https://{host}/{n}-small.jpg", published="2026-12-10")


def refresh(old=None, minutes=0, bundled=(), fetch=lambda source: [photo(source)]):
    return sync.sync(old or {}, bundled, fetch=fetch, now=NOW + dt.timedelta(minutes=minutes))


def statuses(data):
    return {s["source"]: s for s in data["sources"]}


class SyncPhotoTests(unittest.TestCase):
    def test_schedules_and_added_count(self):
        previous = refresh()
        self.assertEqual(previous["updatedAt"], "2026-12-16T03:00:00Z")
        self.assertTrue(all(s["added"] == 1 for s in previous["sources"]))
        for minutes, names in [(30, {sync.COMMONS}),
                               (60, {sync.COMMONS, "Flickr"}),
                               (720, {sync.COMMONS, "Flickr", "ESA/Hubble"}),
                               (1440, set(sync.FEEDS))]:
            calls = []
            def fetch(source):
                calls.append(source)
                return [photo(source), photo(source, 2)]
            out = refresh(previous, minutes, fetch=fetch)
            self.assertEqual(set(calls), names)
            for s in out["sources"]:
                hit = s["source"] in names
                self.assertTrue(s["ok"])
                self.assertEqual(s["added"], int(hit))
                self.assertEqual(s["count"], 1 + hit)
                self.assertEqual(s["checkedAt"], out["updatedAt"] if hit else previous["updatedAt"])
                self.assertEqual(s["successAt"], s["checkedAt"])

    def test_timeout_empty_or_bad_rows_preserve_cache(self):
        initial = refresh()

        def fetch(source):
            if source == sync.COMMONS:
                raise subprocess.TimeoutExpired("node", 20)
            if source == "Flickr":
                return [dict(photo(source), url="javascript:alert()")]
            if source == "ESA/Hubble":
                return []
            return [photo(source, 2)]

        with contextlib.redirect_stderr(io.StringIO()):
            out = refresh(initial, 1440, fetch=fetch)
        self.assertEqual(len(out["items"]), 5)
        for source, status in statuses(out).items():
            if source == "Blender Studio":
                self.assertEqual(status["added"], 1)
                self.assertTrue(status["ok"])
            else:
                self.assertFalse(status["ok"])
                self.assertEqual(status["added"], 0)
                self.assertIn(photo(source), out["items"])
                self.assertEqual(status["successAt"], initial["updatedAt"])
                self.assertEqual(status["checkedAt"], out["updatedAt"])
        calls = []
        again = refresh(out, 1470, fetch=lambda s: calls.append(s) or [photo(s)])
        self.assertEqual(calls, [sync.COMMONS])
        self.assertFalse(statuses(again)["Flickr"]["ok"])

    def test_no_previous_or_working_source(self):
        with contextlib.redirect_stderr(io.StringIO()):
            out = refresh(fetch=lambda _: [])
        self.assertEqual(out["items"], [])
        self.assertTrue(all(not s["ok"] and s["successAt"] is None for s in out["sources"]))

    def test_deduplicate_bundled_fresh_and_old_by_both_keys(self):
        source = "Flickr"
        base = photo(source)
        second = photo(source, 2)
        initial = refresh()
        candidates = [dict(base, title="Updated title"), second, second, dict(second, id="op-900"),
                      dict(second, url="https://live.staticflickr.com/900.jpg")]
        out = refresh(initial, 60, [second], fetch=lambda s: candidates if s == source else [photo(s)])
        self.assertEqual([row for row in out["items"] if row["source"] == source], [candidates[0]])
        self.assertEqual(statuses(out)[source]["added"], 0)
        self.assertEqual(statuses(out)[source]["count"], 1)

    def test_rolling_limit_is_independent(self):
        initial = refresh(fetch=lambda s: [photo(s, i) for i in range(sync.LIMIT)])
        out = refresh(initial, 60, fetch=lambda s: [photo(s, 1001)])
        self.assertEqual(len(out["items"]), sync.LIMIT * len(sync.FEEDS))
        self.assertIn(photo("Flickr", 1001), out["items"])
        self.assertNotIn(photo("Flickr", sync.LIMIT - 1), out["items"])
        self.assertIn(photo("ESA/Hubble", sync.LIMIT - 1), out["items"])

    def test_allowlist_and_clean_remote_fields(self):
        row = photo("Flickr")
        clean = sync.clean(dict(row, local="../private", preview="/local", extra="unknown"), "Flickr")
        self.assertEqual(clean, row)
        for key, value in [
            ("url", "http://live.staticflickr.com/123.jpg"),
            ("url", "https://live.staticflickr.com@other.example/123.jpg"),
            ("thumb", "https://thumb.wikimedia.org/123.jpg"),
            ("page", "https://www.flickr.com.other.example/123"),
            ("page", "https://www.flickr.com\\@other.example/123"),
            ("licenseUrl", "https://creativecommons.org/licenses/by-nc/4.0/"),
            ("license", "CC BY-SA 4.0"), ("title", "<img>"),
            ("author", ""), ("category", "cosmos"), ("source", "Other"),
            ("id", "wm-42"), ("published", "2026-02-31"), ("position", "10% 200%")]:
            with self.subTest(key=key, value=value):
                self.assertIsNone(sync.clean(dict(row, **{key: value}), "Flickr"))
        for name, path in [("CC0", "publicdomain/zero/1.0/"),
                           ("CC BY-SA 2.5 ca", "licenses/by-sa/2.5/ca/")]:
            item = dict(row, license=name, licenseUrl="https://creativecommons.org/" + path)
            self.assertEqual(sync.clean(item, "Flickr"), item)

    def test_each_subprocess_has_a_deadline(self):
        with patch.object(sync.subprocess, "run") as run:
            run.return_value.stdout = b"[]"
            for name, feed in sync.FEEDS.items():
                run.reset_mock()
                self.assertEqual(sync.request(name), [])
                get, validate = run.call_args_list
                command = get.args[0]
                self.assertEqual(command[0], "node" if name == sync.COMMONS else sys.executable)
                self.assertEqual(get.kwargs["timeout"], feed.timeout)
                self.assertTrue(get.kwargs["check"])
                self.assertEqual(validate.args[0][0], "node")
                self.assertTrue(validate.kwargs["check"])
                self.assertEqual(validate.kwargs["timeout"], 8)
                self.assertEqual(validate.kwargs["input"], b"[]")

    def test_initial_snapshot_when_present(self):
        if not sync.LIVE.is_file():
            self.skipTest("首次同步前还没有动态清单")
        data = json.loads(sync.LIVE.read_text(encoding="utf-8"))
        stored = []
        for key in ("commons", "open", "film", "sky"):
            stored.extend(json.loads((sync.SITE / "photos" / (key + ".json")).read_text(encoding="utf-8")))
        self.assertEqual(set(statuses(data)), set(sync.FEEDS))
        self.assertEqual(sum(s["count"] for s in data["sources"]), len(data["items"]))
        for item in data["items"]:
            self.assertEqual(sync.clean(item, item["source"]), item)
        for key in ("id", "url"):
            values = [item[key] for item in stored + data["items"]]
            self.assertEqual(len(values), len(set(values)))
