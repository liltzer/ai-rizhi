"""Small public story indexes. Keep credits, a short preview and a link, never the body."""

from __future__ import annotations

import datetime as dt
import html
import re
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen

SOURCES = [
    ('故事FM', 'https://wav.pub/p/storyfm'),
    ('ONE·一个', 'https://wufazhuce.com/'),
    ('中国作家网·散文', 'https://www.chinawriter.com.cn/404015/404018/'),
]
_RSS = 'https://feeds.storyfm.cn/storyfm.xml'
_SKIP = re.compile(
    r'广告|赞助|推广|优惠|扫码|抽奖|特惠|福利|招募|征[稿集]|启事|报名|投票|招标|招聘|'
    r'目录|预告|公告|发布会|研讨会|新书推荐|签售|序言|编者按|读者来信|活动回顾|'
    r'成人向|色情|性侵|强奸|猥亵|裸聊|约炮|出轨|嫖娼|赌[博场]|自杀|自残|血腥|虐杀|'
    r'https?://|www\.|微信号|加群|[0-9]{11}',
    re.I,
)
_MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()


def _read(url, limit=300_000):
    req = Request(url, headers={'User-Agent': 'AI-Rizhi/1.0 (public story index)'})
    with urlopen(req, timeout=7) as r:
        if urlsplit(r.geturl())[:2] != urlsplit(url)[:2]:
            raise ValueError('来源发生跨站跳转')
        return r.read(limit).decode('utf-8-sig', errors='ignore')


def _text(raw):
    return ' '.join(html.unescape(re.sub(r'<[^>]*>', '', raw)).split())


def _date(raw):
    try:
        return dt.date.fromisoformat(raw).isoformat()
    except ValueError:
        return ''


def _fm(index, xml):
    # The feed's GUID is not a permalink. Match only actual episode pages
    # from the show index, not the show's AI-written summaries or media URLs.
    pages = {
        _text(t): path
        for path, t in re.findall(r"""<a\b[^>]*href=['"](/e/[A-Za-z0-9_-]+)['"][^>]*>([^<]+)</a>""", index)
    }
    # The full feed spans years. Parse complete items from its bounded prefix.
    if '<!DOCTYPE' in xml:
        raise ValueError('无效播客源')
    parser = ET.XMLPullParser(events=('end',))
    parser.feed(xml)
    for _, item in parser.read_events():
        if item.tag != 'item':
            continue
        title = _text(item.findtext('title') or '')
        path = pages.get(title)
        if (
            not path
            or _SKIP.search(title)
            or item.findtext('{http://www.itunes.com/dtds/podcast-1.0.dtd}explicit') in ('true', 'yes')
        ):
            continue
        try:
            date = parsedate_to_datetime(item.findtext('pubDate') or '').date().isoformat()
        except (ValueError, TypeError, OverflowError):
            continue
        desc = item.findtext('description') or ''
        lines = [_text(p) for p in re.split(r'</p>|<br\s*/?>|\n', desc, flags=re.I)]
        if any(re.search('本期.{0,18}(?:赞助|合作|支持)|品牌合作|点击购买|扫码领取', p) for p in lines):
            continue
        narrator = ''
        chapter = ''
        for line in lines:
            if _SKIP.search(line):
                continue
            credit = re.fullmatch(r'讲述[人者]\s*[|｜:：]\s*(.{1,40})', line)
            if credit:
                narrator = credit[1].split('（各平台')[0]
            stamp = re.fullmatch(r'(\d{1,2}:\d{2})[\s—-]+(.{6,35})', line)
            if stamp and not chapter and not re.search(r'确诊|万人|万户|尊敬的|[0-9]亿|患有|自我介绍', line):
                caption = stamp[2].strip('「」')
                chapter = f'从 {stamp[1]} 听起，节目聊到「{caption}」。'
        if not chapter or not narrator:
            continue
        yield dict(
            title=re.sub(r'^E\d+[.．]\s*', '', title),
            url=urljoin(SOURCES[0][1], path),
            author=narrator,
            summary=chapter,
            date=date,
            kind='声音故事',
        )


