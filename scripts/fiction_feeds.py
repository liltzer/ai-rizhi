"""Public fiction indexes. One listing request per source, never chapter text."""

from __future__ import annotations

import datetime as dt
import html
import re
import urllib.request
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit


JIANGSHAN = {'微型小说': 18, '情感小说': 3, '传奇小说': 4}
SOURCES = [
    ('零重力科幻', 'https://0gsf.com/novels?sort=latest'),
    ('另一页连载', 'https://elsesora.com/serials?type=novel'),
    ('晋江文学城', 'https://www.jjwxc.net/channeltopten.php?channelid=117'),
    *[
        (f'江山·{kind}', f'https://www.vsread.com/article/short-{code}.html')
        for kind, code in JIANGSHAN.items()
    ],
]

_SPAM = re.compile(
    r'https?://|www\.|加[群微]|求收藏|求預收|求预收|扫码|掃碼|抽獎|抽奖|征稿启事|徵稿啟事|广告位|QQ群|正版首发|粉丝群',
    re.I,
)
_DATE = re.compile(r'(?<!\d)(20\d\d)[年/-](\d{1,2})[月/-](\d{1,2})(?!\d)')
_MAX_BYTES = 1_500_000


def _text(markup):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', '', markup)).split())


def _field(pattern, block):
    match = re.search(pattern, block, re.I | re.S)
    return _text(match[1]) if match else ''


def _date(s):
    found = _DATE.search(s)
    if not found:
        return ''
    year, month, day = map(int, found.groups())
    return dt.date(year, month, day).isoformat()


def _hook(s):
    """Use at most one short, complete sentence from the public blurb."""
    s = s.strip()
    line = re.split(r'(?<=[。！？!?])(?=[^」”』])|\n', s, 1)[0]
    if not 8 <= len(line) <= 44 or _SPAM.search(line):
        return ''
    if any(line.count(left) != line.count(right) for left, right in ('「」', '“”', '『』', '（）', '《》')):
        return ''
    if line[-1] in '。！？!?」”』':
        return line
    if line[-1] in '…，、,.：:；;─—':
        return ''
    return line + '。'


class _Links(HTMLParser):
    # Jinjiang embeds <br> inside quoted attributes, so a tag regex misreads titles.
    def __init__(self, block):
        super().__init__()
        self.links = []
        self.current = None
        self.feed(block)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self.current = dict(attrs)
            self.parts = []

    def handle_data(self, data):
        if self.current is not None:
            self.parts.append(data.strip())

    def handle_endtag(self, tag):
        if tag == 'a' and self.current is not None:
            self.links.append((self.current.get('href') or '', ''.join(self.parts), self.current))
            self.current = None

    def find(self, pattern):
        return next((item for item in self.links if re.fullmatch(pattern, item[0])), ('', '', {}))


def _scifi(page):
    for block in re.findall(r'<article\b[^>]*>(.*?)</article>', page, re.S | re.I):
        if not re.search(r'<h3\b', block):
            continue
        links = _Links(block)
        path, title = next(
            (
                (href, text)
                for href, text, _ in links.links
                if text and re.fullmatch(r'/novels/[a-zA-Z0-9_-]+', href)
            ),
            ('', ''),
        )
        # Some contests withhold bylines and credit an editor instead.
        author = ''
        credit = re.search(r'<a\b[^>]*href="/authors/[^"]+"[^>]*>(.*?)</a>', block, re.S)
        if credit and not re.search(r'编辑[:：]|编辑部', _text(credit[1])):
            # The first span can be just a one-character avatar.
            labels = re.findall(r'<span\b[^>]*>([^<>]+)</span>', credit[1])
            author = _text(labels[-1]) if labels else _text(credit[1])
        blurb = _hook(_field(r'<p\b[^>]*>(.*?)</p>', block))
        length = _field(r'<span\b[^>]*>(短篇|中篇|长篇)</span>', block)
        contest = links.find(r'/campaigns/works\?edition=\d+')[2].get('title')
        summary = blurb or (
            f'这篇作品参加了{contest}。' if contest else f'零重力科幻新收录的{length}科幻小说。'
        )
        yield title, path, author, summary, _field(r'>(20\d\d/\d{1,2}/\d{1,2})</span>', block), '科幻小说'


def _serials(page):
    for block in re.findall(r'<li\b[^>]*\bdata-serial-work=[^>]*>(.*?)</li>', page, re.S | re.I):
        # The same work may appear on the undated bestseller shelf above the feed.
        meta = _field(r'<p\b[^>]*\bdata-serial-meta[^>]*>(.*?)</p>', block)
        if not meta.startswith('小說') or '限制級' in meta:
            continue
        links = _Links(block)
        path, title, _ = links.find(r'/@[\w-]+/[\w-]+')
        author = links.find(r'/@[\w-]+')[1]
        blurb = _hook(_field(r'<p\b[^>]*\bdata-serial-blurb=[^>]*>(.*?)</p>', block))
        if not blurb:
            continue
        # The displayed day is local to the publisher. The datetime attribute is UTC.
        yield title.strip('《》'), path, author, blurb, meta, '连载小说'


