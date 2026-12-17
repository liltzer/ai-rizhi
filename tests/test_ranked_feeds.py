import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import ranked_feeds as ranks

ZH, JJ, QQ = ranks.SOURCES


def zongheng(book, title, status='连载中', chapter='第五章 山雨欲来'):
    return f"""
    <div class="bookbox fl"><div class="bookname">
      <a href="https://book.zongheng.com/book/{book}.html">{title}</a></div>
      <div class="bookilnk">
        <a href="https://home.zongheng.com/show/userInfo/1.html">纸帆</a>|
        <a href="https://www.zongheng.com/category/1.html">玄幻奇幻</a>|
        <span>{status}</span>|<span>月点击 812357</span></div>
      <div class="bookintro">【求票】昨夜一封没有落款的信，敲开了小镇的大门。最后大家终于找到失物。</div>
      <div class="bookupdate"><a href="/chapter/{book}/227.html">最新章节：{chapter}</a></div>
    </div>"""


def jinjiang():
    cells = [
        '1',
        '<a href="oneauthor.php?authorid=9">文山</a>',
        '<a title="回声" href="onebook.php?novelid=22" rel="新书预收啦！<br>他醒来时，手中还握着一张车票。<br>全文完。">回声</a>',
        '原创-言情-近代现代-悬疑',
        '<font color=red>完结</font>',
        '71025&nbsp;',
        '1222412',
        '9.9',
    ]
    return '<tr>' + ''.join(f'<td>{v}</td>' for v in cells) + '</tr>'


def qq():
    return """
    <div class="book-large rank-book">
    <a href="//book.qq.com/book-detail/8899"><h4>白帽子</h4>
    <p class="intro">联赛的最后一天，主力选手却不见了。报名加群。</p>
    <p class="other"><object>
      <a href="//book.qq.com/book-writer/5777">老郭</a>
      <a href="//book.qq.com/book-cate/112-21">·电竞</a></object>
      <span>·连载</span><span>·15.6万字</span></p> <!----></div></a>
    <script>window.__NUXT__={items:[
      {bid:101,title:"另一本",publishtime:"2023-03-15",lastChapterName:"旧书章节"},
      {bid:8899,title:"白帽子",publishtime:"2024-05-10 11:45:38",lastChapterName:"第38章 上场"}
    ]}</script>"""


class RankedFeedsTest(unittest.TestCase):
    def test_monthly_order_status_and_no_dates_from_hit_counts(self):
        self.assertIn('/u6/p1/', ZH[1])
        first = zongheng('17', '纸船')
        second = zongheng('81', '湖', '已完结', '第三十章 关注公众号')
        third = zongheng('44', '山路', '暂未展示').replace('/chapter/44/', '/chapter/999/')
        rows = ranks.parse(ZH[0], first + second + third + first)
        self.assertEqual([a['title'] for a in rows], ['纸船', '湖', '山路'])
        self.assertEqual([a['status'] for a in rows], ['连载中', '已完结', '状态未标明'])
        self.assertEqual(rows[0]['url'], 'https://book.zongheng.com/book/17.html')
        self.assertEqual(rows[0]['kind'], '玄幻')
        self.assertEqual(rows[0]['author'], '纸帆')
        self.assertEqual(rows[0]['summary'], '「昨夜一封没有落款的信，敲开了小镇的大门。」')
        self.assertEqual(rows[0]['date'], '')
        self.assertEqual(rows[0]['latest'], '第五章 山雨欲来')
        self.assertEqual(rows[1]['latest'], '第三十章')
        self.assertNotIn('latest', rows[2])

    def test_jinjiang_gb18030_and_encoded_linebreaks(self):
        stream = io.BytesIO(jinjiang().encode('gb18030'))
        stream.geturl = lambda: JJ[1]
        with patch.object(ranks.urllib.request, 'urlopen', return_value=stream):
            rows = ranks.fetch(*JJ)
        self.assertEqual(len(rows), 1)
        book = rows[0]
        self.assertEqual(book['url'], 'https://www.jjwxc.net/onebook.php?novelid=22')
        self.assertEqual(book['author'], '文山')
        self.assertEqual(book['length'], '71,025 字')
        self.assertEqual(book['summary'], '「他醒来时，手中还握着一张车票。」')
        self.assertEqual(book['kind'], '悬疑')
        self.assertEqual(book['status'], '已完结')
        self.assertEqual(book['date'], '')
        self.assertEqual(ranks.parse(JJ[0], jinjiang().replace('>完结<', '>连载<')), [])

    def test_qq_joins_chapters_by_book_id_and_title(self):
        (row,) = ranks.parse(QQ[0], qq())
        self.assertEqual(row['kind'], '游戏电竞')
        self.assertEqual(row['length'], '15.6万字')
        self.assertEqual(row['date'], '2024-05-10')
        self.assertEqual(row['latest'], '第38章 上场')
        self.assertEqual(row['url'], 'https://book.qq.com/book-detail/8899')
        self.assertNotIn('加群', row['summary'])
        (changed,) = ranks.parse(QQ[0], qq().replace('title:"白帽子"', 'title:"其他书"'))
        self.assertEqual(changed['date'], '')
        self.assertNotIn('latest', changed)
        (invalid,) = ranks.parse(QQ[0], qq().replace('2024-05-10', '2024-02-31'))
        self.assertEqual(invalid['date'], '')

    def test_invalid_pages_and_foreign_links(self):
        self.assertFalse(ranks.parse(ZH[0], zongheng('5', '测试').replace('book.zongheng.com', 'fake.org')))
        self.assertFalse(
            ranks.parse(QQ[0], qq().replace('//book.qq.com/book-detail/', '//fake.org/book-detail/'))
        )
        with self.assertRaises(ValueError):
            ranks.fetch(JJ[0], 'https://fake.org/')
        switched = ('<body order="0">' + zongheng('75', '普通新书')).encode()
        for url, raw in [(ZH[1], b'<html>Login</html>'), ('https://other.test/', b''), (ZH[1], switched)]:
            stream = io.BytesIO(raw)
            stream.geturl = lambda: url
            with patch.object(ranks.urllib.request, 'urlopen', return_value=stream):
                with self.assertRaises(ValueError):
                    ranks.fetch(*ZH)


if __name__ == '__main__':
    unittest.main()
