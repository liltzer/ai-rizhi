import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import folio


class FolioTests(unittest.TestCase):
    comic = '<a class="start_read" target="_self" href="/comic/detail-567.html">开始阅读</a>'
    novel = '<dl class="Volume"><dt>正文</dt><dd><a target="_blank" href="/chapter/12/34.html"><span class="ellipsis ">第一章</span></a></dd></dl>'

    def test_public_reader_links_only(self):
        self.assertEqual(folio.first('manman', '123', self.comic), '567')
        self.assertEqual(folio.first('17k', '12', self.novel), '34')
        self.assertIsNone(folio.first('17k', '11', self.novel))
        self.assertIsNone(folio.first('17k', '12', self.novel.replace('ellipsis ', 'ellipsis vip')))
        self.assertIsNone(folio.first('manman', '123', self.comic.replace('start_read', 'not_start_read')))
        self.assertIsNone(
            folio.first('manman', '123', self.comic.replace('href="/', 'href="https://wrong.test/'))
        )
        self.assertIsNone(folio.first('manman', '123', self.comic.replace('567', '567?ref=test')))

    def test_chapter_menu_respects_free_boundary(self):
        notices = self.novel.replace('正文', '<span class="tit">作品相关</span>').replace('34', '32')
        self.assertEqual(folio.first('17k', '12', notices + self.novel), '34')
        self.assertEqual(folio.chapter_menu('12', notices + self.novel), [['34', '第一章']])
        vip = self.novel.replace('ellipsis ', 'ellipsis vip').replace('34', '35')
        self.assertEqual(folio.chapter_menu('12', self.novel + vip + self.novel), [['34', '第一章']])
        self.assertEqual(folio.chapter_menu('15', self.novel), [])
        self.assertEqual(folio.chapter_menu('//bad', self.novel), [])

    def test_public_directory_request_cache_and_expiry(self):
        today = dt.date(2026, 1, 11)
        requested = []

        def fetch(url):
            requested.append(url)
            return self.novel

        result = folio.resolve('17k', ['12', '13?next=1', '//x'], {}, today, fetch)
        self.assertEqual(requested, ['https://www.17k.com/list/12.html'])
        self.assertEqual(result, {'12': {'first': '34', 'day': '2026-01-11', 'menu': [['34', '第一章']]}})
        self.assertEqual(folio.resolve('17k', ['12'], result, today, fetch), result)
        self.assertEqual(len(requested), 1)

        def outage(url):
            raise OSError()

        week = dt.timedelta(days=7)
        self.assertEqual(folio.resolve('17k', ['12'], result, today + week, outage), result)
        self.assertEqual(folio.resolve('17k', ['12'], result, today + 5 * week, outage), {})
        self.assertEqual(
            folio.resolve('17k', ['12'], result, today + week, lambda _: '<div>removed</div>'), {}
        )

    def test_no_unsupported_sites_or_cross_origin_redirects(self):
        self.assertIsNone(folio.NoRedirect().redirect_request(None, None, 301, '', {}, 'https://other.test'))
        self.assertIsNone(folio.first('other', '12', self.novel))
        self.assertNotIn('qimao', folio.PROVIDERS)
