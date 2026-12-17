"""Public Tencent Comics and Kuaikan directory metadata, no chapter or image requests."""

from __future__ import annotations

import html
import re
import urllib.request
from urllib.parse import urljoin

SOURCES = [
    ('腾讯动漫·连载', 'https://ac.qq.com/Comic/all/finish/1'),
    ('腾讯动漫·完结', 'https://ac.qq.com/Comic/all/finish/2'),
    ('快看漫画·人气榜', 'https://www.kuaikanmanhua.com/ranking/9'),
    ('快看漫画·完结榜', 'https://www.kuaikanmanhua.com/ranking/12'),
]

# Editorial notes supplement the short, frequently truncated captions. An entry
# can be shown only when it occurs in the current public directory itself.
_NOTES = {
    '一人之下': (
        '奇幻',
        '张楚岚回乡扫墓，撞见一个从未谋面却熟知他家底的姑娘。顺着这条线，他踏进了异人的江湖。',
    ),
    '绍宋': ('历史', '赵构仓促登基，朝堂内外都在看这位新皇如何应对金军。适合爱看战局和朝堂博弈的人。'),
    '我的徒弟都是大反派': ('玄幻', '陆州醒来成了老魔头。光是管住九个各怀心思的徒弟，就比当师父难多了。'),
    '地球尽头': ('科幻', '外星联军打上门来，偏偏地球还不止一个。看五个世界怎样面对同一场危机。'),
    '传武': ('悬疑', '一个不肯让鬼怪留在人间的人，走进了处处有怪事的江湖。'),
    '星甲魂将传': ('科幻', '人类最后的星魂师重回学生时代。这回，他有机会改变当年无力挽回的事。'),
    '大象无形': ('奇幻', '茅山小道士遇上命里带煞的打工姑娘，两人碰上的麻烦可不止柴米油盐。'),
    '日月同错': ('玄幻', '不死怪物靠掠夺人的寿命活着。世世代代与它们周旋的术士，有没有办法打破这个循环？'),
    '万界守门人': ('奇幻', '星球濒临毁灭，连神也难以幸免。沈夜偏偏在这时候来到了这个世界。'),
    '情绪病': ('悬疑', '当全世界都被判定为疯狂，那个自认唯一清醒的人，凭什么相信自己的判断？'),
    '我真没想重生啊': (
        '都市',
        '陈汉升已经在社会上混出了名堂，睡一觉却回到高中毕业那年。人生的选择题又得重做。',
    ),
    '这大郎不对劲': ('历史', '读过《水浒传》的武植闯进了书里的世界，知道结局的他打算重新排一排好汉的座次。'),
    '我不是教主': ('武侠', '江湖中人人都认定眼前这人是教主，偏偏当事人连自己是谁都没弄清。'),
    '大王饶命': ('搞笑', '别人埋头修炼，吕树却能靠惹人生气变强。看他怎么把斗嘴变成一门本事。'),
    '尸兄（我叫白小飞）': ('悬疑', '白小飞熟悉的城市突然遍地怪物，在逃生路上，惊险场面和荒唐笑料轮番出现。'),
    '放开那个女巫': (
        '奇幻',
        '学工科的年轻人变成王子，发现女巫真的存在。把魔法用来搞建设，会造出怎样的城镇？',
    ),
    '花千骨·飒漫画': ('玄幻', '花千骨从小就被妖魔盯上，父亲临终前的嘱托让她踏上了去茅山拜师的路。'),
    '一人之下番外·锈铁': ('奇幻', '一把古怪的刀把张楚岚和冯宝宝引向一桩旧事，适合想多了解异人江湖的读者。'),
    '火影忍者': ('冒险', '从没人愿意接近的孩子，到想成为村里最受信赖的忍者，鸣人靠什么赢得同伴的认可？'),
    '魔皇前夫诈尸了': ('恋爱', '梁简穿越千年才摆脱宫廷生活，谁料一次考古发掘，又把前夫送到了她面前。'),
    '重生不当舔王，我独自氪金升级': (
        '都市',
        '学业、工作和感情都不顺的韩烈，得到重新选择人生的机会，还多了个古怪的消费系统。',
    ),
    '诱敌深入': ('古风', '为替皇兄解忧，小王爷决定亲自对付权势滔天的摄政王，计划却没按他的设想走。'),
    '蛊真人': ('玄幻', '在一个靠养蛊获得力量的世界里，重活一世的方源把经验也变成了自己的武器。'),
    '龙珠': ('冒险', '为找到能实现愿望的七颗龙珠，悟空和布尔玛踏上旅途。一路上的对手，有些后来成了朋友。'),
    '错撩': ('恋爱', '财经记者郑书意发现男友不忠，原想漂亮地扳回一局，一次认错人却搅乱了计划。'),
    '我！天命大反派': ('玄幻', '顾长歌穿进玄幻故事，拿到的却是反派角色。明知对手有主角运，他打算怎么赢？'),
    '炮灰闺女的生存方式': ('古风', '叶七七穿成了暴君最不待见的小女儿，得先想办法在宫里平安长大。'),
    '完美敌人': ('悬疑', '女间谍对上军火商，两个人都擅长设局，谁能先看穿对方的底牌？'),
    '和逝去的恋人相爱了': (
        '恋爱',
        '安真在约会那天等到的却是恋人的死讯。一段本该结束的关系，就从这天重新开始。',
    ),
    '非人哉': ('搞笑', '当神话里的妖怪和神仙也得上班、合租、交朋友，古老的法术常常解决不了现代人的小麻烦。'),
    '这一世我要当至尊': ('玄幻', '一代武帝在天荡山脉陨落。重来一次，他能不能再走到武道之巅？'),
    '别惹他的小可怜': ('校园', '成绩出色的唐雨一直被同学欺负。教室里的遭遇把她推到了不得不改变的关口。'),
    '溯洄春时': ('校园', '栩听不善言辞，在班里屡受排挤。她的高中生活还有没有转机？'),
    '全球诡异时代': ('悬疑', '怪事频发百年后，人口锐减到原来的十分之一。人比鬼少的世界，普通人该怎么生活？'),
    '魔皇大管家': ('玄幻', '卓凡继承了魔帝的本领，也因此遭人背叛。再度醒来，他得从管家做起。'),
    '死灵法师！我即是天灾': (
        '冒险',
        '游戏里的职业和技能成了现实，每个人都得选条路，主角走上了召唤亡灵的那一条。',
    ),
    '寻找恶女的契约丈夫': ('奇幻', '一场发烧过后，六岁的小女孩发现自己活在小说里，而母亲正是故事里的反派。'),
    '登陆未来一万年': ('科幻', '人类面对异兽节节败退，如果能学到万年以后的武学，有没有机会改写眼前的败局？'),
    '怦然心动': ('校园', '两个少年人开始住在同一屋檐下。学校里说不出口的心事，回到家还得面对。'),
    '偷偷藏不住': ('恋爱', '桑稚悄悄喜欢上哥哥的朋友。多年里，她一边长大，一边守着这个秘密。'),
    '某天成为公主': ('奇幻', '醒来成了公主本是件好事，可她知道故事的结局，未来最危险的人恰恰是父亲。'),
    '我独自升级': ('冒险', '连低级地下城都应付得吃力的猎人，突然拥有了别人没有的升级机会。'),
    '整容游戏': ('悬疑', '如果在手机上修一张自拍，现实中的脸也会随之改变，你还敢按下保存吗？'),
    '朝花惜时': ('校园', '同一个高中男生，戴上和摘下眼镜判若两人。哪一面才是他真正的性格？'),
    '吾凰在上': ('奇幻', '一位总是倒霉的少女误入异世界，获得了不死的能力，麻烦却没跟着消失。'),
    '我男票是锦衣卫': ('恋爱', '当代少女穿越后遇上嘴硬的锦衣卫，隔着几百年的生活习惯，连谈恋爱都得从头学。'),
    '怪奇实录': ('悬疑', '一篇一个怪故事，起初都是随处可见的生活小事，读到末尾才发现哪里不对。'),
    '阎王不高兴': ('搞笑', '一个见了鬼就害怕的人，偏偏接手了阎王的工作。光是每天上班就够她受的。'),
    '再度与你': ('校园', '毕业后回到高中母校，曾因误会错过的两个人，终于有机会把当年的事说清楚。'),
    '谷围南亭': ('悬疑', '高影本想来广州上美院，却误入南亭村一间古怪的旅店，卷进一段尘封的往事。'),
    '贫穷父女': ('搞笑', '一对手头拮据的父女总爱给对方挖坑，日子过得鸡飞狗跳，又处处藏着关心。'),
    '从哥布林到哥布林神': (
        '奇幻',
        '林天重生后变成了弱小的魔物，他得先活下来，再想办法从最底层一步步往上爬。',
    ),
    '成也萧河': ('恋爱', '萧河和沈心正小心翼翼地藏着恋情，萧竞却被推上舆论的风口浪尖。'),
    '女巨人也要谈恋爱': ('恋爱', '一米八以上的姑娘想追一位不爱搭理人的总裁，身高倒是两人之间最小的问题。'),
    'DOLO命运胶囊': ('奇幻', '外貌和成绩似乎早就给人生排好了座次。一颗神秘的胶囊，有没有可能改变这个结果？'),
    '零分偶像': ('恋爱', '人气偶像的毕业证书被人盯上了，光鲜履历背后的秘密还能藏多久？'),
    '你的血很甜': ('奇幻', '一个喜欢独处的女孩遇上了吸血鬼，对方感兴趣的竟然是她的血。'),
    '前任战争4-只是暧昧': ('都市', '几段难以界定的都市感情里，暧昧的两个人对这段关系可能有完全不同的想法。'),
    '雪男': ('奇幻', '一位穿着白衣的陌生人突然来到家里，他随手就能让冰雪听命于自己。'),
    '赤色四叶草': ('悬疑', '传言那个姑娘每次现身都会有人丧命。万一她主动找你搭话，该相信传言吗？'),
    '十二点的灰姑娘': ('恋爱', '摄影师瑞拉偶然认识了家境优越的思勋，两个人对恋爱的想法却相差很远。'),
}

