import hashlib
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import feed_film as film


class FilmFeedTests(unittest.TestCase):
    def setUp(self):
        self.files = {}
        self.reviewed = {}
        for slug, (title, author, _, listing, picks) in film.REVIEWED.items():
            _, folder, pattern, terms = film.FILMS[slug]
            root = f"https://media.xiph.org/{folder}/"
            note = f"Reviewed sample for {slug}, {terms}".encode()
            self.files[root + "README.txt"] = note
            self.files[root + listing] = "".join(
                f"{digest}  {pattern.format(number)}\n" for number, _, digest in picks
            ).encode()
            self.reviewed[slug] = title, author, hashlib.sha256(note).hexdigest(), listing, picks
        review = patch.object(film, "REVIEWED", self.reviewed)
        get = patch.object(film, "_get", side_effect=lambda url, limit: self.files[url])
        review.start()
        get.start()
        self.addCleanup(review.stop)
        self.addCleanup(get.stop)

    def test_distinct_from_bundled_frames_and_preserve_credits(self):
        manifest = Path(__file__).resolve().parents[1] / "site/photos/film.json"
        bundled = json.loads(manifest.read_text(encoding="utf-8"))
        ids = {row["id"] for row in bundled}
        urls = {row["url"] for row in bundled}
        for slug, (_, _, _, _, picks) in self.reviewed.items():
            ref = next(row for row in bundled if row["id"].startswith("film-" + slug + "-"))
            self.assertEqual(film._frame(slug, 0), film._frame(slug, len(picks)))
            for day in range(len(picks)):
                row = film._frame(slug, day)
                self.assertNotIn(row["id"], ids)
                self.assertNotIn(row["url"], urls)
                ids.add(row["id"])
                urls.add(row["url"])
                self.assertNotIn("local", row)
                self.assertNotIn("published", row)
                for field in ("source", "category", "license", "licenseUrl", "author", "page"):
                    self.assertEqual(row[field], ref[field])

    def test_changed_rights_or_missing_frames_are_rejected(self):
        self.assertEqual(len(film.fetch()), 5)
        row = film._frame("bbb", 0)
        self.files[row["page"]] += b" terms changed"
        self.assertIsNone(film._frame("bbb", 0))
        self.assertEqual(len(film.fetch()), 4)
        index = next(url for url in self.files if "/sintel/" in url and "SUMS" in url)
        self.files[index] = b"0" * 32 + b"  00002750.png\n"
        self.assertIsNone(film._frame("sintel", 0))
        with self.assertRaises(RuntimeError):
            film.fetch()

    def test_network_outage_does_not_fabricate_live_entries(self):
        with patch.object(film, "_get", side_effect=TimeoutError()):
            with self.assertRaises(RuntimeError):
                film.fetch()
