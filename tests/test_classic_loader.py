"""Offline tests for the manual classics import and the checked-in reading data."""

import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.parse import unquote, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import classic_loader as classics


class ClassicLoaderTests(unittest.TestCase):
    def test_selected_heading_uses_original_anchor_and_preserves_prose(self):
        html = """
        <p>网站菜单</p><div class="mw-parser-output">
        <table><tr><td><p>导航</p></td></tr></table>
        <h2 id="畫皮"><span id="legacy"></span>画皮</h2><span class="mw-editsection">编辑</span>
        <p>第一行的内容保留，<u>名字</u>也保留。<sup class="reference">[2]</sup><br>
        第二行接着说。〈〔某评〕不属于原作的评语。〉</p>
        <p>异史氏曰：著者的评论保留。</p>
        <h2 id="other">未选篇</h2><p>不可混入</p></div>
        """

        def get(title):
            return next(classics.selections(lambda _: html, 'liaozhai', '聊齋志異', {'第01卷': title}))

        entry = get('画皮')
        self.assertEqual(unquote(entry['url']), classics.BASE + '聊齋志異/第01卷#畫皮')
        self.assertEqual(
            entry['text'], '第一行的内容保留，名字也保留。\n第二行接着说。\n异史氏曰：著者的评论保留。'
        )
        with self.assertRaises(ValueError):
            get('不存在')

    def test_verse_proofread_text_and_alternate_reading(self):
        html = """
        <div class="mw-parser-output"><p>编者说明</p><div class="prp-pages-output">
        <h2 id="one">一</h2><p>这里<span class="ws-pagenum">108</span>是正文。</p>
        <dl><dd>第一句</dd><dd>第二句</dd></dl>
        <p>木<span class="variant-text">叉<span class="variant-tooltip">一作吒</span></span></p>
        </div><p>版权说明</p></div>
        """
        blocks = classics.TextBlocks(html, 'prp-pages-output').blocks
        self.assertEqual([b[2] for b in blocks], ['一', '这里是正文。', '第一句', '第二句', '木叉'])
        with self.assertRaises(ValueError):
            classics.TextBlocks(html.split('第二句')[0], 'prp-pages-output')

    def test_stable_ids_and_long_paragraphs(self):
        original = '前文。' * 41 + '他说：“先坐一会儿。天亮了再走。”' + '天亮了。' * 60
        first = classics.chapter('book', '志異', '题目', [original], '甲')
        fixed = classics.chapter('book', '志異', '题目校正', [original + '尾声。'], '甲')
        other = classics.chapter('book', '志異', '题目', [original], '乙')
        self.assertEqual(first['id'], fixed['id'])
        self.assertNotEqual(first['id'], other['id'])
        self.assertIn('再走。”\n', first['text'])
        self.assertEqual(first['text'].replace('\n', ''), original)

    def test_import_failure_leaves_shelf_alone(self):
        with patch.object(classics, 'urlopen', side_effect=AssertionError('network request')):
            with self.assertRaises(FileNotFoundError):
                classics.fetch('不存在的离线测试篇目', offline=True)
        with patch.object(classics, 'CACHE') as cache, patch.object(classics, 'MAX_BYTES', 10):
            for obj in ([], [{'id': 'a'}, {'id': 'a'}], [{'id': 'a', 'text': '过长'}]):
                with self.assertRaises(ValueError):
                    classics.publish({'books': [{'chapters': obj}]})
            cache.mkdir.assert_not_called()

    def test_public_shelf_has_attribution_complete_chapters_and_clean_text(self):
        raw = classics.OUTPUT.read_bytes()
        books = {b['title']: b for b in json.loads(raw)['books']}
        self.assertLessEqual(len(raw), classics.MAX_BYTES)
        self.assertEqual(len(books['呐喊']['chapters']), 14)
        journey = books['西游记']['chapters']
        self.assertGreaterEqual(len(journey), 22)
        self.assertIn('流沙河', journey[21]['title'])
        self.assertIn('心性修持大道生', journey[0]['title'])
        for i, c in enumerate(journey, 1):
            self.assertEqual(c['id'], f'classic-xiyou-{i:03}')
            self.assertGreater(len(c['text']), 3000)
            if i < 100:
                self.assertIn('分解', c['text'][-50:])
        ids = set()
        for b in books.values():
            self.assertTrue(all(b.get(k) for k in ('title', 'author', 'genre', 'summary', 'url')))
            self.assertIn('维基文库', b['source'])
            self.assertIn('CC BY-SA 4.0', b['license'])
            self.assertTrue(b['url'].startswith(classics.BASE))
            self.assertGreaterEqual(len(b['chapters']), 10)
            for c in b['chapters']:
                self.assertNotIn(c['id'], ids)
                ids.add(c['id'])
                self.assertTrue(c['url'].startswith(classics.BASE))
                if b['title'] in ('聊斋志异', '笑林广记'):
                    self.assertTrue(urlsplit(c['url']).fragment)
                self.assertNotRegex(
                    c['title'] + c['text'],
                    r'\[编辑\]|<[^>]+>|\[\d+\]|\ufffd|一作“|版权期限|〔.评〕|mw-|https?://',
                )
                self.assertGreater(len(c['text']), 20)
        self.assertGreaterEqual(len(ids), 86)


if __name__ == '__main__':
    unittest.main()
