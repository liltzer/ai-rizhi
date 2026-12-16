"""News admission. Keep page text transient; persist only provenance and aggregate counts."""

from __future__ import annotations

import concurrent.futures as futures
import datetime as dt
import re
from collections import Counter
from difflib import SequenceMatcher
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

import evidence
from core import FeedFetcher, canonical, clean, feed_date, now, stamp

VERSION = 1
# Only these feeds can supply extra evidence. Their items never enter the news queue.
REFERENCES = (
    ("新华网", "https://www.news.cn/politics/"),
    ("新华网", "https://www.news.cn/world/"),
    ("央视网", "https://news.cctv.com/china/"),
    ("央视网", "https://news.cctv.com/world/"),
    ("IT之家", "https://www.ithome.com/rss/"),
    ("机核", "https://www.gcores.com/rss"),
)
RUMOR = re.compile(
    r"传闻|网传|据传|爆料|疑似|或将|有望|据悉|谣言|辟谣|未获证实|尚未证实|知情人士|匿名消息|消息人士|"
    r"不实消息|未经证实|谣传|疑泄露|^传(?:[：: ]|[A-Z])|传出|傳聞|網傳|\b(?:rumou?rs?|allegedly|leaked?|unconfirmed|reportedly)\b",
    re.I,
)
PROMO = re.compile(
    r"优惠券|抽奖|限时免费|限时折扣|免费领取|扫码|返现|团购|促销|活动报名|开售立减|广告合作|付费推广|赞助内容|"
    r"速抢|必看|斩获.{0,8}第一|登顶.{0,12}珠峰|重新豪华|全网疯传|震惊|炸裂|太疯狂|杀疯|史上最强|全网首发|\b(?:sponsored|giveaway|early bird)\b",
    re.I,
)
SENSITIVE = re.compile(
    r"伤亡|死亡|遇难|身亡|确诊|疫情|治愈|癌症|暴跌|暴涨|暴雷|空袭|突袭|击落|伤者|被捕|遇袭|被查|被拘|贪腐|涉嫌|通缉|遇害|暴毙|绑架|破产|裁员|紧急撤离|"
    r"\b(?:fatalities|killed|casualties|cures?|arrested)\b",
    re.I,
)
PUBLIC = re.compile(
    r"国务院|外交部|发改委|央行|国家\w{1,8}(?:局|部|委|院)|国台办|教育部|工信部|商务部|"
    r"财政部|发布会|全国人大|全国政协|最高法|最高检|联合国|欧盟|总统|总理|政府|首相|峰会|议会|"
    r"卫星|航天|发射|空间站|经济|金融|贸易|关税|出口|进口|条约|协议|气候|地震|颁布|宣布|通报|新规|"
    r"选举|宣言|外交|会谈|会见|出访|立法|审议|表决|公报|决议|政策|通车|开通|正式实施"
)
ATTRIBUTION = re.compile(
    r"(?:官方|片方|发行商|制作组|开发商|开发团队|工作室|公司|团队|机构|组织|委员会|发言人|记者|主席|总统|总理|政府|"
    r"国务院|人大|政协|外交部|央行|国台办|国家.{1,8}局|财政部|商务部|教育部|卫星发射中心|新华社|中新网|"
    r"阿里|腾讯|百度|字节|小米|华为|谷歌|微软|英伟达|OpenAI|Anthropic|DeepMind|Steam|任天堂)"
    r"[^。！？]{0,46}(?:发布|公布|官宣|宣布|通报|表示|发射|开源|指出|公开|推出|启动|举行|签署|披露|上线|通过|获悉|接受采访|答记者问|声明)",
    re.I,
)
NORMAL = re.compile("[^a-z0-9\u3400-\u9fff]+")


def norm(s):
    return NORMAL.sub("", s.lower())


def in_window(d):
    return now().date() - dt.timedelta(days=6) <= d <= now().date()


def is_recent(a):
    try:
        return in_window(dt.date.fromisoformat(a["eventDate"]))
    except (ValueError, KeyError, TypeError):
        return False


def link(a):
    return canonical(a["sources"][0]["url"])


def trusted(url, source):
    try:
        p = urlsplit(url)
        return (
            p.scheme == "https"
            and p.hostname == urlsplit(source).hostname
            and p.netloc.lower() == p.hostname
            and p.path not in ("", "/")
            and canonical(url) != canonical(source)
        )
    except (ValueError, TypeError):
        return False


class ReferenceIndex(HTMLParser):
    def __init__(self, name, url):
        super().__init__()
        self.name, self.url, self.rows, self.href = name, url, [], None

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.href = dict(attrs).get("href")
            self.parts = []

    def handle_data(self, data):
        if self.href:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag != "a" or not self.href:
            return
        url = urljoin(self.url, self.href)
        self.href = None
        date = re.search(r"/(20\d{2})/?(\d{2})/?(\d{2})/", urlsplit(url).path)
        title = clean("".join(self.parts), 180)
        if date and trusted(url, self.url) and len(norm(title)) >= 9:
            self.rows.append(
                {
                    "company": self.name,
                    "title": title,
                    "eventDate": "-".join(date.groups()),
                    "sources": [{"url": url}],
                }
            )


