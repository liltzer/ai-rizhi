"""Incrementally read public model cards for ranked projects, never download weights."""
import argparse
import json
import re
import time
from datetime import datetime
from itertools import zip_longest
from pathlib import Path

from core import stamp
from discover import JSONClient
from enrich_resources import draft, write
from hf_resources import CACHE, extend_catalog

SITE = Path(__file__).resolve().parents[1] / 'site'
FIELDS = ('id', 'originalTitle', 'lastActivityAt', 'cardHash', 'cardSha', 'modelFacts',
          'profile', 'detailStatus', 'cardCheckedAt', 'attemptedAt')


def choose(charts, catalog, previous, limit, now):
    """Take turns between boards and avoid rechecking failed items every half hour."""
    cataloged = {a['id'] for a in catalog['items'] if a.get('cardHash')}
    models = {a['id']: a for a in charts['items']
              if a['kind'] == 'model' and a['id'] not in cataloged and
              re.fullmatch(r'[\w-][\w.-]*/[\w-][\w.-]*', a['originalTitle'], re.ASCII)}
    old = {a['id']: a for a in previous['items'] if a['id'] in models and a.get('lastActivityAt')
           and a['lastActivityAt'] == models[a['id']].get('lastActivityAt')}
    boards = [b['ids'] for b in charts['boards'] if b['platform'] == 'Hugging Face']
    order = dict.fromkeys(k for group in zip_longest(*boards) for k in group if k in models)
    queue = []
    for key in order:
        prior = old.get(key, {})
        if prior.get('profile', {}).get('cardHash') and prior['profile']['cardHash'] == prior.get('cardHash'):
            continue
        if prior.get('attemptedAt') and (now - datetime.fromisoformat(prior['attemptedAt'])).total_seconds() < 86400:
            continue
        queue.append(models[key])
    return old, queue[:limit]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--limit', type=int, default=6)
    parser.add_argument('--translate', type=int, default=0)
    parser.add_argument('--seconds', type=int, default=120)
    args = parser.parse_args()
    path = SITE / 'chart-details.json'
    charts = json.loads((SITE / 'charts.json').read_text())
    catalog = json.loads((SITE / 'discovery.json').read_text())
    data = json.loads(path.read_text()) if path.exists() else {'items': []}
    records, queue = choose(charts, catalog, data, args.limit, datetime.fromisoformat(stamp()))
    if not queue:
        print('No new cards in this batch')
        return
    extra = extend_catalog({'items': queue, 'status': {}}, {'hfDetails': True}, data, JSONClient())['items']

    def store(item):
        records[item['id']] = {k: item[k] for k in FIELDS if k in item}

    def save():
        write(path, {'items': list(records.values())})

    for item in extra:
        if not item.get('cardHash'):
            item['attemptedAt'] = stamp()
        store(item)
    save()
    print('Read cards', len(extra), 'total', len(records), flush=True)
    todo = [a for a in extra if a.get('cardHash') and not a.get('profile') and
            (CACHE / (a['cardHash'] + '.txt')).is_file()]
    if not args.translate or not todo:
        return
    from editor import QwenEditor
    t = time.monotonic()
    editor = QwenEditor()
    try:
        for item in todo[:args.translate]:
            if time.monotonic() - t > args.seconds:
                break
            item['attemptedAt'] = stamp()
            try:
                item['profile'] = draft(editor, item)
                print('OK', item['originalTitle'], flush=True)
            except Exception as e:
                print('Skipped', item['originalTitle'], type(e).__name__, flush=True)
            store(item)
            save()
    finally:
        editor.close()


if __name__ == '__main__':
    main()