_BAD = re.compile(
    r'[\u0000-\u001f<>�]|https?://|扫码|征稿|限时|预售|抽奖|点击领取|加群|广告|充值|活动公告|福利|交流群|周边|付费推广',
    re.I,
)
_HINTS = [
    ('校园', '校园|同桌|高中|大学|学霸'),
    ('悬疑', '悬疑|怪谈|推理|惊悚|解谜|凶手|诡异'),
    ('科幻', '科幻|机甲|星际|外星|末世'),
    ('历史', '历史|三国|大唐'),
    ('武侠', '武侠|江湖|侠客'),
    ('玄幻', '修仙|玄幻|仙侠|修真|武帝'),
    ('古风', '古风|宫廷|王爷|皇宫'),
    ('冒险', '冒险|战斗|热血|升级'),
    ('奇幻', '魔法|恶魔|奇幻|吸血鬼|异世界|穿越'),
    ('搞笑', '搞笑|爆笑|喜剧'),
    ('恋爱', '恋爱|暗恋|情感|爱情|甜宠|男友|女友|情侣'),
    ('都市', '都市|职场|上班族'),
]


def _clean(raw):
    return ' '.join(html.unescape(re.sub(r'<[^>]*>', '', raw)).split())


def _field(pattern, block):
    found = re.search(pattern, block, flags=re.S)
    return _clean(found[1]) if found else ''


