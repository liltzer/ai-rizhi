"""Metadata and a single short hook from Qimao's public ranking and category pages."""

import html
import re
from urllib.request import Request, urlopen
from core import clean

BASE = 'https://www.qimao.com'
GENRES = {'204': '悬疑奇闻', '64': '科幻', '200': '游戏竞技', '205': '武侠仙侠',
          '202': '玄幻奇幻', '56': '历史', '207': '二次元', '203': '都市',
          '306': '现实题材', '60': '军事', '206': '体育'}
SOURCES = [
    ('七猫·男生大热', BASE + '/paihang/'),
    ('七猫·女生大热', BASE + '/paihang/girl/hot/date/'),
    ('七猫·完结榜', BASE + '/paihang/boy/over/date/'),
] + [('七猫·' + tag, BASE + '/shuku/a-' + cid + '-a-a-a-a-a-click-1/') for cid, tag in GENRES.items()]
NOISE = re.compile(
    '正版首发|扫码|入群|书友群|求票|新书已发|同款|短剧|点击阅读|无删减|色情|强奸|淫荡|偷窥|艳遇|低俗|娇喘|诱奸|性虐|约炮|爽到|开车必看|无下限|加微信|网剧|独播|改编自|新书发布|开新书|已上线|新书开坑|求收藏|https?://|首发于|读者群|看这里|交流群|每日更新|关键词|注[：:]'
)

