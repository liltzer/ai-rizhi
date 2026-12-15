import datetime as dt
import json
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from channels import game_allowed,parse_page,update,SOURCES
from core import FeedFetcher,now
from templates import template, TEMPLATES

class ChannelTests(unittest.TestCase):
 def test_platform_filter(self):
  for title in ['新作登陆 Steam','PS5 新片发布','《新作》PC版','登陆PC与PS5平台','Xbox 试玩','任天堂 Switch 游戏']:
   self.assertTrue(game_allowed(title))
  for title in ['Android 版同步上 Steam','手机游戏登陆主机','主机游戏改编手遊','Steam 版原神','PS5 与 iOS 版']:
   self.assertFalse(game_allowed(title,True))
  self.assertFalse(game_allowed('游戏新版本'))
 def test_news_index_and_status(self):
  src=SOURCES[4]
  date=now().strftime('%Y%m%d')
  doc=f'<a href="/news/{date}/456.shtml" title="一部电影今天发布预告"></a><a href="https://bad.test/news/{date}/457.shtml">一部电影宣布定档</a>'
  result=update({},[src],FeedFetcher(lambda url:doc.encode()))
  self.assertTrue(result['sources'][0]['ok'])
  self.assertEqual(len(result['articles']),1)
  self.assertEqual(result['articles'][0]['summary'],'')
  saved=update(result,[src],FeedFetcher(lambda url:b'<html>error</html>'))
  self.assertFalse(saved['sources'][0]['ok'])
  self.assertEqual(saved['articles'],result['articles'])
 def test_release_date_is_not_publication_date(self):
  next_week=now()+dt.timedelta(days=7)
  value={'data':[{'onlinedate':int(next_week.timestamp()),'title':'测试','filmid':324,'description':'影院测试'}]}
  rows=list(parse_page('soon','var data_x = '+json.dumps(value)+';'))
  self.assertEqual(rows[0][3],now().date().isoformat())
  self.assertEqual(rows[0][4],next_week.date().isoformat())
 def test_official_templates_reject_non_graphs(self):
  key=next(iter(TEMPLATES))
  with self.assertRaises(ValueError):template(key,lambda url:{'nodes':[],'links':[]})
  v=template(key,lambda url:{'nodes':[{'type':'Test'}],'links':[[1]]})
  self.assertEqual(v['nodeCount'],1)
  self.assertIn('raw.githubusercontent.com/Comfy-Org/',v['downloadURL'])
 def test_novel_is_a_link_not_copied_prose(self):
  html="""<li><span><a href='/n1/2026/1203/c452628-40845219.html' target=_blank>《月刊》｜某作者：短篇</a> </span><em>2026-12-15</em></li>"""
  row=list(parse_page('novel',html))[0]
  self.assertEqual(row[1],'某作者：短篇')
  self.assertIn('月刊',row[2])
  self.assertEqual(row[3],'2026-12-15')
