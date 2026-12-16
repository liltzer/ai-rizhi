"""Flickr 公开作品增量源。只采集安全检索中最新的横幅照片。

匿名访问作品页复核日期、作者、公开状态、安全级别、题材与 CC 授权。
人像仍由 photos_open.py 人工选片，不能从标签确认年龄和衣着。
"""
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
from html import unescape
from http.client import HTTPException
import json
import re
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

if __package__:
    from .photos_open import LICENSES, make_entry
else:
    from photos_open import LICENSES, make_entry

ROOT = "https://www.flickr.com"
# 两次日更轮换题材，同时保留四个固定的最新检索。每次至多 8 个检索页、32 个作品页。
TOPICS = {
    "nature": ("mountain landscape", "waterfall", "glacier", "mountain lake", "seascape"),
    "street": ("street musician", "street vendor", "street photography", "street festival", "street market"),
    "car": ("Lamborghini", "Ferrari", "Porsche 911", "McLaren", "Aston Martin"),
    "city": ("skyline", "city skyline night", "Tokyo skyline", "Hong Kong skyline", "cityscape"),
}
LICENSE_IDS = {4, 5, 9, 11, 12}
# 使用原始标题、作者、描述、关键词做第二道筛选，不依赖检索匹配的单个词。
EXCLUDE = re.compile(
    r"nsfw|nud[ei]|topless|shirtless|swimwear|swimsuit|bikini|porn|sex|fetish|sensual|"
    r"erotic|lingerie|boudoir|underwear|breast|cleavage|see.through|provocative|pinup|"
    r"amateur|onlyfans|lolita|cosplay|gore|violent|violence|terroris|military|weapon|"
    r"gunfire|protest|homeless|poverty|beggar|funeral|cemetery|wreck|accident|crash|"
    r"\b(?:teen\w*|child\w*|kids?|girls?|boys?|baby|school|horror|blood|riot|war|army|"
    r"gun|guns|rifle|soldier|politics|police|drugs?|alcohol|smoking|death|hate|fuck\w*|"
    r"ai|3d|anime|drawing|painting|illustration|toy|diecast|lego|miniature|forza|render|"
    r"screenshot|cartoon|portrait|selfie|mural|poster|statue|rally)\b|"
    r"pedal car|toycar|model car|figurine|helicopter|aircraft|agustawestland|lamborghini lm002|"
    r"tractor|dry waterfall|\bdolls?\b|scale model|ferrari land|rollercoaster|"
    r"midjourney|generativeai|stablediffusion|aigenerated|artificialintelligence|granturismo|"
    r"裸|性感|泳衣|泳装|内衣|兒童|儿童|暴力|武器|戦争|战争|グラビア|ヌード", re.I)
SUBJECT = {
    "nature": r"mountain|waterfall|glacier|seascape|cascad|snowpeak|alpine|alps|fjord|山峰|瀑布",
    "street": r"street\s*(?:photo|music|vendor|market|festival|perform)|busker|musician|street.*(?:people|pedestrian)|街拍",
    "car": r"lamborghini|ferrari|porsche\s*911|mclaren|aston\s*martin",
    "city": r"skyline|cityscape|skyscraper|天际线",
}
PLACES = {
    "tokyo": "东京", "london": "伦敦", "hong kong": "香港", "shanghai": "上海",
    "cairo": "开罗", "rome": "罗马", "whistler": "惠斯勒", "manhattan": "曼哈顿",
    "antalya": "安塔利亚", "castile": "卡斯蒂利亚", "canaima": "卡奈马",
    "new orleans": "新奥尔良", "papua new guinea": "巴布亚新几内亚",
    "calgary": "卡尔加里", "halifax": "哈利法克斯", "chicago": "芝加哥", "warsaw": "华沙",
    "dubai": "迪拜", "san francisco": "旧金山", "new york": "纽约", "paris": "巴黎",
    "singapore": "新加坡", "iceland": "冰岛", "alaska": "阿拉斯加", "norway": "挪威",
}
BRANDS = {"lamborghini": "兰博基尼", "ferrari": "法拉利", "porsche": "保时捷",
          "mclaren": "迈凯伦", "aston martin": "阿斯顿·马丁"}


def _read(url):
    req = Request(url, headers={"User-Agent": "AI-Rizhi-Photos/1.0 (public CC photo updates)"})
    with urlopen(req, timeout=12) as response:
        target = urlsplit(response.geturl())
        if target.scheme != "https" or target.netloc != "www.flickr.com":
            raise ValueError("Flickr 作品页跳转异常")
        raw = response.read(3_000_001)
    if len(raw) > 3_000_000:
        raise ValueError("Flickr 响应过大")
    return raw.decode("utf-8")


def _model(html, marker):
    return json.JSONDecoder().raw_decode(html[html.index(marker) + len(marker):].lstrip())[0]


def _landscape(size):
    return (size["width"] >= 1000 and size["height"] >= 500
            and 1.32 <= size["width"] / size["height"] <= 2.1)


def _safe(*parts):
    text = unescape(" ".join(str(part or "") for part in parts))
    return not EXCLUDE.search(text) and len(text) <= 5000


def _search(topic):
    category, query = topic
    params = dict(text=query, sort="date-posted-desc", safe_search=1, orientation="landscape",
                  content_type=1, license="4,5,9,11,12")
    html = _read(ROOT + "/search/?" + urlencode(params))
    data = _model(html, '"search-photos-lite-models":')[0]["data"]["photos"]["data"]["_data"]
    found = []
    for item in data[:25]:
        p = item["data"]
        owner = p.get("ownerNsid", "")
        number = p.get("id", "")
        size = p.get("sizes", {}).get("data", {}).get("l", {}).get("data")
        if (p.get("isPublic") is not True or p.get("license") not in LICENSE_IDS
                or not re.fullmatch(r"\d+@N\d+", owner) or not re.fullmatch(r"\d+", number)
                or not size or not _landscape(size) or not p.get("title", "").strip()
                or not _safe(p["title"], p.get("description"), p.get("username"))):
            continue
        # 对题材明确和有人收藏的照片略作优先，避免同一作者的连拍占满一批。
        priority = (bool(re.search(SUBJECT[category], p["title"], re.I)),
                    bool(p.get("faveCount")), int(number))
        found.append((priority, (category, owner, number)))
    return [row for _, row in sorted(found, reverse=True)]


