import sys
import unittest
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from chart_details import choose
from discover import github_item, hf_item


class ChartDetailsTests(unittest.TestCase):
    def test_card_selection(self):
        rows = [dict(id=k, originalTitle='demo/'+k, lastActivityAt='2026-12-10', kind='model')
                for k in 'abcdefgh']
        rows[-1]['originalTitle'] = 'invalid/../x'
        boards = [{'ids': list(group), 'platform': 'Hugging Face'} for group in ['abcdh', 'efgc']]
        old = {'items': [
            dict(rows[0], cardHash='123', profile={'cardHash':'123'}),
            dict(rows[1], attemptedAt='2026-12-19T10:00:00+08:00'),
            dict(rows[2], lastActivityAt='2026-12-09', profile={'cardHash':'123'}, cardHash='123'),
            dict(rows[4], attemptedAt='2026-12-18T09:00:00+08:00'),
        ]}
        records, tasks = choose({'items':rows,'boards':boards},
                                {'items':[dict(rows[5],cardHash='known')]},old,10,
                                datetime.fromisoformat('2026-12-19T11:00:00+08:00'))
        self.assertEqual(set(records),set('abe'))
        self.assertEqual([a['id'] for a in tasks],list('ecgd'))

    def test_missing_is_not_zero(self):
        gh = github_item({'full_name':'org/test','html_url':'https://github.com/org/test','forks_count':0})
        self.assertNotIn('stars', gh)
        self.assertEqual(gh['forks'], 0)
        hf = hf_item({'id':'org/test','likes':0}, {})
        self.assertNotIn('downloads', hf)
        self.assertEqual(hf['likes'], 0)
