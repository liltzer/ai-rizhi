"""Offline tests. No credentials, browser or live competitions required."""

import datetime as dt
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import contests
from core import TZ

NOW = dt.datetime(2026, 12, 16, 16, 0, tzinfo=TZ)
OFFICIAL = contests.OFFICIAL[0]
HACK = contests.HACKS[0]


def listing(**changes):
    return {
        "title": HACK.evidence[0],
        "url": HACK.url,
        "organization_name": HACK.organizer,
        "submission_period_dates": "Oct 27 - Dec 22, 2026",
        "open_state": "open",
        "displayed_location": {"location": "Online"},
        "invite_only": False,
        "managed_by_devpost_badge": True,
        "themes": [{"name": "Machine Learning/AI"}],
        **changes,
    }


def api(*items):
    return json.dumps({"hackathons": items})


def fixture(url):
    if url == contests.DEVPOST:
        return api(listing())
    brief = next(b for b in contests.OFFICIAL if url == b.url)
    return "<p>" + "</p> <p>".join(brief.evidence) + "</p>"


class ContestTest(unittest.TestCase):
    def test_visible_deadline_and_requirements_must_still_match(self):
        text = fixture(OFFICIAL.url)
        self.assertTrue(contests.matches(OFFICIAL, text))
        self.assertFalse(contests.matches(OFFICIAL, text.replace("2027", "2026")))
        self.assertFalse(contests.matches(OFFICIAL, text + " 赛事取消"))
        self.assertFalse(contests.matches(OFFICIAL, "<script>" + text + "</script>"))
        self.assertFalse(contests.matches(OFFICIAL, "<!--" + text + "-->"))

    def test_only_public_platform_managed_online_ai_hackathons(self):
        rejected = [
            listing(url="https://event.devpost.com.invalid/"),
            listing(url="https://event.devpost.com/?ref=bad"),
            listing(title=HACK.evidence[0] + "<script>"),
            listing(open_state="closed"),
            listing(invite_only=True),
            listing(winners_announced=True),
            listing(managed_by_devpost_badge=False),
            listing(displayed_location={"location": "Paris"}),
            listing(displayed_location="Online"),
            listing(themes=[{"name": "Music"}]),
            listing(organization_name="other"),
            listing(submission_period_dates="Oct 27 - Dec 23, 2026"),
        ]
        for row in rejected:
            with self.subTest(item=row):
                self.assertFalse(contests.devpost_items(api(row), NOW))
        with self.assertRaises(ValueError):
            contests.devpost_items(api(), NOW)
        self.assertEqual(
            list(contests.devpost_items(api(*rejected, listing(), listing()), NOW)),
            [HACK.url],
        )

    def test_new_listing_is_not_given_a_fictitious_cutoff(self):
        row = listing(
            title="New AI contest",
            url="https://sample-2027.devpost.com/",
            organization_name="Example",
            submission_period_dates="Dec 14, 2026 - Feb 02, 2027",
        )
        item = contests.devpost_items(api(row), NOW)[row["url"]]
        self.assertEqual(item["status"], "verify")
        self.assertIsNone(item["deadline"])
        self.assertIn("2027-02-02", item["summary"])
        self.assertFalse(contests.devpost_items(api(row), NOW + dt.timedelta(days=100)))

    def test_sources_fail_independently_and_preserve_previous_verification(self):
        initial = contests.collect({}, NOW, fixture)

        def changed(url):
            if url == OFFICIAL.url:
                raise TimeoutError
            if url == contests.DEVPOST:
                return api(listing(open_state="closed"))
            return fixture(url)

        with patch("builtins.print"):
            result = contests.collect(initial, NOW + dt.timedelta(hours=1), changed)
        self.assertEqual(len(initial["items"]), len(result["items"]))
        old = {entry["id"]: entry for entry in initial["items"]}
        for entry in result["items"]:
            if entry["id"] in (HACK.id, OFFICIAL.id):
                self.assertEqual(entry["checkedAt"], old[entry["id"]]["checkedAt"])
                self.assertEqual(entry["status"], "verify")
            else:
                self.assertEqual(entry["checkedAt"], result["generatedAt"])
        failed = [s for s in result["sources"] if not s["ok"]]
        self.assertEqual(len(failed), 1)
        self.assertEqual(failed[0]["checkedAt"], initial["generatedAt"])

    def test_overdue_items_are_not_marked_open_and_age_out(self):
        deadline = dt.datetime.fromisoformat(HACK.deadline)
        result = contests.collect({}, deadline, fixture)
        row = next(i for i in result["items"] if i["id"] == HACK.id)
        self.assertEqual(row["status"], "ended")
        self.assertEqual(deadline.utcoffset(), dt.timedelta(hours=8))
        later = contests.collect(result, deadline + dt.timedelta(days=31), fixture)
        self.assertNotIn(HACK.id, {i["id"] for i in later["items"]})

    def test_manual_fallback_does_not_reset_last_check(self):
        def failed(url):
            raise TimeoutError

        with patch("builtins.print"):
            result = contests.collect({}, NOW, failed)
        self.assertEqual(len(result["items"]), 1)
        self.assertEqual(result["items"][0]["checkedAt"], contests.NCDA_REVIEW)
        self.assertEqual(result["items"][0]["status"], "verify")
        self.assertFalse(any(s["ok"] for s in result["sources"]))


if __name__ == "__main__":
    unittest.main()