def _jinjiang(page):
    for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>', page, re.S | re.I):
        cells = re.findall(r'<td\b[^>]*>(.*?)</td>', row, re.S | re.I)
        if len(cells) != 8:
            continue
        author = _Links(cells[1]).find(r'/?oneauthor\.php\?authorid=\d+')[1]
        path, title, attrs = _Links(cells[2]).find(r'/?onebook\.php\?novelid=\d+')
        tags = _text(cells[3]).split('-')
        status, words = _text(cells[4]), _text(cells[5]).replace(',', '')
        if (
            len(tags) != 4
            or tags[0] != '原创'
            or status != '完结'
            or not re.fullmatch(r'[1-9]\d{2,6}', words)
        ):
            continue
        # This chart also includes much longer finished works.
        if int(words) > 20_000:
            continue
        period = {'近代现代': '现代', '古色古香': '古风', '架空历史': '架空历史', '幻想未来': '未来'}.get(
            tags[2], tags[2]
        )
        topic = {'剧情': '故事', '爱情': '爱情故事'}.get(tags[3], tags[3] + '小说')
        hook = _hook(_text(attrs.get('rel') or ''))
        if re.search(r'【|预收|全文|番外|连载|新文|更新|收藏|专栏|入V', hook):
            hook = ''
        summary = hook or f'{period}{topic}，全篇 {int(words):,} 字，已完结。'
        yield title, path, author, summary, _text(cells[7]), '短篇小说'


def _jiangshan(page, genre):
    for row in re.findall(r'<li\b[^>]*>(.*?)</li>', page, re.S | re.I):
        links = _Links(row)
        path, caption, attrs = links.find(r'/article-\d+\.html')
        title = attrs.get('title') or caption
        title = re.sub(r'^【[^】]+】\s*', '', title)
        title = re.sub(r'\s*[（(](?:微型?|小|短篇|传奇|情感)?小说[）)]$', '', title)
        author = links.find(r'/space/myspace-\d+\.html')[1]
        words = _field(r'<span\b[^>]*class="wordcount"[^>]*>(\d{2,6})</span>', row)
        when = _field(r'<span\b[^>]*class="aticletime"[^>]*>(.*?)</span>', row)
        if words and when and author and not title.endswith(('...', '…')):
            summary = f'{genre}，共 {int(words):,} 字，约 {max(1, round(int(words) / 400))} 分钟读完。'
            yield title, path, author, summary, when, '短篇小说'


def parse(name, page):
    base = dict(SOURCES)[name]
    page = re.sub(r'<!--.*?-->|<script\b[^>]*>.*?</script>', '', page, flags=re.I | re.S)
    if name.startswith('江山·'):
        rows = _jiangshan(page, name.split('·')[1])
    else:
        rows = {'零重力科幻': _scifi, '另一页连载': _serials, '晋江文学城': _jinjiang}[name](page)
    found = {}
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date().isoformat()
    for title, path, author, summary, when, kind in rows:
        if not path or not title or len(title) > 72 or len(author) > 48 or len(summary) > 92:
            continue
        if _SPAM.search(title + author + summary) or re.search(r'[<>�]', title + author + summary):
            continue
        try:
            day = _date(when)
        except ValueError:
            continue
        url = urljoin(base, path)
        if not day or day > today or (url in found and found[url]['date'] >= day):
            continue
        found[url] = dict(title=title, url=url, author=author, summary=summary, date=day, kind=kind)

    # Keep one prolific author from filling an entire shelf with adjacent chapters.
    selected, counts = [], {}
    for item in sorted(found.values(), key=lambda row: row['date'], reverse=True):
        author = item['author']
        if author and counts.get(author, 0) >= 2:
            continue
        counts[author] = counts.get(author, 0) + 1
        selected.append(item)
        if len(selected) == 16:
            break
    return selected


def fetch(name, url):
    if dict(SOURCES).get(name) != url:
        raise ValueError('Unknown fiction source')
    request = urllib.request.Request(
        url, headers={'User-Agent': 'AI-Rizhi/2.0 (personal RSS reader)', 'Accept': 'text/html'}
    )
    with urllib.request.urlopen(request, timeout=8) as response:
        target = urlsplit(response.geturl())
        if target.scheme != 'https' or target.netloc != urlsplit(url).netloc:
            raise ValueError('Unexpected fiction source redirect')
        raw = response.read(_MAX_BYTES + 1)
    if len(raw) > _MAX_BYTES:
        raise ValueError('Fiction index exceeds size limit')
    encoding = 'gb18030' if name == '晋江文学城' else 'utf-8'
    rows = parse(name, raw.decode(encoding, errors='replace'))
    if not rows:
        raise ValueError(f'{name}未识别出带日期的小说条目')
    return rows
