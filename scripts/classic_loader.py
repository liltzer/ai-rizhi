"""Build the on-site classics shelf from curated public-domain Chinese works.

Run manually with python3 scripts/classic_loader.py. Add reviewed titles to the
lists below to extend the shelf, or use --through 23 for more of Journey to the
West. The first run fetches missing pages, --refresh updates cached HTML and
--offline never uses the network. Keep the attribution, links and modification
notice with each reading. The source is the simplified Wikisource view, with
article navigation and annotations removed and paragraphs normalized.
https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans
"""

import argparse
import hashlib
import json
import re
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'work/r16/classic-work'
OUTPUT = ROOT / 'site/classics.json'
MAX_BYTES = 1_800_000
SOURCE = '中文维基文库贡献者'
LICENSE = '原作公版 · 校录整理 CC BY-SA 4.0'
BASE = 'https://zh.wikisource.org/zh-hans/'

# Only these specific titles are selected. Several volumes also include adult
# material, so never import the rest of a volume as a fallback.
LIAOZHAI = {
    '第01卷': '种梨 偷桃 考城隍 耳中人 尸变 山魈 咬鬼 宅妖 王六郎 劳山道士 长清僧 蛇人 雹神 狐嫁女 鬼哭 画皮',
    '第02卷': '聂小倩 义鼠 地震 酒友 口技',
    '第04卷': '罗刹海市 促织 棋鬼 鼠戏',
}
XIAOLIN = {
    '貪吝部': '合伙做酒 画像 不留饭 兄弟种田 携灯 许日子 不留客 请神',
    '謬誤部': '看镜 高才 外太公 见皇帝 不识货 利市 说大话 挣大口',
    '腐流部': '梦周公 证孔子 钻刺 腹内全无 不完卷 贽礼 请先生 抄祭文 退束修',
}
# Index order of the 1923 collection as listed in the source. Do not extract
# the editors' page furniture, notes, or scans of the collected edition.
NAHAN = (
    '狂人日記 孔乙己 藥 明天 一件小事 頭髮的故事 風波 故鄉 阿Q正傳 端午節 白光 兔和貓 鴨的喜劇 社戲'.split()
)


def url(page):
    return BASE + quote(page)


def fetch(page, *, offline=False, refresh=False):
    path = CACHE / (page.replace('/', '_') + '.html')
    if path.exists() and not refresh:
        return path.read_text(encoding='utf-8')
    if offline:
        raise FileNotFoundError(f'未缓存 {page}，请先联网生成')
    req = Request(
        url(page),
        headers={
            'User-Agent': 'RizhiClassic/1.0 (https://liltzer.github.io/ai-rizhi/)',
        },
    )
    time.sleep(1)
    with urlopen(req, timeout=35) as response:
        html = response.read(4_000_000).decode('utf-8')
    if 'mw-parser-output' not in html or 'footer-info-copyright' not in html:
        raise ValueError(f'内容不完整，未缓存 {page}')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(html, encoding='utf-8')
    return html


