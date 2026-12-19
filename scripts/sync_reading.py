"""Build a bounded, link-only periodical catalog. Website failures are isolated by publisher."""

from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import hashlib
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit

from core import canonical, clean, now, safe_url, stamp

TARGET = Path(__file__).resolve().parents[1] / 'site/serials.json'
LIMIT = 90


def validate(entry, source):
    """Only publish links from the publisher's own host, never untrusted HTML."""
    try:
        url = safe_url(entry.get('url', '').strip())
        host = urlsplit(url)
        if not host.hostname or host.scheme != 'https' or host.port not in (443, None):
            return
        if host.hostname != urlsplit(source).hostname or any(c.isspace() or c in '<>\\' for c in url):
            return
        if canonical(url) == canonical(source):
            return
        title = clean(entry.get('title'), 95)
        description = clean(entry.get('summary'), 160)
        if (
            not title
            or len(title) < 2
            or not description
            or re.search(r'开奖|有奖转发|付费推广|广告合作|征稿启事|色情|代开发票', title)
        ):
            return
        pub = entry.get('date') or ''
        if pub and dt.date.fromisoformat(pub) > now().date():
            return
        meta = {key: clean(entry[key], 70) for key in ('latest', 'status', 'length', 'tag') if entry.get(key)}
        return {
            **meta,
            'id': 'press-' + hashlib.sha256(canonical(url).encode()).hexdigest()[:20],
            'title': title,
            'url': url,
            'summary': description,
            'date': pub,
            'kind': clean(entry.get('kind') or '故事', 16),
            'author': clean(entry.get('author'), 55),
        }
    except (TypeError, ValueError, AttributeError):
        return


def combine(previous, sources, refresh=False, ranked=False):
    history = {x['name']: x for x in previous.get('sources', [])}
    timestamp = stamp()

    def collect(params):
        name, link, fetch = params
        old = history.get(name, {})
        valid = {}
        for entry in old.get('items', []):
            item = validate(entry, link)
            if item:
                item['addedAt'] = entry.get('addedAt', timestamp)
                valid[item['id']] = item
        # The scheduled news job runs more frequently than the story indexes change.
        if not refresh and valid and old.get('ok') and link == old.get('url'):
            try:
                age = now() - dt.datetime.fromisoformat(old['checkedAt'])
                if 0 <= age.total_seconds() < 4 * 3600:
                    return old
            except (KeyError, TypeError, ValueError):
                pass
        result = {
            'name': name,
            'url': link,
            'checkedAt': timestamp,
            'lastGood': old.get('lastGood'),
            'ok': False,
            'added': 0,
            'items': list(valid.values())[:LIMIT],
        }
        try:
            rows = fetch(name, link)
            entries = {}
            for raw in rows:
                item = validate(raw, link)
                if item and item['id'] not in entries:
                    item['addedAt'] = valid.get(item['id'], {}).get('addedAt', timestamp)
                    entries[item['id']] = item
            if not entries:
                raise ValueError('empty feed')
            additions = sum(1 for key in entries if key not in valid)
            if ranked:
                # Preserve publisher order. Do not label old books as still ranked.
                entries = list(entries.values())
            else:
                for key, record in valid.items():
                    entries.setdefault(key, record)
                entries = sorted(entries.values(), key=lambda x: x['date'] or x['addedAt'][:10], reverse=True)
            unique = {}
            for row in entries:
                key = re.sub(r'[\W_]+', '', unicodedata.normalize('NFKC', row['title'])).casefold()
                if key:
                    unique.setdefault(key, row)
            if unique:
                result.update(
                    ok=True, lastGood=timestamp, added=additions, items=list(unique.values())[:LIMIT]
                )
        except Exception as error:
            result['error'] = type(error).__name__
        return result

    with ThreadPoolExecutor(max_workers=5) as workers:
        feeds = list(workers.map(collect, sources))
    return {'updatedAt': max((x['checkedAt'] for x in feeds), default=timestamp), 'sources': feeds}


if __name__ == '__main__':
    import fiction_feeds
    import magazine_feeds
    import story_feeds
    import sys

    comics = '--comics' in sys.argv
    ranked = comics or '--web' in sys.argv
    modules = (fiction_feeds, story_feeds, magazine_feeds)
    if comics:
        import comic_feeds
        import extra_comics

        TARGET = TARGET.with_name('comics.json')
        modules = (comic_feeds, extra_comics)
    elif ranked:
        import more_novels
        import qimao_feeds
        import ranked_feeds

        TARGET = TARGET.with_name('webfiction.json')
        modules = (ranked_feeds, more_novels, qimao_feeds)
    providers = [(name, url, module.fetch) for module in modules for name, url in module.SOURCES]
    previous = json.loads(TARGET.read_text()) if TARGET.exists() else {}
    data = combine(previous, providers, refresh='--force' in sys.argv, ranked=ranked)
    for feed in data['sources']:
        print(feed['name'], len(feed['items']), 'latest' if feed['ok'] else 'retained', feed.get('error', ''))
    if data != previous:
        tmp = TARGET.with_suffix('.tmp')
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        tmp.replace(TARGET)
