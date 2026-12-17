import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from sync_reading import combine, validate

SITE = 'https://literature.example/feed'
ENTRY = {'url': 'https://literature.example/123', 'title': '春山来信', 'summary': '一封来路不明的信。'}


class ReadingSources(unittest.TestCase):
    def test_guard(self):
        for href in (
            'http://literature.example/1',
            'https://other.example/story',
            SITE,
            'javascript:void(0)',
            'https://x@literature.example/f',
        ):
            self.assertIsNone(validate(dict(ENTRY, url=href), SITE))
        for value in ('2999-01-01', '2025-02-30', 'yesterday'):
            self.assertIsNone(validate(dict(ENTRY, date=value), SITE))
        self.assertEqual(validate(dict(ENTRY, title='<b>春山来信</b>'), SITE)['title'], '春山来信')

    def test_fallback_and_merge(self):
        def fetch(name, url):
            if name == '休刊':
                raise TimeoutError()
            return [
                ENTRY,
                dict(ENTRY, url=ENTRY['url'] + '?utm_source=123'),
                dict(ENTRY, url=ENTRY['url'] + '4'),
            ]

        prev = combine({}, [('读本', SITE, fetch), ('休刊', SITE, fetch)])
        first, other = prev['sources']
        self.assertEqual(len(first['items']), 1)
        self.assertFalse(other['ok'])
        self.assertTrue(first['ok'])
        for bad in (lambda *_: [], lambda *_: 1 / 0):
            retained = combine(prev, [('读本', SITE, bad)], True)['sources'][0]
            self.assertEqual(retained['items'], first['items'])
            self.assertEqual(retained['lastGood'], first['lastGood'])
            self.assertFalse(retained['ok'])
        updated = combine(
            prev, [('读本', SITE, lambda *_: [dict(ENTRY, title='另一个故事', url=ENTRY['url'] + '2')])], True
        )
        self.assertEqual(len(updated['sources'][0]['items']), 2)
        self.assertEqual(updated['sources'][0]['added'], 1)

    def test_ranked_replaces_but_preserves_fallback_and_order(self):
        old = combine({}, [('榜单', SITE, lambda *_: [ENTRY])], ranked=True)
        latest = [
            dict(ENTRY, url=ENTRY['url'] + k, title='第' + k + '本', status='连载中', date=date)
            for k, date in [('2', '2021-02-17'), ('1', '2024-04-30')]
        ]
        new = combine(old, [('榜单', SITE, lambda *_: latest)], refresh=True, ranked=True)
        titles = [r['title'] for r in new['sources'][0]['items']]
        self.assertEqual(titles, ['第2本', '第1本'])
        self.assertEqual(new['sources'][0]['items'][0]['status'], '连载中')
        empty = combine(new, [('榜单', SITE, lambda *_: [])], refresh=True, ranked=True)
        self.assertFalse(empty['sources'][0]['ok'])
        self.assertEqual(new['sources'][0]['items'], empty['sources'][0]['items'])
