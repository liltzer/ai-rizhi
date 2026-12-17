"""Public web-novel lists. Preserve publisher order and link to each book, never its paywalled chapters."""

from __future__ import annotations

import datetime as dt
import html
import json
import re
import urllib.request
from urllib.parse import urljoin, urlsplit

from fiction_feeds import _Links, _field, _text

# The first u0 (sort by latest update) would make the Zongheng list a
# chronological feed. u6 selects the publisher's monthly click ranking.
SOURCES = [
    ('纵横·月点击', 'https://book.zongheng.com/store/c0/c0/b0/u6/p1/v9/s9/t0/u0/i1/ALL.html'),
    ('晋江·完结高分', 'https://www.jjwxc.net/topten.php?orderstr=20'),
    ('QQ阅读·男生热门', 'https://book.qq.com/book-rank'),
]
_SPAM = re.compile(
    r'[<>�]|https?://|www\.|加群|扫码|QQ[群号]|粉丝群|读者群|微信|公众号|'
    r'广告位|抽奖|成人向|色情|情色|强奸|露骨|约炮|嫖娼|肉文|床戏|开黄腔|[0-9]{10}',
    re.I,
)
_NOISE = re.compile(
    r'锁章|废稿|主角栏|晋江币|VIP|订阅|购买|预收|发售|新书|实体书|付费|番外|收藏|已签约|作者有话|封面|'
    r'排雷|全文|开新|更新|连载|直达|公众号|支持正版|广播剧|有声书|文案|'
    r'晋江|打赏|求票|入V|原名|完结|出版|推广|影视|微博|置顶|戳|'
    r'大结局|结局|最后|最终|剧透|死在|屁股|种马|炉鼎|床上|双修|自杀|'
    r'[\[\]【】★☆■█@＋+※]|\.\.\.|……',
    re.I,
)
_GENRES = {
    '玄幻奇幻': '玄幻',
    '奇幻玄幻': '玄幻',
    '奇闻异事': '悬疑',
    '悬疑灵异': '悬疑',
    '武侠仙侠': '仙侠',
    '科幻游戏': '科幻',
    '都市娱乐': '都市',
    '历史军事': '历史',
    '幻想修仙': '仙侠',
    '幻修': '仙侠',
    '无限': '无限流',
    '诸天': '诸天穿越',
    '电竞': '游戏电竞',
    '生活': '都市',
    '游戏竞技': '游戏',
    '同人': '同人',
}
_SNIPPET = re.compile(r'"(?:[^"\\]|\\.)*"')
_TZ = dt.timezone(dt.timedelta(hours=8))

