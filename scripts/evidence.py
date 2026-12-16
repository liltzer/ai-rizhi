"""Verify a feed entry against its public article page. A match does not verify claims."""

import datetime as dt
import gzip
import io
import json
import re
import time
import unicodedata
from html import unescape
from html.parser import HTMLParser
from urllib.error import HTTPError
from urllib.parse import unquote, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

MAX_BYTES = 2 * 1024 * 1024
TIMEOUT = 12
TZ = dt.timezone(dt.timedelta(hours=8))


class _Reject(Exception):
    pass


class _NoRedirect(HTTPRedirectHandler):
    # Validate each target before opening it. Do not consume the redirection body.
    def http_error_302(self, req, fp, code, message, headers):
        return fp

    http_error_301 = http_error_303 = http_error_307 = http_error_308 = http_error_302


def _url(url, previous=None):
    p = urlsplit(url)
    path = unquote(p.path).rstrip("/")
    if (
        p.scheme != "https"
        or not p.hostname
        or p.hostname != p.netloc.lower()
        or not path
        or "\\" in url
        or re.search(r"[\x00-\x20]", url)
        or ".." in path.split("/")
        or re.search(r"\.(?:pdf|zip|gz|docx?|xlsx?|pptx?|rar|7z|mp[34]|exe|dmg)$", path, re.I)
    ):
        raise _Reject("unsafe_url")
    if previous:
        src = urlsplit(previous)
        # Some DeepMind blog entries now live on Google's official blog.
        google = (
            src.hostname == "deepmind.google"
            and src.path.startswith("/blog/")
            and p.hostname == "blog.google"
            and path.startswith("/innovation-and-ai/")
        )
        if not google and (
            src.hostname != p.hostname or src.path.rstrip("/") != p.path.rstrip("/") or src.query != p.query
        ):
            raise _Reject("redirect_rejected")
    return p


def _fetch(url):
    deadline = time.monotonic() + TIMEOUT
    opener = build_opener(_NoRedirect())
    for _ in range(4):
        request = Request(
            url,
            headers={
                "User-Agent": "AI-Rizhi/2.0 (personal RSS reader)",
                "Accept": "text/html, application/xhtml+xml",
            },
        )
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise TimeoutError
        with opener.open(request, timeout=remaining) as response:
            _url(response.geturl(), url)
            headers = response.headers
            if response.status in (301, 302, 303, 307, 308):
                target = urljoin(url, headers.get("Location", ""))
                _url(target, url)
                url = target
                continue
            if (
                response.status != 200
                or headers.get_content_type() not in ("text/html", "application/xhtml+xml")
                or headers.get_content_disposition() == "attachment"
            ):
                raise _Reject("not_html")
            if int(headers.get("Content-Length", 0)) > MAX_BYTES:
                raise _Reject("too_large")
            raw = bytearray()
            while True:
                block = response.read1(min(65536, MAX_BYTES + 1 - len(raw)))
                if time.monotonic() > deadline:
                    raise TimeoutError
                if not block:
                    break
                raw.extend(block)
                if len(raw) > MAX_BYTES:
                    raise _Reject("too_large")
            return _decode(bytes(raw), headers.get_content_charset())
    raise _Reject("redirect_rejected")


def _decode(raw, charset=None):
    if len(raw) > MAX_BYTES:
        raise _Reject("too_large")
    if isinstance(raw, str):
        return raw
    if raw.startswith(b"\x1f\x8b"):
        with gzip.GzipFile(fileobj=io.BytesIO(raw)) as compressed:
            raw = compressed.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise _Reject("too_large")
    match = re.search(rb"""charset\s*=\s*["']?([\w-]+)""", raw[:4096], re.I)
    charset = (charset or (match[1].decode() if match else "")).lower()
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("big5" if charset.startswith("big5") else "gb18030")


