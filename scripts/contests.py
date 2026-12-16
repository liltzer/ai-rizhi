"""核对 AI 赛事官网，增量收录 Devpost 平台管理的公开线上 AI 赛。

静态简报依据各赛道简章编写。每次同步核对赛名、赛期与关键要求，
变更或抓取失败时保留原核对日期并降级为待核对，不自动推断新一届。
"""

from __future__ import annotations

import concurrent.futures
import datetime as dt
import json
import re
import urllib.request
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path

from core import now

TARGET = Path(__file__).resolve().parents[1] / "site/contests.json"
DEVPOST = "https://devpost.com/api/hackathons?status%5B%5D=open&themes%5B%5D=Machine%20Learning%2FAI&per_page=40"
DEVPOST_NAME = "Devpost · 线上 AI 赛"
FILM, DESIGN, APP, DATA = "影视与动画", "图像与设计", "应用开发", "算法与数据"
RUNWAY = "https://aif.runwayml.com/submit/"
# 规则正文为 4 月 5 日 11:59:59 AM ET（夏令时），表单简写为中午 12 点。
RUNWAY_CUTOFF = "2027-04-05T23:59:59+08:00"
RUNWAY_DATE = "Submit by April 5, 2027 at 12:00 PM ET"
# 赛题 https://ncda.org.cn/dsjs/dsnr/fmtsd/ 与赛制 https://www.ncda.org.cn/dsjs/dssz/
# 第一单元的赛期已人工核对。院校报名入口何时开放需自行确认。
NCDA_REVIEW = "2026-12-16T13:53:59+08:00"


@dataclass(frozen=True)
class Brief:
    id: str
    title: str
    category: str
    organizer: str
    summary: str
    deliverable: str
    url: str
    deadline: str | None
    evidence: tuple[str, ...]
    label: str = "投稿截止"
    status: str = "ongoing"