def _one(index):
    # The photo carousel has dates, but the matching article is keyed by VOL,
    # not position or article ID. Never infer a date from the order of the links.
    dates = {}
    for issue, day, month, year in re.findall(
        r'class="titulo">\s*VOL\.(\d+)\s*</p>\s*<p class="dom">(\d{1,2})</p>\s*'
        r'<p class="may">(\w+) (\d{4})</p>',
        index,
    ):
        if month in _MONTHS:
            dates[issue] = _date(f'{year}-{_MONTHS.index(month) + 1:02}-{int(day):02}')
    for issue, path, title, author in re.findall(
        r"""VOL\.(\d+)\s*</(?:p|span)>\s*(?:<p[^>]*>\s*)?<a href=['"]"""
        r"""(?:https?://wufazhuce\.com)?(/article/\d+)['"][^>]*>\s*"""
        r"""([^<]+?)\s*<small>\s*-\s*([^<]+)</small>""",
        index,
    ):
        title, author = _text(title), _text(author)
        if not dates.get(issue) or '编辑部' in author or _SKIP.search(title):
            continue
        yield dict(
            title=title,
            author=author,
            date=dates[issue],
            kind='每日一文',
            url=urljoin(SOURCES[1][1], path),
            summary=f'ONE 第 {issue} 期选读，作者{author}。',
        )


def _essay(index):
    for path, title, date in re.findall(
        r"""href=['"](/n1/\d{4}/\d{4}/c404018-\d+\.html)['"][^>]*>([^<]+)</a>\s*"""
        r"""</span>\s*<em>(\d{4}-\d\d-\d\d)</em>""",
        index,
    ):
        title = _text(title)
        if _SKIP.search(title) or not _date(date):
            continue
        part = re.split(r'[｜|]', title)[-1].strip()
        author = ''
        if part != title and re.match(r'^[\u3400-\u9fff·]{2,6}：', part):
            author, _, part = part.partition('：')
        yield dict(
            title=part,
            author=author,
            date=date,
            kind='散文随笔',
            url=urljoin(SOURCES[2][1], path),
            summary='中国作家网「新作品」栏目的散文选读。',
        )


def _detail(row):
    # Only request a bounded page prefix for credits and the publisher's meta preview.
    page = _read(row['url'], 32_768)
    title = re.search(r'<title>([^<]+)</title>', page)
    if not title or row['title'] not in _text(title[1]):
        return None
    if row['kind'] == '散文随笔':
        credit = re.search(r'来源：([^|<]+)\|([^<]+)<em>', html.unescape(page))
        if credit:
            source, author = map(_text, credit.groups())
            if author and source and len(author) <= 32 and len(source) <= 42:
                row.update(author=author, summary=f'{author}的散文，选自{source}。')
    meta = re.search(r'<meta\s+name="description"[^>]*?content="([^"]*)"', page, re.I)
    preview = _text(meta[1]) if meta else ''
    if _SKIP.search(preview):
        return None
    # CMS descriptions sometimes prepend a standalone section number.
    if preview.startswith('一') and re.search(r'<p[^>]*>\s*(?:<strong>)?一(?:</strong>)?\s*</p>', page):
        preview = preview[1:]
    # Keep one complete short sentence, never join separate fragments.
    for sentence in re.findall(r'[^。！？]+[。！？]”?', preview)[:2]:
        if 8 <= len(sentence) <= 34 and sentence.count('“') == sentence.count('”'):
            row['summary'] = '「' + sentence + '」'
            break
    return row


def fetch(name, url):
    """Return fresh entries or raise, so the caller can retain last good data."""
    if (name, url) not in SOURCES:
        raise ValueError('未知故事来源')
    with ThreadPoolExecutor(max_workers=3) as workers:
        if url == SOURCES[0][1]:
            rss = workers.submit(_read, _RSS, 100_000)
            rows = list(_fm(_read(url), rss.result()))[:12]
        else:
            index = _read(url)
            entries = _one(index) if url == SOURCES[1][1] else _essay(index)
            unique = {r['url']: r for r in entries if r['title']}
            jobs = [workers.submit(_detail, r) for r in list(unique.values())[:6]]
            rows = []
            errors = []
            for job in jobs:
                try:
                    row = job.result()
                except OSError as exc:
                    errors.append(exc)
                    continue
                if row:
                    rows.append(row)
            if errors and not rows:
                raise errors[0]
    if not rows:
        raise ValueError(f'{name} 没有可用的故事条目')
    return list({r['url']: r for r in rows}.values())
