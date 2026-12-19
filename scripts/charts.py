"""Refresh Chinese, source-specific discovery rankings from public platform APIs."""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode

from chart_profiles import CONFIG, REVIEWS, TABLE, model, permitted, project
from core import clean, now, stamp
from discover import JSONClient

TARGET = Path(__file__).resolve().parents[1] / 'site' / 'charts.json'
GITHUB = 'GitHub'
HUB = 'Hugging Face'
VERSION = 1
GITHUB_SEARCH = 'https://api.github.com/search/repositories?'
HUB_SEARCH = 'https://huggingface.co/api/models?'
EXPAND = ['trendingScore', 'downloads', 'likes', 'pipeline_tag', 'lastModified', 'createdAt',
          'tags', 'gated', 'library_name', 'private', 'disabled']
BOARD_LIMIT = 48


def catalog(day):
    """Rank screened subsets, never imply that this is the unfiltered global chart."""
    def github(key, title, query, description, metric='stars'):
        q = query + ' archived:false fork:false'
        params = {'q': q, 'sort': 'stars', 'order': 'desc', 'per_page': 90}
        return dict(id='gh-'+key, title=title, platform=GITHUB, metric=metric,
                    description=description + '。取符合条件的前 90 项，筛出已有中文说明的项目。',
                    url='https://github.com/search?' + urlencode({'q': q, 'type': 'repositories', 's':'stars', 'o':'desc'}),
                    requests=[GITHUB_SEARCH + urlencode(params)])

    def hub(key, title, description, metric='trendingScore', filters=('',)):
        order = 'trendingScore' if metric == 'createdAt' else metric
        urls = []
        for task in filters:
            params = {'sort': order, 'direction': -1, 'limit': 100}
            if task:
                params['filter'] = task
            urls.append(HUB_SEARCH + urlencode({**params, 'expand': EXPAND}, doseq=True))
        return dict(id='hf-'+key, title=title, platform=HUB, metric=metric,
                    description=description + '。按每个查询前 100 项筛选，保留用途明确的公开仓库。',
                    url='https://huggingface.co/models?' + urlencode({'sort': order,
                        **({'pipeline_tag': ','.join(filters)} if filters[0] else {})}), requests=urls)

    all_tasks = ('', 'text-to-image', 'image-to-image', 'text-to-video', 'image-to-video',
                 'image-text-to-video', 'text-to-audio', 'text-to-speech', 'automatic-speech-recognition')
    return [
        github('hot', '新项目热度', f'created:>={day-dt.timedelta(days=29)} stars:>=75',
               '近 30 天创建且至少 75 星，按累计星数排列，不代表近期增星数'),
        github('stars', '累计星数', 'stars:>20000', '超过 2 万星的公开仓库，按累计星数排列'),
        github('new', '新鲜度', f'created:>={day-dt.timedelta(days=6)} stars:>=20',
               '近 7 天创建且至少 20 星，从高星候选里按建库时间倒序', 'createdAt'),
        github('game', '游戏与引擎', 'topic:game stars:>500', '游戏主题中超过 500 星的项目，按星数排列'),
        github('tools', '效率工具', 'topic:productivity stars:>500', '效率主题中超过 500 星的项目，按星数排列'),
        github('art', '创意编程', 'topic:creative-coding stars:>100', '创意编程主题中超过 100 星的项目，按星数排列'),
        hub('hot', '模型热度', '按平台提供的实时热度分值排列，热度不等于性能'),
        hub('downloads', '下载量', '按近 30 天下载次数排列，同一用户可以多次下载', 'downloads'),
        hub('likes', '累计喜欢', '按模型仓库累计获得的喜欢数排列', 'likes'),
        hub('new', '新鲜度', '汇总综合、图像、视频和声音热榜，按建库时间倒序，不代表模型首发时间',
            'createdAt', all_tasks),
        hub('image', '图像创作', '合并文生图、图像编辑主题，按平台热度分排列', filters=all_tasks[1:3]),
        hub('video', '视频生成', '合并文字、图片与图文生视频主题，按平台热度分排列', filters=all_tasks[3:6]),
        hub('audio', '声音与配音', '合并音乐音效、配音与语音识别主题，按平台热度分排列', filters=all_tasks[6:]),
    ]


