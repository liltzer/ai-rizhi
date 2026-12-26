"""Chinese comic listings. Fetch HTML metadata only, never episodes or cover images."""

from __future__ import annotations

import datetime as dt
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

from fiction_feeds import _field, _text

_DONG = 'https://www.dongmanmanhua.cn/'
_KAN = 'https://www.kanman.com/sort/'
_MAN = 'https://www.manmanapp.com/comic/category-'
SOURCES = [
    ('咚漫·每周推荐', _DONG),
    ('漫漫·悬疑', _MAN + '15.html'),
    ('漫漫·搞笑', _MAN + '6.html'),
    ('看漫画·人气', _KAN),
] + [('漫漫·' + genre, _MAN + code + '.html') for code, genre in (
    ('29', '奇幻'), ('7', '古风'), ('17', '热血'), ('12', '日常'),
    ('26', '穿越'), ('10', '暖萌'), ('16', '仙侠'), ('18', '都市'),
    ('4', '恋爱'), ('19', '恐怖'), ('28', '重生'), ('24', '西幻'),
)]

# Reading notes for titles currently on the lists. Selection and order stay with the publisher.
_NOTES = {
    '我们公会的爱豆': '她借弟弟的账号打游戏，想向公会里的女神讨教攻略。可对方用的也是假身份。',
    '如出一辙的女儿': '弟弟溺亡后，一直听话的吉晓茗第一次怀疑起妈妈。她想起了母亲当时的笑。',
    '觉醒吧，铲屎官！': '一觉醒来，身怀绝技的高手成了橘猫。更巧的是，收养他的人也有超能力。',
    '文科X理科': '年级第一的她总差几分才满分。她决定找理科那位常考满分的同学问个究竟。',
    '天魔育成': '眼看就要死在华山高手剑下，雪辉面前突然跳出一个选项。要不要重新开始？',
    '刺身刀制霸英雄学院': '刀法再好，也架不住游戏只给发一把切生鱼片的刀。偏偏他还得靠它闯荡学院。',
    '成为塔防游戏里的暴君': '他终于打通了最难的一关，转眼却被扔进游戏，卡在了新手教程里。',
    '星梦偶像计划': '少女为追查天后陨落的内幕登上选秀舞台。再遇昔日好友，她却得瞒住此行的目的。',
    '危险的同学': '少年总在她最孤单时出现。可自从交了这个朋友，教室里的怪事就没停过。',
    '痞子学霸': '在校风出了名差的职高，一群学生想组个学习小组。要想安静看书，先得守住课桌。',
    '反转练习生': '一颗药丸让失意的练习生变回了前世的模样。现在，他得在女团里争取出道机会。',
    '狐狸游戏': '既是同桌又是邻居的两个女孩一起考进名校，却被卷进了一场考验友情的游戏。',
    '化身野蛮人在异界生存': '成了游戏里的蛮族战士，李翰秀头一件要紧事是筹钱缴税。身份一旦暴露，麻烦更大。',
    '怪力乱神': '富家公子进牢房挑替身，看中了一个和自己一模一样的囚犯。囚犯却另有打算。',
    '甘愿受骗': '她乐得躲在人群边上，偏有个人爱来招惹她。每一句像玩笑的情话，都得猜几分真假。',
    '重生后我只想要公爵的孩子': '为了再见自己的孩子，她和前夫签下一年婚约。这一次，丈夫却像换了个人。',
    '品格试炼': '少女为了当法官考进名校。她很快发现，拿高分只解决了一小部分难题。',
    '我独自满级新手': '全服只有镇赫通关过的游戏快没人玩了。他刚打算退游，游戏里的塔出现在现实中。',
    '剑尊归来': '一百年前的剑术宗师成了街头的小乞丐。招式他都记得，可自己的门派怎么样了？',
    '不良指导官': '学校里的老师管不住学生，只好请来特派指导官罗华振。学生们准备给他个下马威。',
    '迷雾禁区': '姜但丁去国际监狱教导囚犯。暴动过后，他自己也成了出不去的那一个。',
    '杀手巴德罗': '老杀手临退休才发现，公司悬赏的是自己。好不容易逃过一劫，身体却年轻了几十岁。',
    '潜入！财阀学校': '李多京混进富家子弟的学校，想找到仇人的儿子。麻烦的是，她根本认不出目标。',
    '世琳的铁律': '人人躲着走的女孩和优等生分进同一个学习小组。男孩第一次有机会核对校园传闻。',
    '绝对回归': '剑无极花了一生都没能赢过仇人。他决定把时间倒回去，趁对方还不够强再试一次。',
    '懒惰少爷的觉醒': '靠睡觉逃避现实的少爷梦见一个没天分的人，几十年如一日地练剑。醒来后，他也想试试。',
    '地堡的白昼': '她误闯地堡，曾被她抛下的少年就站在出口前。这次，换他封住了退路。',
    '特聘要员': '韩峰第五次考公终于上岸。到了环境部才知道，这份工作的第一道难题是打怪。',
    '标签是初恋': '少女突然能读懂别人心里的想法。她最想看的那个人，却给了她最难接受的评价。',
    '某天成为魔神': '处处受排挤的天如运见到了未来的子孙，对方还带着一份礼物，一群能住进身体的微型机器。',
    '绝对剑感': '小探子昭云辉回到十年前，耳边多了一种从没听过的声音。那是剑在说话。',
    '超人的时代': '同学眼里的普通学生林江，一离开学校，就得和搭档一起抵挡怪物的入侵。',
    '怠尊秘录': '江湖传说里，他是救过天下的大侠。另一本记录里，他的为人却让人不敢恭维。',
    '为了你的完美结局': '她费了很大力气才逃出书里的世界。回到现实后，那个书中人又站到了她面前。',
    '现实闯关': '被迫替人打游戏的河道元回到一周前。眼前依然有任务弹窗，可这回得在现实里完成。',
    '社死游戏': '全班玩惩罚游戏，她从未报名参加，偏偏每一轮受罚的人都是她。',
    '今天也没有表白成功': '苏果给自己设计了一连串告白机会，计划却次次落空。那个看似单纯的男生到底知道多少？',
    '影子侦探': '很久没跟外人来往的恩宇遇见了社区民警朴泰文。两人从陌生人慢慢成了搭档。',
    '杀手王妃不好惹': '杀手穿越后刚从池塘爬出来，就把推她下水的人扔了回去。偏有人看了个正着。',
    '重返圈底当影后': '影后与小演员交换了身体。小演员拒绝换回来，她只好从最不起眼的角色重新演起。',
    '全世界都想打败我': '游戏里的大魔王掉进了真正的武林。他还在到处找玩家，身后已跟了一群小弟。',
    '真真难为': '李真真进了恋爱游戏，忙着学剑、陪师姐聊天、替同门排忧解难，哪还有空恋爱？',
    '朕的皇后是公公': '为了修正历史，她必须把一位姑娘送上后位。谁知刚进宫，身份就被换成了太监。',
    '奥斯卡教主了解一下': '穿越成武林盟主却没有半点功夫，她只好靠演技撑场面，连身边的敌人都没认出来。',
    '不准成精': '街坊里的妖精们一直遵守规定，假装自己只是普通邻居。直到一位年轻的捉妖师搬来。',
    '通灵王妃': '灵媒穿越回古代，正想拒绝包办婚姻，王爷却承认看中的正是她和鬼魂交谈的本事。',
    '两不疑': '互相看不顺眼的帝后换了身体。皇帝得去应付后宫，皇后则要上朝处理国事。',
    '我和她的男友': '她突然发现自己成了第三者。前任步步紧逼，男友又迟迟做不了决定。',
    '胖回大唐当女神': '陆小润一直为自己的身材发愁，一朝来到唐代，周围人的审美却全变了。',
    '小王爷看开点': '娇生惯养的小王爷被送去山庄改脾气，偏偏管他的是个嘴上不饶人的大师兄。',
    '纯爱作者与男特助': '连业一心想当编辑，先当上了女作家陆小颖的助理。作家的新乐趣，是逗他脸红。',
    '诶？捡到一个小僵尸 第二季': '动身寻找小青花瓷时，另一个谜也冒了出来。当初捡到小僵尸真的是巧合吗？',
    '我的男主角他总是不来': '没谈过恋爱的曾筱筱醒来成了孕妇。另一边，想休假的上班族孙迟得重读高三。',
    '骗子先生与撒谎的我': '她扮成了男人，他扮成了女人。两个人见面，谁会先露馅？',
    '陛下请自重': '田七接连送走三个主子，宫里人人躲着走，偏偏皇帝点名要田七来侍候。',
    '一代班掌': '武林掌门和校园小说女主角共用一副身体。再有人欺负她，先得过掌门这关。',
    '欧米茄档案': '跑腿警察宋钡碰上一桩怪案，被迫和法医闪博搭档。验尸时，搭档先让他开了眼。',
    '前夫十八岁': '收到离婚协议那天，红霞回到了十年前。坐在她身旁的同桌正是未来的前夫。',
    '我的妖仙老公': '一场大病后，她以为怀孕只是做了个长梦，直到发现孩子的父亲是一条蛇。',
    '他的遗书': '遗书每周才送来一段。她只好跟着迟到的字句，查清写信的人当初遭遇了什么。',
    '我不可能和纸片人谈恋爱': '漫画家穿越成公主后又提笔画漫画。这回，笔下的人物直接跳出来要求改剧情。',
    '谢谢你': '婚礼前夕，准新娘接到未婚夫的死讯。他生前瞒着她的病情，让她对那场意外起了疑心。',
    '共生symbiosis': '植物接连灭绝，鲜花只剩富人买得起。有科学家提出了一个新办法，把花种在人身上。',
    '凤逆天下': '公主府里最不受待见的小姐醒了过来，身体里却换成了一个来自现代的职业杀手。',
    '风起苍岚': '曾经在游戏里稳居榜首的高手，到了修仙世界却成了得从头学起的小医师。',
    '穿越西元3000后': '学校露营时，叶冰瑶和同伴走进一座泛着绿光的山洞，出来时已是遥远的未来。',
    '妖神记': '在这里，人能借妖灵的力量战斗。一本关于时空的奇书，给了少年重来一次的机会。',
    '寻找前世之旅': '有人专门替人解决前世留下的麻烦。接下委托后，得先回到事情最初发生的那一世。',
    '皇帝的独生女': '投胎成了帝国唯一的公主，她却发现所有人看她的眼神都带着同情。',
    '血族禁域': '三个由基因克隆而来的姐妹，被卷进血族的圈套。她们手里的信物还有真假之分。',
    '元尊': '皇子周元被夺走与生俱来的好运，连练武都成了难题。第一步，他要重新打通经脉。',
    '逆天邪神': '新婚夜遭人暗算，身受重伤的天才却得到一面能让人生重来的镜子。',
}