OFFICIAL = (
    Brief(
        "eu-china-2027",
        "中国—欧盟电影节 · AI 影像与未来叙事",
        FILM,
        "中国—欧盟电影节",
        "可投电影、短片、微短剧或数字艺术。2024 年起完成的作品均可考虑，已展映也能投，免报名费。",
        "交完整片链接、剧照和 AI 创作说明。中文对白要加英文字幕，中国地区还要准备中英文作品和主创简介。",
        "https://www.eucnff.com/ai-cinema/call-for-entries/",
        "2027-03-16T06:59:00+08:00",
        (
            "AI影像与未来叙事",
            "北京时间2027年3月16日06:59截止",
            "免费申报",
            "内嵌英文字幕",
        ),
        "报名截止",
    ),
    Brief(
        "hkaiiff-2027",
        "香港 AI 国际电影节 · 电影与互动作品",
        FILM,
        "HKAIIFF",
        "每部报名费 99 美元。限 2026 年 8 月 1 日起完成的作品，仅用 AI 做字幕或降噪不够。",
        "提交可供评审的作品、英文字幕或文字稿，并用制作记录说明 AI 怎样参与了画面、表演或叙事。",
        "https://www.hkaiiff.org/zh-hans/festival/2027/documents/entry-guide",
        "2027-03-01T23:59:00+08:00",
        (
            "HKAIIFF2027",
            "2027年3月1日，截止时间为香港时间23:59",
            "每部作品99美元",
            "2026年8月1日",
        ),
        "报名截止",
    ),
    Brief(
        "jciaff-2027",
        "中日国际动画 AI 电影节 · 不足一分钟也能投",
        FILM,
        "JCIAFF",
        "动画横竖屏都收，可用 AI。官网写明 2027 年 2 月 28 日 23:59 截止，未注明时区，请在报名前确认。",
        "按成片时长选组，不足 1 分钟、1 至不足 10 分钟、10 至不足 60 分钟、60 分钟及以上。点官网的「报名方法」提交。",
        "https://www.jciaff.net/cn/",
        None,
        ("JCIAFF2027", "超短篇动画单元", "2027年2月28日（周日）23:59"),
        "报名截止",
        "verify",
    ),
    Brief(
        "runway-film-2027",
        "Runway AI Festival · 叙事短片",
        FILM,
        "Runway",
        "用 3 到 10 分钟讲完一个故事，片中要有 AI 生成的视频。适合把已有的分镜实验剪成一部完整短片。",
        "按规则上传到 Runway，交观看链接、剧情简介和 AI 用法。两段文字各不超过 200 词，提交后不能修改。",
        RUNWAY + "film",
        RUNWAY_CUTOFF,
        (
            RUNWAY_DATE,
            "narrative film between 3-10 minutes",
            "Film link",
            "Maximum 200 words",
        ),
    ),
    Brief(
        "runway-design-2027",
        "Runway AI Festival · 平面与产品设计",
        DESIGN,
        "Runway",
        "海报、产品、工业或概念设计都能投。挑一件作品，用初稿和成稿对照，讲清楚 AI 帮你做了哪一步。",
        "交案例视频或作品展示页链接，另写项目简介、AI 用法各一段，每段不超过 200 词。",
        RUNWAY + "design",
        RUNWAY_CUTOFF,
        (
            RUNWAY_DATE,
            "product, graphic, industrial or conceptual design",
            "Project link",
            "Maximum 200 words",
        ),
    ),
    Brief(
        "ncda-2027",
        "未来设计师 · 高校 AIGC 生成设计",
        DESIGN,
        "NCDA",
        "面向高校学生和教师，须由院系统一报名。第一单元收视觉、影像、音乐、产品和空间作品，先问院系校内截止日。",
        "选图片类要交至少 5 张系列图，选视频类要交 1 到 3 分钟高清 MP4。另附创作过程 PDF 和竖版 A3 海报。",
        "https://ncda.org.cn/dsjs/dsnr/fmtsd/",
        "2027-05-05T23:59:00+08:00",
        ("AIGC生成设计", "截稿日期：2027年5月5日", "请提交5张或以上", "创作过程"),
        "报名截止",
        "verify",
    ),
    Brief(
        "mdc-speaking-2027",
        "把英语说慢，听起来还像本人",
        DATA,
        "Mozilla Data Collective",
        "让英语学习者能跟上正常语速的录音。难点在于放慢之后，声音、停顿和重音仍然自然。",
        "把指定语音处理到原时长的约 1.7 倍，交变慢后的音频。最终评审会实际试听入围结果。",
        "https://competitions.mozilladatacollective.com/competitions/6/speaking-fast-and-slow/page/17/",
        "2027-01-20T07:59:00+08:00",
        (
            "Speaking Fast and Slow",
            "Competition End Date: Jan. 19, 2027, 11:59 p.m. UTC",
            "1.7 times",
            "Join competition",
        ),
    ),
    Brief(
        "k12-literacy-2027",
        "从朗读录音里找出影响阅读表现的线索",
        DATA,
        "DrivenData · K-12",
        "用入学时的测评和录音预测学年末的阅读表现。报名和第一阶段提交同日截止，第二阶段才交分析报告。",
        "先交预测结果，再解释录音中哪些声音特征比答对几题更有参考价值。仅限按规则使用比赛数据。",
        "https://platform.k12-ai-infrastructure.org/competitions/4/literacy-speech-modeling/",
        "2027-01-20T07:59:00+08:00",
        (
            "Where the Wild Features Are",
            "Signups close Jan 19, 2027, 23:59 UTC",
            "Phase 2",
            "Join competition",
        ),
        "报名截止",
    ),
)

# 精确时刻依 Devpost 各比赛 /rules，列表接口只提供当地日期，逐条核对主办方及日期。
HACKS = (
    Brief(
        "codegeist-2026",
        "Codegeist · 给团队做一个协作插件",
        APP,
        "Atlassian",
        "用 Forge 给 Jira 等团队工具加功能。想结合 AI，可以试做能接收任务、汇总进展的助手。",
        "给评委安装链接和测试步骤，上传不足 5 分钟的公开 YouTube 演示，并说明参赛组别。",
        "https://codegeist2026.devpost.com/",
        "2026-12-23T04:00:00+08:00",
        ("Codegeist 2026", "Dec 22, 2026"),
        "报名截止",
    ),
    Brief(
        "cloud9-2026",
        "Cloud9 × JetBrains · 电竞分析和现场小游戏",
        APP,
        "Cloud9",
        "用 JetBrains 工具做教练分析工具或活动现场能玩的小游戏。另设 AI 工作流程加分奖，需随主项目参加。",
        "交公开代码库、开源许可、运行说明和演示。想争取加分，再用短文或视频展示 AI 如何帮忙开发。",
        "https://cloud9.devpost.com/",
        "2027-01-13T03:00:00+08:00",
        ("Cloud9 x JetBrains", "Jan 12, 2027"),
        "报名截止",
    ),
    Brief(
        "twilio-voice-2027",
        "Twilio · 会接电话的 AI 助手",
        APP,
        "Twilio",
        "用 Twilio 做一个能实时通话的助手。可以做预约热线，也可以让虚构角色接听来电。",
        "交可用的语音助手、文字说明、标明开源许可的公开代码库，以及不足 3 分钟的公开 YouTube 演示。",
        "https://twilio.devpost.com/",
        "2027-01-26T09:00:00+08:00",
        ("Twilio Voice AI", "Jan 25, 2027"),
        "报名截止",
    ),
)


