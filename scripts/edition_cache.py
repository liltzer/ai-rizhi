"""Retrieve public Chinese Wikisource chapters, once, for review by the editor."""
import argparse
import re
import classic_loader as ws

CACHE = ws.ROOT / 'work/r19/wikisource'
# id, display title, credited author, shelf, source chapter path, count
CATALOG = [
    ('laocan', '老残游记', '刘鹗', '世情探案', '老殘遊記/第{:02d}回', 20),
    ('di', '狄公传', '佚名', '悬疑公案', '狄公傳/{:02d}', 64),
    ('sanxia', '三侠五义', '石玉昆（述）', '武侠公案', '三俠五義/第{:03d}回', 120),
    ('fengshen', '封神演义', '许仲琳（题署）', '神魔奇幻', '封神演義/卷{:03d}', 100),
    ('jing', '镜花缘', '李汝珍', '奇幻冒险', '鏡花緣/第{:03d}回', 100),
    ('sanguo', '三国演义', '罗贯中', '历史群像', '三國演義/第{:03d}回', 120),
    ('xiyou', '西游记', '吴承恩（第九回另署汪、黄）', '神魔冒险', '西遊記/第{:03d}回', 100),
    ('moon', '月界旅行', '儒勒·凡尔纳 著 / 鲁迅 译', '科幻奇想', '月界旅行/第{}回', 14),
    ('stone', '新石头记', '吴趼人', '穿越冒险', '新石頭記/第{:02d}回', 40),
    ('nine', '九命奇冤', '吴趼人', '奇案悬疑', '九命奇冤/{:02d}', 36),
]


def chapter_path(template, n):
    if template.startswith('月界旅行'):
        return template.format('一 二 三 四 五 六 七 八 九 十 十一 十二 十三 十四'.split()[n-1])
    return template.format(n)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--limit', type=int, default=120)
    parser.add_argument('--only', nargs='+', choices=[item[0] for item in CATALOG])
    opts = parser.parse_args()
    ws.CACHE = CACHE
    CACHE.mkdir(parents=True, exist_ok=True)
    issues = []
    errors = 0
    for n in range(1, min(120, opts.limit) + 1):
        for code, title, author, genre, template, count in CATALOG:
            if n > count or opts.only and code not in opts.only:
                continue
            page = chapter_path(template, n)
            try:
                old = ws.ROOT / 'work/r16/classic-work' / (page.replace('/', '_') + '.html')
                if old.exists() and not (CACHE / old.name).exists():
                    (CACHE / old.name).write_bytes(old.read_bytes())
                page_html = ws.fetch(page)
                if not re.search('"wgRevisionId":[1-9][0-9]*', page_html):
                    raise ValueError('no revision')
                errors = 0
            except (OSError, ValueError) as exc:
                print(page, type(exc).__name__, str(exc)[:72], flush=True)
                issues.append(page)
                errors += 1
                if getattr(exc, 'code', None) in (429, 403) or errors > 4:
                    raise
        if n%5==0 or n==1:
            print('Through chapter', n, 'problems', len(issues), flush=True)
    if issues:
        raise SystemExit(str(issues))


if __name__ == '__main__':
    main()
