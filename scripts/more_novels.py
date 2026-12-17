"""Public publisher indexes only. No chapter requests or reader configuration."""

import json
import re
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from core import clean
from qimao_feeds import NOISE, hook

K17 = 'https://www.17k.com'
HONG = 'https://www.hongxiu.com'
XIAO = 'https://www.xxsy.net'
SHU = 'https://www.shuqi.com'

SOURCES = [
    ('17K·男生月点击', K17 + '/all/book/2_0_0_0_0_3_0_0_1.html'),
    ('红袖·点击榜', HONG + '/category/f1_f1_f1_f1_f1_f1_17_1'),
    ('潇湘·完结榜', XIAO + '/rank/finish'),
    ('书旗·编辑精选', SHU + '/'),
]

_GENRES = {
    '历史穿越': '历史',
    '架空历史': '历史',
    '历史传奇': '历史',
    '侦探推理': '悬疑',
    '时空穿梭': '科幻',
    '未来幻想': '科幻',
    '末世危机': '科幻',
    '异界大陆': '玄幻',
    '东方玄幻': '玄幻',
    '西方奇幻': '奇幻',
    '洪荒封神': '仙侠',
    '悬疑侦探': '悬疑',
    '都市异能': '都市',
    '都市生活': '都市',
    '都市激战': '都市',
    '现实题材': '现实',
}
_UNSAFE = re.compile(
    r'加群|二维码|关注我|书友群|吹牛逼|剥光|勾搭|开更|新文|有售|热播|新作|肉文|催更|完本感言|新书|微信|群号|www\.|[�<>]'
)
# Short original notes matched to book IDs, not a selection or a fixed ranking.
_NOTES = {
    (K17, '1398783'): '灵根、灵血、灵骨都被夺走，龙尘唯一能依仗的，是记忆里一手炼丹的本事。',
    (K17, '3583700'): '任也坐了三年半牢，来访的陌生人说，参加一场可能送命的游戏，他就能出去。',
    (K17, '3377676'): '秦飞得到了一双不同寻常的眼睛，行医和习武都因此有了转机。',
    (K17, '3038645'): '灾变后，一个青年独自穿过漫天黄沙，到物资匮乏的九区找活路。',
    (K17, '3660623'): '带着兄弟的骨灰返乡安葬，死里逃生的年轻人发现，故友一家还在受人欺凌。',
    (K17, '3639849'): '怪事接二连三，连埋在地下多年的干尸都沾了灵气，活了过来。',
    (HONG, '30836109407222509'): '八岁时，她被扔进了旧陵沼。传说中，这片沼泽一直受着诅咒。',
    (
        XIAO,
        '22312481000716402',
    ): '鉴镜里出现传说中的独凤，众人为相府三小姐欢呼，一个平凡姑娘却低头看向自己的手。',
    (XIAO, '13413580603080804'): '禾晏代兄出征多年，等到兄长病愈，她却得卸甲归家嫁人。',
    (XIAO, '15956427005094404'): '出生时被抱错的侯府千金在农家长大，婚事没人上门，夫君倒是路上捡来的。',
    (XIAO, '16792364604322104'): '镇国公府曾一朝覆灭，重来一世，白家长女白卿言决心守住这个家。',
    (XIAO, '3756419904698201'): '一道赐婚诏书把名声不佳的千金和病弱的王爷凑到一起，两人各有打算。',
    (XIAO, '15347922504951504'): '温暖穿来时，全家只能住草棚，邻居们都觉得他们熬不过这个冬天。',
    (SHU, '8825548'): '楚恒接了笔玩具订单，顾客却要求战机模型能隐形。这样的玩具怎么造？',
    (SHU, '8809332'): '灾荒年间和母亲走散，宋瑶只能跟着三个没有血缘关系的哥哥上山找吃的。',
    (SHU, '8829557'): '别人的领地有巨龙和天使，只有哥布林的领主却想出了扩充兵种的新办法。',
    (SHU, '8802670'): '在异兽横行的世界，李牧开启了先贤的神墓，发现可以从中学到失传的武艺。',
    (SHU, '8819476'): '陈晗知道游戏《末日黎明》即将变成现实，抢在充值通道关闭前开始囤物资。',
    (SHU, '8790111'): '柳杏儿被送去给陈虎抵债，村里人都怕他，她却敢当街拧他的耳朵。',
    (K17, '3669552'): '妻子盼他考个功名保住家业，哪知道这位赘婿上辈子是研究历史的博士。',
    (K17, '3653802'): '别人争抢屠龙刀时，他只想拿走《九阳真经》。穿进倚天的世界，他有用不完的时间。',
    (K17, '3670690'): '天庭四位将君褪去仙身，结伴西行，要在灵山寻回一只失落的指南盘。',
    (K17, '83528'): '和独孤求败一战后，快剑高手剑尘再睁眼，已经到了一个陌生的世界。',
    (K17, '3661935'): '天帝挑出十二只灵兽当生肖守护神，各自镇守一条支脉，护住人间的气运。',
    (K17, '3597196'): '从人间疾苦中摸索成仙之路，再借阴阳变化窥探天机。',
    (K17, '3660688'): '一次科学实验，牵出一场跨越时空、与仙族有关的冒险。',
    (SHU, '8822033'): '林东正要卖厂给父亲筹医药费，意外拿到一份手机图纸。这工厂还有救吗？',
    (HONG, '29754400704255704'): '师父把闯祸精江离声送去昆仑学规矩，偏偏昆仑有两样宝贝最怕她碰。',
    (XIAO, '24078177401403004'): '重来一次，温凝打定主意装成裴宥最讨厌的样子，好让自己能另选夫婿。',
    (SHU, '8910358'): '李渡拿五十年寿命换来一次转职机会，却发现新学的技能也要用命换。',
    (SHU, '8872135'): '刚入宫就因家世失宠，江云娆乐得清闲，直到皇后突然点名让她去见皇帝。',
}