class VisibleText(HTMLParser):
    """仅比对官网正文，脚本中的旧版本、模板内容都不能作证。"""

    def __init__(self):
        super().__init__()
        self.parts = []
        self.ignore = 0

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "svg", "template"}:
            self.ignore += 1

    def handle_endtag(self, tag):
        if tag in {"script", "style", "svg", "template"}:
            self.ignore = max(0, self.ignore - 1)

    def handle_data(self, data):
        if not self.ignore:
            self.parts.append(data)


class RejectRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("官网已改址，需重新核对")


def fetch(url):
    # Only the fixed publisher URLs above are requested, never URLs returned by a feed.
    request = urllib.request.Request(
        url, headers={"User-Agent": "AI-Rizhi/1.0 (contest index)"}
    )
    limit = 2 * 1024 * 1024
    with urllib.request.build_opener(RejectRedirect).open(
        request, timeout=12
    ) as response:
        raw = response.read(limit + 1)
        if len(raw) > limit:
            raise ValueError("响应过大")
        return raw.decode("utf-8")


def matches(brief, html):
    parser = VisibleText()
    parser.feed(html)
    parser.close()

    def normalize(value):
        return re.sub(r"\s+", "", value.casefold())

    text = normalize(" ".join(parser.parts))
    return all(normalize(value) in text for value in brief.evidence) and not re.search(
        "赛事取消|取消征集|延期至|已停止征集|entriesclosed|submissionsclosed|competitioncancelled",
        text,
    )


def item(brief, checked):
    return dict(
        id=brief.id,
        title=brief.title,
        category=brief.category,
        organizer=brief.organizer,
        summary=brief.summary,
        deliverable=brief.deliverable,
        url=brief.url,
        deadline=brief.deadline,
        deadlineLabel=brief.label,
        status=brief.status,
        checkedAt=checked,
    )


def devpost_items(raw, current):
    """Only Devpost-managed, publicly accessible online competitions in the ML/AI theme."""
    result = {}
    entries = json.loads(raw).get("hackathons")
    if not isinstance(entries, list) or not entries:
        raise ValueError("赛事列表为空")
    known = {entry.url: entry for entry in HACKS}
    for row in entries[:50]:
        if (
            not isinstance(row, dict)
            or row.get("open_state") != "open"
            or row.get("invite_only") is not False
            or row.get("managed_by_devpost_badge") is not True
            or row.get("winners_announced")
            or not isinstance(row.get("displayed_location"), dict)
            or not isinstance(row.get("themes"), list)
        ):
            continue
        if row["displayed_location"].get("location") != "Online" or not any(
            isinstance(t, dict) and t.get("name") == "Machine Learning/AI"
            for t in row["themes"]
        ):
            continue
        url, title, org, period = (
            row.get(k)
            for k in ("url", "title", "organization_name", "submission_period_dates")
        )
        if not all(
            isinstance(v, str) and v.strip() and not re.search(r"[<>\x00-\x1F]", v)
            for v in (url, title, org, period)
        ):
            continue
        if (
            not re.fullmatch(r"https://[a-z0-9][a-z0-9-]{0,60}\.devpost\.com/", url)
            or len(title) > 140
            or len(org) > 80
        ):
            continue
        if url in known:
            brief = known[url]
            keyword, day = brief.evidence
            if (
                not title.startswith(keyword)
                or org != brief.organizer
                or period.split(" - ")[-1] != day
            ):
                continue
        else:
            # New listings have no confirmed cutoff hour/zone. Never invent midnight or promise eligibility.
            if not re.fullmatch(
                r"[A-Za-z]{3} \d\d?(?:, \d{4})? - [A-Za-z]{3} \d\d?, \d{4}", period
            ):
                continue
            try:
                last_day = dt.datetime.strptime(
                    period.split(" - ")[-1], "%b %d, %Y"
                ).date()
            except ValueError:
                continue
            if (
                not current.date()
                <= last_day
                <= current.date() + dt.timedelta(days=365)
            ):
                continue
            slug = url.split("//")[1].split(".")[0]
            brief = Brief(
                f"devpost-{slug}",
                title,
                APP,
                org,
                f"Devpost 管理的线上 AI 挑战。平台列出的交稿结束日为 {last_day.isoformat()}，时区和报名资格见赛事规则。",
                "先打开官网的 Requirements 查看要做什么，再按 What to Submit 核对必交材料。",
                url,
                None,
                (),
                status="verify",
            )
        result[url] = item(brief, current.isoformat(timespec="seconds"))
    return result


