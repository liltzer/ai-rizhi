"""增量同步开放图库元数据。运行 python3 scripts/sync_photos.py，需要 Node 18+。

各来源独立限时，任一来源失败时保留其最近的有效记录。更新不改动内置图库。
"""
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
import datetime as dt
import json
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
LIVE = SITE / "live.json"
LIMIT = 100
COMMONS = "Wikimedia Commons"
PHOTO_TOPICS = ("nature", "street", "city", "car", "portrait")
NODE = """
require('./site/commons-feed.js').fetch({topic:'all', signal:AbortSignal.timeout(20000)})
  .then(items => process.stdout.write(JSON.stringify(items)))
  .catch(error => { console.error(error.message); process.exitCode = 1; });
"""


@dataclass(frozen=True)
class Feed:
    module: str
    hours: int
    timeout: int
    prefix: str
    topics: tuple
    page: str
    images: tuple


FEEDS = {
    COMMONS: Feed("commons", 0, 26, "wm-", PHOTO_TOPICS, "commons.wikimedia.org",
                  ("upload.wikimedia.org", "thumb.wikimedia.org")),
    "Flickr": Feed("feed_flickr", 1, 65, "op-", PHOTO_TOPICS, "www.flickr.com", ("live.staticflickr.com",)),
    "ESA/Hubble": Feed("feed_sky", 12, 75, "hst-", ("cosmos",), "esahubble.org", ("cdn.esahubble.org",)),
    "Blender Studio": Feed("feed_film", 24, 90, "film-", ("film",), "media.xiph.org", ("media.xiph.org",)),
}


def request(source):
    feed = FEEDS[source]
    if source == COMMONS:
        command = ["node", "-e", NODE]
    else:
        code = f"import json; from scripts.{feed.module} import fetch; print(json.dumps(fetch()))"
        command = [sys.executable, "-B", "-c", code]
    result = subprocess.run(command, cwd=ROOT, capture_output=True, timeout=feed.timeout, check=True)
    # Apply the same ID, image and attribution checks as the browser before
    # including upstream data in the next release or its regression fixtures.
    validate = """
    const {clean} = require('./site/photo-schema.js');
    const rows = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
    process.stdout.write(JSON.stringify(rows.map(clean).filter(Boolean)));
    """
    checked = subprocess.run(["node", "-e", validate], cwd=ROOT, input=result.stdout,
                             capture_output=True, timeout=8, check=True)
    return json.loads(checked.stdout)


def _allowed(url, hosts):
    if not isinstance(url, str) or len(url) > 2048 or re.search(r'[\s\x00-\x1f\x7f-\x9f\\<>"]', url):
        return False
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    return (url.startswith("https://") and parts.netloc in hosts and len(parts.path) > 1
            and "?" not in url and "#" not in url)


def _license(label):
    if label in ("CC0", "CC0 1.0"):
        return "https://creativecommons.org/publicdomain/zero/1.0/"
    match = re.fullmatch(r"CC (BY(?:-SA)?) (2\.0|2\.5|3\.0|4\.0)(?: ([a-z]{2,3}))?", label)
    if match:
        version = match[2] + "/" + (match[3] + "/" if match[3] else "")
        return f"https://creativecommons.org/licenses/{match[1].lower()}/{version}"