def get_rows(client, url):
    try:
        data = client(url)
        if url.startswith(GITHUB_SEARCH):
            if data.get('incomplete_results'):
                raise ValueError('Incomplete search')
            data = data['items']
        if not isinstance(data, list) or not data:
            raise ValueError('Empty response')
        return [r for r in data[:100] if isinstance(r, dict)]
    except Exception as exc:
        print('榜单请求未完成', type(exc).__name__)
        return []


def number(value):
    return type(value) in (int, float) and math.isfinite(value) and value >= 0


def convert(row, github, checked, extra):
    try:
        score = ('stargazers_count', 'forks_count') if github else ('downloads', 'likes')
        if not all(type(row.get(k)) is int and row[k] >= 0 for k in score):
            return
        if 'trendingScore' in row and not number(row['trendingScore']):
            return
        created = row['created_at' if github else 'createdAt']
        when = dt.datetime.fromisoformat(created.replace('Z','+00:00'))
        if when.tzinfo is None or when > dt.datetime.fromisoformat(checked) + dt.timedelta(minutes=5):
            return
        return project(row, checked, extra) if github else model(row, checked)
    except (TypeError, ValueError, AttributeError, KeyError, IndexError, OverflowError):
        return


def translated(raw, old, budget):
    """Reuse matching approved text first. Optionally queue new official blurbs for local Qwen."""
    extra, pending = {}, {}
    previous = {v['originalTitle']: v for v in old.values() if v.get('platform') == GITHUB}
    for url, rows in raw.items():
        if not url.startswith(GITHUB_SEARCH):
            continue
        for r in rows:
            name = r.get('full_name')
            if not isinstance(name, str) or name in REVIEWS or name in CONFIG:
                continue
            try:
                desc = clean(r.get('description'), 650)
                if not permitted(r, name) or len(desc) < 30:
                    continue
                prev = previous.get(name, {})
                if prev.get('originalSummary') == desc and prev.get('topic') in TABLE and prev.get('summary'):
                    extra[name] = prev['topic'], prev['summary']
                    continue
                # Exclude low-signal ads, package mirrors and unlicensed candidates.
                if (not budget or not (r.get('license') or {}).get('spdx_id') or
                        r.get('stargazers_count', 0) < 100 or r.get('forks_count', 0) < 4 or
                        re.search(r'https?://|t\.me/|\b(trading|crypto|proxy|adult|wallet|vpn|download|torrent|token|keylogger)\b|\$|破解|下载|代理池', desc, re.I)):
                    continue
                pending[name] = dict(id=name, title=name, platform=GITHUB, summary=desc)
            except (TypeError, ValueError, AttributeError):
                continue
    if not pending or budget < 1:
        return extra
    from editor import QwenEditor
    editor = None
    try:
        editor = QwenEditor()
        batch = list(pending.values())[:budget]
        for start in range(0, len(batch), 4):
            try:
                edits = editor.edit(batch[start:start+4])
                for item in edits:
                    summary = clean(item['summary'], 220)
                    if (len(re.findall(r'[\u3400-\u9fff]', summary)) < 12 or
                            re.search(r'https?://|第一|最强|最好|全球首|解锁|限时|点击|首选|邀请码|保证|绕过', summary)):
                        continue
                    topic = next((v for k, v in [('游戏','游戏开发'),('视频','影像制作'),('音频','声音创作'),
                          ('图形','图形创作'),('动画','图形创作'),('教程','学习资料'),('桌面','桌面工具'),
                          ('编程助手','编程助手'),('工作流','工作流')] if k in summary), '开发工具')
                    extra[item['id']] = topic, summary
            except Exception as exc:
                print('暂缓翻译新项目', type(exc).__name__)
                if isinstance(exc, OSError):
                    break
    except Exception as exc:
        print('保留已整理项目', type(exc).__name__)
    finally:
        if editor:
            editor.close()
    return extra