def collect(previous, current, transport=fetch):
    checked = current.isoformat(timespec="seconds")
    old = {entry["url"]: entry for entry in previous.get("items", [])}
    old_sources = {entry["url"]: entry for entry in previous.get("sources", [])}
    output, sources = [], []
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        jobs = {
            url: pool.submit(transport, url)
            for url in [DEVPOST] + [b.url for b in OFFICIAL]
        }
        for brief in (*OFFICIAL, None):
            url = brief.url if brief else DEVPOST
            name = brief.title if brief else DEVPOST_NAME
            prior = {}
            if not brief:
                prior = {
                    k: v
                    for k, v in old.items()
                    if re.fullmatch(r"https://[a-z0-9-]+\.devpost\.com/", k)
                }
            elif url in old:
                prior[url] = old[url]
            elif brief.id == "ncda-2027" and current >= dt.datetime.fromisoformat(
                NCDA_REVIEW
            ):
                prior[url] = item(brief, NCDA_REVIEW)
            try:
                raw = jobs[url].result()
                if brief:
                    if not matches(brief, raw):
                        raise ValueError("赛事信息有变化")
                    fresh = {url: item(brief, checked)}
                else:
                    fresh = devpost_items(raw, current)
                verified = checked
                ok = True
            except Exception as exc:
                print(f"{name} 暂未更新（{type(exc).__name__}）")
                fresh = {}
                verified = old_sources.get(url, {}).get("checkedAt") or max(
                    (row["checkedAt"] for row in prior.values()), default=None
                )
                ok = False
            sources.append(
                dict(name=name, url=url, ok=ok, checkedAt=verified, count=len(fresh))
            )
            for key, row in prior.items():
                if key not in fresh:
                    fresh[key] = dict(row, status="verify")
            for row in fresh.values():
                deadline = row["deadline"]
                if deadline:
                    age = current - dt.datetime.fromisoformat(deadline)
                    if age > dt.timedelta(days=30):
                        continue
                    if age.total_seconds() >= 0:
                        row["status"] = "ended"
                elif row["id"] == "jciaff-2027":
                    if current.date() > dt.date(2027, 2, 28):
                        continue
                elif current - dt.datetime.fromisoformat(
                    row["checkedAt"]
                ) > dt.timedelta(days=7):
                    continue
                output.append(row)
    output.sort(
        key=lambda row: (
            row["status"] != "ongoing",
            row["status"] == "ended",
            row["deadline"] or "9999",
            row["id"],
        )
    )
    return {"version": 1, "generatedAt": checked, "items": output, "sources": sources}


def main():
    previous = json.loads(TARGET.read_text(encoding="utf-8")) if TARGET.exists() else {}
    result = collect(previous, now())
    temp = TARGET.with_suffix(".json.tmp")
    temp.write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    temp.replace(TARGET)
    print(
        f"赛事快照共 {len(result['items'])} 项，成功核对 {sum(s['ok'] for s in result['sources'])}/{len(result['sources'])} 个来源"
    )


if __name__ == "__main__":
    main()
