"""Offline source, extraction and publication checks for the short-story shelf."""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.parse import unquote

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import story_texts as texts

LEAD = '节选的第一段只保留原文。'
BODY = '保留的正文。' * 36
HTML = f"""
<title>测试篇 (鲁迅) - 维基文库</title>
<script>{{"wgRevisionId":314}}</script>
<div class="mw-parser-output"><p>质量提示</p></div>
<div id="mw-content-text">
<a title="Author:鲁迅">鲁迅</a>
<div class="mw-parser-output">
<table><tr><td><p>导航</p></td></tr></table>
<p>{LEAD}<sup>[1]</sup></p><script>脚本</script>
<p>{BODY}</p><div class="reflist"><p>附注</p></div>
</div></div>
<footer id="footer-info-copyright">公有领域 CC BY-SA</footer>
"""


def extract(html):
    return texts.single(lambda _: html, '測試篇', '鲁迅', '彷徨', '白话小说')


class StoryTextsTests(unittest.TestCase):
    def test_article_skips_widgets_annotations_and_scripts_but_keeps_credits(self):
        item = extract(HTML)
        self.assertEqual(item['text'], LEAD + '\n' + BODY)
        self.assertEqual(item['teaser'], LEAD)
        self.assertEqual(unquote(item['url']), 'https://zh.wikisource.org/zh-hans/測試篇')
        self.assertEqual((item['title'], item['author'], item['collection']), ('测试篇', '鲁迅', '彷徨'))
        self.assertEqual(item['source'], '中文维基文库贡献者')
        self.assertEqual(item['revision'], 314)
        fixed = extract(HTML.replace('314', '315').replace(LEAD, '修订的第一段只保留原文。'))
        self.assertEqual(fixed['id'], item['id'])
        self.assertEqual(fixed['revision'], 315)

    def test_missing_provenance_and_damaged_pages_fail_closed(self):
        for field in (
            'Author:鲁迅',
            '公有领域',
            'footer-info-copyright',
            'BY-SA',
            'wgRevisionId',
            '<title>',
            'mw-parser-output',
            BODY,
        ):
            with self.subTest(field=field), self.assertRaises(ValueError):
                extract(HTML.replace(field, ''))
        with self.assertRaises(ValueError):
            extract(HTML.replace(LEAD, 'https://other.test/'))

    def test_court_story_must_match_collection_and_index_title(self):
        def get(page):
            return texts.single(
                lambda _: page, '包公案/049', '明代无名氏', '包公案', '公案推理', '目录篇名'
            )

        for prefix in ('包公案', '目录篇名'):
            with self.subTest(prefix=prefix), self.assertRaises(ValueError):
                get(HTML.replace('导航', prefix))
        case = get(HTML.replace('导航', '包公案　目录篇名'))
        self.assertEqual(case['title'], '目录篇名')

    def test_bad_catalogue_does_not_overwrite_the_last_successful_build(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            out = root / 'story-texts.js'
            out.write_text('prior build', encoding='utf-8')
            (root / 'classics.json').write_text(
                json.dumps({'books': [{'chapters': [{'title': '经典馆已有'}]}]})
            )
            entries = [{'title': str(i)} for i in range(60)]
            with patch.object(texts, 'OUT', out), patch.object(texts, 'CACHE', root / 'cache'):
                for extra in (
                    [],
                    [entries[0]],
                    [{'title': '经典馆已有'}],
                    [{'title': '长篇', 'text': '甲' * 400000}],
                ):
                    with self.assertRaises(ValueError):
                        texts.publish(entries[:59] + extra)
                    self.assertEqual(out.read_text(encoding='utf-8'), 'prior build')

    def test_published_previews_are_verbatim_with_traceable_revisions(self):
        raw = texts.OUT.read_text(encoding='utf-8')
        self.assertTrue(raw.startswith(texts.HEADER) and raw.endswith(';\n'))
        rows = json.loads(raw[len(texts.HEADER) : -2])
        self.assertGreaterEqual(len(rows), 60)
        self.assertEqual(len({r['url'] for r in rows}), len(rows))
        for row in rows:
            with self.subTest(title=row['title']):
                self.assertTrue(row['url'].startswith('https://zh.wikisource.org/zh-hans/'))
                self.assertTrue(row['author'] and row['collection'])
                self.assertEqual(row['source'], texts.ws.SOURCE)
                self.assertGreater(row['revision'], 0)
                self.assertIn(row['teaser'].rstrip('…'), row['text'])
                self.assertTrue(row['teaser'].rstrip('…'))


if __name__ == '__main__':
    unittest.main()