def _tencent(page):
    for block in re.findall(r'<li\b[^>]*>(.*?)</li>', page, re.S):
        if 'ret-works-info' not in block:
            continue
        heading = re.search(r'<h3\b[^>]*class="ret-works-title[^"]*"[^>]*>(.*?)</h3>', block, re.S)
        if not heading:
            continue
        path = _field(r'<a\b[^>]*href="(/Comic/comicInfo/id/[0-9]+)"', heading[1])
        title = _field(r'<a\b[^>]*title="([^"]+)"', heading[1])
        author = _field(r'<p\b[^>]*class="ret-works-author"[^>]*title="([^"]+)"', block)
        if not author:
            author = _field(r'class="ret-works-author"[^>]*>(.*?)</p>', block)
        preview = _field(r'class="ret-works-decs"[^>]*>(.*?)</p>', block)
        tags = re.findall(r'<span\b[^>]*href="/Comic/all/theme/\d+"[^>]*>([^<>]{1,8})</span>', block)
        latest = _field(r'class="mod-cover-list-text"[^>]*>((?:更新至|全)\d+话)</span>', block)
        yield path, title, author, preview, tags, latest


def _kuaikan(page):
    for path, block in re.findall(r'<a\b[^>]*href="(/web/topic/[0-9]+)"[^>]*>(.*?)</a>', page, re.S):
        title = _field(r'<span>([^<>]+)</span>\s*</span>\s*</div>', block)
        author = _field(r'<div\b[^>]*class="author"[^>]*>(.*?)</div>', block)
        preview = _field(r'<div\b[^>]*class="describe"[^>]*>(.*?)</div>', block)
        yield path, title, author, preview, [], ''


