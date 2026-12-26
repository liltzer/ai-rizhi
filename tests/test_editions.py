"""Offline checks for the native shelf, rights, body and every local comic image."""
import hashlib
import json
import sys
import unittest
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
DIR = SITE / 'editions'
sys.path.insert(0, str(ROOT / 'scripts'))
from edition_cache import CATALOG
from open_comics import STRIPS, dimensions
from open_tales import SELECTION


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


class Editions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        raw = (SITE / 'shelf-list.js').read_text(encoding='utf-8')
        cls.index = json.loads(raw.partition('window.RIZHI_SHELF = ')[2].rstrip(';\n'))
        cls.books = {f.stem: read(f) for f in DIR.glob('*.json')}

    def test_shelf_matches_filenames_versions_chapters(self):
        classics = {b['title']: b for b in read(SITE / 'classics.json')['books']}
        listed = set()
        self.assertEqual(len(self.index), len({b['title'] for b in self.index}))
        self.assertEqual(len(self.index), len({b['id'] for b in self.index}))
        for item in self.index:
            key = item['id']
            with self.subTest(key=key):
                if item.get('collection') == 'classics':
                    book = classics[item['title']]
                    self.assertEqual('volume-' + book['title'], key)
                else:
                    self.assertRegex(key, r'^[a-z0-9-]+$')
                    book = self.books[key]
                    listed.add(key)
                    self.assertEqual(key, book['id'])
                    data = (DIR / (key + '.json')).read_bytes()
                    self.assertEqual(hashlib.sha256(data).hexdigest()[:12], item['version'])
                self.assertEqual(book['title'], item['title'])
                self.assertEqual(book['author'], item['author'])
                chapters = book['chapters']
                self.assertEqual(len(chapters), item['count'])
                self.assertEqual(item['titles'], [ch['title'] for ch in chapters])
                self.assertEqual(len(chapters), len({ch['id'] for ch in chapters}))
                self.assertNotIn('chapters', item)
                self.assertIn(item['unit'], ('回', '篇', '话'))
                self.assertEqual('comic' if 'pages' in chapters[0] else 'novel', item['kind'])
        self.assertEqual(listed, set(self.books))

    def test_all_novel_chapters_attributed(self):
        for key, title, author, _, _, count in CATALOG:
            book = self.books[key]
            chapters = book['chapters']
            self.assertEqual((title, author, count), (book['title'], book['author'], len(chapters)))
            self.assertEqual(book['license'], 'CC BY-SA 4.0')
            self.assertEqual(len({ch['text'] for ch in chapters}), count)
            self.assertEqual(len({ch['revision'] for ch in chapters}), count)
            for i, ch in enumerate(chapters, start=1):
                self.assertEqual(ch['id'], f'classic-{key}-{i:03}')
                self.assertRegex(ch['url'], '^https://zh[.]wikisource[.]org/')
                self.assertGreater(ch['revision'], 0)
                self.assertGreater(len(ch['text']), 500)
                self.assertNotRegex(ch['text'], r'\ufffd|<script\b|跳转到导航|本站的全部文字|检索自“https?://')

    def test_short_fiction_credit_and_author_lookup(self):
        item = next(b for b in self.index if b['id'] == 'micro')
        book = self.books['micro']
        self.assertEqual(book['license'], 'CC BY-SA 3.0')
        self.assertEqual(len(book['chapters']), len(SELECTION))
        self.assertEqual(item['bylines'], [c['author'] for c in book['chapters']])
        for ch in book['chapters']:
            n = ch['id'].split('-')[-1]
            self.assertEqual(SELECTION[int(n)], (ch['author'], ch['title']))
            self.assertIn(ch['author'], ch['credits'])
            self.assertIn('虚构', ch['credits'])
            self.assertEqual(ch['url'], 'https://scp-wiki-cn.wikidot.com/short-stories:' + n)
            self.assertNotRegex(ch['text'], r'<(script|img|a|iframe)\b|评分:|版权声明')
            self.assertGreater(len(ch['text']), 50)

    def test_comics_local_pages_and_credits(self):
        files = set()
        for key, expected, pages, license_name in (
            ('pepper', 39, 323, 'CC BY 4.0'), ('xkcd', len(STRIPS), len(STRIPS), 'CC BY-NC 2.5')
        ):
            b = self.books[key]
            self.assertEqual(b['license'], license_name)
            self.assertTrue(b['licenseURL'].startswith('https://creativecommons.org/licenses/'))
            self.assertEqual(expected, len(b['chapters']))
            self.assertEqual(pages, sum(len(ch['pages']) for ch in b['chapters']))
            for ch in b['chapters']:
                self.assertIn(b['author'], ch['credits'])
                self.assertIn('中文', ch['credits'])
                self.assertTrue(ch['creditURL'].startswith('https://'))
                self.assertTrue(ch['url'].startswith('https://'))
                self.assertTrue(ch['pages'])
                for p in ch['pages']:
                    self.assertRegex(p['file'], '^' + key + r'/[0-9-]+\.(jpg|png|gif)$')
                    self.assertNotIn(p['file'], files)
                    files.add(p['file'])
                    src = urlsplit(p['original'])
                    self.assertEqual(src.scheme, 'https')
                    self.assertIn(src.netloc, {'www.peppercarrot.com', 'imgs.xkcd.com.cn'})
                    self.assertEqual((p['w'], p['h']), dimensions((DIR / p['file']).read_bytes()))
        self.assertEqual({str(f.relative_to(DIR)) for f in DIR.glob('*/*') if f.is_file()}, files)


if __name__ == '__main__':
    unittest.main()
