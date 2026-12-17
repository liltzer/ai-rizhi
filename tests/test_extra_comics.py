import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

import extra_comics as comics
import sync_reading


class ExtraComicsTests(unittest.TestCase):
    def rows(self, provider, body):
        source = next(s for s in comics.SOURCES if provider in s[0])
        with patch.object(comics, '_read', return_value=body):
            rows = comics.fetch(*source)
        for row in rows:
            self.assertIsNotNone(sync_reading.validate(row, source[1]))
        return rows

    def test_weekly_cards(self):
        card = """<a href="//www.dongmanmanhua.cn/LOVE/test/list?title_no=234">
        <span class="genre g_love">校园</span><p class="subj">放学以后</p>
        <p class="author">甲 &amp; 乙</p><span>HIATUS</span>
        <p class="summary summary_cut">学霸的抽屉里藏着一份秘密。<br/>答案明天揭晓！</p></a>"""
        rows = self.rows('咚漫', card * 2 + card.replace('.cn/', '.cn.invalid/'))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['author'], '甲 & 乙')
        self.assertEqual(rows[0]['status'], '状态未标明')
        self.assertEqual(rows[0]['tag'], '休刊中')
        self.assertEqual(rows[0]['date'], '')
        self.assertEqual(rows[0]['summary'], '学霸的抽屉里藏着一份秘密。')

    def test_category(self):
        card = """<div class="classification"><ul>
        <li class="title ellipsis"><a href="/comic-99.html">古城棋局</a></li>
        <li class="subtitle ellipsis"><a href="/author-22.html">千年</a></li>
        <li class="text ellipsis">城头落下了一枚黑色的棋子。【全本完结】</li></ul></div>"""
        rows = self.rows('悬疑', card + card.replace('/comic-99.html', '//other.example/comic-55.html'))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['kind'], '悬疑')
        self.assertEqual(rows[0]['status'], '已完结')
        self.assertEqual(self.rows('悬疑', card.replace('千年', '扫码进群')), [])

    def test_directory_metadata(self):
        directory = '<h3 class="acgn-title"><a href="/123/">小兔失踪了</a></h3>'
        header = """<head><meta property="og:url" content="https://www.kanman.com/123/">
            <meta property="og:title" content="小兔失踪了">
            <meta property="og:novel:author" content="小马">
            <meta property="og:description" content="小兔消失在一片金色的沙滩上。">
            <meta property="og:novel:status" content="连载">
            <meta property="og:novel:category" content="奇幻,冒险">
            <meta property="og:novel:update_time" content="2021-07-05">
            <meta property="og:novel:latest_chapter_name" content="第七话"></head>"""
        source = next(s for s in comics.SOURCES if '看漫画' in s[0])
        with patch.object(comics, '_read', side_effect=[directory * 2, header]) as read:
            (row,) = comics.fetch(*source)
            self.assertEqual(read.call_count, 2)
        self.assertEqual(row['latest'], '第七话')
        self.assertEqual(row['date'], '2021-07-05')
        self.assertEqual(row['kind'], '奇幻')
        self.assertEqual(row['status'], '连载中')
        self.assertIsNotNone(sync_reading.validate(row, source[1]))
        with patch.object(comics, '_read', side_effect=[directory, header.replace('/123/', '/321/')]):
            self.assertEqual(comics.fetch(*source), [])

    def test_reject_unlisted_source(self):
        with self.assertRaises(ValueError):
            comics.fetch('咚漫', 'https://unknown.example/')


if __name__ == '__main__':
    unittest.main()