def clean(row, source):
    """只复制前端需要的公开字段。拒绝错站链接和无许可的作品，移除本地缓存字段。"""
    feed = FEEDS[source]
    if not isinstance(row, dict) or row.get("source") != source or row.get("category") not in feed.topics:
        return None
    fields = ("id", "source", "category", "title", "author", "license", "licenseUrl", "page", "url", "thumb")
    if any(not isinstance(row.get(k), str) or not row[k].strip() for k in fields):
        return None
    if not (re.fullmatch(feed.prefix + r"[a-zA-Z0-9_-]+", row["id"]) and len(row["id"]) <= 60
            and len(row["page"]) <= 1536 and _allowed(row["page"], (feed.page,))
            and all(re.search(r"\.(?:jpe?g|png)$", row[k], re.I) for k in ("url", "thumb"))
            and _allowed(row["url"], feed.images)
            and _allowed(row["thumb"], feed.images) and row["licenseUrl"] == _license(row["license"])):
        return None
    item = {k: row[k] for k in fields}
    for key in ("originalTitle", "position", "published"):
        if key in row:
            if not isinstance(row[key], str) or not row[key].strip():
                return None
            item[key] = row[key]
    for key, limit in (("title", 320), ("author", 512), ("originalTitle", 512)):
        text = item.get(key, "")
        if len(text) > limit or re.search(r"[<>\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]", text):
            return None
    if "position" in item and not re.fullmatch(r"(?:100|[1-9]?\d)% (?:100|[1-9]?\d)%", item["position"]):
        return None
    if "published" in item:
        try:
            if dt.date.fromisoformat(item["published"]).isoformat() != item["published"]:
                return None
        except ValueError:
            return None
    return item


def _due(timestamp, hours, now):
    if not hours or not timestamp:
        return True
    try:
        age = now - dt.datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
    except (ValueError, AttributeError, TypeError):
        return True
    return age < dt.timedelta(0) or age >= dt.timedelta(hours=hours)


def _download(source, fetch):
    try:
        rows = fetch(source)
        if isinstance(rows, list):
            valid = [item for row in rows if (item := clean(row, source))]
            if valid:
                return valid
        raise ValueError("没有合格图片")
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as error:
        # 不把第三方报错或大段命令行写入公开 JSON。
        print(f"{source} 同步失败，沿用上次记录（{type(error).__name__}）", file=sys.stderr)
        return []


def sync(previous, bundled, *, fetch=request, now=None):
    now = (now or dt.datetime.now(dt.timezone.utc)).astimezone(dt.timezone.utc).replace(microsecond=0)
    stamp = now.isoformat().replace("+00:00", "Z")
    old = {s["source"]: s for s in previous.get("sources", [])}
    prior = previous.get("items", [])
    due = [s for s, f in FEEDS.items() if _due(old.get(s, {}).get("checkedAt"), f.hours, now)]
    with ThreadPoolExecutor(max_workers=len(FEEDS)) as pool:
        jobs = {s: pool.submit(_download, s, fetch) for s in due}
    ids = {i["id"] for i in bundled}
    urls = {i["url"] for i in bundled}
    items, sources = [], []
    for source in FEEDS:
        status = old.get(source, {})
        fresh = jobs[source].result() if source in jobs else []
        saved = [i for row in prior if (i := clean(row, source))]
        old_ids = {i["id"] for i in saved}
        old_urls = {i["url"] for i in saved}
        count = added = 0
        for item in fresh + saved:
            key, url = item["id"], item["url"]
            if key in ids or url in urls:
                continue
            ids.add(key)
            urls.add(url)
            items.append(item)
            count += 1
            if key not in old_ids and url not in old_urls:
                added += 1
            if count >= LIMIT:
                break
        sources.append(dict(source=source,
                            checkedAt=stamp if source in jobs else status.get("checkedAt"),
                            successAt=stamp if fresh else status.get("successAt"),
                            ok=bool(fresh) if source in jobs else status.get("ok") is True,
                            count=count, added=added))
    return dict(updatedAt=stamp, sources=sources, items=items)


def main():
    previous = json.loads(LIVE.read_text(encoding="utf-8")) if LIVE.exists() else {}
    bundled = []
    for key in ("commons", "open", "film", "sky"):
        path = SITE / "photos" / (key + ".json")
        bundled.extend(json.loads(path.read_text(encoding="utf-8")))
    result = sync(previous, bundled)
    temp = LIVE.with_suffix(".json.tmp")
    temp.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(LIVE)
    for status in result["sources"]:
        print(status["source"], "可用" if status["ok"] else "更新失败", "共", status["count"], "新增", status["added"])


if __name__ == "__main__":
    main()