_BAD = re.compile(
    r'[<>�]|https?://|www\.|加群|扫码|公众号|粉丝群|色情|成人向|情色|强奸|露骨|付费推广|QQ群', re.I
)


def _read(url, limit=900_000):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; AI-Rizhi/1.0)'})
    with urllib.request.urlopen(req, timeout=9) as response:
        if urlsplit(response.url).netloc != urlsplit(url).netloc or urlsplit(response.url).scheme != 'https':
            raise ValueError('unexpected publisher redirect')
        return response.read(limit).decode('utf-8', 'replace')


def _intro(title, blurb):
    if title in _NOTES:
        return _NOTES[title]
    blurb = re.sub(r'【[^】]*】', '', blurb).strip()
    for sentence in re.findall(r'[^。！？!?]+[。！？!?]', blurb):
        line = sentence.strip()
        if 11 <= len(line) <= 32 and not re.search(
            r'更新|独家|新作|力作|付费|责编|连载|作者|阅读|[《》【】“”]|…', line
        ):
            return line
    return ''


def _dong(body):
    for href, block in re.findall(r'<a\b[^>]*?href="([^"]+)"[^>]*>(.*?)</a>', body, re.S):
        url = urljoin(_DONG, href)
        if not re.fullmatch(
            r'https://www\.dongmanmanhua\.cn/[\w-]+/[\w-]+/list\?title_no=\d+', url, re.ASCII
        ):
            continue
        title = _field(r'class="subj">([^<]*)<', block)
        author = _field(r'class="author">([^<]*)<', block)
        kind = _field(r'class="genre [^"]*">([^<]*)<', block)
        blurb = _field(r'<p class="summary[^"]*"[^>]*>(.*?)</p>', block)
        if not blurb:
            continue
        status = '已完结' if '>COMPLETED<' in block else '状态未标明'
        if '>UP<' in block or '>NEW<' in block:
            status = '连载中'
        yield dict(
            title=title,
            author=author,
            kind=kind,
            status=status,
            summary=_intro(title, blurb),
            url=url,
            date='',
            latest='',
            tag='休刊中' if '>HIATUS<' in block else kind,
        )


