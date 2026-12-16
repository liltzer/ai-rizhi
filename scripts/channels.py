"""Small public indexes kept separate from the AI library and translation queue."""
from __future__ import annotations
import concurrent.futures
import datetime as dt
import hashlib
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from review import Gate, deduplicate, is_recent, keep_prior, references
from core import FeedFetcher, TZ, canonical, clean, now, safe_url, stamp

TARGET = Path(__file__).resolve().parents[1] / 'site/channels.json'
SOURCES = [
    ('国内要闻', '中国新闻网 · 时政', 'https://www.chinanews.com.cn/rss/china.xml', 'rss'),
    ('国际要闻', '中国新闻网 · 国际', 'https://www.chinanews.com.cn/rss/world.xml', 'rss'),
    ('主机游戏', 'PlayStation 官方博客', 'https://blog.zh-hant.playstation.com/feed/', 'ps'),
    ('电脑与主机', '3DM 单机新闻', 'https://www.3dmgame.com/news/game/', 'pc'),
    ('电影新闻', '1905 电影网', 'https://www.1905.com/news/', 'film'),
    ('影院热映', '1905 电影网 · 热映', 'https://www.1905.com/mdb/film/hot/list/o1p1.html', 'hot'),
    ('即将上映', '1905 电影网 · 片单', 'https://www.1905.com/mdb/film/soon/list/o1p1.html', 'soon'),
    ('小说', '中国作家网 · 小说', 'https://www.chinawriter.com.cn/404015/404017/index.html', 'novel'),
]
MOBILE = re.compile(r'手游|手遊|手機|手机|移动端|移動端|移动游戏|移动平台|行動版|安卓|iOS\b|Android|iPhone|App Store|iPad|Google Play|mobile|手[機机]版|王者荣耀|和平精英|原神|崩坏|崩壞|绝区零|絕區零|鸣潮|鳴潮|明日方舟|三角洲行动|第五人格|恋与深空|暗区突围|蛋仔派对',re.I)
DESKTOP = re.compile(r'(?<![a-z0-9])PC(?![a-z0-9])|Steam|Epic Game|GOG\b|Xbox|PS[345](?![0-9])|Nintendo|Switch|PlayStation|主机|主機|单机|微软商店|电脑端|WeGame|Windows|任天堂|掌机',re.I)

def game_allowed(text, official=False):
    return not MOBILE.search(text) and (official or bool(DESKTOP.search(text)))

def short(text, limit=110):
    s=clean(text,600)
    if len(s)<=limit:return s
    stop=max(s.rfind(p,0,limit) for p in '。！？')
    return s[:stop+1] if stop>25 else s[:limit].rstrip('，、。；：')+'…'

