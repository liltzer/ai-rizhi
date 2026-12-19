import copy
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from charts import GITHUB_SEARCH, HUB_SEARCH, collect, convert, fresh

CHECKED = '2026-12-19T11:00:00+08:00'


def gh(name='microsoft/markitdown', stars=30001):
    return dict(full_name=name, html_url='https://github.com/'+name, stargazers_count=stars,
                license={'spdx_id':'MIT'}, description='Convert text files to Markdown',
                created_at='2026-12-17T00:00:00Z', forks_count=42, language='Python')


def hf(name='example/model', score=100.25):
    return dict(id=name, createdAt='2026-12-17T00:00:00.000Z', gated=False, pipeline_tag='image-to-video',
                tags=['license:apache-2.0'], trendingScore=score, downloads=2, likes=0)


def success(url):
    if url.startswith(GITHUB_SEARCH):
        return {'items': [gh(), gh('Anuken/Mindustry',40000), gh()]}
    if url.startswith(HUB_SEARCH):
        return [hf(), {**hf('other/model',100.42), 'downloads':1, 'likes':300}]
    raise AssertionError('Unexpected URL')


class ChartTests(unittest.TestCase):
    def test_rank_source_scopes_metric_zero_float_and_url_dedup(self):
        visited = []
        def memo(url):
            visited.append(url)
            return success(url)
        d = collect(client=memo, checked=CHECKED)
        self.assertEqual(d['status']['state'],'success')
        self.assertEqual(len(visited),len(set(visited)))
        self.assertEqual(len(d['items']),4)
        index = {r['id']:r for r in d['items']}
        for b in d['boards']:
            self.assertEqual(len(b['ids']),2)
            self.assertTrue(all(index[i]['platform']==b['platform'] for i in b['ids']))
            scores = [index[i][b['metric']] for i in b['ids']]
            self.assertEqual(scores,sorted(scores,reverse=True))

    def test_failures_keep_last_verified_entries_and_date(self):
        d = collect(client=success, checked=CHECKED)
        old = copy.deepcopy(d)
        def down(url):
            return [] if url.startswith(HUB_SEARCH) else success(url)
        with patch('builtins.print'):
            result = collect(d, client=down, checked='2026-12-20T12:00:00+08:00')
        self.assertEqual(d,old)
        self.assertEqual(result['status']['state'],'partial')
        self.assertEqual(result['boards'][-1]['lastGood'], CHECKED)
        self.assertEqual(result['boards'][-1]['ids'],old['boards'][-1]['ids'])
        self.assertFalse(result['boards'][-1]['ok'])

    def test_cache_and_retry(self):
        d = collect(client=success, checked=CHECKED)
        self.assertIs(collect(d, checked=CHECKED, client=lambda _: self.fail('read on hot cache')), d)
        self.assertFalse(fresh(d,'2026-12-19T17:00:00+08:00'))
        d['status']['state']='partial'
        self.assertFalse(fresh(d,'2026-12-19T12:00:00+08:00'))

    def test_invalid_inputs_and_missing_scores_are_not_zero(self):
        for change in [dict(private=True),dict(id='../fork'),dict(disabled=True),
                       dict(id='test/nudity'),dict(tags=['nsfw']),dict(trendingScore=float('nan')),
                       dict(downloads=None),dict(likes=-1),dict(gated=None),dict(createdAt='no-date')]:
            self.assertIsNone(convert({**hf(),**change},False,CHECKED,{}))
        for change in [dict(fork=True),dict(archived=True),dict(html_url='https://example.org'),
                       dict(stargazers_count=False), dict(disabled=True)]:
            self.assertIsNone(convert({**gh(),**change},True,CHECKED,{}))

    def test_source_note_and_access(self):
        h = convert({**hf('Qwen/Qwen4-35B-A3B'), 'gated':'manual', 'tags':['license:other']},False,CHECKED,{})
        self.assertTrue(h['gated'])
        self.assertFalse(h['permissive'])
        self.assertIn('申请',h['requirements'])
        self.assertIn('网页',h['summary'])
        self.assertNotEqual(h['summary'],h['start'])
        self.assertEqual(convert(gh(),True,CHECKED,{})['forks'],42)

    def test_future_unreviewed_project_requires_localized_summary(self):
        row = gh('someone/sample')
        self.assertIsNone(convert(row, True,CHECKED,{}))
        item = convert(row, True,CHECKED,{'someone/sample': ('开发工具','自动把表格整理为网页。')})
        self.assertEqual(item['summary'],'自动把表格整理为网页。')
