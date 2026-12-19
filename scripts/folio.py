"""Resolve public Start Reading links from two publisher catalogs.

Only IDs and chapter titles go into the site. No requests to chapter pages or image servers.
The embedded reader contacts the publisher on an explicit user action.
"""

import datetime as dt
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from html import unescape
from http.client import HTTPException
from pathlib import Path
from urllib.request import HTTPRedirectHandler, Request, build_opener

from core import now

SITE = Path(__file__).resolve().parents[1] / 'site'
PROVIDERS = {
    '17k': (
        'webfiction',
        r'https://www\.17k\.com/book/([0-9]{1,15})\.html',
        'https://www.17k.com/list/{}.html',
    ),
    'manman': (
        'comics',
        r'https://www\.manmanapp\.com/comic-([0-9]{1,15})\.html',
        'https://www.manmanapp.com/comic-{}.html',
    ),
}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def story(source):
    # 17K frequently puts years of publisher announcements in a separate
    # volume before the story. Honor the directory's own volume headings.
    parts = re.split(r'(?=<dl\s+class="Volume")', source)
    return ''.join(x for x in parts if not re.search(r'<span class="tit">\s*作品相关\s*</span>', x))


def first(site, sid, source):
    if not re.fullmatch('[0-9]{1,15}', sid):
        return None
    if site == '17k':
        menu = chapter_menu(sid, source)
        return menu[0][0] if menu else None
    elif site == 'manman':
        found = re.search(
            r'<a\b(?=[^>]*\bclass="start_read")[^>]*?href="/comic/detail-([0-9]{1,20})\.html"[^>]*>\s*开始阅读\s*</a>',
            source,
        )
    else:
        return None
    return found[1] if found else None


def chapter_menu(sid, source):
    """Public 17K directory only. Stop at the first non-standard or VIP entry."""
    out = []
    source = story(source)
    if not re.fullmatch('[0-9]{1,15}', sid):
        return out
    # Start at the first volume. A site's header or footer may link to
    # promotional chapters, which do not form part of this book's directory.
    block = re.search(r'<dl\s+class="Volume"[^>]*>.*?<dd>', source, re.DOTALL)
    if not block:
        return out
    for code, body in re.findall(
        r'<a\s+[^>]*?href="/chapter/' + sid + r'/([0-9]{1,20})\.html"[^>]*>(.*?)</a>',
        source[block.end() :],
        re.DOTALL,
    ):
        m = re.search(r'<span\s+class="ellipsis\s*">([^<>]*)</span>', body)
        if not m:
            break
        label = ' '.join(unescape(m[1]).split())[:45]
        if not label or '�' in label:
            break
        if not out and re.match(r'^(上架感言|新书感言|紧急通知|更新通知)', label):
            continue
        out.append([code, label])
        if len(out) >= 80:
            break
    return out


def directory(url):
    req = Request(url, headers={'User-Agent': 'AI-Rizhi/1.0 (+https://liltzer.github.io/ai-rizhi/)'})
    with build_opener(NoRedirect()).open(req, timeout=7) as r:
        if r.url != url or r.status != 200 or r.headers.get_content_type() != 'text/html':
            raise ValueError('unexpected directory')
        return r.read(230000).decode('utf-8', 'replace')


def resolve(site, ids, old, today, fetch=directory):
    result = {}
    misses = failures = 0
    for sid in sorted(ids):
        if not re.fullmatch('[0-9]{1,15}', sid):
            continue
        cached = old.get(sid, {})
        try:
            age = (today - dt.date.fromisoformat(cached.get('day', ''))).days
            if not (0 <= age <= 30 and re.fullmatch('[0-9]{1,20}', cached.get('first', ''))):
                raise ValueError()
            if age < 7 and (site != '17k' or 'menu' in cached):
                result[sid] = cached
                continue
        except (TypeError, AttributeError, ValueError):
            cached = None
        if misses >= 40 or failures >= 3:
            if cached:
                result[sid] = cached
            continue
        misses += 1
        try:
            page = fetch(PROVIDERS[site][2].format(sid))
            if site == '17k':
                menu = chapter_menu(sid, page)
                if menu:
                    result[sid] = {'first': menu[0][0], 'day': today.isoformat(), 'menu': menu}
            else:
                found = first(site, sid, page)
                if found:
                    result[sid] = {'first': found, 'day': today.isoformat()}
            failures = 0
        except (OSError, ValueError, EOFError, HTTPException):
            if cached:
                result[sid] = cached
            failures += 1
        if fetch is directory:
            time.sleep(0.45)
    print(f'{site}: {len(result)}/{len(ids)} public reader links')
    return result


def main():
    target = SITE / 'folio.json'
    prior = json.loads(target.read_text()) if target.exists() else {}
    today = now().date()
    with ThreadPoolExecutor(2) as pool:
        jobs = {}
        for provider, (catalog, pattern, _) in PROVIDERS.items():
            data = json.loads((SITE / (catalog + '.json')).read_text())
            ids = {
                m[1]
                for s in data['sources']
                for item in s['items']
                if (m := re.fullmatch(pattern, item['url']))
            }
            jobs[provider] = pool.submit(resolve, provider, ids, prior.get(provider, {}), today)
        merged = {name: job.result() for name, job in jobs.items()}
    target.write_text(json.dumps(merged, indent=2, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    main()