def _element(block, tag, cls):
    match = re.search(rf'<{tag}\b[^>]*\bclass="{cls}"[^>]*>(.*?)</{tag}>', block, re.S)
    return match[1] if match else ''


def _record(base, code, title, author, genre, status, intro, length, *, tag='', date='', latest=''):
    title, author, genre = clean(title), clean(author), clean(genre)
    if not re.fullmatch(r'[0-9]{1,23}', code) or not title or not author or not genre:
        return None
    if status not in ('连载中', '已完结') or NOISE.search(title) or _UNSAFE.search(title + author):
        return None
    kind = _GENRES.get(genre, genre)
    if not re.fullmatch(r'\d+(?:\.\d+)?万?字', length):
        length = ''
    summary = _NOTES.get((base, code)) or hook(intro)
    if not summary or _UNSAFE.search(summary):
        return None
    url = base + '/book/' + code + ('.html' if base in (K17, SHU) else '')
    return dict(
        url=url,
        title=title,
        author=author,
        kind=kind,
        tag=tag or (genre if genre != kind else ''),
        length=length,
        status=status,
        date=date,
        summary=summary,
        latest='' if NOISE.search(latest) or _UNSAFE.search(latest) else latest,
    )


def _k17(page):
    for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>', page, re.S):
        cells = {n: value for n, value in re.findall(r'<td class="td(\d)"[^>]*>(.*?)</td>', row, re.S)}
        link = re.search(
            r'<a\b[^>]*\bhref="(?:https:)?//www\.17k\.com/book/([0-9]+)\.html"[^>]*>([^<]+)</a>',
            cells.get('3', ''),
        )
        if not link:
            continue

        def cell(index):
            return clean(cells.get(str(index), ''))

        desc = re.search(r'<p>\s*简介：\s*<a\b[^>]*>(.*?)</a>', row, re.S)
        date = re.match(r'\d{4}-\d{2}-\d{2}', cell(7))
        yield _record(
            K17,
            link[1],
            link[2],
            cell(6),
            cell(2).strip('[] '),
            {'连载': '连载中', '完本': '已完结'}.get(cell(8)),
            desc[1] if desc else '',
            cell(5) + '字',
            date=date[0] if date else '',
            latest=cell(4),
        )


def _hong(page):
    for row in re.findall(r'<li>(.*?)</li>', page, re.S):
        link = re.search(r'<h3>\s*<a href="/book/([0-9]+)"[^>]*>([^<]+)</a>', row)
        if not link:
            continue
        yield _record(
            HONG,
            link[1],
            link[2],
            _element(row, 'a', 'default'),
            _element(row, 'span', 'org'),
            clean(_element(row, 'span', 'pink')),
            _element(row, 'p', 'intro'),
            clean(_element(row, 'span', 'blue')).removesuffix('字') + '字',
        )


def _xiao(page):
    # Only the publisher's finish chart guarantees completion.
    if not re.search(r'<title[^>]*>[^<]*完结榜', page, re.I):
        return
    for code, body in re.findall(r'<a\b[^>]*\bhref="/book/([0-9]+)"[^>]*>(.*?)</a>', page, re.S):
        title = re.search(r'<div class="text-t34[^"]*"[^>]*>([^<]+)</div>', body) or re.search(
            r'<img\b[^>]*\balt="([^"]+)"', body
        )
        meta = clean(_element(body, 'div', 'row1')).split('·')
        if not title or len(meta) != 4:
            continue
        author, length, category, _ = map(str.strip, meta)
        genre, _, tag = category.partition('/')
        yield _record(
            XIAO,
            code,
            title[1],
            author,
            genre,
            '已完结',
            _element(body, 'p', 'row2 mt-auto'),
            length,
            tag=tag,
        )


def _shu(page):
    # Read only the publisher's JSON object. Never evaluate JavaScript.
    raw = page.partition('window.__INITIAL_STATE__=')[2].lstrip()
    data, _ = json.JSONDecoder().raw_decode(raw)
    for module in data['modules']:
        block = module.get('data') or {}
        if block.get('title') not in ('金榜好书', '男频好书', '女频好书'):
            continue
        for book in block.get('books', []):
            code = str(book.get('bookId', ''))
            if f'href="/book/{code}.html"' not in page:
                continue
            yield _record(
                SHU,
                code,
                book.get('bookName'),
                book.get('authorName'),
                book.get('firstClassName'),
                {'1': '连载中', '2': '已完结'}.get(str(book.get('state'))),
                book.get('desc') or book.get('intro') or '',
                str(book.get('wordCount', '')) + '字',
                tag=book.get('className') or '',
            )


_PARSERS = {K17: _k17, HONG: _hong, XIAO: _xiao, SHU: _shu}


def parse(url, page):
    parser = _PARSERS['https://' + urlsplit(url).netloc]
    books = {}
    for item in parser(page):
        if item:
            books.setdefault(item['url'], item)
    return list(books.values())


def fetch(name, url):
    if (name, url) not in SOURCES:
        raise ValueError('unknown source')
    request = Request(url, headers={'User-Agent': 'AI-Rizhi/1.0 (+https://liltzer.github.io/ai-rizhi/)'})
    with urlopen(request, timeout=12) as response:
        if response.url != url:
            raise ValueError('unexpected publisher redirect')
        body = response.read(1_500_001)
    if len(body) > 1_500_000:
        raise ValueError('large response')
    return parse(url, body.decode('utf-8'))
