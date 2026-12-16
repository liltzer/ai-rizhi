#!/usr/bin/env python3
"""维护 Flickr 开放许可照片，搜索结果只供人工选片，绝不直接发布。

python3 scripts/photos_open.py search "Dolomites sunrise"
python3 scripts/photos_open.py add nature https://www.flickr.com/photos/作者/编号/ 山峰晨光
python3 scripts/photos_open.py check

先查看原图、核对内容与授权。仅 add 需要 Pillow（python3 -m pip install Pillow）。
每张本地副本仅做等比缩放、WebP 编码，不加字、不裁剪，保留原作名、作者、链接及相同许可。
"""
import argparse
from collections import Counter
from html import unescape
import io
import json
from pathlib import Path
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SITE = Path(__file__).resolve().parents[1] / "site"
MANIFEST = SITE / "photos/open.json"
CATEGORIES = ("car", "portrait", "street", "nature", "city")
PAGE = re.compile(r"https://www\.flickr\.com/photos/[\w.@~-]+/(\d+)/?")
PHOTO = re.compile(r"https://live\.staticflickr\.com/\d+/(\d+)_[a-z0-9]+(?:_[a-z0-9]+)?\.jpg")
LICENSES = {
    f"https://creativecommons.org/licenses/{kind}/{version}/": f"CC {kind.upper()} {version}"
    for kind in ("by", "by-sa") for version in ("2.0", "4.0")
}
LICENSES["https://creativecommons.org/publicdomain/zero/1.0/"] = "CC0 1.0"


def fetch(url):
    request = Request(url, headers={"User-Agent": "AI-Rizhi-Photos/1.0 (image curation and attribution)"})
    with urlopen(request, timeout=30) as response:
        data = response.read(16 * 1024 * 1024 + 1)
    if len(data) > 16 * 1024 * 1024:
        raise ValueError("响应过大")
    return data


def search(query):
    params = dict(q=query, source="flickr", license="by,by-sa,cc0",
                  page_size=20, aspect_ratio="wide", mature="false")
    results = json.loads(fetch("https://api.openverse.org/v1/images/?" + urlencode(params)))
    for item in results["results"]:
        if (item.get("mature") is False and not item.get("unstable__sensitivity")
                and item.get("license_url") in LICENSES and (item.get("width") or 0) >= 1000
                and (item.get("height") or 0) >= 490 and item["width"] >= item["height"] * 1.32):
            print(item["foreign_landing_url"], item["creator"], item["title"])


def metadata(page):
    """以作品页当前的 JSON-LD 授权为准，找不到明确的许可证时拒绝入库。"""
    if not PAGE.fullmatch(page):
        raise ValueError("须提供 Flickr 作品页")
    html = fetch(page.rstrip("/") + "/").decode()
    blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)
    graph = next(json.loads(block)["@graph"] for block in blocks if '"ImageObject"' in block)
    photo = next(item for item in graph if item["@type"] == "ImageObject")
    trail = next(item for item in graph if item["@type"] == "BreadcrumbList")
    name = trail["itemListElement"][-1]["item"]["name"]
    sizes = json.JSONDecoder().raw_decode(html.split('"sizes":', 1)[1])[0]
    urls = {str(v["width"]): "https:" + v["url"] for v in sizes.values()
            if 320 <= v["width"] <= 2048 and not v.get("isRestricted")
            and v["url"].startswith("//live.staticflickr.com/")}
    return dict(urls=urls, license=photo["license"], author=unescape(photo["author"]["name"]),
                page=photo["acquireLicensePage"], originalTitle=unescape(name))


def make_entry(category, title, info):
    if info["license"] not in LICENSES:
        raise ValueError(f"作品页未显示允许的开放许可 {info['license']}")
    sizes = info["urls"]
    url = sizes[max(sizes, key=int)]
    thumb = sizes[min(sizes, key=lambda w: abs(int(w) - 400))]
    number = PAGE.fullmatch(info["page"])[1]
    entry = dict(id=f"op-{number}", source="Flickr", category=category, title=title,
                 originalTitle=info["originalTitle"], author=info["author"],
                 license=LICENSES[info["license"]], licenseUrl=info["license"],
                 page=info["page"], url=url, thumb=thumb, local=f"photos/open/{number}.webp")
    if category == "portrait":
        entry["position"] = "50% 36%"
    validate(entry)
    return entry


def validate(entry):
    page = PAGE.fullmatch(entry["page"])
    if (not page or entry["source"] != "Flickr" or entry["category"] not in CATEGORIES
            or entry["id"] != "op-" + page[1] or not entry["title"] or not entry["author"]
            or not entry["originalTitle"] or entry["local"] != f"photos/open/{page[1]}.webp"
            or LICENSES.get(entry["licenseUrl"]) != entry["license"] or not entry["license"]):
        raise ValueError(f"清单字段有误 {entry['id']}")
    for key in ("url", "thumb"):
        photo = PHOTO.fullmatch(entry[key])
        if not photo or photo[1] != page[1]:
            raise ValueError(f"图片与作品页编号不一致 {entry[key]}")


def cache(entry, data):
    from PIL import Image
    path = SITE / entry["local"]
    path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(io.BytesIO(data)) as image:
        if image.width < 1000 or image.height < 490 or image.width < image.height * 1.32:
            raise ValueError("仅接收大尺寸横图")
        image.thumbnail((1920, 1440))
        image.convert("RGB").save(path, "WEBP", quality=83, method=5)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("search").add_argument("query")
    add = commands.add_parser("add")
    add.add_argument("category", choices=CATEGORIES)
    add.add_argument("page")
    add.add_argument("title")
    commands.add_parser("check")
    args = parser.parse_args()
    if args.command == "search":
        return search(args.query)
    entries = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else []
    seen = set()
    for item in entries:
        validate(item)
        path = SITE / item["local"]
        with path.open("rb") as stream:
            header = stream.read(16)
            if (header[:4] != b"RIFF" or header[8:15] != b"WEBPVP8"
                    or int.from_bytes(header[4:8], "little") + 8 != path.stat().st_size
                    or item["id"] in seen):
                raise ValueError(f"缓存损坏或重复 {path}")
        seen.add(item["id"])
    if args.command == "add":
        entry = make_entry(args.category, args.title, metadata(args.page))
        if entry["id"] in seen or entry["id"] != "op-" + PAGE.fullmatch(args.page)[1]:
            raise ValueError("已收录或作品编号不匹配")
        cache(entry, fetch(entry["url"]))
        entries.append(entry)
        MANIFEST.write_text(json.dumps(entries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    counts = Counter(item["category"] for item in entries)
    if args.command == "check" and set(counts) != set(CATEGORIES):
        raise ValueError("缺少照片分类")
    print(dict(counts))


if __name__ == "__main__":
    main()
