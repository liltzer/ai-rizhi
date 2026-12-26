"""Make self-contained, searchable Chinese reading editions from reviewed caches.

Run edition_cache.py, open_tales.py and open_comics.py --publish first.
This assembly step uses no network.
Keep source revision IDs, original artist credits and license links in every edition.
"""
import argparse
from hashlib import sha256
import json
import re

import classic_loader as ws
from edition_cache import CACHE, CATALOG, chapter_path

SOURCE = ws.ROOT / 'site'
OUT = SOURCE / 'editions'
SYNOPSIS = {
    'laocan': '摇串铃的游医走过晚清山东，途中听说书、访案情，遇到一桩又一桩冤案。',
    'di': '狄仁杰在昌平任上查命案，从两具无名尸追查一个个疑点。',
    'sanxia': '从狸猫换太子到五鼠闹东京，包公断案，展昭、白玉堂行走江湖。',
    'fengshen': '从纣王进香到武王伐纣，哪吒、杨戬和姜子牙卷入一场神仙大战。',
    'jing': '唐敖随商船出海，见识君子国、两面国和女儿国的奇风异俗。',
    'sanguo': '从桃园结义到三分归晋，读乱世里各方势力的沉浮。',
    'xiyou': '石猴出世、大闹天宫，后来护送唐僧一路向西。',
    'moon': '一群造大炮的人想把一颗炮弹射向月球。读鲁迅翻译的早期科幻。',
    'stone': '贾宝玉下山回到人间，迎面遇上轮船、火车和晚清的新世界。',
    'nine': '一场入室劫案牵出两家的宿怨。吴趼人笔下的广东奇案。',
}


def extract(code, page, n):
    raw = ws.fetch(page, offline=True)
    html = raw.split('<div id="mw-content-text"')[-1]
    blocks = ws.TextBlocks(html, 'mw-parser-output').blocks
    # In Wikisource, previous and next headings sometimes live on the same row.
    if code == 'xiyou':
        m = re.search(r'<b>西游记</b><br\s*/?>(第[^<]+回)<br\s*/?>(.*?)<br', html, re.S)
        caption = m[1] + '　' + m[2] if m else ''
    elif code == 'fengshen':
        m = re.search(r'封神演义</a></b><br\s*/?>(.*?)<br', html, re.S)
        caption = m[1] if m else ''
    else:
        rows = re.findall(r'<td [^>]*width:70%; text-align:center[^>]*>(.*?)</td>', html, re.S)
        caption = next((cell for cell in rows if '第' in cell and '回' in cell), '')
    title = ''
    if caption:
        bits = ws.TextBlocks('<div class="caption"><p>' + caption + '</p></div>', 'caption')
        title = '　'.join(' '.join(v for _, _, v in bits.blocks).split())
    if not title or len(title) > 72 or '回' not in title:
        raise ValueError('check chapter title ' + title)
    lines = [line for tag, _, line in blocks if not(tag in ('h2','h3') and line.startswith('第') and '回' in line)]
    if not lines or len(''.join(lines)) < 500:
        raise ValueError('check body length')
    item = ws.chapter(code, page, title, lines, number=n)
    item['revision'] = int(re.search(r'"wgRevisionId":(\d+)', raw)[1])
    return item


def volume(data, partial=False):
    code, title, author, genre, template, count=data
    chapters=[]
    issues=[]
    seen=set()
    for n in range(1,count+1):
        page = chapter_path(template,n)
        try:
            chapter=extract(code,page,n)
            if chapter['text'] in seen:
                raise ValueError('duplicate chapter')
            chapters.append(chapter)
            seen.add(chapter['text'])
        except FileNotFoundError:
            if partial:
                break
            issues.append((n, 'missing'))
        except ValueError as e:
            issues.append((n, str(e)[:56]))
            if partial:
                break
    if issues:
        print(code, 'CHECK', len(issues), issues[:6])
    if not chapters or len(chapters)!=count and not partial:
        return None
    sizes = [len(c['text']) for c in chapters]
    print(code, len(chapters), min(sizes), max(sizes), sum(sizes))
    return dict(id=code,title=title,author=author,genre=genre,source=ws.SOURCE,
                license='CC BY-SA 4.0',licenseURL='https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans',
                url=ws.url(template.split('/')[0]),summary=SYNOPSIS[code],chapters=chapters)


def publish(titles):
    idx=[]
    for book in titles:
        chapters=book['chapters']
        body=json.dumps(book, ensure_ascii=False, separators=(',',':'))+'\n'
        if not book.get('collection'):
            (OUT/(book['id']+'.json')).write_text(body,encoding='utf-8')
        meta={k:book[k] for k in ('id','title','author','genre','summary','source')}
        if 'pages' in chapters[0]:
            meta.update(kind='comic',cover=chapters[0]['pages'][0]['file'])
        else:
            meta.update(kind='novel')
        if book.get('collection'):
            meta['collection']=book['collection']
        meta['unit']=book.get('unit','话' if meta['kind']=='comic' else '回')
        if any('author' in ch for ch in chapters):
            meta['bylines']=[ch.get('author','') for ch in chapters]
        meta.update(count=len(chapters),version=sha256(body.encode()).hexdigest()[:12],titles=[ch['title'] for ch in chapters])
        idx.append(meta)
    (SOURCE / 'shelf-list.js').write_text("'use strict';\nwindow.RIZHI_SHELF = "+json.dumps(idx,ensure_ascii=False,indent=2)+';\n',encoding='utf-8')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true',help='inspect cached chapters, do not publish')
    args=parser.parse_args()
    ws.CACHE=CACHE
    books=[volume(data,args.check) for data in CATALOG]
    if not args.check:
        if any(b is None for b in books):
            raise SystemExit('incomplete editions')
        comics=[json.loads((OUT/(name+'.json')).read_text()) for name in ('pepper','xkcd')]
        order=['moon','nine','sanxia','xiyou','stone','di','jing','sanguo','fengshen','laocan']
        micro=json.loads((OUT/'micro.json').read_text())
        novels=sorted(books,key=lambda b:order.index(b['id']))
        novels.insert(1,micro)
        older=json.loads((SOURCE/'classics.json').read_text())['books']
        for b in older:
            if b['title'] not in {n['title'] for n in novels}:
                novels.append(dict(b,id='volume-'+b['title'],unit='篇',collection='classics'))
        publish(novels+comics)