class TextBlocks(HTMLParser):
    """Keep paragraph, verse and heading text from one Wikimedia content div."""

    EXCLUDE = {
        'ws-noexport',
        'mw-editsection',
        'reflist',
        'reference',
        'variant-tooltip',
        'licenseContainer',
        'ws-pagenum',
        'noprint',
        'hatnote',
        'printfooter',
    }
    VOID = {'br', 'hr', 'img', 'wbr', 'link', 'meta', 'input', 'source', 'area', 'col', 'track'}

    def __init__(self, html, root):
        super().__init__()
        self.root = root
        self.stack = []
        self.blocks = []
        self.skip = 0
        self.current = None
        self.finished = False
        self.feed(html)
        self.close()
        if not self.finished or not self.blocks:
            raise ValueError(f'找不到完整的正文容器 {root}')

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = set(attrs.get('class', '').split())
        if self.finished:
            return
        if not self.stack:
            if tag == 'div' and self.root in classes:
                self.stack.append(tag)
            return
        if tag in self.VOID:
            if tag == 'br':
                self.handle_data('\n')
            return
        self.stack.append(tag)
        if self.skip:
            return
        if tag in {'table', 'sup', 'style', 'script', 'noscript', 'figure', 'nav'} or classes & self.EXCLUDE:
            self.skip = len(self.stack)
        elif tag in {'h2', 'h3', 'p', 'dd'}:
            self.current = (tag, attrs.get('id', ''), [])

    def handle_data(self, data):
        if self.current and not self.skip:
            self.current[2].append(data)

    def handle_endtag(self, tag):
        if not self.stack or self.stack[-1] != tag:
            return
        if self.skip:
            if self.skip == len(self.stack):
                self.skip = 0
        elif self.current and self.current[0] == tag:
            _, anchor, parts = self.current
            clean = ''.join(parts).replace('\u200b', '').replace('\xa0', ' ')
            for line in clean.splitlines():
                if line.strip() and not re.fullmatch(r'<卷.+完>', line.strip()):
                    self.blocks.append((tag, anchor, line.strip()))
            self.current = None
        self.stack.pop()
        if not self.stack:
            self.finished = True


def paragraphs(lines):
    """Break up long prose at sentence boundaries, preserving dialogue and verse."""
    for line in lines:
        if len(line) <= 260:
            yield line
            continue
        start = depth = 0
        for pos, char in enumerate(line, 1):
            if char in '“‘「『':
                depth += 1
            elif char in '”’」』':
                depth = max(0, depth - 1)
            if depth or pos - start < 130 or len(line) - pos < 55:
                continue
            if char in '。！？' or (char in '”’」』' and line[pos - 2] in '。！？'):
                yield line[start:pos]
                start = pos
        yield line[start:]


def chapter(code, page, title, lines, anchor='', number=None):
    link = url(page) + ('#' + quote(anchor) if anchor else '')
    # The reader stores this key. Never derive it from shelf position or prose.
    key = f'{number:03}' if number else hashlib.sha256(link.encode()).hexdigest()[:12]
    text = '\n'.join(paragraphs(lines))
    if (
        not title
        or len(text) < 20
        or re.search(
            r'\[编辑\]|\[\d+\]|版权期限|公有领域|Public domain|\ufffd|ws-pagenum|https?://|</?\w+>', text
        )
    ):
        raise ValueError(f'正文为空或混入页面元素 {link}')
    return {'id': f'classic-{code}-{key}', 'title': title, 'url': link, 'text': text}


def selections(get, code, name, volumes):
    for volume, requested in volumes.items():
        page = name + '/' + volume
        sections = {}
        lines = []
        for tag, anchor, value in TextBlocks(get(page), 'mw-parser-output').blocks:
            if tag == 'h2':
                lines = []
                if value in sections and value in requested.split():
                    raise ValueError(f'篇名重复 {page} {value}')
                sections[value] = (anchor, lines)
            else:
                lines.append(value)
        for title in requested.split():
            if title not in sections or not sections[title][0]:
                raise ValueError(f'未找到指定篇目 {page} {title}')
            anchor, lines = sections[title]
            if code == 'liaozhai':
                # Keep the author's own 异史氏曰. Remove interleaved commentary.
                lines = [re.sub(r'〈〔[^〕]+评〕[^〉]*〉', '', line).strip() for line in lines]
            yield chapter(code, page, title, filter(None, lines), anchor)


def nahan(get):
    for page in NAHAN:
        html = get(page)
        heading = re.search(r'<title>([^<]+?) - 维基文库', html)
        if not heading or '鲁迅' not in html:
            raise ValueError(f'请确认篇目 {page}')
        lines = [value for _, _, value in TextBlocks(html, 'prp-pages-output').blocks]
        if len(''.join(lines)) < 700:
            raise ValueError(f'篇目过短 {page}')
        yield chapter('nahan', page, heading[1], lines)