def fresh(data, checked):
    try:
        age = dt.datetime.fromisoformat(checked) - dt.datetime.fromisoformat(data['generatedAt'])
        return (data.get('version') == VERSION and data.get('items') and
                0 <= age.total_seconds() < (21600 if data['status']['state']=='success' else 3600))
    except (AttributeError, KeyError, TypeError, ValueError):
        return False


def rank(items, metric):
    values = [r for r in items if (r.get(metric) if metric == 'createdAt' else number(r.get(metric)))]
    if metric == 'createdAt':
        def sort_key(r):
            return dt.datetime.fromisoformat(r['createdAt'].replace('Z','+00:00'))
    else:
        def sort_key(r):
            return r[metric]
    return [r['id'] for r in sorted(values, key=sort_key, reverse=True)[:BOARD_LIMIT]]


def collect(previous=None, client=None, *, checked=None, force=False, translate=0):
    previous = previous or {}
    checked = checked or stamp()
    if not force and fresh(previous, checked):
        return previous
    client = client or JSONClient()
    source_list = catalog(dt.datetime.fromisoformat(checked).astimezone(dt.timezone.utc).date())
    old = {a['id']: a for a in previous.get('items', [])}
    old_boards = {b['id']: b for b in previous.get('boards', [])}
    urls = list(dict.fromkeys(u for board in source_list for u in board['requests']))
    with ThreadPoolExecutor(max_workers=3) as workers:
        raw = dict(zip(urls, workers.map(lambda u: get_rows(client, u), urls)))
    extra = translated(raw, old, translate)
    rows = {}
    for url in urls:
        rows[url] = [item for r in raw[url] if (item := convert(r, url.startswith(GITHUB_SEARCH), checked, extra))]
    current, boards = {}, []
    for board in source_list:
        requests = board.pop('requests')
        candidates = {a['id']: a for url in requests for a in rows[url]}
        eligible = rank(candidates.values(), board['metric'])
        good = bool(eligible) and all(rows[url] for url in requests)
        last = old_boards.get(board['id'], {})
        retained = [i for i in last.get('ids', []) if i in old and old[i].get('platform') == board['platform']]
        if not good and retained:
            eligible = retained
            board['url'] = last['url']
        else:
            current.update((i, candidates[i]) for i in eligible)
        board.update(ids=eligible, ok=good, checkedAt=checked,
                     lastGood=checked if good else last.get('lastGood'))
        boards.append(board)
    # Sharing one item per repository avoids multiplying download counts across lists.
    records = {**old, **current}
    for board in boards:
        board['ids'] = rank((records[i] for i in board['ids']), board['metric'])
    selected = list(dict.fromkeys(i for b in boards for i in b['ids']))
    status = [{'name': b['title'], 'id': b['id'], 'platform': b['platform'], 'ok': b['ok'],
               'checkedAt': checked, 'lastGood': b['lastGood'], 'count': len(b['ids'])} for b in boards]
    good_count = sum(x['ok'] for x in status)
    return {
        'version': VERSION, 'format':'ai-rizhi-charts', 'generatedAt': checked,
        'lastSuccessfulAt': checked if good_count else previous.get('lastSuccessfulAt'),
        'status': {'state': 'success' if good_count == len(boards) else 'partial' if good_count else 'failed',
                   'sourcesOk': good_count, 'sourcesTotal': len(boards), 'sources': status},
        'boards': boards, 'items': [records[i] for i in selected],
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--force', action='store_true')
    parser.add_argument('--translate', type=int, default=0)
    args = parser.parse_args()
    prev = json.loads(TARGET.read_text()) if TARGET.exists() else {}
    result = collect(prev, force=args.force, translate=min(24, max(0, args.translate)))
    if result is not prev:
        temp = TARGET.with_suffix('.tmp')
        temp.write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')
        temp.replace(TARGET)
    print('公开榜单', result['status']['state'], len(result['items']),
          {b['id']: len(b['ids']) for b in result['boards']})


if __name__ == '__main__':
    main()
