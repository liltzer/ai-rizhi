import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import story_feeds as feeds


class StoryFeedsTest(unittest.TestCase):
    @staticmethod
    def fixture(src, docs):
        def read(url, *args):
            value = docs[url]
            if isinstance(value, Exception):
                raise value
            return value

        with patch.object(feeds, '_read', side_effect=read):
            return feeds.fetch(*src)

    def test_episode_link_and_credits_come_from_different_primary_fields(self):
        src = feeds.SOURCES[0]
        titles = ['E101.雨夜的最后一班车', '征稿报名', '缺少单集页', '台上三分钟']
        index = ''.join(f'<a href="/e/WPTK_{i}">{t}</a>' for i, t in enumerate(titles) if i != 2)
        index += '<a href="https://other.test/e/WPTK_2">缺少单集页</a>'
        desc = (
            '<p>来宾回忆旅行趣事。</p><p>03:11 夜里是谁把车开上了山</p>'
            '<p><b>讲述者｜</b>林师傅</p><p>商务合作：电话 12345678901</p>'
        )
        xml = '<rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel>'
        for i, title in enumerate(titles):
            xml += (
                f'<item><title><![CDATA[{title}]]></title>'
                f'<itunes:explicit>{"true" if i == 3 else "false"}</itunes:explicit>'
                f'<description><![CDATA[{desc}]]></description>'
                '<pubDate>Thu, 10 Dec 2026 00:05:00 +0800</pubDate></item>'
            )
        rows = self.fixture(src, {src[1]: index, feeds._RSS: xml + '<item><title>截断'})
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row['url'], 'https://wav.pub/e/WPTK_0')
        self.assertEqual(row['title'], '雨夜的最后一班车')
        self.assertEqual(row['date'], '2026-12-10')
        self.assertEqual(row['author'], '林师傅')
        self.assertIn('03:11', row['summary'])
        self.assertNotIn('电话', row['summary'])

    def test_one_matches_volume_not_order_and_rejects_foreign_links(self):
        src = feeds.SOURCES[1]
        index = (
            '<p class="titulo">VOL.222</p><p class="dom">3</p><p class="may">May 2026</p>'
            '<p class="titulo">VOL.221</p><p class="dom">2</p><p class="may">May 2026</p>'
            '<span>VOL.221</span><a href="http://wufazhuce.com/article/10">雨停了<small>- 张作</small></a>'
            '<span>VOL.222</span><a href="//fake.test/article/11">错误<small>- 李作</small></a>'
            '<span>VOL.222</span><a href="/article/12">精选<small>- ONE编辑部</small></a>'
            '<span>VOL.222</span><a href="/question/1">提问<small>- 李作</small></a>'
        )
        link = 'https://wufazhuce.com/article/10'
        page = '<title>雨停了 - ONE</title><meta name="description" content="今早，一辆大巴开进了村。长文内容。">'
        rows = self.fixture(src, {src[1]: index, link: page})
        self.assertEqual(
            rows,
            [
                dict(
                    title='雨停了',
                    url=link,
                    date='2026-05-02',
                    kind='每日一文',
                    author='张作',
                    summary='「今早，一辆大巴开进了村。」',
                )
            ],
        )

    def test_essay_credits_use_byline_not_numeric_cms_user_id(self):
        src = feeds.SOURCES[2]

        def row(title, path, date='2026-12-16'):
            return (
                f"<span><a href='/n1/2026/1210/{path}.html' target=_blank>{title}</a> </span><em>{date}</em>"
            )

        index = (
            row('山间来客', 'c404018-2') * 2
            + row('杂志目录', 'c404018-3')
            + row('日期异常', 'c404018-4', '2026-02-31')
            + row('非散文', 'c404017-5')
            + row('周末特辑', 'c404018-6')
        )
        prefix = 'https://www.chinawriter.com.cn/n1/2026/1210/c404018-'
        page = (
            '<title>山间来客--中国作家网</title><meta name="author" content="100000">'
            '<meta name="description" content="一清晨，一只鹿在窗外。">'
            '来源：晚报&#12288;|&#12288;李安平　<em>2026年12月16日08:36</em><p><strong>一</strong></p>'
        )
        ad = '<title>周末特辑</title><meta name="description" content="扫码领取优惠。">'
        rows = self.fixture(src, {src[1]: index, prefix + '2.html': page, prefix + '6.html': ad})
        self.assertEqual(
            rows,
            [
                dict(
                    title='山间来客',
                    url=prefix + '2.html',
                    date='2026-12-16',
                    author='李安平',
                    kind='散文随笔',
                    summary='「清晨，一只鹿在窗外。」',
                )
            ],
        )

    def test_unknown_feed_network_error_and_empty_index_are_not_success(self):
        src = feeds.SOURCES[1]
        with self.assertRaises(ValueError):
            feeds.fetch(src[0], 'https://example.org/')
        with self.assertRaises(OSError):
            self.fixture(src, {src[1]: TimeoutError()})
        with self.assertRaises(ValueError):
            self.fixture(src, {src[1]: '<title>登录</title>'})
        src = feeds.SOURCES[2]
        with self.assertRaises(OSError):
            self.fixture(
                src,
                {
                    src[1]: "<span><a href='/n1/2026/1210/c404018-1.html'>旧物</a></span><em>2026-12-16</em>",
                    'https://www.chinawriter.com.cn/n1/2026/1210/c404018-1.html': TimeoutError(),
                },
            )


if __name__ == '__main__':
    unittest.main()
