"""A reviewed, attributed selection of original short fiction, CC BY-SA 3.0.

Download the public collection index once. Only use the articles listed below,
and only when the original byline, page, plain text and license can be identified.
No scripts, embeds or third-party assets are copied. The page rolls over:
keep the previous reviewed edition when an article moves to the archive.
"""
import argparse
import html
import json
import re
import time
from pathlib import Path
from urllib.request import Request,urlopen

ROOT=Path(__file__).resolve().parents[1]
INDEX='https://scp-wiki-cn.wikidot.com/short-stories'
LICENSE='https://creativecommons.org/licenses/by-sa/3.0/'
STORE=ROOT/'work/r19/sources'
# These names are reading aids by the editor. The original entries use numeric IDs.
SELECTION={
    441:('Prof_GS','未命名行星'),
    445:('xieer','实事中学'),
    436:('HF ME','穿越到阳武县'),
    437:('My dad and my shark','出轨'),
    439:('woodenwolf','冥王星前进基地'),
    434:('River_SixWater','山城细雨'),
    424:('zhengyifei','折纸'),
    428:('Thistle Kiroshi','无冬森林'),
    438:('Cassier_steady','员工休息室'),
    425:('yoshihide95744','神的偏爱'),
    420:('zhengyifei','流星'),
    407:('themangod','五月一日'),
    406:('ReoLin','清洁工'),
    396:('HanceZ','想一个数字'),
    430:('zhengyifei','坟前'),
    427:('zhengyifei','清河市'),
    410:('zhengyifei','蛋糕'),
    383:('trrew','床底下的怪物'),
    373:('Dr Aral See','黑块王国'),
}


def fetch(suffix=''):
    file = STORE/('short-stories'+suffix+'.html')
    if file.exists():
        return file.read_text()
    url = INDEX + (':' + suffix if suffix else '')
    time.sleep(1.2)
    with urlopen(Request(url,headers={'User-Agent':'RizhiEditions/1.0 (https://liltzer.github.io/ai-rizhi/)'}),timeout=22) as response:
        if response.url!=url or response.status!=200:
            raise ValueError('unexpected story page')
        text = response.read(900_000).decode()
    if not re.search(r'creativecommons.org/licenses/by-sa/3\.0/',text) or 'page-content' not in text:
        raise ValueError('cannot identify license')
    file.parent.mkdir(parents=True,exist_ok=True)
    file.write_text(text)
    return text


def plain(t):
    with_breaks=re.sub(r'(?i)<br\s*/?>|</p>|<hr\s*/?>','\n',t)
    return '\n'.join(x.replace('\xa0',' ').strip() for x in html.unescape(re.sub(r'<[^>]+>','',with_breaks)).splitlines() if x.strip())


def select(index):
    if 'creativecommons.org/licenses/by-sa/3.0/' not in index:
        raise ValueError('missing license')
    found={}
    for frag in index.partition('id="page-content"')[-1].split('<div class="list-pages-item">'):
        n=re.search(r'href="/short-stories:([0-9]+)"',frag)
        if not n or int(n[1]) not in SELECTION:
            continue
        code=n[1]
        author,title=SELECTION[int(code)]
        byline=re.search(r'作者：</strong>(.*?)</p>',frag)
        if not byline or plain(byline[1])!=author:
            raise ValueError('check author for '+code)
        chunk=frag.partition('</iframe>')[-1].split('<div class="collapsible-block">')[0]
        if re.search(r'<(?!/?(?:br|hr|p)(?:\s|>|/))',chunk.replace('</div>','')):
            raise ValueError('check markup for '+code)
        text=plain(chunk)
        if not 50<len(text)<1500 or '地点：' not in text[:90]:
            raise ValueError('check story '+code)
        found[int(code)]=dict(id='micro-'+code,title=title,author=author,text=text,url=INDEX+':'+code,
            credits='《三句话外围》· '+code+' 号\n作者 “'+author+'” · SCP 基金会中文分部\n本篇是虚构故事。标题由日知为检索添加，正文按原作分段排版。本文及整理版按 CC BY-SA 3.0 共享。')
    if found.keys()!=SELECTION.keys():
        raise ValueError('review archived posts before replacing the collection')
    return dict(id='micro',title='三句话外围',author='SCP 中文分部多位作者',genre='奇幻微小说',unit='篇',
                summary='冥王星上的撤离、穿越到秦朝的方士、离奇的办公室。短篇虚构合集，部分含惊悚情节。',
                source='SCP 基金会中文分部',url=INDEX,license='CC BY-SA 3.0',licenseURL=LICENSE,
                chapters=[found[k] for k in SELECTION])


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--check-links',action='store_true')
    args=parser.parse_args()
    book=select(fetch())
    if args.check_links:
        for ch in book['chapters']:
            info=fetch(ch['id'][6:])
            if ch['author'] not in info and ch['text'].splitlines()[1][:8] not in plain(info):
                raise ValueError('verify story page '+ch['id'])
            print(ch['id'],'checked',flush=True)
    print(len(book['chapters']),'stories')
    out=ROOT/'site/editions/micro.json'
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(book,ensure_ascii=False,separators=(',',':'))+'\n')
