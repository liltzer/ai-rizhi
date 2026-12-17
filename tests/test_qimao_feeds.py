"""Offline checks for Qimao index metadata and reader-facing previews."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import qimao_feeds as qimao


def ranking(intro, latest='第100章 渡口', book_id='99999991'):
    return f"""
    <li class="rank-list-item">
      <a href="https://www.qimao.com/shuku/{book_id}/">纸船</a>
      <span class="s-book-info clearfix"><a>吴秋</a><em>历史</em>
        <em>架空历史</em><em>已完结</em><em>21万字</em></span>
      <span class="s-book-intro">{intro}</span>
      <span class="s-book-update"><a class="mr20">最近更新 {latest}</a> 2026-12-15</span>
    </li>"""


class QimaoTest(unittest.TestCase):
    def test_leading_ads_and_tag_dumps(self):
        line = '裁缝在旧大衣里摸到一张写着自己名字的船票。'
        intro = (
            '原书名《到底是谁？我听到了回声》<br/>'
            '同名多人有声剧在懒人听书播放量破2亿啦！<br>'
            '新书《上山》火热开坑中，欢迎大家捧场！<BR />'
            '【女强爽文+打脸虐渣+复仇+马甲】&nbsp;' + line
        )
        self.assertEqual(qimao.hook(intro), line)

    def test_skip_fragment_and_oversized_opening(self):
        line = '如果渡船今天不来，镇上的人还能去哪里？'
        intro = '“这是你一直在找的那艘船吗？我曾在渡口见过它。”' + '遥远的港口' * 12 + '。' + line
        self.assertEqual(qimao.hook(intro), line)
        for junk in (
            '尚未结束的故事第一句，连句号都没有',
            '【重生+甜文】女强爽文+打脸虐渣+复仇+马甲。',
            '有声书已经上线，大家记得点击收藏！',
            '他突然伸手掐住了她的细腰。',
            '只有一半的前言还要断在这儿……',
        ):
            with self.subTest(junk=junk):
                self.assertEqual(qimao.hook(junk), '')

    def test_rank_metadata_instead_of_blurb_ad_or_spoiler(self):
        (item,) = qimao.parse(ranking('新书《山水》已经上线，欢迎收藏。'))
        self.assertEqual(item['summary'], '吴秋的架空历史作品，全书21万字。')
        self.assertEqual(item['latest'], '第100章 渡口')
        self.assertEqual(item['date'], '2026-12-15')
        self.assertEqual(item['status'], '已完结')
        self.assertEqual(item['kind'], '历史')
        self.assertEqual(qimao.parse(ranking('', '新书发布求收藏！'))[0]['latest'], '')

    def test_editor_notes_follow_book_id_and_not_rank(self):
        line = '裁缝在旧大衣里摸到一张写着自己名字的船票。'
        first, second = qimao.parse(ranking(line) + ranking('', book_id='195958'))
        self.assertEqual(first['summary'], line)
        self.assertIn('转正名额', second['summary'])
        self.assertIn('叶秋', second['summary'])
        self.assertEqual(qimao.parse(ranking(line, book_id='bad-id')), [])

    def test_category_fields(self):
        page = """
        <li class="qm-cover-text-item item">
          <a href="https://www.qimao.com/shuku/12452187/">聚宝仙炉</a>
          <span class="s-desc">原书名《上山》</span>
          <a class="s-category">古典仙侠</a><em class="s-status">完结</em>
          <em class="s-words-num">36万字</em><a class="s-author">作者</a>
          <em class="s-update-time">2026-12-16</em>
        </li>"""
        (item,) = qimao.parse(page, '武侠仙侠')
        self.assertIn('半颗丹药', item['summary'])
        self.assertEqual(item['kind'], '武侠仙侠')
        self.assertEqual(item['tag'], '古典仙侠')
        self.assertEqual(item['status'], '已完结')
        self.assertEqual(item['length'], '36万字')
        self.assertEqual(item['author'], '作者')

    def test_notes_are_short(self):
        for book_id, summary in qimao._NOTES.items():
            with self.subTest(book_id=book_id):
                self.assertLessEqual(len(summary), 42)
                self.assertIn(summary[-1], '。？！')
                self.assertFalse(qimao.NOISE.search(summary))


if __name__ == '__main__':
    unittest.main()
