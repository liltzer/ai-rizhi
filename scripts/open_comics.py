"""Reviewable import of licensed Chinese comics, original files and credits.
Run manually. All network targets must be on the publishers' HTTPS hosts.
"""
import argparse
import concurrent.futures as futures
import html
import json
import re
import struct
import time
from pathlib import Path
from urllib.parse import urlsplit, quote
from urllib.request import Request, urlopen

BASE = Path(__file__).resolve().parents[1]
CACHE = BASE / 'work/r19/comic-cache'
OUT = BASE / 'site/editions'
PC = 'https://www.peppercarrot.com'
XK = 'https://xkcd.com.cn'
HOSTS = {'www.peppercarrot.com','xkcd.com.cn','www.xkcd.com.cn','imgs.xkcd.com.cn'}
# Readable individual strips and short series. This list does not ingest unknown future releases.
STRIPS = [353, 225, 1915, 2024, 77, 221, 99, 2026, 2020, 2019, 231, 74, 66, 45, 26,
          21, 12, 10, 249, 235, 226, 117, 88, 87, 71, 59, 52, 40, 35, 34,
          28, 20, 14, 6, 4, 3, 2, 1, 11, 22, 25, 31]


def read(url, file):
    def allowed(u):
        p = urlsplit(u)
        return p.scheme == 'https' and p.netloc in HOSTS and '..' not in p.path
    if not allowed(url):
        raise ValueError('untrusted source')
    if file.exists():
        return file.read_bytes()
    file.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(3):
        try:
            time.sleep(.45 + attempt * 2)
            with urlopen(Request(url, headers={'User-Agent': 'RizhiEditions/1.0 (https://liltzer.github.io/ai-rizhi/)'}), timeout=25) as r:
                if not allowed(r.url):
                    raise ValueError('redirect')
                data = r.read(12_000_001)
                if len(data) > 12_000_000 or not data:
                    raise ValueError('size')
                if file.suffix != '.html':
                    dimensions(data)
                elif b'<html' not in data.lower():
                    raise ValueError('not HTML')
                file.write_bytes(data)
                return data
        except OSError as exc:
            if attempt == 2 or getattr(exc, 'code', 0) in (403, 404, 429):
                raise


def dimensions(data):
    if data.startswith((b'GIF87a', b'GIF89a')) and data.rstrip().endswith(b';'):
        return struct.unpack('<HH', data[6:10])
    if data.startswith(b'\x89PNG\r\n\x1a\n') and b'IEND' in data[-40:]:
        return struct.unpack('>II', data[16:24])
    if data.startswith(b'\xff\xd8') and data.rstrip().endswith(b'\xff\xd9'):
        i = 2
        while i+9 <= len(data) and data[i] == 255:
            if data[i+1] in (192, 193, 194):
                h,w = struct.unpack('>HH', data[i+5:i+9])
                return w,h
            i += 2 + int.from_bytes(data[i+2:i+4], 'big')
    raise ValueError('invalid image')


def page(url, rel):
    data = read(url, CACHE / rel)
    w,h = dimensions(data)
    if not (100 <= w <= 6000 and 1 <= h <= 16000):
        raise ValueError('unreadable page')
    return {'file':rel, 'w':w, 'h':h, 'original':url}


def attribution(doc):
    if 'creativecommons.org/licenses/by/4.0/' not in doc:
        raise ValueError('missing license')
    credit = doc.split('署名给：',1)[-1].split('注意：根据',1)[0]
    if not 20 < len(credit) < 9000:
        raise ValueError('unrecognised credits')
    credit = html.unescape(re.sub(r'<[^>]*>','',re.sub(r'<br\s*/?>','\n',credit)))
    if '[中文]' not in credit or 'David Revoy' not in credit:
        raise ValueError('missing Chinese or artist credits')
    return '\n'.join(' '.join(t.split()) for t in credit.splitlines() if t.strip())