def read_index(source):
    name, url = source
    try:
        if url.endswith("/rss") or url.endswith("/rss/"):
            rows = FeedFetcher().fetch({"name": name, "url": url})
        else:
            parser = ReferenceIndex(name, url)
            parser.feed(FeedFetcher.transport(url).decode("utf-8", "replace"))
            rows = parser.rows
        return [a for a in rows if trusted(link(a), url) and is_recent(a)]
    except Exception:
        return []


def references():
    with futures.ThreadPoolExecutor(max_workers=4) as pool:
        return [a for batch in pool.map(read_index, REFERENCES) for a in batch]


def consistent(a, b):
    # Reject contradictory numbers or polarity, even for near-identical headlines.
    if re.findall(r"\d+(?:\.\d+)?", a) != re.findall(r"\d+(?:\.\d+)?", b):
        return False
    negative = r"取消|否认|无|未|不|反对|停止|减少|下跌|暂停|禁止|失败|下降|下调|推迟|延期|no longer|\bnot\b"
    if re.findall(negative, a) != re.findall(negative, b):
        return False
    a, b = norm(a), norm(b)
    return min(len(a), len(b)) >= 9 and (a == b or SequenceMatcher(None, a, b).ratio() >= 0.84)


# Headlines and introductions should share substantive words with the actual article.
# This rejects unrelated landing pages. It is not a claim-level truth classifier.
def related(title, body):
    zh = r"[\u3400-\u9fff]"
    if len(re.findall(zh, title)) >= 4:
        if len(re.findall(zh, body)) < 6:
            return False
        words = {run[i : i + 2] for run in re.findall(zh + "+", title) for i in range(len(run) - 1)}
        words -= {"发布", "今日", "宣布", "正式", "表示", "消息", "最新", "报道", "记者", "昨天", "近日"}
        if not words:
            return False
        return sum(word in body for word in words) >= min(2, len(words))
    words = set(re.findall("[a-z0-9]{3,}", title.lower())) - set(
        "for and are has how with the from this more into our new can all your you".split()
    )
    return bool(words and words.intersection(re.findall("[a-z0-9]{3,}", body.lower())))


def page_problem(article, page):
    if not page["ok"]:
        return page["reason"]
    dated = page.get("publishedAt", "")
    parsed = feed_date(dated) if dated else None
    if (
        not parsed
        or not in_window(parsed.date())
        or (len(dated) > 10 and parsed > now())
        or (dt.date.fromisoformat(article["eventDate"]) - parsed.date()).days
        not in ((0, 1) if len(dated) == 10 else (0,))
    ):
        return "page_date"
    body = page["text"]
    if len(norm(body)) < 35:
        return "no_body"
    if RUMOR.search(body[:300]) or PROMO.search(body[:300]):
        return "unconfirmed_or_promo"
    if not related(article["title"], body):
        return "body_mismatch"
    # An extract that adds large figures absent from both the title and full text is not safe to repeat.
    claim = re.compile(r"(?<![0-9.])\d+(?:\.\d+)?(?:亿元|亿美元|万人|万元|%|亿|万|人死亡|人受伤|人遇难)")

    def normalize(t):
        return t.replace("％", "%").replace(",", "")

    stated = set(claim.findall(normalize(article.get("summary", ""))))
    if stated - set(claim.findall(normalize(article["title"] + " " + body))):
        return "figure_mismatch"
    return ""


def corroborate(a, refs, checker, sensitive_text=""):
    risks = set(SENSITIVE.findall(sensitive_text))
    counts = set(re.findall(r"\d+人(?:死亡|受伤|遇难|身亡)", sensitive_text))
    for ref in refs:
        if abs((dt.date.fromisoformat(a["eventDate"]) - dt.date.fromisoformat(ref["eventDate"])).days) > 1:
            continue
        if urlsplit(link(a)).hostname == urlsplit(link(ref)).hostname:
            continue
        if (
            not consistent(a["title"], ref["title"])
            or RUMOR.search(ref["title"])
            or PROMO.search(ref["title"])
        ):
            continue
        result = checker(ref)
        if not page_problem(ref, result) and len(result["text"]) >= 45:
            text = ref["title"] + " " + result["text"]
            if not risks.issubset(SENSITIVE.findall(text)) or not counts.issubset(
                re.findall(r"\d+人(?:死亡|受伤|遇难|身亡)", text)
            ):
                continue
            return {"title": ref["company"], "url": link(ref)}
    return None


def precheck(a, source):
    if not trusted(a["sources"][0]["url"], source):
        return "domain"
    date = feed_date(a.get("publishedAt", ""))
    if not date or date > now() or not in_window(date.date()) or date.date().isoformat() != a["eventDate"]:
        return "date"
    if len(norm(a["title"])) < 5:
        return "short"
    head = a["title"] + " " + a.get("summary", "")
    if RUMOR.search(head) or PROMO.search(head):
        return "unconfirmed_or_promo"
    if a["category"] in ("国内要闻", "国际要闻") and not PUBLIC.search(head):
        return "low_priority"
    return ""


