"""Build the short-story shelf from selected originals on Chinese Wikisource.

Run python3 scripts/story_texts.py, or --refresh to replace cached pages.
--offline rebuilds from a local cache. Review the resulting diff before publishing.
No generated summaries: every preview is a passage of its own source. Reuse the
text under https://creativecommons.org/licenses/by-sa/4.0/ (Chinese Wikisource
contributors). Each entry carries its source page and revision, with sections
identified by the original anchors. Only the named stories in each collection
are in scope. Never fall back to replaying an entire volume.
"""

import argparse
import hashlib
import json
import re

import classic_loader as ws

OUT = ws.ROOT / 'site/story-texts.js'
CACHE = ws.ROOT / 'work/r18/stories'
HEADER = """// Chinese Wikisource contributors · CC BY-SA 4.0
// https://creativecommons.org/licenses/by-sa/4.0/
// Simplified Chinese view, prose reflowed, notes and navigation removed.
// Each work credits the author, source page and revision. See scripts/story_texts.py.
'use strict';
window.RizhiStoryTexts = """
# The collection uses 示衆 with 衆. 示眾 resolves to a poem by another author.
XUN = [
    ('彷徨', '白话小说', '在酒樓上 祝福 幸福的家庭 示衆 肥皂 弟兄 離婚 孤獨者 傷逝_(魯迅) 長明燈 高老夫子'),
    ('故事新编', '白话小说', '鑄劍 奔月 補天'),
    (
        '朝花夕拾',
        '散文随笔',
        '從百草園到三味書屋 阿長與山海經 五猖會 無常 藤野先生 父親的病 狗·貓·鼠 范愛農 二十四孝圖 瑣記',
    ),
    (
        '野草',
        '散文随笔',
        '風箏 立論 聰明人和傻子和奴才 影的告別 死火 秋夜_(魯迅) 雪_(魯迅) 好的故事 一覺 臘葉 求乞者 狗的駁詰',
    ),
]
ESSAYS = [
    ('朱自清', '背影 荷塘月色 匆匆 溫州的蹤跡 槳聲燈影裏的秦淮河'),
    ('许地山', '落花生_(許地山)'),
    ('徐志摩', '翡冷翠山居閒話 想飛 我所知道的康橋'),
]
TANG = {
    '枕中記': '沈既济',
    '虯髯客傳': '杜光庭',
    '柳毅傳': '李朝威',
    '南柯太守傳': '李公佐',
    '李娃傳': '白行简',
}
CASES = ['049', '055', '044', '050', '056', '078', '073', '091', '012', '009']
# Distinct from the chapters on the classics shelf.
GHOSTS = {
    '第05卷': '赵城虎 义犬 骂鸭 螳螂捕蛇 武技 酒虫 木雕美人 莲花公主 绿衣女',
    '第06卷': '狼三则 山市 美人首 铁布衫法 大力将军 乱离二则 豢蛇 山神 吴门画工',
    '第07卷': '镜听 小翠 颠道人 龙戏蛛 宦娘 冤狱',
    '第08卷': '画马 梦狼 象 负尸 医术 司文郎 诗谳',
    '第09卷': '大鼠 王子安 牧竖 鸟语 药僧 红毛毡',
    '第10卷': '席方平 曹操冢',
    '第11卷': '黄英 石清虚 香玉',
}
HUMOUR = {
    '術業部': '讳输棋 冥王访名医 写真 锯箭竿 裁缝 好棋 卖淡酒 不著',
    '譏刺部': '祝寿 猫逐鼠 讥人弄乖 搬是非 相称 性不饮 心狠',
    '貧窶部': '遇偷 坐椅子 拘债精 梦还债 扛欠户 羞见贼 借债 望包荒',
}


def source(html):
    # A page may have an empty text-quality widget with its own mw-parser-output.
    body = html.split('id="mw-content-text"', 1)[-1]
    if 'footer-info-copyright' not in body or 'BY-SA' not in body:
        raise ValueError('未找到来源署名信息')
    return body


def metadata(html):
    revision = re.search(r'"wgRevisionId":(\d+)', html)
    if not revision:
        raise ValueError('缺少原页修订号')
    return int(revision[1])