# These are editorial notes on particular books, never a fixed selection or
# ranking. The publisher controls which entries are returned on each refresh.
_NOTES = {
    '195958': '江州医院只剩一个转正名额，试用期医生叶秋发现，和他竞争的还有自己的女友。',
    '1655407': '萧诺被家族抛弃后，意外打开了一座封印着九位女帝、妖后的古塔。',
    '1809361': '宁宸穿越到一个史书里找不到的朝代，只想赚够钱过安稳日子，偏偏连家门里都不太平。',
    '219040': '三天前还是顾家少主的顾寒，如今被族人指控弑父。他还有机会替自己辩白吗？',
    '216404': '武灵被夺，修为尽失，荒古秘境却在此时为他打开了一扇门。',
    '1767940': '夫妻俩有点年龄差，妻子比丈夫年长了足足九千九百九十九万岁。',
    '1710753': '穿进小说成了反派，只要活到结局就能回家给母亲治病。偏偏女主角总跟在他身后。',
    '215086': '镇龙塔降临，一名少年要借九位龙帝的力量练就不败之身。',
    '2052700': '老板去世后，月薪六千的司机张成突然多了门亲事，对方竟是原来的老板娘。',
    '2078908': '林子东以为学会修仙就能逍遥自在，没想到最难过的还是感情关。',
    '208594': '丹田破碎、血脉被夺之后，他意外打开了永生神殿。失去的力量还能找回来吗？',
    '1879266': '生日那天，容辞飞去国外找丈夫和女儿，却发现两个人都在陪另一个女人。',
    '222767': '苏婳结束了三年的秘密婚姻，靠一手修复和鉴定古玩的本事重新开始。',
    '1803283': '婚约被抢后，她躲进皇叔的马车，发现他命在旦夕，自己恰好有办法救人。',
    '13030701': '宋云薇一觉醒来成了书里的人，还提前知道了这场婚姻会怎样收场。',
    '1726987': '离婚六年后，唐暖宁带着孩子回来，前夫竟从孩子身上看到了自己的影子。',
    '13021647': '姐姐去世后，祖母却不准她入土。宋南枝要替姐姐讨个说法。',
    '2074363': '太后扶持虞知宁的丈夫上位，册封前，虞知宁却在去庙里祈福的路上遭人暗算。',
    '11891991': '许青芜陪丈夫求医三年，才发现他和心理医生之间还藏着另一个秘密。',
    '1836527': '前世一个嫁给穷书生，一个入宫做贵人。这一次，沈家两姐妹都带着记忆回来了。',
    '10373634': '恢复听力那天，阮念念发现恋人背叛了自己，转身答应替逃婚的姐姐嫁进霍家。',
    '12792057': '相亲前，姜珍霓梦见自己活在一本书里，连婚事都被父母换给了家里的养女。',
    '12090615': '青梅竹马离她而去，徐知砚决定自己争权，再也不让别人替她做主。',
    '1867139': '李寒舟刚中彩票，就穿越成了小道观的代理宗主。要回家，他还得指望徒弟们。',
    '217588': '李元一开直播，满屏都是排队求指点的人。有人为了问一句话，足足等了半个月。',
    '13342959': '失声十年后，我家翻修旧房，发现梁上钉着一条干蛇，蛇头正对我的床。',
    '197091': '奶奶把给人接生的手艺传给了孙子，他从此见识了不少怪事。',
    '213190': '玄门里已经几十年没人见过鲁班传人，直到一个叫阎守一的小子突然出现。',
    '214147': '都说人死之后不会再动，讲述者却亲眼见过一具尸体翻身。',
    '1673737': '一个本分的农村青年，怎么会因为嫂子，一步步走上盗墓的路？',
    '217267': '饥荒年间，赈灾的饭碗底下竟藏着偷人寿命的玄机。',
    '214783': '从水里捞尸到给亡人扎纸，讲述者带你走进山村里那些离奇的旧俗。',
    '219542': '末日里死过一回的人，重新面对同一个难题。救不了所有人时，还要坚持善意吗？',
    '1841267': '张唯回到机械降临前七天，第一件事是买辆重卡，准备把它改造成机甲。',
    '1778428': '苏越回到末世降临那天，这一回他能夺走别人的天赋，却再也不敢轻信身边的人。',
    '209898': '楚默发现自己能采集的东西里，竟然还有让时间变快或变慢的能力。',
    '1801986': '末世里每个人的天赋都有等级，只有陆离那一栏没有标明等级。',
    '1647358': '霍鱼独守北极 249 号科考站，除了直播观众，连北极狼都能给他送礼。',
    '1655220': '一场空难把荒野求生爱好者赵迁和明星王倩倩困在了同一座荒岛上。',
    '1697498': '回到天灾来临前三天，周麟登机飞往岛国。两天后，当地港口少了一艘航母。',
    '1967281': '黑雾把所有人困在屋里，别人连喝水都成问题，江澈却有用不完的物资。',
    '11679189': '眼看就能离开荒岛，金小满却得清空记忆重新开局，唯一能带走的是一件净化道具。',
    '1696479': '冠军成绩在颁奖现场被取消，她决定买下一支次级战队，查清当年出了什么事。',
    '1709580': '姜卷看了无数场比赛，最放不下的是一位被称作「无冕之王」的选手。',
    '164272': '靠写血腥爱情故事出名的深池突然开始连载甜蜜日记，老读者反倒慌了。',
    '1709009': '时善一口气报出好几项冠军头衔，有人偏挑这个时候问起了世界赛。',
    '1789777': '电竞选手池也长着一张讨喜的脸，开口却不饶人，连粉丝都编了口号调侃他。',
    '12452187': '陆凡把半颗丹药放进补天炉，拿出来却是整颗。他想试试，残缺的功法能不能也这样补全。',
    '12706761': '李长生刚成了菜市口的缝尸匠，就得知自己的寿命只剩下四十天。',
    '13437552': '林砚没能升入外门，却捡到一支旧笔，从丹药到阵法，这支笔都能派上用场。',
    '12257385': '一块双鱼佩把他和一位千年前的剑仙连在一起。两人能否改变彼此的命运？',
    '1729484': '一个村里的少年捡到能复制东西的聚宝盆，修行路上最缺的资源有了着落。',
    '12791520': '沈砚穿越成了青溪县的仵作，每次验尸，竟然都能得到一份额外的奖励。',
    '9896943': '大限将至的李长生发现，自己一手建立的家族越兴旺，他的修为就越高。',
    '12212670': '顾长生得了个宝葫芦，别人扔掉的废丹，放进去就能变成上好的灵丹。',
    '1800823': '梧桐村的少年拿一本小人书换了只小鼎，竟给自己换来了一条修仙路。',
    '10413429': '退役的边防军人陈时安，讲起了当年巡边时捡到的一块小石碑。',
}


_HOOK_NOISE = re.compile(
    r'有声[书剧]|听书|播放量|广播剧|书名|本书|原名|曾用名|又名|别名|改名|新书|新作|'
    r'开坑|更新|加更|月票|订阅|求推荐|催更|上架|已发布|已完结|全网|全平台|搜索|'
    r'点击|爆火|爽文|打赏|读者|剧情高能|关注|欢迎|下载|求眼熟|收藏|大结局|'
    r'作者[说按]|虐渣|不降智|女强|1v1|无脑|vs|穿书文|本文|文案|纯属虚构|'
    r'死瘸子|炉鼎|欲求|不举|玩物|偷情|勾引|出轨|失身|勃起|凌辱|活寡|生理|'
    r'断子绝孙|床上|爬床|野男人|缠绵|纯阴之体|吞噬阴元|云雨|光溜溜|'
    r'傻狗|女大三|最下贱|肤白貌美|老阴比|细腰|我不行|[+＋×★☆@#]|[0-9]{10}|\.\.\.|…',
    re.I,
)


