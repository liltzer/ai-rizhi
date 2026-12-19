"""Public title cards from Gcores. Keep author credits and link to the original."""

import re

from story_feeds import _SKIP, _date, _read, _text

SOURCES = [
    ('机核·故事烩', 'https://www.gcores.com/categories/35'),
    ('机核·轻科幻选集', 'https://www.gcores.com/collections/31'),
]
_NON_STORY = re.compile(r'访谈|测评|细谈|简评|名单|活动|赏析|评测|读后感|影评|书评|攻略|创作谈')
_NUMBER = r'[0-9一二三四五六七八九十百千零〇]+'
_PART = re.compile(
    rf'(?:第\s*|(?<!\S))({_NUMBER})\s*[章话回]|[（(]\s*({_NUMBER})\s*[）)]|\b(?:episode|chapter)\s+([0-9]+)',
    re.IGNORECASE,
)


def _continuation(title):
    # Keep chapter one as a starting point, not standalone links into the middle of a serial.
    return any(m[m.lastindex].lstrip('0') not in ('一', '1') for m in _PART.finditer(title))


def parse(page, anthology=False):
    seen = set()
    for card in page.split('class="original_imgArea_cover"')[1:]:
        item = re.match(r'\s*href="(/articles/[0-9]+)"', card)
        if not item or item[1] in seen:
            continue
        credit = re.search(
            r'<div class="avatar_text">\s*<h3>([^<]+)</h3>\s*<div class="original_createdDate avatar_sub">([^<]+)<',
            card,
        )
        name = re.search(
            r'<a href="' + item[1] + r'"[^>]*>\s*<h3 [^>]*class="am_card_title"[^>]*>([^<]+)</h3>', card
        )
        lead = re.search(r'<p class="original_imgArea_desc">([^<]+)</p>', card)
        if not credit or not name or not lead or 'href="/categories/35"' not in card:
            continue
        title, author, desc, when = map(_text, (name[1], credit[1], lead[1], credit[2]))
        if (
            not title
            or not author
            or _SKIP.search(title + ' ' + desc)
            or _NON_STORY.search(title)
            or _continuation(title)
        ):
            continue
        # Recent cards show only a relative time. Keep those undated instead of guessing a date.
        date = _date(when)
        if not date and not re.fullmatch(r'刚刚|[0-9]{1,2}\s*(?:秒|分钟|小时|天)前', when):
            continue
        # Keep the publisher's own short subtitle. Never generate substitute prose.
        line = re.split(r'(?<=[。？！!?])', desc, 1)[0].strip()
        if not 5 <= len(line) <= 38 or line == title or line.count('“') != line.count('”'):
            continue
        seen.add(item[1])
        yield {
            'title': title,
            'author': author,
            'url': 'https://www.gcores.com' + item[1],
            'kind': '科幻小说' if anthology or '科幻' in title else '故事烩',
            'date': date,
            'summary': '「' + line + '」',
        }


def fetch(name, url):
    if (name, url) not in SOURCES:
        raise ValueError('未知选集')
    return list(parse(_read(url), url == SOURCES[1][1]))