def xiyou(get, through):
    for n in range(1, through + 1):
        page = f'西遊記/第{n:03}回'
        html = get(page)
        match = re.search(r'<b>西游记</b><br\s*/?>(第[^<]+回)<br\s*/?>(.*?)<br', html, re.S)
        if not match:
            raise ValueError(f'未找到回目 {page}')
        # Variant readings occur in tooltips, including within one character
        # of the heading. Apply the same markup filtering to these fragments.
        subtitle = TextBlocks(f'<div class="title"><p>{match[2]}</p></div>', 'title')
        title = '　'.join((match[1], *subtitle.blocks[0][2].split()))
        lines = [value for _, _, value in TextBlocks(html, 'mw-parser-output').blocks]
        if len(''.join(lines)) < 3000 or (n != 100 and '分解' not in lines[-1]):
            raise ValueError(f'请核对章末 {page} {lines[-1][-40:]}')
        yield chapter('xiyou', page, title, lines, number=n)


def build(get, through=22):
    def book(title, author, genre, name, summary, chapters):
        return dict(
            title=title,
            author=author,
            genre=genre,
            url=url(name),
            source=SOURCE,
            license=LICENSE,
            summary=summary,
            chapters=list(chapters),
        )

    author = '吴承恩（第九回另署汪象旭、黄周星）' if through >= 9 else '吴承恩'
    return {
        'books': [
            book(
                '呐喊',
                '鲁迅',
                '现代短篇',
                '吶喊',
                '酒馆里还记着孔乙己欠的十九个钱。故乡的闰土见了儿时玩伴，却换了一声称呼。',
                nahan(get),
            ),
            book(
                '西游记',
                author,
                '神魔章回',
                '西遊記',
                '从花果山的石猴读起。学艺、闹天宫、被压在五行山下，等一个赶路的和尚来揭那张封条。',
                xiyou(get, through),
            ),
            book(
                '聊斋志异',
                '蒲松龄',
                '志怪传奇',
                '聊齋志異',
                '一颗梨核落地，当街长出满树梨。往后还有考城隍的书生、会穿墙的道士和夜里来敲门的鬼。',
                selections(get, 'liaozhai', '聊齋志異', LIAOZHAI),
            ),
            book(
                '笑林广记',
                '游戏主人（辑）',
                '古代笑话',
                '笑林廣記',
                '合伙酿酒，一人出米，一人出水，酒成了该怎么分？看古人如何占便宜，又怎样把自己绕进去。',
                selections(get, 'xiaolin', '笑林廣記', XIAOLIN),
            ),
        ]
    }


def publish(data):
    if not data['books'] or any(not b['chapters'] for b in data['books']):
        raise ValueError('未收录完整书目')
    chapters = [c for b in data['books'] for c in b['chapters']]
    if len({c['id'] for c in chapters}) != len(chapters):
        raise ValueError('有重复篇目')
    raw = (json.dumps(data, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    if len(raw) > MAX_BYTES:
        raise ValueError('经典连读超过 1.8 MB，请分卷后重试')
    # Avoid replacing the previous shelf on failed fetches, parser changes or size errors.
    CACHE.mkdir(parents=True, exist_ok=True)
    temp = CACHE / 'classics.json.tmp'
    temp.write_bytes(raw)
    temp.replace(OUTPUT)
    print(f'{len(data["books"])} 本，{len(chapters)} 篇（回），{len(raw):,} 字节')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--offline', action='store_true', help='仅用本机缓存')
    mode.add_argument('--refresh', action='store_true', help='重新下载全部篇目')
    parser.add_argument('--through', type=int, default=22, help='西游记从第一回读到哪一回')
    options = parser.parse_args()
    if not 1 <= options.through <= 100:
        parser.error('--through 必须介于 1 和 100 之间')
    publish(build(lambda p: fetch(p, offline=options.offline, refresh=options.refresh), options.through))