def _caption(category, original, tags):
    text = (original + " " + tags).lower()
    if category == "car":
        for brand, zh in BRANDS.items():
            if brand in original.lower():
                return re.sub(re.escape(brand), zh, original, flags=re.I)[:45]
    place = next((zh for key, zh in PLACES.items() if re.search(r"\b" + re.escape(key) + r"\b", text)), "")
    if category == "nature":
        label = next((zh for word, zh in (("glacier", "冰川"), ("waterfall", "瀑布"),
                     ("lake", "山湖"), ("seascape", "海岸"), ("snow", "雪山"))
                     if word in text), "山景")
    elif category == "street":
        label = next((zh for word, zh in (("fishmonger", "鱼市摊主"), ("food stall", "小吃摊"),
                     ("food cart", "街头餐车"), ("takoyaki", "章鱼烧摊位"),
                     ("music", "街头乐手"), ("busker", "街头艺人"),
                     ("market", "街市"), ("vendor", "街边摊贩"), ("festival", "街头节庆"))
                     if word in text), "街拍")
    elif category == "city":
        label = "城市夜景" if "night" in text else "天际线"
    else:
        label = "跑车"
    if place:
        return place + label
    name = re.sub(r"^\w+_\d+:\s*", "", original)
    if len(name) > 35:
        name = name[:35].rsplit(" ", 1)[0] + "…"
    return f"{label} · {name}"


def _verify(candidate):
    category, owner, number = candidate
    html = _read(f"{ROOT}/photos/{owner}/{number}/")
    photo = _model(html, '"photoModel":')
    models = _model(html, '"main":')
    privacy = models["photo-privacy-models"][0]["data"]
    stats = models["photo-stats-models"][0]["data"]
    meta = models["photo-head-meta-models"][0]["data"]
    # Flickr 页面内部的 safetyLevel=0 才是安全，检索参数 safe_search=1 则表示开启安全检索。
    if (category not in TOPICS or type(photo["safetyLevel"]) is not int
            or any(v["id"] != number for v in (photo, privacy, stats, meta))
            or privacy["isPublic"] is not True or photo["owner"]["id"] != owner
            or photo["mediaType"] != "photo" or photo["contentType"] != 0
            or photo["isVideo"] is not False or photo["safetyLevel"] != 0
            or photo["needsInterstitial"] is not False or photo["systemModerated"] is not False
            or photo["license"] not in LICENSE_IDS or not _landscape(photo["sizes"]["l"])):
        return None
    posted = dt.datetime.fromtimestamp(int(stats["datePosted"]), dt.timezone.utc)
    if not dt.timedelta(0) <= dt.datetime.now(dt.timezone.utc) - posted <= dt.timedelta(days=90):
        return None
    title = unescape(photo["title"]).strip()
    tags = meta.get("keywords", "")
    author = unescape(photo["owner"]["username"]).strip()
    if (not title or len(title) > 200 or not _safe(title, author, tags, photo.get("description"))
            or not re.search(SUBJECT[category], title + " " + tags, re.I)):
        return None
    licenses = models["license-models"]
    license_url = next(v["data"]["url"] for v in licenses if v["data"]["id"] == str(photo["license"]))
    if license_url not in LICENSES:
        return None
    sizes = {str(v["width"]): "https:" + v["url"] for v in photo["sizes"].values()
             if 320 <= v["width"] <= 1024 and not v.get("isRestricted")}
    row = make_entry(category, _caption(category, title, tags), dict(
        license=license_url, author=author, page=ROOT + photo["url"], originalTitle=title, urls=sizes))
    if row["id"] != "op-" + number or row["url"] != meta["og:image"] or row["url"] == row["thumb"]:
        return None
    row.pop("local")
    row["published"] = posted.date().isoformat()
    return row


def _attempt(fn, arg):
    try:
        return fn(arg)
    except (OSError, HTTPException, ValueError, KeyError, IndexError, TypeError, AttributeError,
            OverflowError, StopIteration):
        return None


def fetch():
    """返回最多 24 张近期作品。无合格记录时由上层保留上次同步结果。"""
    now = dt.datetime.now(dt.timezone.utc)
    slot = now.date().toordinal() * 2 + now.hour // 12
    topics = [(cat, choices[i]) for cat, choices in TOPICS.items()
              for i in (0, 1 + slot % (len(choices) - 1))]
    seen = set()
    batches = []
    with ThreadPoolExecutor(max_workers=5) as pool:
        for results in pool.map(lambda topic: _attempt(_search, topic), topics):
            batch = []
            authors = set()
            for candidate in results or []:
                category, owner, number = candidate
                if owner in authors or number in seen:
                    continue
                seen.add(number)
                authors.add(owner)
                batch.append(candidate)
                if len(batch) == 4:
                    break
            batches.append(batch)
        candidates = [batch[i] for i in range(4) for batch in batches if i < len(batch)]
        photos = [photo for photo in pool.map(lambda c: _attempt(_verify, c), candidates) if photo]
    if not photos:
        raise RuntimeError("Flickr 未返回符合安全、授权及尺寸要求的近期照片")
    return sorted(photos, key=lambda p: p["published"], reverse=True)[:24]