def passage(item):
    parts = [line for line in item['text'].splitlines() if len(line) > 6]
    first = parts[0] if parts else item['text']
    if len(first) <= 42:
        return first
    mark = re.search('[。！？；]', first[15:41])
    if mark:
        n = mark.end() + 15
        return first[: n + int(first[n] in '」”’』')]
    return first[:40].rstrip('，、') + '…'


def entry(original, author, work, genre, html):
    link = original['url']
    key = hashlib.sha256(link.encode()).hexdigest()[:16]
    return {
        'id': f'text-{key}',
        'title': original['title'],
        'genre': genre,
        'author': author,
        'collection': work,
        'source': ws.SOURCE,
        'url': link,
        'revision': metadata(html),
        'teaser': passage(original),
        'text': original['text'],
    }


def single(get, page, author, book, genre, title=''):
    html = get(page)
    body = source(html)
    if not title:
        heading = re.search(r'<title>([^<]+?) - 维基文库', html)
        if not heading or f'title="Author:{author}' not in body or '公有领域' not in body:
            raise ValueError('请核对作者、标题和公版信息 ' + page)
        title = heading[1].split(' (')[0]
    elif title not in body[:2500] or book not in body[:2500]:
        raise ValueError('目录和正文不匹配 ' + page)
    lines = [line for _, _, line in ws.TextBlocks(body, 'mw-parser-output').blocks]
    if len(''.join(lines)) < 200:
        raise ValueError('正文过短 ' + page)
    return entry(ws.chapter('short', page, title, lines), author, book, genre, html)


def collect(get):
    for book, genre, pages in XUN:
        for page in pages.split():
            yield single(get, page, '鲁迅', book, genre)
    for author, pages in ESSAYS:
        for page in pages.split():
            yield single(get, page, author, author + '散文', '散文随笔')
    for page, author in TANG.items():
        yield single(get, page, author, '唐传奇', '唐传奇')
    directory = source(get('包公案'))
    if '无名氏' not in directory:
        raise ValueError('请核对包公案版本')
    for index in CASES:
        page = '包公案/' + index
        title = re.search(f'title="{page}">第[^<]+则　([^<]+)<', directory)[1]
        yield single(get, page, '明代无名氏', '包公案', '公案推理', title)
    for code, work, author, genre, volumes in [
        ('liaozhai', '聊齋志異', '蒲松龄', '志怪传奇', GHOSTS),
        ('xiaolin', '笑林廣記', '游戏主人（辑）', '古代笑话', HUMOUR),
    ]:
        for volume, titles in volumes.items():
            html = get(work + '/' + volume)
            body = source(html)
            book = '聊斋志异' if code == 'liaozhai' else '笑林广记'
            if book not in body[:2500]:
                raise ValueError('卷名不符 ' + work + volume)
            for chapter in ws.selections(lambda _, text=body: text, code, work, {volume: titles}):
                yield entry(chapter, author, book, genre, html)


def publish(stories):
    if len(stories) < 60 or len({s['title'] for s in stories}) != len(stories):
        raise ValueError('目录过短或标题有重复')
    classics = json.loads((OUT.parent / 'classics.json').read_text())
    titles = {c['title'] for b in classics['books'] for c in b['chapters']}
    if titles & {s['title'] for s in stories}:
        raise ValueError('与经典连读篇目重复')
    source_text = HEADER + json.dumps(stories, ensure_ascii=False, indent=2) + ';\n'
    if len(source_text.encode()) > 1_200_000:
        raise ValueError('短篇正文超过 1.2 MB，请先分卷')
    CACHE.mkdir(parents=True, exist_ok=True)
    temp = CACHE / 'story-texts.js.tmp'
    temp.write_text(source_text, encoding='utf-8')
    temp.replace(OUT)
    print(f'{len(stories)} 篇，{len(source_text.encode()):,} 字节')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group()
    options.add_argument('--refresh', action='store_true')
    options.add_argument('--offline', action='store_true')
    args = parser.parse_args()
    ws.CACHE = CACHE
    publish(list(collect(lambda page: ws.fetch(page, offline=args.offline, refresh=args.refresh))))