class Anchors(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows=[]
        self.link=None
    def handle_starttag(self,tag,attrs):
        if tag=='a':
            self.link=dict(attrs)
            self.text=[]
    def handle_data(self,data):
        if self.link is not None:self.text.append(data)
    def handle_endtag(self,tag):
        if tag=='a' and self.link is not None:
            self.rows.append((self.link.get('href') or '',clean(''.join(self.text)) or clean(self.link.get('title'))))
            self.link=None

def parse_page(kind,html):
    if kind=='pc':
        for block in re.split(r'<li\b',html,flags=re.I)[1:]:
            row=block.split('</li>')[0]
            if 'class="miaoshu"' not in row:continue
            title=re.search(r'<a\s+[^>]*href="([^"]+)"[^>]*class="bt"[^>]*>(.*?)</a>',row,re.S)
            date=re.search(r'class="time">([0-9: -]+)<',row)
            desc=re.search(r'class="miaoshu">(.*?)</div>',row,re.S)
            if not(title and date and desc):continue
            link,name=title.groups()
            if not re.fullmatch(r'/news/\d{6}/\d+\.html',urlsplit(link).path):continue
            text=clean(name+' '+desc[1],3000)
            if game_allowed(text):
                yield link,name,short(desc[1]),date[1],None
    elif kind=='soon':
        marker=re.search(r'\bvar\s+data_x\s*=\s*',html)
        if not marker:return
        data,_=json.JSONDecoder().raw_decode(html[marker.end():])
        for x in data['data']:
            date=dt.datetime.fromtimestamp(int(x['onlinedate']),TZ).date().isoformat()
            if date<=now().date().isoformat():continue
            directors='、'.join(clean(v.get('title')) for v in x.get('direct') or [])
            summary=('导演 '+directors+'。' if directors else '')+short(x.get('description'),66)
            yield '/mdb/film/'+str(int(x['filmid']))+'/',x['title'],summary,now().date().isoformat(),date
    elif kind=='hot':
        for row in html.split('class="des-mod"')[1:]:
            title=re.search(r'href="(/mdb/film/\d+/)"[^>]*>([^<]+)</a>',row)
            date=re.search(r'(\d{4}-\d\d-\d\d)上映',row)
            people=[]
            for field in ('director','actor'):
                m=re.search(r'<p class="'+field+r'">(.*?)</p>',row,re.S)
                if m:people.append(clean(m[1],64))
            if title and date and date[1]<=now().date().isoformat():
                yield title[1],title[2],' · '.join(people),now().date().isoformat(),date[1]
    elif kind=='novel':
        for row in html.split('</li>'):
            m=re.search(r'''href=['"](/n1/\d{4}/\d{4}/c[\d-]+\.html)['"][^>]*>([^<]+)</a>\s*</span>\s*<em>(\d{4}-\d\d-\d\d)</em>''',row)
            if m:
                source,_,name=m[2].rpartition('｜')
                if '目录' in name or not name:continue
                guide='节选' if '节选' in name else '小说'
                yield m[1],name,('选自'+source+'。' if source else '')+'在中国作家网阅读'+guide+'。',m[3],None
    elif kind=='film':
        p=Anchors()
        p.feed(html)
        for href,title in p.rows:
            m=re.fullmatch(r'/news/(\d{4})(\d\d)(\d\d)/\d+\.shtml',urlsplit(href).path)
            if m and len(title)>=8 and re.search(r'电影|影片|票房|导演|定档|上映|预告|海报|首映|影展|影节|银幕|院线|新片|开机|杀青|影厅|剧照|影评|片场|动画片',title):
                yield href,title,'','-'.join(m.groups()),None

def collect_source(source,fetcher):
    category,name,url,kind=source
    if kind in ('rss','ps'):
        raw=fetcher.fetch({'name':name,'url':url})
        rows=[(a['sources'][0]['url'],a['title'],short(a['summary']),a['publishedAt'],None)
              for a in raw if kind!='ps' or game_allowed(a['title']+' '+a['summary'],True)]
    else:
        data=fetcher.transport(url)
        if data.startswith(b'\x1f\x8b'):
            import gzip,io
            with gzip.GzipFile(fileobj=io.BytesIO(data)) as f:data=f.read(6*1024*1024+1)
        if len(data)>6*1024*1024:raise ValueError('Page too large')
        rows=parse_page(kind,data.decode('utf-8-sig'))
    result={}
    for href,title,summary,when,release in rows:
        link=safe_url(urljoin(url,href))
        if not link or urlsplit(link).hostname!=urlsplit(url).hostname:continue
        try:
            date=dt.datetime.fromisoformat(when)
            if date.tzinfo is None:date=date.replace(tzinfo=TZ)
        except ValueError:continue
        if date>now()+dt.timedelta(minutes=5) or date.date()<now().date()-dt.timedelta(days=90):continue
        key='section-'+hashlib.sha256(canonical(link).encode()).hexdigest()[:24]
        result[key]={'id':key,'title':clean(title,140),'company':name,'category':category,'channel':'section',
                     'summary':clean(summary,180),'eventDate':date.astimezone(TZ).date().isoformat(),
                     'publishedAt':date.isoformat(),'sources':[{'title':name,'url':link}]}
        if release:result[key]['releaseDate']=release
    if not result:raise ValueError('No current entries')
    return list(result.values())

def update(previous, sources=SOURCES, fetcher=None, gate=None):
    if gate is None and fetcher is None:
        gate=Gate(previous.get('articles',[]),references())
    fetcher=fetcher or FeedFetcher()
    existing=previous.get('articles',[])
    def reviewed(source):
        rows=collect_source(source,fetcher)
        _,name,url,kind=source
        if gate and kind in ('ps','rss','film','pc'):
            return gate.select(rows,name,url,kind=='ps')
        return rows
    health=[]
    results={}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        tasks=[(s,pool.submit(reviewed,s)) for s in sources]
        for (category,name,_,kind),task in tasks:
            old=[a for a in existing if a['company']==name and a['eventDate']>=(now().date()-dt.timedelta(days=90)).isoformat()]
            review_news=gate and kind in ('ps','rss','film','pc')
            if review_news:old=[a for a in old if keep_prior(a)]
            info={'name':name,'checkedAt':stamp(),'ok':False,'count':0}
            try:
                fresh=task.result()
                info.update(ok=True,count=len(fresh))
                if kind in ('hot','soon'):old=[]
                if review_news:old=[a for a in old if not is_recent(a)]
            except Exception as e:
                fresh=[]
                info['error']=type(e).__name__
            health.append(info)
            grouped={a['id']:a for a in old+fresh}
            for a in sorted(grouped.values(),key=lambda a:a['publishedAt'],reverse=True)[:120]:
                if kind=='soon' and a['releaseDate']<=now().date().isoformat():continue
                if kind in ('pc','ps') and not game_allowed(a['title']+' '+a['summary'],True):continue
                if a['id'] in results and not info['ok']:continue
                results[a['id']]=a
    return {'generatedAt':stamp(),'sources':health,'articles':list(deduplicate(results.values())),'review':gate.stats if gate else {}}

if __name__=='__main__':
    previous=json.loads(TARGET.read_text()) if TARGET.exists() else {}
    result=update(previous)
    tmp=TARGET.with_suffix('.tmp')
    tmp.write_text(json.dumps(result,ensure_ascii=False,indent=2))
    tmp.replace(TARGET)
    for row in result['sources']:print(row['name'],row['count'],row.get('error',''))