# Original reading notes where the publisher's blurb opens with purchase notices,
# slogans, or the ending. They never determine which works appear or in what order.
_GUIDES = {
    ('无敌天命', '青鸾峰上'): '如果天命早就写好了，一个不认命的人还有多少选择？',
    ('太荒吞天诀', '铁马飞桥'): '一位仙帝因得到神鼎招来杀身之祸，重生时那口鼎还跟着他。',
    ('剑来', '烽火戏诸侯'): '陈平安只带一把剑，想试试这把剑能替他解决多少人间难事。',
    ('星辰大道', '随散飘风'): '公元 2200 年，陨石砸落，一切依靠科技运转的生活突然停摆。',
    ('万仙来朝', '萧瑾瑜'): '如果天地就是牢笼，而漫天神仙都是狱卒，修剑的人怎样才能出去？',
    ('齐天', '日落红尘'): '齐麟家祖祠有十尊古老的灵牌，故事从这十位先祖讲起。',
    ('盗梦千年', '咸鱼老白'): '一个命在旦夕的人和一位千年前的剑仙，因为同一块双鱼佩有了交集。',
    ('从军赋', '风尘落雨'): '洛羽是大将军的私生子，要替母亲争个名分，他把路选在军中。',
    ('我的江湖往事2', '登岩的歌'): '陈卓为补贴家用，南下投奔在港城打工的表姐，先得学会分辨机会和圈套。',
    ('躺平：老婆修炼我变强', '万红壮'): '一个没法修炼的人，遇上不愿嫁人的师姐，偏偏她练功他也能变强。',
    ('封疆悍卒', '宿言辰'): '大乾朝内有流民四起，边境又遭劫掠，守边的小卒要先顾哪一头？',
    ('天官赐福', '墨香铜臭'): '谢怜与花城的重逢，牵出一段横跨人间、天界与鬼域的旧事。',
    (
        '我只喜欢你的人设[娱乐圈]',
        '稚楚',
    ): '夏习清在偶像面前闹了个大尴尬，转眼却因观众席上的三秒镜头和偶像一起上了热搜。',
    ('破云', '淮上'): '缉毒行动以连环爆炸收场。三年后，所有人都以为殉职的江停醒了过来。',
    ('默读', 'priest'): '追到凶手还不够，这些案件还要追问一个人究竟如何走到犯罪这一步。',
    ('破云2吞海', '淮上'): '津海市公安局来了个不爱说话的吴雩，另一头，一张犯罪网正在网上蔓延。',
    (
        '我在无限游戏里封神',
        '壶鱼辣椒',
    ): '白柳刚刚失业，又被拖进一场关不掉的直播游戏，里面的玩家和怪物同样危险。',
    ('撒野', '巫哲'): '从蒋丞和顾飞的校园生活读起，看两个少年怎样陪彼此长大。',
    ('杀破狼', 'priest'): '蒸汽机甲闯进了架空古代，顾昀和长庚的命运也在这个世界交织。',
    ('FOG[电竞]', '漫漫何其多'): '医疗师和突击手的配合要有多默契？从余邃与时洛的电竞故事看起。',
    ('向师祖献上咸鱼', '扶华'): '门里最难惹的师祖，偏偏被刚入门、辈分最低的廖停雁拿捏住了。',
    ('过门', 'priest'): '徐西临和窦寻是一对欢喜冤家，这篇都市故事写两个人如何相处。',
    ('洄天', '淮上'): '一场流星雨让十万人突然有了异能，监察官沈酌得对付随之而来的新型犯罪。',
    ('这题超纲了', '木瓜黄'): '一个常登台做检讨，一个常考年级第一。某天，许盛和邵湛互换了身体。',
    ('魔尊也想知道', '青色羽翼'): '读者替痴情男二鸣不平，书里的魔尊却想问自己，究竟为什么要爱上女主？',
    ('吞噬星空：从物理销债开始', '金角巨兽'): '罗德可以借来别人的天赋，但借期一到，连自己的天赋都得搭进去。',
    ('星宫少主加入聊天群', '天际白'): '林弦正打算在修仙世界过安稳日子，突然收到了一个跨世界聊天群的邀请。',
    (
        '斗罗龙王：剑蕴九秘，摄神惊仙',
        '牢玖们',
    ): '叶天原本只想绕开既定剧情，六岁时觉醒的一把剑却带来了另一部书里的九道秘术。',
    (
        '美漫：从变种开始崛起',
        '树上金叶子',
    ): '米森一来到新世界就发现，自己成了变种人，这里还专门有个机构抓捕变种人。',
    ('LOL：你乐队主唱，来打职业？', '天一亮就忘'): '舞台上的乐队主唱，到了职业赛场能不能靠中路操作抢走风头？',
    (
        '同时穿越：我在火影继承万界遗产',
        '宝石对影',
    ): '白野突然能继承遗产，留下遗产的人，居然是其他世界里的自己。',
    ('无人死寂', '滚开'): '赵跃隆每月都会多出一个人的力量，可他面对的是一个逐渐陷入死寂的世界。',
    (
        '重生高中毕业时',
        '周一口鸟',
    ): '被催婚的男人跟母亲吵了一架，说再来一次肯定能找到对象。睡醒真回到了高中毕业时。',
    (
        '古法同时穿越，战力无限叠加',
        '马佳鹿',
    ): '不同世界里的陈克可以共享武功，今天谁先去学一门绝技，成了大家共同的难题。',
    (
        '人气至上，老实智斗很枯燥吧！',
        '不要风言乱雨',
    ): '荒木川想帮同学好好学习，对手却把他当成了操纵全班的幕后高手。',
}


def _status(value):
    if value in {'完结', '已完结', '完本', '已完本'}:
        return '已完结'
    if value in {'连载', '连载中', '连载作品'}:
        return '连载中'
    return '状态未标明'


def _date(raw):
    # No invented dates for an undated rank, a partial MM-DD or a collection time.
    try:
        day = dt.date.fromisoformat(raw[:10])
        return day.isoformat() if day <= dt.datetime.now(_TZ).date() else ''
    except ValueError:
        return ''