def _note(title, preview, tags):
    if title in _NOTES:
        return _NOTES[title]
    hint = ' '.join([*tags, title, preview])
    kind = next((genre for genre, words in _HINTS if re.search(words, hint)), None)
    # For new titles keep only a complete, short sentence, never clipped text.
    preview = re.sub(r'^(\s*【[^】]*】\s*)+', '', preview)
    line = re.match(r'([^。！？…]{9,38}[。！？])', preview)
    if (
        line
        and line[1] != title
        and not _BAD.search(line[1])
        and not re.search(r'更新|上线|连载|原作|每周|排行榜|人气|首发|独家', line[1])
    ):
        return kind or '其他漫画', line[1]
    return None, None


def parse(name, page):
    source = dict(SOURCES)[name]
    tencent = name.startswith('腾讯动漫')
    status = '已完结' if '完结' in name else '连载中' if tencent else '状态未标明'
    page = re.sub(r'<!--.*?-->|<(script|style|svg)\b[^>]*>.*?</\1>', '', page, flags=re.I | re.S)
    rows, seen = [], set()
    for path, title, author, preview, tags, latest in _tencent(page) if tencent else _kuaikan(page):
        if not path or path in seen or len(title) < 2 or not author or _BAD.search(title + author):
            continue
        if '…' in title + author or '...' in title + author:
            continue
        kind, summary = _note(title, preview, tags)
        if not summary:
            continue
        seen.add(path)
        rows.append(
            dict(
                title=title,
                author=author,
                kind=kind,
                status=status,
                summary=summary,
                url=urljoin(source, path),
                date='',
                latest=latest,
                tag=' · '.join(tags[:2]) if tags else name.partition('·')[2],
            )
        )
    return rows


def fetch(name, url):
    if (name, url) not in SOURCES:
        raise ValueError('Unknown comic directory')
    req = urllib.request.Request(
        url, headers={'User-Agent': 'AI-Rizhi/2.0 (personal RSS reader)', 'Accept': 'text/html'}
    )
    with urllib.request.urlopen(req, timeout=8) as response:
        if response.geturl().rstrip('/') != url.rstrip('/'):
            raise ValueError('Unexpected comic index redirect')
        raw = response.read(1_000_001)
    if len(raw) > 1_000_000:
        raise ValueError('Oversized comic directory')
    rows = parse(name, raw.decode('utf-8', errors='replace'))
    if not rows:
        raise ValueError(f'{name}未找到有效作品')
    return rows
