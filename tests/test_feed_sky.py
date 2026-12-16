import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import feed_sky as sky


def picture(key, released="3 March 2026, 10:00"):
    return f"""
    <h1>A &amp; B</h1>
    <div class="credit"><p>ESA/Hubble &amp; NASA, <em>Team A</em><br />
    Acknowledgement: M. Yüksek</p></div>
    <div class="copyright"><a href="/copyright/">Usage</a></div>
    <table>
    <tr><th class="title">Id:</th><td>{key}</td></tr>
    <tr><th class="title">Release date:</th><td>{released}</td></tr>
    </table>
    <a href="{sky.CDN}/wallpaper4/{key}.jpg"></a>
    <img src="{sky.CDN}/thumb700x/{key}.jpg">
    """


def archive(*keys):
    return "".join(f'<a href="/images/{k}/"></a>' for k in keys)


class SkyFeedTests(unittest.TestCase):
    def setUp(self):
        self.pages = {
            sky.BASE + "/copyright/": '<a href="http://creativecommons.org/licenses/by/4.0/">CC BY</a>',
            sky.BASE + "/images/potm/": archive("potm2602a", "potm2602a", "other"),
            sky.BASE + "/images/potw/": archive("potw2552a"),
            sky.BASE + "/images/potm2602a/": picture("potm2602a"),
            sky.BASE + "/images/potw2552a/": picture("potw2552a", "29 December 2025, 10:00"),
        }

    def test_weekly_archive_supplements_monthly_and_full_credit_is_preserved(self):
        self.pages[sky.BASE + "/images/potm/"] += '<a href="https://example.org/images/potm2612a/">'
        with patch.object(sky, "_get", side_effect=self.pages.__getitem__) as request:
            rows = sky.fetch()
        self.assertEqual(request.call_count, 5)
        self.assertEqual([r["id"] for r in rows], ["hst-potm2602a", "hst-potw2552a"])
        first = rows[0]
        self.assertEqual(first["title"], "A & B")
        self.assertEqual(first["author"], "ESA/Hubble & NASA, Team A Acknowledgement: M. Yüksek")
        self.assertEqual(first["published"], "2026-03-03")
        self.assertEqual(first["licenseUrl"], sky.LICENSE)
        self.assertNotIn("local", first)

    def test_reject_ambiguous_credits_unlisted_assets_or_changed_rights(self):
        page = picture("potm2602a")
        for bad in [
            page + '<div class="credit">Other</div>',
            page.replace('class="credit"', 'class="unknown"'),
            page.replace('class="copyright"', 'class="menu"'),
            page.replace("Usage", "All rights reserved"),
            page.replace("wallpaper4", "unlisted"),
            page.replace("thumb700x", "unlisted"),
            page.replace("<td>potm2602a", "<td>potm2601a"),
        ]:
            self.assertIsNone(sky._parse("potm2602a", bad))
        self.pages[sky.BASE + "/copyright/"] = "Changed policy"
        with patch.object(sky, "_get", side_effect=self.pages.__getitem__):
            with self.assertRaises(RuntimeError):
                sky.fetch()

    def test_do_not_invent_dates_or_publish_only_old_weeklies_when_monthlies_fail(self):
        self.assertNotIn("published", sky._parse("potm2602a", picture("potm2602a", "")))
        with patch.object(sky, "_get", side_effect=self.pages.__getitem__):
            self.pages[sky.BASE + "/images/potm2602a/"] = ""
            with self.assertRaises(RuntimeError):
                sky.fetch()

    def test_weekly_outage_still_preserves_current_month_and_date(self):
        def missing_weekly(url):
            if url.endswith("/potw/"):
                raise TimeoutError()
            return self.pages[url]

        self.pages[sky.BASE + "/images/potm2602a/"] = picture("potm2602a", "3 March 2026")
        with patch.object(sky, "_get", side_effect=missing_weekly):
            rows = sky.fetch()
        self.assertEqual([row["published"] for row in rows], ["2026-03-03"])

    def test_limit_work_and_skip_individual_failures(self):
        keys = [f"potm{year}01a" for year in range(31, 15, -1)]
        self.pages[sky.BASE + "/images/potm/"] = archive(*keys)

        def load(url):
            if url in self.pages:
                return self.pages[url]
            key = url.split("/")[-2]
            if key == keys[0]:
                raise TimeoutError()
            return picture(key)

        with patch.object(sky, "_get", side_effect=load) as request:
            rows = sky.fetch()
        self.assertEqual(request.call_count, sky.LIMIT + 2)
        self.assertEqual(len(rows), sky.LIMIT - 1)
