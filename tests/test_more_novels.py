"""Small synthetic fixtures. No network access, scripts or reader rules."""

import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import more_novels as novels
from sync_reading import combine, validate

INTRO = '裁缝在旧大衣里摸到一张写着自己名字的船票。'
K17, HONG, XIAO, SHU = (url for _, url in novels.SOURCES)
K17_ROW = f"""<tr>
<td class="td2">[<a>架空历史</a>]</td><td class="td3"><span>
<a class="jt" href="//www.17k.com/book/101.html">登船</a></span></td>
<p>简介：<a href="//www.17k.com/list/101.html">{INTRO}</a></p>
<td class="td4"><a href="/chapter/101/2.html">第二章</a></td>
<td class="td5">12345</td><td class="td6"><a>吴秋</a></td>
<td class="td7">2024-02-10 20:18</td><td class="td8"><em>连载</em></td></tr>"""
HONG_ROW = f"""<li><h3><a href="/book/202">补衣铺</a></h3>
<h4><a class="default">小夏</a></h4><span class="org">悬疑侦探</span>
<span class="pink">已完结</span><span class="blue">33.5万</span>
<p class="intro">【完结】{INTRO}</p></li>"""
XIAO_ROW = f"""<title>本周完结榜</title><a class="book" href="/book/303">
<div class="text-t34 truncate">灯塔</div>
<div class="row1">秦冬 · 13万字 · 古代言情/架空 · 5万人气</div>
<p class="row2 mt-auto">{INTRO}</p></a>"""


def shu_row():
    book = dict(
        bookId=404,
        bookName='旧港',
        authorName='顾春',
        firstClassName='悬疑',
        className='推理',
        state='1',
        wordCount=51000,
        intro='',
        desc=INTRO,
    )
    data = dict(
        modules=[
            dict(
                data=dict(
                    title='金榜好书',
                    books=[
                        book,
                        book,
                        dict(book, bookId=406),
                        dict(book, bookId=405, state='2', bookName='冬夜'),
                    ],
                )
            )
        ]
    )
    return (
        '<a href="/book/404.html"></a><a href="/book/405.html"></a>'
        '<script> window.__INITIAL_STATE__= ' + json.dumps(data) + ';</script>'
    )


class MoreNovels(unittest.TestCase):
    def test_17k_metadata_and_book_link_only(self):
        (item,) = novels.parse(K17, K17_ROW)
        self.assertEqual(item['url'], 'https://www.17k.com/book/101.html')
        self.assertEqual(item['kind'], '历史')
        self.assertEqual(item['tag'], '架空历史')
        self.assertEqual(item['date'], '2024-02-10')
        self.assertEqual(item['latest'], '第二章')
        self.assertEqual(item['status'], '连载中')
        self.assertEqual(novels.parse(K17, K17_ROW.replace('www.17k.com', 'example.org')), [])

    def test_hongxiu_and_ads(self):
        (item,) = novels.parse(HONG, HONG_ROW)
        self.assertEqual((item['length'], item['status'], item['kind']), ('33.5万字', '已完结', '悬疑'))
        self.assertEqual(item['date'], '')
        for noise in (
            '本书广播剧已经上线，大家都来听吧！',
            '新文《月光》已经开更，欢迎来看！',
            '出版名《路上》，网上均有售哦。',
        ):
            self.assertEqual(novels.parse(HONG, HONG_ROW.replace(INTRO, noise)), [])

    def test_xiaoxiang_lazy_cover_and_finish_label(self):
        (item,) = novels.parse(XIAO, XIAO_ROW)
        self.assertEqual(item['title'], '灯塔')
        self.assertEqual(item['author'], '秦冬')
        self.assertEqual(item['tag'], '架空')
        self.assertEqual(item['status'], '已完结')
        self.assertEqual(novels.parse(XIAO, XIAO_ROW.replace('完结榜', '热销榜') + '<nav>完结榜</nav>'), [])

    def test_shuqi_duplicates_hidden_and_status(self):
        items = novels.parse(SHU, shu_row())
        self.assertEqual([x['title'] for x in items], ['旧港', '冬夜'])
        self.assertEqual([x['status'] for x in items], ['连载中', '已完结'])
        with self.assertRaises(json.JSONDecodeError):
            novels.parse(SHU, 'window.__INITIAL_STATE__= makeData()')

    def test_public_sources_only_and_ranked_combine(self):
        with patch.object(novels, 'urlopen') as request:
            with self.assertRaises(ValueError):
                novels.fetch('外部', 'https://example.org')
            request.assert_not_called()
        pages = {K17: K17_ROW, HONG: HONG_ROW, XIAO: XIAO_ROW, SHU: shu_row()}

        def get_page(name, url):
            return novels.parse(url, pages[url])

        result = combine({}, [(n, u, get_page) for n, u in novels.SOURCES], ranked=True)
        self.assertEqual([len(source['items']) for source in result['sources']], [1, 1, 1, 2])
        for source in result['sources']:
            self.assertTrue(source['ok'])
            for item in source['items']:
                self.assertTrue(validate(item, source['url']))
                self.assertEqual(item['summary'], INTRO)


if __name__ == '__main__':
    unittest.main()
