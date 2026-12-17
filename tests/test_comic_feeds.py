import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import URLError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import comic_feeds as comics
from sync_reading import validate


QQ = """
<li><span class="mod-cover-list-text">更新至40话</span>
<div class="ret-works-info">
<h3 class="ret-works-title clearfix"><a href="/Comic/comicInfo/id/531490" title="一人之下">一人…</a></h3>
<p class="ret-works-author" title="两位作者">作者…</p>
<p class="ret-works-tags"><span href="/Comic/all/theme/1">战斗</span><span>人气：10亿</span></p>
<p class="ret-works-decs">【宣传消息】不完整的介绍...</p></div></li>"""
KK = """
<a href="/web/topic/531" class="itemLink">
<div class="title cls"><span class="text"><span class="iconText">5</span>
<span>非人哉</span></span></div>
<div class="author" style="padding-bottom:45px;"> 一汪空气 </div>
<div class="describe">简略的梗概…</div></a>"""


class ComicFeedTests(unittest.TestCase):
    def test_qq_canonical_title_metadata(self):
        name, source = comics.SOURCES[0]
        rows = comics.parse(name, QQ + QQ)
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row['title'], '一人之下')
        self.assertEqual(row['author'], '两位作者')
        self.assertEqual(row['tag'], '战斗')
        self.assertEqual(row['latest'], '更新至40话')
        self.assertIn('张楚岚', row['summary'])
        self.assertEqual(row['status'], '连载中')
        self.assertTrue(validate(row, source))
        done = comics.parse(comics.SOURCES[1][0], QQ.replace('更新至40话', '全50话'))[0]
        self.assertEqual((done['status'], done['latest']), ('已完结', '全50话'))

    def test_ranking_not_a_date_or_episode(self):
        row = comics.parse(comics.SOURCES[2][0], KK)[0]
        self.assertEqual((row['title'], row['author'], row['kind']), ('非人哉', '一汪空气', '搞笑'))
        self.assertEqual((row['date'], row['latest'], row['status']), ('', '', '状态未标明'))
        self.assertEqual(row['url'], 'https://www.kuaikanmanhua.com/web/topic/531')
        self.assertEqual(comics.parse(comics.SOURCES[3][0], KK)[0]['status'], '已完结')

    def test_works_not_in_curated_notes(self):
        name = comics.SOURCES[2][0]
        unknown = KK.replace('非人哉', '不见校门')
        self.assertFalse(comics.parse(name, unknown))
        new = unknown.replace('简略的梗概…', '高中生醒来发现学校消失了。不要复制第二句话。')
        row = comics.parse(name, new)[0]
        self.assertEqual(row['kind'], '校园')
        self.assertEqual(row['summary'], '高中生醒来发现学校消失了。')
        self.assertFalse(comics.parse(name, new.replace('不见校门', '限时抽奖')))

    def test_no_untrusted_urls_or_scripts(self):
        for name, url in comics.SOURCES:
            entry = QQ if 'qq.com' in url else KK
            self.assertTrue(validate(comics.parse(name, entry)[0], url))
            self.assertEqual(comics.parse(name, '<script>' + entry + '</script><!--' + entry + '-->'), [])
            self.assertEqual(comics.parse(name, entry.replace('href="/', 'href="https://example.org/')), [])

    @patch('comic_feeds.urllib.request.urlopen')
    def test_fetch_one_index_no_chapters_or_artwork(self, urlopen):
        name, url = comics.SOURCES[0]
        response = urlopen.return_value.__enter__.return_value
        response.geturl.return_value = url
        response.read.return_value = QQ.encode()
        self.assertEqual(len(comics.fetch(name, url)), 1)
        urlopen.assert_called_once()
        self.assertEqual(urlopen.call_args.args[0].full_url, url)
        with self.assertRaises(ValueError):
            comics.fetch(name, 'https://example.org')
        response.read.return_value = b'<html>Login needed</html>'
        with self.assertRaises(ValueError):
            comics.fetch(name, url)
        urlopen.side_effect = URLError('offline')
        with self.assertRaises(URLError):
            comics.fetch(name, url)


if __name__ == '__main__':
    unittest.main()