def pepper():
    url = PC+'/cn/webcomics/peppercarrot.html'
    index = read(url,CACHE/'pepper.html').decode()
    titles = re.findall(r'<figcaption><a href="https://www\.peppercarrot\.com/cn/webcomic/(ep(\d+)_[-\w]+)\.html">([^<]+)</a>',index)
    if len(titles)<39:
        raise ValueError('missing table of contents')
    result = []
    for slug,num,title in sorted(titles)[:39]:
        try:
            origin = PC+'/cn/webcomic/'+slug+'.html'
            credit = PC+'/cn/webcomic-sources/'+slug+'__files.html'
            credits = attribution(read(credit,CACHE/(num+'-license.html')).decode())
            doc = read(origin,CACHE/(num+'-read.html')).decode()
            frames = re.findall(r'<img [^>]*?src="('+re.escape(PC+'/0_sources/'+slug+'/low-res/')+r'cn_Pepper-and-Carrot_by-David-Revoy_E'+num+r'P(\d+)\.(?:jpg|gif|png))"',doc)
            frames = list(dict.fromkeys((int(n),src) for src,n in frames if int(n)>0))
            if len(frames)<2 or [i for i,_ in frames] != list(range(1,len(frames)+1)):
                raise ValueError('page order')
            pages = [page(src,f'pepper/{num}-{n:02d}'+Path(src).suffix) for n,src in frames]
            if pages[-1]['h'] < 50:
                pages.pop()
            if not pages or min(i['h'] for i in pages) < 50:
                raise ValueError('unexpected blank page')
            print('pepper',num,len(pages),flush=True)
            result.append(dict(id='pepper-'+num,title=html.unescape(title),url=origin,creditURL=credit,credits=credits,pages=pages))
        except Exception as e:
            print('Failed pepper',num,str(e)[:100],flush=True)
            if getattr(e,'code',0) == 429:
                break
    return dict(id='pepper',title='小辣椒与萝卜头',author='David Revoy',genre='奇幻冒险',source='Pepper&Carrot 中文版',
                license='CC BY 4.0',licenseURL='https://creativecommons.org/licenses/by/4.0/',url=url,
                summary='小女巫和橘猫住在森林边的屋子里。第一话，从一瓶飞行魔药开始。',chapters=result)


def xkcd():
    index = read(XK+'/archive',CACHE/'xkcd.html').decode()
    titles = dict(re.findall(r'href="/(\d+)" title="[0-9-]+">([^<]+)</a>',index))
    episodes = []
    for number in STRIPS:
        num = str(number)
        try:
            origin = XK+'/'+num+'/'
            doc = read(origin,CACHE/('x'+num+'.html')).decode()
            if 'creativecommons.org/licenses/by-nc/2.5/' not in doc:
                raise ValueError('missing permission')
            path = re.search(r'id="comic">\s*<img src="(?:https?:)?//imgs.xkcd.com.cn/comics/([a-zA-Z0-9_. ()-]+\.(?:png|jpg))"',doc)
            if not path:
                raise ValueError('unknown file')
            image = page('https://imgs.xkcd.com.cn/comics/'+quote(path[1],safe='()'),'xkcd/'+num+Path(path[1]).suffix)
            episodes.append(dict(id='xkcd-'+num,title='#'+num+'　'+html.unescape(titles[num]),url=origin,creditURL='https://xkcd.com/'+num+'/',
                                 credits='Randall Munroe · xkcd.com\n简体中文 · xkcd.com.cn 汉化小站',pages=[image]))
        except Exception as e:
            print('Failed xkcd',num,str(e)[:90],flush=True)
            if getattr(e,'code',0)==429 or (number == STRIPS[2] and not episodes):
                break
    return dict(id='xkcd',title='xkcd 漫画选',author='Randall Munroe',genre='科学幽默',source='xkcd.com.cn 汉化小站',url=XK+'/about',
                license='CC BY-NC 2.5',licenseURL='https://creativecommons.org/licenses/by-nc/2.5/',
                summary='几笔画出一个程序员的日常，也画猫、数学和不太靠谱的生活小窍门。',chapters=episodes)


def publish(book):
    directory = OUT / book['id']
    directory.mkdir(parents=True,exist_ok=True)
    for ch in book['chapters']:
        for image in ch['pages']:
            (OUT / image['file']).write_bytes((CACHE / image['file']).read_bytes())
    path = directory.with_suffix('.json')
    path.write_text(json.dumps(book,ensure_ascii=False,indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--publish',action='store_true')
    args = parser.parse_args()
    CACHE.mkdir(parents=True,exist_ok=True)
    with futures.ThreadPoolExecutor(2) as pool:
        jobs = [pool.submit(f) for f in (pepper,xkcd)]
        for job in futures.as_completed(jobs):
            book = job.result()
            print(book['title'],len(book['chapters']),flush=True)
            (CACHE/(book['id']+'.json')).write_text(json.dumps(book,ensure_ascii=False,indent=2))
            if args.publish:
                expected=39 if book['id']=='pepper' else len(STRIPS)
                if len(book['chapters'])!=expected:
                    raise ValueError('review incomplete collection first')
                publish(book)
