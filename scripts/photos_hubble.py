"""Build the verified Hubble collection. Keep complete, unmodified credit lines.
Run manually after reviewing titles against https://esahubble.org/images/archive/top100/.
"""
import html
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen

BASE = Path(__file__).resolve().parents[1]
ALBUM = BASE / 'site' / 'photos'
CACHE = BASE / 'work' / 'hubble'
PICKS = """heic2007a 星星诞生的海洋
heic1501a 创生之柱
heic1608a 气泡星云
heic2018b 旋涡星系 NGC 2525
heic0715a 新生的星团
potw1345a 触须星系
heic1307a 马头星云
heic0817a 英仙座的磁场
heic0406a 深空里的星系
potw2049a 恒星的熔炉
opo0328a 草帽星系
heic1917a 土星的光环
heic0702a 群星的往事
heic0515a 蟹状星云
heic1808a 礁湖星云
potw1811a 螺旋与超新星
heic0910h 蝴蝶星云
heic0601a 猎户座大星云
heic0514a 年轻恒星的气流
heic0506a 涡状星系与伴星
heic0506b 鹰状星云
opo0511a 尘埃与星光
heic0503a 光的回声
opo0501a 棒旋星系的双臂
heic0206a 遥远的星群
heic0206c 星云深处
heic0206b 双星系
heic0109a 红蜘蛛星云
opo0006a 船底座的光与影
heic2105a 星空中的蓝巨星
heic1302a 星系 M106
heic1105a 蜘蛛星云
heic1104a 絮状旋涡星系
heic1007a 神秘山
heic0910s 棒旋星系 NGC 6217
heic0910i 斯蒂芬五重星系
heic0905a 星光与尘埃带
heic0719a 冬日星空
heic0707a 恒星初生
heic0706a 星系的摇篮
opo0624a 星系 NGC 5866
heic0604a 雪茄星系
heic0602a 星系长卷
opo0028a 螺旋图星云
opo9941a 星系擦肩而过
potw2114a 螺旋一瞥
potw2108a 天空之眼
potw2036a 满天星斗
heic1516a 星系 ESO 381-12
heic1310a 环状星云
potw2110a 穿过云层
heic1708a 木星的云带
potw1441a 大麦哲伦星云
heic1406a 猴头星云
heic1305a 星系 M77
heic1110a 半人马座 A
heic0814a 星系团 Abell 2218
opo0010a 猎户座反射星云"""


def get(url, file):
    if file.exists():
        return file.read_bytes()
    req = Request(url, headers={'User-Agent': 'AI-Rizhi photo index (github.com/liltzer/ai-rizhi)'})
    with urlopen(req, timeout=18) as response:
        data = response.read(5_000_000)
    if file.suffix == '.jpg' and not (data.startswith(b'\xff\xd8') and data.endswith(b'\xff\xd9')):
        raise ValueError('Invalid JPEG')
    file.write_bytes(data)
    return data


def photo(line):
    key, title = line.split(' ', 1)
    page = f'https://esahubble.org/images/{key}/'
    url = f'https://cdn.esahubble.org/archives/images/wallpaper4/{key}.jpg'
    try:
        text = get(page, CACHE / (key + '.html')).decode()
        credit = re.search(r'<div class="credit">(.*?)</div>', text, re.S).group(1)
        author = ' '.join(html.unescape(re.sub('<[^>]+>', '', re.sub(r'<br\s*/?>', ' ', credit))).split())
        if not 2 < len(author) <= 100 or url not in text or '/copyright/' not in text:
            return
        img = get(url, CACHE / (key + '.jpg'))
        return dict(id='hst-'+key, source='ESA/Hubble', category='cosmos', title=title,
                    author=author, license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
                    page=page, url=url, thumb=url.replace('/wallpaper4/', '/thumb700x/')), img
    except Exception as error:
        print(key, error)


if __name__ == '__main__':
    CACHE.mkdir(exist_ok=True, parents=True)
    (ALBUM / 'sky').mkdir(exist_ok=True, parents=True)
    items = []
    with ThreadPoolExecutor(3) as pool:
        for result in pool.map(photo, PICKS.splitlines()):
            if not result:
                continue
            entry, image = result
            entry['local'] = 'photos/sky/' + entry['id'] + '.webp'
            dest = ALBUM.parent / entry['local']
            if not dest.exists():
                subprocess.run(['node', '-e', '''
                    require("sharp")(require("fs").readFileSync(0)).webp({quality: 84})
                        .toFile(process.argv[1]).catch(e=>{console.error(e);process.exit(1)});
                ''', str(dest)], input=image, check=True, cwd=BASE)
            items.append(entry)
    if len(items) < 12:
        raise RuntimeError('Not enough verified photos. Keep the last index.')
    (ALBUM / 'sky.json').write_text(json.dumps(items, ensure_ascii=False, indent=2) + '\n')
    print('Hubble:', len(items))