def hook(intro):
    """Pick a self-contained opening sentence. Never cut a blurb mid-word."""
    raw = html.unescape(re.sub(r'<br\s*/?>', '\n', intro, flags=re.I))
    raw = re.sub(r'【[^】]{0,250}】|\[[^\]]{0,150}\]', ' ', raw)
    for paragraph in raw[:650].splitlines()[:12]:
        paragraph = clean(paragraph).strip('—–-·* ')
        if not paragraph or re.match(r'^(?:《|又名|原书名|新书|别名|曾用名)', paragraph):
            continue
        # Do not let punctuation inside quoted dialogue leave a dangling quote.
        for line in re.findall(r'[^。？！!?]+[。？！!?][”」』]?', paragraph)[:4]:
            line = line.strip()
            if not 12 <= len(line) <= 42 or NOISE.search(line) or _HOOK_NOISE.search(line):
                continue
            if any(line.count(a) != line.count(b) for a, b in ('“”', '「」', '『』', '《》', '（）', '()')):
                continue
            if re.match(r'^(?:那么|最后|直到最后|再后来|[，、。：；…？！])', line):
                continue
            if line.startswith('如果') and not re.search(r'[，,]', line):
                continue
            return line
    return ''


def field(block, tag, cls):
    match = re.search(r'<' + tag + r'[^>]*class="' + cls + r'"[^>]*>(.*?)</' + tag + '>', block, re.S)
    return match[1].strip() if match else ''


def parse(page, category=''):
    results = []
    marker = 'class="qm-cover-text-item ' if category else 'class="rank-list-item"'
    for item in page.split(marker)[1:]:
        block = item.partition('</li>')[0]
        title_link = re.search(r'<a href="(https://www\.qimao\.com/shuku/\d+/)"[^>]*>([^<]+)</a>', block)
        if not title_link or NOISE.search(title_link[2]):
            continue
        url, title = title_link.groups()
        if category:
            raw = field(block, 'span', 's-desc')
            kind, sub = category, clean(field(block, 'a', 's-category'))
            status = field(block, 'em', 's-status')
            if status == '完结':
                status = '已完结'
            length = field(block, 'em', 's-words-num')
            author = field(block, 'a', 's-author')
            date = field(block, 'em', 's-update-time')
            latest = ''
        else:
            info = field(block, 'span', 's-book-info clearfix')
            fields = [clean(x) for x in re.findall(r'<(?:a|em)\b[^>]*>([^<>]+)</(?:a|em)>', info) if clean(x)]
            if len(fields) != 5:
                continue
            author, kind, sub, status, length = fields
            raw = field(block, 'span', 's-book-intro')
            update = field(block, 'span', 's-book-update')
            date = update
            latest = clean(field(update, 'a', 'mr20')).removeprefix('最近更新').strip()
            if NOISE.search(latest) or re.search(r'新书|求月票|开坑|求订阅|求推荐', latest):
                latest = ''
        stamp = re.search(r'\d{4}-\d\d-\d\d', date)
        if not stamp or not author or not kind or status not in ('已完结', '连载中'):
            continue
        if not re.fullmatch(r'[\d.]+万?字', length):
            length = ''
        summary = _NOTES.get(url.split('/')[-2]) or hook(raw)
        if not summary:
            summary = (
                f'{clean(author)}的{sub or kind}作品'
                + (f'，全书{length}' if length and status == '已完结' else '')
                + '。'
            )
        if summary:
            results.append(
                dict(
                    title=clean(title),
                    author=clean(author),
                    url=url,
                    kind=kind,
                    status=status,
                    summary=summary,
                    latest=latest,
                    date=stamp[0],
                    length=length,
                    tag=sub,
                )
            )
    return results


def fetch(name, url):
    if (name, url) not in SOURCES:
        raise ValueError('unknown source')
    with urlopen(
        Request(url, headers={'User-Agent': 'AI-Rizhi/1.0 (+https://liltzer.github.io/ai-rizhi/)'}),
        timeout=13,
    ) as r:
        data = r.read(1_500_001)
    if len(data) > 1_500_000:
        raise ValueError('large response')
    match = re.search('/shuku/a-(\\d+)-', url)
    return parse(data.decode('utf-8'), GENRES[match[1]] if match else '')