def _date(value):
    value = value.strip()
    if not value or len(value) > 60:
        return ""
    try:
        if re.fullmatch(r"[A-Za-z]+ \d{1,2}, \d{4}", value):
            return dt.datetime.strptime(value, "%B %d, %Y").date().isoformat()
        value = re.sub(r"[./年月]", "-", value[:10]) + value[10:]
        value = value.replace("日", "").strip()
        if len(value) == 10:
            return dt.date.fromisoformat(value).isoformat()
        stamp = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=TZ)
        return stamp.astimezone(TZ).isoformat(timespec="seconds")
    except (ValueError, OverflowError):
        return ""


DATE_KEYS = {
    "article:published_time",
    "og:published_time",
    "datepublished",
    "pubdate",
    "published_time",
    "publishdate",
    "publish_date",
    "pubtime",
    "date",
}
SOFT_ERROR = re.compile(
    r"^(?:404\b|403\b|page not found|not found|access denied|just a moment|error 404|"
    r"please verify|verify you are human)|(?:页面|頁面|网页|網頁|文章|内容|內容)(?:已被删除|已删除|不存在|找不到|已下线)|"
    r"访问验证|安全验证|找不到(?:该|此)?(?:网页|页面)",
    re.I,
)


class _Page(HTMLParser):
    def __init__(self, expected):
        super().__init__()
        self.expected = expected
        self.headings, self.metadata, self.dates, self.fallback = [], [], [], []
        self.text = self.capture = self.buffer = self.skip = ""
        self.unavailable = False

    def handle_starttag(self, tag, attrs):
        if self.skip:
            return
        a = {k: v or "" for k, v in attrs}
        if tag in ("nav", "style", "footer", "aside", "noscript", "svg", "template"):
            self.skip = tag
        elif tag == "script":
            self.skip = "json" if a.get("type") == "application/ld+json" else "script"
        elif tag == "meta":
            key = (a.get("property") or a.get("name") or a.get("itemprop") or "").lower()
            value = a.get("content", "").strip()
            if key in ("og:title", "twitter:title", "headline", "title"):
                self.metadata.append(value)
            elif key in DATE_KEYS:
                self.dates.append(_date(value))
            if a.get("http-equiv", "").lower() == "refresh":
                self.unavailable = True
        elif tag in ("title", "h1", "p"):
            self.capture, self.buffer = tag, ""
        elif tag == "time" and not self.text and "updated" not in a.get("class", ""):
            self.fallback.append(_date(a.get("datetime", "")))
        elif tag == "span" and not self.text and not self.capture:
            self.capture, self.buffer = tag, ""

    def handle_endtag(self, tag):
        if self.skip:
            if self.skip == tag or (self.skip == "json" and tag == "script"):
                self.skip = ""
            return
        if tag != self.capture:
            return
        value = " ".join(self.buffer.split())
        self.capture = ""
        if tag == "title":
            self.metadata.append(value)
        elif tag == "h1":
            if value:
                self.headings.append(value)
                if _matches(value, self.expected):
                    self.text = ""
        elif value and not self.text and (stamp := _date(re.sub(r"^时间[：:]\s*", "", value))):
            self.fallback.append(stamp)
        elif tag == "p" and value and len(self.text) < 1200:
            self.text = (self.text + " " + value).strip()[:1200]

    def handle_data(self, data):
        if self.skip == "json":
            try:
                obj = json.loads(data)
            except (ValueError, RecursionError):
                return
            records = obj.get("@graph", [obj]) if isinstance(obj, dict) else obj
            for item in records if isinstance(records, list) else []:
                if isinstance(item, dict):
                    if isinstance(item.get("headline"), str):
                        self.metadata.append(item["headline"])
                    stamp = item.get("datePublished") or item.get("pubDate")
                    if isinstance(stamp, str):
                        self.dates.append(_date(stamp))
        elif not self.skip:
            if self.capture:
                self.buffer += data[: 4096 - len(self.buffer)]
            elif not self.text and SOFT_ERROR.search(data.strip()[:120]):
                self.unavailable = True


def _normalized(title):
    title = unicodedata.normalize("NFKC", title).casefold()
    return "".join(re.findall(r"[^\W_]|(?<=\d)\.(?=\d)|[+%]", title))