def _summary(raw, fallback):
    """Pick a brief opening line, avoiding broken quotes, plot endings and author notices."""
    raw = html.unescape(re.sub(r'<br\s*/?>|\r\n?', '\n', raw, flags=re.I))
    raw = re.sub(r'【[^】]{0,170}】|\[[^\]]{0,120}\]|『[^』]{0,20}』\+?', ' ', raw)
    raw = re.sub(r'^(简介|作品简介)[:：]', '', raw.strip())
    for line in raw[:340].splitlines()[:9]:
        line = _text(line).strip(' ·*+-—')
        for part in re.findall(r'[^。！？?!]+[。！？?!][”」』]?', line)[:3]:
            part = part.strip()
            if not 10 <= len(part) <= 37 or _SPAM.search(part) or _NOISE.search(part):
                continue
            if any(part.count(a) != part.count(b) for a, b in ('“”', '「」', '『』', '（）', '《》')):
                continue
            if not re.match('[，。？！、：；…,.0-9-]', part):
                return '「' + part.strip('「」') + '」'
    return fallback


def _zh(page):
    for block in re.split(r'<div\s+class="bookbox\b', page, flags=re.I)[1:]:
        links = _Links(block)
        names = [
            (url, title)
            for url, title, _ in links.links
            if title and re.fullmatch(r'(?:https://book\.zongheng\.com)?/book/\d+\.html', url)
        ]
        if not names:
            continue
        link, title = names[0]
        author = links.find(r'https://home\.zongheng\.com/show/userInfo/\d+\.html')[1]
        genre = links.find(r'https://www\.zongheng\.com/category/\d+\.html')[1]
        meta = _field(r'class="bookilnk"[^>]*>(.*?)</div>', block)
        status = _field(r'\|\s*(已完结|完结|连载中|已完本|连载)\s*\|', meta)
        intro = _field(r'class="bookintro"[^>]*>(.*?)</div>', block)
        bid = link.rsplit('/', 1)[1].split('.')[0]
        chapter = links.find(r'(?:https://book\.zongheng\.com)?/chapter/' + bid + r'/\d+\.html')[1]
        kind = _GENRES.get(genre, genre)
        if genre == '武侠仙侠' and re.search('江湖|武侠|武林', title + intro[:75]):
            kind = '武侠'
        if genre == '玄幻奇幻' and '修仙' in title:
            kind = '仙侠'
        date = _field(r'更新时间\s*(\d{4}-\d\d-\d\d)', meta)
        yield dict(
            url=link,
            title=title,
            author=author,
            kind=kind,
            status=_status(status),
            latest=re.sub(r'^最新章节[:：]\s*', '', chapter),
            date=date,
            summary=_summary(intro, f'{author}笔下的{kind}小说，入选纵横月点击榜。'),
        )


def _jj(page):
    for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>', page, re.S | re.I):
        cells = re.findall(r'<td\b[^>]*>(.*?)</td>', row, re.S | re.I)
        if len(cells) != 8 or not _text(cells[0]).isdigit():
            continue
        tags = _text(cells[3]).split('-')
        if len(tags) != 4 or _text(cells[4]) != '完结':
            continue
        links = _Links(row)
        path, label, attrs = links.find(r'onebook\.php\?novelid=\d+')
        title = attrs.get('title') or label
        author = links.find(r'oneauthor\.php\?authorid=\d+')[1]
        words = _text(cells[5])
        if not words.isdigit():
            continue
        era = {'近代现代': '现代', '古色古香': '古风', '幻想未来': '未来', '架空历史': '架空'}.get(
            tags[2], tags[2]
        )
        topic = tags[3]
        if '电竞' in title:
            kind = '游戏电竞'
        elif '无限游戏' in title:
            kind = '无限流'
        elif topic == '爱情':
            kind = {'纯爱': '纯爱', '言情': '言情', '百合': '百合'}.get(tags[1], '爱情')
        elif topic == '剧情' and tags[2] == '幻想未来':
            kind = '科幻'
        else:
            kind = topic
        length = f'{int(words):,} 字'
        intro = attrs.get('rel') or ''
        tag = ' · '.join(dict.fromkeys([era, tags[1], topic]))
        yield dict(
            url=path,
            title=title,
            author=author,
            kind=kind,
            status='已完结',
            date='',
            tag=tag,
            length=length,
            summary=_summary(intro, f'{author}的{era}{kind}作品，全篇 {length}。'),
        )