def inspect(a, official, refs, checker):
    page = checker(a)
    reason = page_problem(a, page)
    if reason:
        return None, reason
    body, dated = page["text"], page["publishedAt"]
    review = {"version": VERSION, "checkedAt": stamp(), "pageDate": dated[:10]}
    lead = a["title"] + " " + a.get("summary", "") + " " + body[:280]
    sensitive = SENSITIVE.search(lead)
    if not official or sensitive:
        ref = corroborate(a, refs, checker, lead if sensitive else "")
        if ref:
            review.update(basis="coverage", reference=ref)
        elif sensitive:
            return None, "no_second_report"
        elif a["company"] == "1905 电影网" and re.search(
            r"《[^》]{2,46}》.{0,20}(?:定档|官宣|发布|上映|释出|杀青|开机|公开|预告)", body[:520]
        ):
            review["basis"] = "film_material"
        elif not ATTRIBUTION.search(body[:850]):
            return None, "no_attribution"
        else:
            review["basis"] = "attributed"
    else:
        review["basis"] = (
            "author"
            if a["company"] == "Hugging Face" and a["sources"][0]["url"].split("/blog/")[-1].count("/")
            else "publisher"
        )
    return {**a, "review": review}, ""


def deduplicate(items):
    seen = set()
    for a in items:
        if a.get("review"):
            key = norm(a["title"])
            if key in seen:
                continue
            seen.add(key)
        yield a


def reusable(prev, a, name, hours):
    meta = (prev or {}).get("review", {})
    checked = feed_date(meta.get("checkedAt", ""))
    return (
        meta.get("version") == VERSION
        and checked
        and now() - dt.timedelta(hours=hours) < checked <= now()
        and prev["title"] == a["title"]
        and prev.get("summary") == a.get("summary")
        and prev["company"] == name
    )


def keep_prior(a):
    # An unavailable feed is not a perpetual endorsement of a previously accepted report.
    return not is_recent(a) or bool(reusable(a, a, a["company"], 48))


class Gate:
    """Check new items before insertion. Keep pre-existing older archives out of current news."""

    def __init__(self, previous, refs, checker=evidence.check):
        self.refs, self.checker = refs, checker
        self.previous = {link(a): a for a in previous}
        self.stats = {}
        self.blocked = set()

    def select(self, rows, name, source, official=False):
        stats = Counter()
        approved = []
        pending = {}
        counts = Counter()
        seen = set()
        old = [a for a in self.previous.values() if a["company"] == name and is_recent(a)]
        by_url = {link(a): a for a in old + rows}
        for url, a in sorted(by_url.items(), key=lambda pair: pair[1].get("publishedAt", ""), reverse=True):
            reason = precheck(a, source)
            prev = self.previous.get(url)
            if prev and prev["eventDate"] != a["eventDate"]:
                reason = "redated"
            token = norm(a["title"])
            if reason or token in seen:
                stats[reason or "duplicate"] += 1
                continue
            seen.add(token)
            if reusable(prev, a, name, 24):
                approved.append(prev)
                stats["reused"] += 1
                continue
            if len(pending) >= 18 or counts[a["eventDate"]] >= 10:
                stats["limit"] += 1
                continue
            counts[a["eventDate"]] += 1
            pending[url] = a

        def check(a):
            try:
                return inspect(a, official, self.refs, self.checker)
            except Exception:
                return None, "check_error"

        with futures.ThreadPoolExecutor(max_workers=2) as pool:
            for (url, a), (result, reason) in zip(pending.items(), pool.map(check, pending.values())):
                if not result:
                    # A transient network failure may reuse a recent, unchanged review.
                    # Never reuse a failed content check or an HTTP withdrawal.
                    prev = self.previous.get(url)
                    if reason == "fetch_failed" and reusable(prev, a, name, 48):
                        approved.append(prev)
                        stats["cached_offline"] += 1
                        continue
                    stats[reason] += 1
                    continue
                prev = self.previous.get(url)
                if (
                    prev
                    and prev["company"] == name
                    and prev["title"] == a["title"]
                    and prev.get("summary") == a.get("summary")
                ):
                    result = {**prev, "review": result["review"]}
                approved.append(result)
        # Daily limits apply across runs, not just to each refresh.
        daily = Counter()
        selected = []
        for a in sorted(approved, key=lambda a: a["publishedAt"], reverse=True):
            if daily[a["eventDate"]] >= 8:
                stats["limit"] += 1
                continue
            selected.append(a)
            daily[a["eventDate"]] += 1
        self.blocked.update(set(map(link, old)) - set(map(link, selected)))
        self.stats[name] = {"examined": len(by_url), "kept": len(selected), "reasons": dict(stats)}
        return selected
