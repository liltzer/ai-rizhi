#!/usr/bin/env python3
"""Audit the reviewed Commons selection in site/photos/commons.json.

python3 scripts/photos_commons.py             # offline, including local WebP files
python3 scripts/photos_commons.py --refresh   # refresh URLs from the official API
python3 scripts/photos_commons.py --cache     # restore missing WebP files (Node + sharp)

To add a reviewed photograph, append an object with its Commons page id
("id": "wm-123"), category, Chinese title and optional CSS position, then run
--refresh --cache. New search results are never published automatically.
"""
import argparse
from collections import Counter
from html import unescape
import json
from pathlib import Path
import re
import subprocess
import time
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "site/photos/commons.json"
AGENT = "AIRizhiPhotoIndex/1.0 (https://github.com/liltzer/ai-rizhi)"
COMMONS = "https://commons.wikimedia.org/w/api.php?"
CATEGORIES = {"car", "portrait", "street", "nature", "city", "cosmos"}
IMAGE_HOSTS = {"thumb.wikimedia.org", "upload.wikimedia.org"}


def require(condition, item):
    if not condition:
        raise ValueError(f"Review required for {item}")


def fetch(url, limit):
    with urlopen(Request(url, headers={"User-Agent": AGENT}), timeout=35) as response:
        data = response.read(limit + 1)
        require(len(data) <= limit, url)
        return data


def credit(metadata):
    def plain(key):
        raw = metadata.get(key, {}).get("value", "")
        if "unsplash.com/@" in raw:
            raw = raw.split("<a ", 1)[0]
        return " ".join(unescape(re.sub(r"<[^>]+>", "", raw)).split())

    author = plain("Attribution") or plain("Artist")
    if author.startswith("This Photo was taken by Timothy A. Gonsalves"):
        author = "Timothy A. Gonsalves"
    author = author.split(" NOTE: This image is a panorama")[0].split(" or alternatively ")[0]
    author = re.sub(r"\s*\(\s*talk\s*·\s*contribs\s*\)", "", author)
    author = re.sub(r"^[Uu]ser:", "", author).strip()
    require(0 < len(author) <= 130, author)
    license_name = plain("LicenseShortName")
    require(re.fullmatch(r"CC0|CC BY(?:-SA)? [234]\.\d(?: [a-z]+)?", license_name), license_name)
    link = plain("LicenseUrl").replace("http://", "https://").removesuffix("deed.en")
    require(link.startswith(("https://creativecommons.org/licenses/", "https://creativecommons.org/publicdomain/zero/")), link)
    return {"author": author, "license": license_name, "licenseUrl": link.rstrip("/") + "/"}


def record(photo, page):
    info = page["imageinfo"][0]
    require(page["ns"] == 6 and page["title"].lower().endswith((".jpg", ".jpeg")), photo["id"])
    require(info["width"] >= 1920 and 1.29 <= info["width"] / info["height"] <= 2.35, page["title"])
    rights = credit(info["extmetadata"])
    if photo.get("author"):
        require(all(photo.get(k) == v for k, v in rights.items()), photo["id"] + " credits changed")
    url = info["thumburl"].split("?", 1)[0]
    require("/1920px-" in url, url)
    return {**photo, "source": "Wikimedia Commons", **rights, "page": info["descriptionurl"],
            "url": url, "thumb": url.replace("/1920px-", "/500px-")}


def refresh(photos):
    result = []
    for offset in range(0, len(photos), 30):
        group = photos[offset:offset+30]
        args = dict(action="query", format="json", prop="imageinfo", iiprop="size|url|extmetadata",
                    iiurlwidth=1920, iiextmetadatafilter="Artist|Attribution|LicenseShortName|LicenseUrl",
                    pageids="|".join(p["id"][3:] for p in group))
        pages = json.loads(fetch(COMMONS + urlencode(args), 4_000_000))["query"]["pages"]
        result.extend(record(photo, pages[photo["id"][3:]]) for photo in group)
        time.sleep(0.5)
    return result


def cache(url, path):
    # Preserve the whole frame. Only resize and transcode the official JPEG preview.
    javascript = """
    const sharp = require('sharp');
    const image = sharp(require('fs').readFileSync(0));
    (async () => {
        let output;
        for (const [width,quality] of [[1600,79],[1480,75],[1360,70],[1280,66],[1200,62]]) {
            output = await image.clone().resize({width,withoutEnlargement:true}).webp({quality}).toBuffer();
            if (output.length < 192000) break;
        }
        process.stdout.write(output);
    })();
    """
    data = fetch(url, 8_000_000)
    require(data.startswith(b"\xff\xd8\xff"), url)
    converted = subprocess.run(["node", "-e", javascript], input=data, stdout=subprocess.PIPE, check=True)
    require(converted.stdout[8:12] == b"WEBP", path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(converted.stdout)
    time.sleep(0.5)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--cache", action="store_true")
    args = parser.parse_args()
    photos = json.loads(MANIFEST.read_text(encoding="utf-8"))
    require(photos and len({p["id"] for p in photos}) == len(photos), "duplicate or empty selection")
    for p in photos:
        require(re.fullmatch(r"wm-[1-9][0-9]*", p["id"]), p["id"])
    if args.refresh:
        photos = refresh(photos)
    size = 0
    for p in photos:
        key = p["id"]
        require(p["category"] in CATEGORIES and p["title"].strip() and p["author"].strip(), key)
        require(p["source"] == "Wikimedia Commons" and p["page"].startswith("https://commons.wikimedia.org/wiki/File:"), key)
        require(p["license"].startswith(("CC BY", "CC0")) and p["licenseUrl"].startswith("https://creativecommons.org/"), key)
        for url in (p["url"], p["thumb"]):
            parts = urlsplit(url)
            require(parts.scheme == "https" and parts.netloc in IMAGE_HOSTS and parts.path.startswith("/wikipedia/commons/"), url)
        local = f"photos/commons/{key[3:]}.webp"
        path = ROOT / "site" / local
        if args.cache:
            if not path.exists():
                cache(p["url"], path)
            p["local"] = local
        if p.get("local"):
            require(p["local"] == local and path.read_bytes()[8:12] == b"WEBP", key)
            size += path.stat().st_size
    if args.refresh or args.cache:
        temporary = MANIFEST.with_suffix(".json.tmp")
        temporary.write_text(json.dumps(photos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temporary.replace(MANIFEST)
    print(len(photos), dict(Counter(p["category"] for p in photos)), f"{size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
