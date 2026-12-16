import hashlib
import json
import unittest
from pathlib import Path
from urllib.parse import urlsplit


class PhotoLibrary(unittest.TestCase):
    directory = Path(__file__).resolve().parents[1] / "site" / "photos"

    def test_attributions_and_cache(self):
        ids, hashes, urls, categories = set(), set(), set(), set()
        for filename, provider in [
            ("commons", "Wikimedia Commons"), ("open", "Flickr"),
            ("film", "Blender Studio"), ("sky", "ESA/Hubble"),
        ]:
            photos = json.loads((self.directory / (filename + ".json")).read_text(encoding="utf-8"))
            self.assertGreater(len(photos), 0)
            for item in photos:
                key = item["id"]
                with self.subTest(id=key):
                    self.assertNotIn(key, ids)
                    ids.add(key)
                    self.assertRegex(key, r"^[a-zA-Z0-9_-]{2,100}$")
                    categories.add(item["category"])
                    self.assertEqual(item["source"], provider)
                    for name in ["author", "title", "license"]:
                        self.assertTrue(item[name].strip())
                    for name in ["url", "thumb", "page", "licenseUrl"]:
                        link = urlsplit(item[name])
                        self.assertEqual(link.scheme, "https")
                        self.assertTrue(link.hostname)
                    self.assertEqual(urlsplit(item["licenseUrl"]).hostname, "creativecommons.org")
                    self.assertNotIn(item["url"], urls)
                    urls.add(item["url"])
                    asset = (self.directory.parent / item["local"]).resolve()
                    self.assertIn(self.directory, asset.parents)
                    content = asset.read_bytes()
                    digest = hashlib.sha256(content).digest()
                    self.assertNotIn(digest, hashes)
                    hashes.add(digest)
                    self.assertTrue(content[:2] == b"\xff\xd8" or content[8:12] == b"WEBP")
                    preview = (self.directory / 'previews' / (key + '.webp')).read_bytes()
                    self.assertEqual(preview[8:12], b'WEBP')
        self.assertEqual(categories, {"street", "car", "nature", "portrait", "city", "film", "cosmos"})
        self.assertEqual(ids, {f.stem for f in (self.directory / 'previews').glob('*.webp')})