def _man(body, kind):
    for block in re.findall(r'<div class="classification">(.*?)</div>', body, re.S):
        match = re.search(r'<li class="title [^"]*">\s*<a href="(/comic-\d+\.html)"[^>]*>([^<]*)</a>', block)
        if not match:
            continue
        title = _text(match[2])
        author = _field(r'<li class="subtitle [^"]*">(.*?)</li>', block)
        blurb = _field(r'<li class="text [^"]*">(.*?)</li>', block)
        status = '已完结' if re.search(r'【[^】]*完结[^】]*】', blurb) else '状态未标明'
        yield dict(
            title=title,
            author=author,
            kind=kind,
            status=status,
            summary=_intro(title, blurb),
            url=urljoin(_MAN, match[1]),
            date='',
            latest='',
            tag=kind,
        )


class _Metadata(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.data = {}
        self.feed(page.partition('</head>')[0])

    def handle_starttag(self, tag, attrs):
        if tag == 'meta':
            info = dict(attrs)
            self.data[info.get('property')] = info.get('content') or ''


def _kan_book(path):
    url = urljoin(_KAN, path)
    try:
        meta = _Metadata(_read(url, 16384)).data
        title = meta['og:title']
        if meta['og:url'] != url:
            return
        day = meta.get('og:novel:update_time', '')
        if not re.fullmatch(r'\d{4}-\d\d-\d\d', day):
            day = ''
        if day:
            dt.date.fromisoformat(day)
        kind = meta['og:novel:category'].split(',')[0]
        status = {'连载': '连载中', '完结': '已完结'}.get(meta.get('og:novel:status'), '状态未标明')
        return dict(
            title=title,
            author=meta['og:novel:author'],
            kind=kind,
            status=status,
            summary=_intro(title, meta.get('og:description', '')),
            url=url,
            date=day,
            latest=meta.get('og:novel:latest_chapter_name', ''),
            tag=kind,
        )
    except (OSError, ValueError, KeyError):
        return


def fetch(name, url):
    if (name, url) not in SOURCES:
        raise ValueError('unknown source')
    body = _read(url)
    if url == _KAN:
        paths = re.findall(r'<h3 class="acgn-title">\s*<a href="(/\d+/)"', body)
        with ThreadPoolExecutor(max_workers=2) as pool:
            rows = list(pool.map(_kan_book, list(dict.fromkeys(paths))[:10]))
    elif url == _DONG:
        rows = _dong(body)
    else:
        rows = _man(body, name.split('·')[-1])
    seen = {}
    for row in rows:
        if (
            row
            and all(row[k] for k in ('title', 'kind', 'author', 'summary'))
            and not _BAD.search(' '.join(v for k, v in row.items() if k != 'url'))
        ):
            seen.setdefault(row['url'], row)
    return list(seen.values())[:36]
