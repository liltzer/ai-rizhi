"""同步 ESA/Hubble 官方月图及过往周图，保留每张图片的完整署名。"""
import html
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from email.utils import parsedate
from http.client import HTTPException
from urllib.request import Request, urlopen

BASE = "https://esahubble.org"
CDN = "https://cdn.esahubble.org/archives/images"
LICENSE = "https://creativecommons.org/licenses/by/4.0/"
LIMIT = 14


def _get(url):
    request = Request(url, headers={"User-Agent": "AI-Rizhi-Photos (github.com/liltzer/ai-rizhi)"})
    with urlopen(request, timeout=15) as response:
        if response.geturl() != url:
            raise ValueError("ESA/Hubble 页面发生跳转")
        data = response.read(1_000_001)
    if len(data) > 1_000_000:
        raise ValueError("ESA/Hubble 返回页面过大")
    return data.decode("utf-8")


def _keys(archive):
    # Never request arbitrary URLs found in descriptions or external links.
    return re.findall(r'''<a\b[^>]*\shref=["'](?:https://esahubble\.org)?/images/(pot[mw]\d{4}[a-z])/["']''', archive)


def _text(fragment):
    fragment = re.sub(r"<(?:br\b[^>]*|/p\s*)>", " ", fragment, flags=re.I)
    return " ".join(html.unescape(re.sub("<[^>]*>", "", fragment)).split())


def _parse(key, page):
    titles = re.findall(r"<h1\b[^>]*>(.*?)</h1>", page, re.S)
    credits = re.findall(r'''<div\b[^>]*\sclass=["']credit["'][^>]*>(.*?)</div>''', page, re.S)
    if len(titles) != 1 or len(credits) != 1 or "<div" in credits[0]:
        return None
    author, title = _text(credits[0]), _text(titles[0])
    rights = re.search(r'''<div\b[^>]*\sclass=["']copyright["'][^>]*>(.*?)</div>''', page, re.S)
    if not author or not title or not rights or not re.search(r'''href=["']/copyright/["']''', rights[1]):
        return None
    if re.search("all rights reserved|permission required|not for reuse", author + " " + _text(rights[1]), re.I):
        return None
    links = set(re.findall(r'''\s(?:href|src)=["']([^"']+)["']''', page))
    url = f"{CDN}/wallpaper4/{key}.jpg"
    thumb = f"{CDN}/thumb700x/{key}.jpg"
    if not {url, thumb}.issubset(links):
        return None
    fields = dict(re.findall(r"<th\b[^>]*>([^<>]+):</th>\s*<td>([^<>]+)</td>", page))
    if fields.get("Id") != key:
        return None
    item = dict(id="hst-" + key, source="ESA/Hubble", category="cosmos", title=title,
                author=author, license="CC BY 4.0", licenseUrl=LICENSE,
                page=f"{BASE}/images/{key}/", url=url, thumb=thumb)
    # The series number need not match the release month. Preserve the official local date.
    release = fields.get("Release date", "").partition(",")[0].strip()
    stamp = parsedate(release + " 00:00:00") if release else None
    if stamp:
        item["published"] = date(*stamp[:3]).isoformat()
    return item


def _picture(key):
    try:
        return _parse(key, _get(f"{BASE}/images/{key}/"))
    except (HTTPException, OSError, ValueError):
        return None


def fetch():
    """Return newest official images and exact credit lines, without local cache references."""
    policy = _get(BASE + "/copyright/")
    if not re.search(r'''href=["']https?://creativecommons\.org/licenses/by/4\.0/["']''', policy):
        raise RuntimeError("ESA/Hubble 许可条款需要重新核对")
    # The official /potw/feed/ RSS now returns monthly pictures. Their archive
    # contains more entries than RSS and can be supplemented by older weekly images.
    monthly = _keys(_get(BASE + "/images/potm/"))
    keys = list(dict.fromkeys(k for k in monthly if k.startswith("potm")))
    if not keys:
        raise RuntimeError("ESA/Hubble 月图目录不可用")
    if len(keys) < LIMIT:
        try:
            weekly = _keys(_get(BASE + "/images/potw/"))
        except (HTTPException, OSError, ValueError):
            weekly = []
        keys.extend(dict.fromkeys(k for k in weekly if k.startswith("potw")))
    with ThreadPoolExecutor(max_workers=3) as pool:
        photos = [p for p in pool.map(_picture, keys[:LIMIT]) if p]
    if not any(p["id"].startswith("hst-potm") for p in photos):
        raise RuntimeError("未能核实 ESA/Hubble 月图及署名")
    return sorted(photos, key=lambda p: p.get("published", ""), reverse=True)