def _matches(title, expected):
    # Allow publisher suffixes, never a partial match inside a longer headline.
    headline = re.sub(
        r"(?:\s*[|–—-]\s*(?:OpenAI|量子位|中新网|中国新闻网|AI超元域的博客|"
        r"PlayStation\.Blog 繁體中文)|_3DM单机|_[^_]+_电影网_1905\.com)$",
        "",
        title,
    )
    return _normalized(title) == expected or _normalized(headline) == expected


def _reference_page(page, host, html):
    """Handle reference sites that render paragraphs from a literal or a rich-text editor."""
    if host == "news.cctv.com":
        stamp = re.search(r'class="info"[^>]*>[^<]{0,90}?(\d{4}年\d{2}月\d{2}日 \d{2}:\d{2}:\d{2})', html)
        if stamp:
            page.dates.append(_date(stamp[1]))
        # Only parse the HTML literal. Never run any script or follow embedded links.
        body = re.search(r"var\s+contentdate\s*=\s*'(<p[^\n]+)'\s*;?\s*</script>", html)
        if body:
            part = _Page(page.expected)
            part.feed(re.sub(r"\[!--begin:htmlVideoCode--\].*?\[!--end:htmlVideoCode--\]", "", body[1]))
            part.close()
            page.text = part.text
    elif host == "www.gcores.com":
        stamp = re.search(r'<span[^>]+title="(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})"', html)
        if stamp:
            page.dates.append(_date(stamp[1]))
        blocks = re.findall(r'<span data-text="true">([^<]+)</span>', html)
        page.text = unescape(" ".join(blocks))[:1200]


def check(article, fetcher=None):
    """Caller allowlists the source host. A test fetcher(url) returns HTML or (final_url, HTML)."""
    try:
        url = article["sources"][0]["url"]
        host = _url(url).hostname
        date = dt.date.fromisoformat(article["eventDate"])
        expected = _normalized(article["title"])
        if not expected:
            raise _Reject("missing_title")
        if fetcher is None:
            html = _fetch(url)
        else:
            raw = fetcher(url)
            if isinstance(raw, tuple):
                final, raw = raw
                _url(final, url)
            html = _decode(raw)
        page = _Page(expected)
        page.feed(html)
        page.close()
        _reference_page(page, host, html)
        titles = page.headings or page.metadata
        if page.unavailable or any(
            SOFT_ERROR.search(t) for t in page.headings + page.metadata + [page.text[:120]]
        ):
            raise _Reject("unavailable_page")
        match = next((title for title in titles if _matches(title, expected)), None)
        # Xinhua's list page sometimes omits this section prefix.
        if not match and host == "www.news.cn":
            match = next((t for t in titles if _matches(t.removeprefix("新闻分析丨"), expected)), None)
        if not match:
            raise _Reject("title_mismatch")
        dates = list(filter(None, page.dates))
        published = max(dates, key=len, default="") or next(filter(None, page.fallback), "")
        if any(len(d) == len(published) and d[:10] != published[:10] for d in dates):
            raise _Reject("date_mismatch")
        if published:
            difference = (date - dt.date.fromisoformat(published[:10])).days
            # A date-only US blog post can already be the next day in Shanghai.
            western = host in (
                "openai.com",
                "deepmind.google",
                "blog.google",
                "huggingface.co",
                "blog.comfy.org",
            )
            if difference and not (western and len(published) == 10 and difference == 1):
                raise _Reject("date_mismatch")
        return {"ok": True, "reason": "matched", "title": match, "publishedAt": published, "text": page.text}
    except _Reject as exc:
        return {"ok": False, "reason": str(exc)}
    except HTTPError as exc:
        exc.close()
        return {"ok": False, "reason": "http_error"}
    except (IndexError, KeyError, ValueError, TypeError, AttributeError):
        return {"ok": False, "reason": "invalid_input"}
    except Exception:
        return {"ok": False, "reason": "fetch_failed"}