def _qq_metadata(page):
    # Parse only quoted JSON string literals in the page's SSR data. No JS execution.
    items = {}
    for item in re.split(r'\{bid:(?=\d+,)', page)[1:]:
        bid = item.split(',', 1)[0]
        info = {}
        for field in ('title', 'publishtime', 'lastChapterName'):
            match = re.search(',' + field + ':', item)
            value = match and _SNIPPET.match(item, match.end())
            if value:
                try:
                    info[field] = json.loads(value[0])
                except ValueError:
                    pass
        items[bid] = info
    return items


def _qq(page):
    metadata = _qq_metadata(page)
    for block in re.split(r'<div\s+class="book-large rank-book"', page, flags=re.I)[1:]:
        block = block.split('<script', 1)[0]
        path = _field(r'href="((?:https:)?//book\.qq\.com/book-detail/\d+)"', block)
        title = _field(r'<h4\b[^>]*>(.*?)</h4>', block)
        author = _field(r'href="(?:https:)?//book\.qq\.com/book-writer/\d+"[^>]*>(.*?)</a>', block)
        genre = _field(r'href="(?:https:)?//book\.qq\.com/book-cate/[\d-]+"[^>]*>(.*?)</a>', block).lstrip(
            '·'
        )
        intro = _field(r'<p class="intro"[^>]*>(.*?)</p>', block)
        status = _field(r'<span[^>]*>\s*·\s*(完结|已完结|完本|连载中|连载)\s*</span>', block)
        length = _field(r'<span[^>]*>\s*·\s*([\d.]+万?字)\s*</span>', block)
        info = metadata.get(path.rsplit('/', 1)[-1], {})
        if info.get('title') != title:
            info = {}
        kind = _GENRES.get(genre, genre)
        yield dict(
            url=path,
            title=title,
            author=author,
            kind=kind,
            status=_status(status),
            length=length,
            date=info.get('publishtime', ''),
            latest=info.get('lastChapterName', ''),
            summary=_summary(intro, f'{author}创作的{kind}小说，入选 QQ 阅读男生热门榜。'),
        )


def parse(name, page):
    base = dict(SOURCES)[name]
    parser = {'book.zongheng.com': _zh, 'www.jjwxc.net': _jj, 'book.qq.com': _qq}[urlsplit(base).hostname]
    rows = {}
    for item in parser(page):
        if not all(item[k] for k in ('title', 'url', 'author', 'kind', 'summary')):
            continue
        url = urljoin(base, item['url'])
        if urlsplit(url)[:2] != urlsplit(base)[:2] or url in rows:
            continue
        item['summary'] = _GUIDES.get((item['title'], item['author']), item['summary'])
        if len(item['title']) > 90 or _SPAM.search(item['title'] + item['author'] + item['summary']):
            continue
        latest = item.pop('latest', '')
        if latest:
            if _SPAM.search(latest) or _NOISE.search(latest) or len(latest) > 62:
                latest = _field(r'^(第[零〇一二三四五六七八九十百千万两0-9]+[章节回])', latest)
            if latest:
                item['latest'] = latest
        item.update(url=url, date=_date(item['date']))
        rows[url] = item
        if len(rows) >= 36:
            break
    return list(rows.values())


def fetch(name, url):
    if (name, url) not in SOURCES:
        raise ValueError('未知网络小说来源')
    request = urllib.request.Request(
        url,
        headers={'User-Agent': 'AI-Rizhi/1.0 (+https://liltzer.github.io/ai-rizhi/)', 'Accept': 'text/html'},
    )
    with urllib.request.urlopen(request, timeout=9) as response:
        if urlsplit(response.geturl())[:2] != urlsplit(url)[:2]:
            raise ValueError('来源发生跨站跳转')
        raw = response.read(1_500_001)
    if len(raw) > 1_500_000:
        raise ValueError('榜单响应过大')
    page = raw.decode('gb18030' if 'jjwxc.net/' in url else 'utf8', errors='replace')
    if url == SOURCES[0][1]:
        order = re.search(r'<body\b[^>]*\border=[\"\x27](\d+)', page, re.I)
        if order and order[1] != '6':
            raise ValueError('纵横页面排序已变更')
    rows = parse(name, page)
    if not rows:
        raise ValueError(f'{name}未识别出可用的榜单条目')
    return rows
