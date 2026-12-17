import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import URLError
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import fiction_feeds as feeds


SF = """
<article><a href="/novels/moon-1"><img alt="月影"></a>
<a href="/novels/moon-1"><h3>月影</h3></a>
<p>孤岛突然出现了第二个月亮。无人知道它从何而来。</p>
<a href="/authors/ming"><span>明</span><span>明月</span></a>
<span><svg></svg>2025/1/3</span></article>"""

SERIAL = """
<li data-serial-work="m"><h3><a href="/@book/rain">《雨》</a></h3>
<a data-serial-author="" href="/@book"><span>小河</span></a>
<p data-serial-meta="">小說<!-- --> · <time dateTime="2025-01-01T18:00:00Z">2025年1月2日更新</time></p>
<p data-serial-blurb="hook">如果这场雨永远不停，怎么办？</p></li>"""

JJ = """
<tr><td>1</td><td><a href="oneauthor.php?authorid=3">杉树</a></td>
<td><a href="onebook.php?novelid=8" rel="小城的邮局消失了。<br>第二句不展示。">邮局</a></td>
<td>原创-无CP-近代现代-悬疑</td></td><td><font color=red>完结</font></td>
<td>&nbsp;11200&nbsp;</td><td>30000</td><td>2025-01-02 09:00:00</td></tr>"""

JIANGSHAN = """
<li class="bottom_line"><span><a href="/article-101.html" title="【新作】第七日（微小说）">第七...</a></span>
<span><a href="/space/myspace-9.html"><span>海风</span></a></span>
<span class="wordcount">1581</span><span class="aticletime">2025-01-02 15:00:00</span></li>"""


class FictionTests(unittest.TestCase):
    def test_scifi_byline_and_excerpt(self):
        rows = feeds.parse('零重力科幻', SF + SF + '<!--' + SF + '-->')
        self.assertEqual(
            rows,
            [
                dict(
                    title='月影',
                    url='https://0gsf.com/novels/moon-1',
                    author='明月',
                    date='2025-01-03',
                    kind='科幻小说',
                    summary='孤岛突然出现了第二个月亮。',
                )
            ],
        )
        hidden = SF.replace('<span>明</span>', '<span>编辑: </span>')
        self.assertEqual(feeds.parse('零重力科幻', hidden)[0]['author'], '')
        self.assertFalse(feeds.parse('零重力科幻', '<script>' + SF + '</script>'))

    def test_serial_uses_local_update_day_not_previous_utc_day(self):
        rows = feeds.parse('另一页连载', SERIAL.replace('1月2日', '1月1日') + SERIAL)
        self.assertEqual(len(rows), 1)
        self.assertEqual((rows[0]['title'], rows[0]['author'], rows[0]['date']), ('雨', '小河', '2025-01-02'))
        for change in ('散文', '小說 · 限制級'):
            self.assertFalse(feeds.parse('另一页连载', SERIAL.replace('小說', change)))
        self.assertFalse(feeds.parse('另一页连载', SERIAL.replace('如果这场雨', '請求收藏')))
        self.assertFalse(feeds.parse('另一页连载', SERIAL.replace('2025年1月2日', '2025年2月31日')))

    def test_jinjiang_only_short_original_finished_works(self):
        rows = feeds.parse('晋江文学城', JJ)
        self.assertEqual(rows[0]['summary'], '小城的邮局消失了。')
        self.assertEqual(rows[0]['url'], 'https://www.jjwxc.net/onebook.php?novelid=8')
        fallback = feeds.parse('晋江文学城', JJ.replace('小城的邮局消失了。', '快来给我的新文求收藏。'))
        self.assertIn('现代悬疑小说', fallback[0]['summary'])
        self.assertIn('11,200', fallback[0]['summary'])
        for before, after in [('原创', '衍生'), ('完结', '连载'), ('11200', '212000')]:
            self.assertFalse(feeds.parse('晋江文学城', JJ.replace(before, after)))

    def test_jiangshan_uses_full_title_and_limits_one_author(self):
        items = ''.join(JIANGSHAN.replace('101', str(i)).replace('第七日', f'第{i}日') for i in range(1, 6))
        rows = feeds.parse('江山·微型小说', items)
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]['title'], '第1日')
        self.assertIn('1,581 字', rows[0]['summary'])
        self.assertNotIn('...', rows[0]['title'])
        self.assertFalse(feeds.parse('江山·微型小说', JIANGSHAN.replace('2025-', '2099-')))

    def test_only_known_source_and_story_urls(self):
        for name, url in feeds.SOURCES:
            markup, path = {
                '零重力科幻': (SF, '/novels/'),
                '另一页连载': (SERIAL, '/@book/'),
                '晋江文学城': (JJ, 'onebook.php'),
            }.get(name, (JIANGSHAN, '/article-'))
            row = feeds.parse(name, markup)[0]
            self.assertEqual(urlsplit(row['url']).netloc, urlsplit(url).netloc)
            self.assertEqual(urlsplit(row['url']).scheme, 'https')
            self.assertFalse(feeds.parse(name, markup.replace(path, 'https://example.org' + path)))
        with self.assertRaises(ValueError):
            feeds.fetch('零重力科幻', 'https://example.org/')

    @patch('fiction_feeds.urllib.request.urlopen')
    def test_encoding_and_network_failures(self, urlopen):
        url = dict(feeds.SOURCES)['晋江文学城']
        response = urlopen.return_value.__enter__.return_value
        response.geturl.return_value = url
        response.read.return_value = JJ.encode('gb18030')
        self.assertEqual(feeds.fetch('晋江文学城', url)[0]['title'], '邮局')
        response.read.return_value = b'challenge'
        with self.assertRaises(ValueError):
            feeds.fetch('晋江文学城', url)
        response.geturl.return_value = 'https://example.org/index'
        with self.assertRaises(ValueError):
            feeds.fetch('晋江文学城', url)
        urlopen.side_effect = URLError('offline')
        with self.assertRaises(URLError):
            feeds.fetch('晋江文学城', url)


if __name__ == '__main__':
    unittest.main()
