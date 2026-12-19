"""Offline tests for the Gcores indexes. Only title cards, never article bodies."""

import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import magazine_feeds as feeds


def card(path='/articles/42', title='海岸 &amp; 风', lead='海水从哪里来？这是第二句。'):
    return f"""
    <a class="original_imgArea_cover" href="{path}"></a>
    <a href="{path}" target="_blank"><h3 class="am_card_title">{title}</h3></a>
    <p class="original_imgArea_desc">{lead}</p>
    <a href="/categories/35">故事烩</a>
    <div class="avatar_text"><h3>作者甲</h3>
        <div class="original_createdDate avatar_sub">2025-01-02</div></div>
    """


class MagazineFeedsTests(unittest.TestCase):
    def test_cards_keep_original_credits_link_and_only_the_first_short_line(self):
        for (name, url), kind in zip(feeds.SOURCES, ('故事烩', '科幻小说')):
            with self.subTest(name=name), patch.object(feeds, '_read', return_value=card() * 2) as read:
                rows = feeds.fetch(name, url)
                read.assert_called_once_with(url)
                self.assertEqual(
                    rows,
                    [
                        {
                            'title': '海岸 & 风',
                            'author': '作者甲',
                            'url': 'https://www.gcores.com/articles/42',
                            'kind': kind,
                            'date': '2025-01-02',
                            'summary': '「海水从哪里来？」',
                        }
                    ],
                )

    def test_only_registered_name_and_url_pairs_can_be_fetched(self):
        name, url = feeds.SOURCES[0]
        with patch.object(feeds, '_read') as read:
            for other in ('https://other.test/categories/35', feeds.SOURCES[1][1], url + '?page=2'):
                with self.subTest(url=other), self.assertRaises(ValueError):
                    feeds.fetch(name, other)
            read.assert_not_called()
            read.side_effect = TimeoutError
            with self.assertRaises(TimeoutError):
                feeds.fetch(name, url)

    def test_article_paths_must_be_local_and_match_the_title(self):
        for path in (
            'https://other.test/articles/4',
            '//other.test/articles/4',
            '/articles/42/extra',
            '/articles/42?next=a',
            '/videos/42',
        ):
            with self.subTest(path=path):
                self.assertEqual(list(feeds.parse(card(path))), [])
        for broken in (
            card().replace('/articles/42', '/articles/99', 1),
            card().replace('/categories/35', '/categories/350'),
            card(title='&nbsp;'),
            card().replace('作者甲', ' '),
            card().replace('avatar_text', 'hidden'),
        ):
            with self.subTest(html=broken):
                self.assertEqual(
                    list(feeds.parse(broken + card('/articles/43'))),
                    list(feeds.parse(card('/articles/43'))),
                )

    def test_relative_dates_are_not_guessed_and_malformed_dates_fail(self):
        for when in ('刚刚', '3 小时前', '2 天前'):
            with self.subTest(when=when):
                (row,) = feeds.parse(card().replace('2025-01-02', when))
                self.assertEqual(row['date'], '')
        for when in ('2026-02-31', '未知', '   '):
            with self.subTest(when=when):
                self.assertEqual(list(feeds.parse(card().replace('2025-01-02', when))), [])

    def test_first_chapters_and_story_counts_are_not_continuations(self):
        for title in ('某小说 第一章', '某小说 第01话', '某小说 Episode 1', '某选集（三篇）'):
            with self.subTest(title=title):
                (row,) = feeds.parse(card(title=title))
                self.assertEqual(row['title'], title)

    def test_not_a_story_or_a_continuation(self):
        for title in (
            '小说征稿',
            '新书测评',
            '作者访谈',
            '年度活动',
            '电影赏析',
            '山海 第三回',
            '海岸 第02章',
            '海岸 第 12 章',
            '海岸 第十一章',
            '海岸（六）',
            '海岸 Episode 11',
        ):
            with self.subTest(title=title):
                self.assertEqual(list(feeds.parse(card(title=title))), [])

    def test_subtitles_must_not_be_ads_repeated_titles_or_partial_quotes(self):
        for lead in (
            '',
            '太短。',
            '海岸 &amp; 风',
            '字' * 39,
            '“这段话还没完。还有下半句。”',
            '海水从哪里来？扫码领取。',
            '访问 https://example.test/',
            '<script>广告</script>',
        ):
            with self.subTest(lead=lead):
                self.assertEqual(list(feeds.parse(card(lead=lead))), [])


if __name__ == '__main__':
    unittest.main()
