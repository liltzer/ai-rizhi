"""从 Xiph 发布的电影帧清单中按北京时间每天同步每片一帧。

片库是历史作品，选取日不等于发布日期。仅接受已目检的帧及对应的原始
文件清单条目。片方授权说明发生变化时暂停该片，重新核对后再更新。
"""
import datetime as dt
import hashlib
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
from urllib.request import Request, urlopen

if __package__:
    from .photos_film import FILMS
else:
    from photos_film import FILMS

# 片名、片方署名、README.txt 的 SHA-256、远端清单、已目检的帧号/标题/清单摘要。
# 每个项目各自提供的历史校验清单格式不同。
REVIEWED = {
    "tearsofsteel": (
        "《钢铁之泪》", "(CC) Blender Foundation | mango.blender.org",
        "db08615c7a1fbf4af24918c613a9ad6e8251e99f185cf75393806b107421631a", "SHA1SUMS.txt", (
            (1190, "教堂里的霓虹", "218d2028bfc82491afe79506951d8731d678923d"),
            (1955, "一张旧报纸", "26bc5e9c425a342ff3fe5ef118d0c28aa7042580"),
            (2100, "屋顶天线", "53f71ce083f2294a17024128546b1a8c4c217370"),
            (2470, "飞越旧城", "f76145c9c69b59abf17628ab34ad3fa706b25b46"),
            (3120, "晨雾中的高塔", "d5143b0c1ce2cc9969336dc5f5f40edd76838d33"),
            (5560, "三人的目光", "8f147812069a6a2ebc5a959e98839e895195c6fa"),
            (7105, "按下回放", "f69155c45e71821ae8b0ef3c6bd81f5410bbcf70"),
            (7360, "穿过光幕", "6612f8a0ef2b2348faf5b00a122d86432a22364a"),
            (8650, "桥边重逢", "46ad7a259483ff378daf2bc8dee2cdd22e5530ae"),
            (9680, "灯下的注视", "34084b2a8437add6c5121818bf831d24c70f4d32"),
            (12770, "与机械相对", "b69508e8a0b4080419494eb1c984e15640418c08"),
            (13285, "夕光中的目光", "8c7a89072877837cd5d1cbfba8836efa18bcaf84"),
        ),
    ),
    "sintel": (
        "《辛特尔》", "© copyright Blender Foundation | durian.blender.org",
        "48a50dfaf6da29f023f7b231a79c36af800f39e45322559c12e52d38c28d1647", "MD5SUMS.txt", (
            (2750, "火炉边醒来", "7e12509eb564f3cc2c8f767b11f236ff"),
            (4170, "古城街角", "704796d668ac01db0ab27c93dc6c53cb"),
            (5590, "屋中微光", "602e4a76697503a751f4f565b198e3ab"),
            (6900, "屋顶飞奔", "be1c86ab51319988cf053aa66ce28eee"),
            (7240, "黄昏的呼唤", "97b132fa3490a482e37a461285468fbd"),
            (8600, "山路上的回忆", "9ea569c9fa6943178533d8f6511f7029"),
            (10560, "夜色中的火光", "31c548edb41f4b9bfab3009366aff701"),
            (12690, "巨龙沉睡", "20b936e3986ff0865aa45cc3400b804a"),
            (17820, "静谧的山谷", "be51fc60fdf1b05d91e517f90de304a4"),
            (5080, "散落的书页", "f4aeadd0bc6c3b226ade0905181b1984"),
            (9510, "晨雾山路", "731bb1f29088c27ce1c48edfe9331e0a"),
            (7460, "穿越晚霞", "0c11653a8e988a2293d84f7402769344"),
        ),
    ),
    "bbb": (
        "《大雄兔》", "(c) copyright 2008, Blender Foundation / www.bigbuckbunny.org",
        "10fd64175e206e6b5f4ac91765c9af7b76812fd1fa7dc86201205ab09590a6ba", "MD5SUMS.txt", (
            (1100, "洞口的晨光", "a0a324a7e21cedb375a903c306fe77ca"),
            (1330, "走出树洞", "a55338ba4aa0e7dc252333aa07cdba80"),
            (2160, "绿叶与蓝天", "37fca7c2ac6a3897ffc864698b3d14b3"),
            (3320, "树下相遇", "ef7b108ef7a433b664c8a4643f519a04"),
            (4480, "蝴蝶来访", "651f57374fc4366a4030429520640087"),
            (6070, "弯起树枝", "33c2e49c21d45fe59116236e9d1b1e7f"),
            (2540, "风里的花朵", "3dd217319a0b553dc71a5f9e8e73fe50"),
            (2780, "远处的身影", "296ae26015ce661542ee285c4da62c7f"),
            (3070, "树下迎风", "53e341f259e412dcd55e46ba6c0d7102"),
            (4110, "草坡上的长耳朵", "6bdd6e593ceb3bb11efcaad5234cfec3"),
            (6750, "绿叶丛中", "2cdf392133e6d94101287db86595eaaa"),
            (10140, "林间飞叶", "2b93f30a78165799f99b32f84a7da9cd"),
        ),
    ),
    "cosmos": (
        "《宇宙洗衣店》", "(CC) Blender Foundation | gooseberry.blender.org",
        "be708eeb0913bdca2a353cb89288568ec59d8aed535ef98799dcbd6163fb6258", "SHA1SUMS.txt", (
            (2280, "草原上的黑羊", "06376fab884e0b2314d285b7953a1bf24b8c8ce2"),
            (4100, "山坡来客", "b05bf04e8c9da71476b6072fb87011b7ab38f657"),
            (5900, "低头的羊", "ccc032686f4a5ce81e3a74d7a92b2a07fcd46f5a"),
            (9720, "仰望风暴", "f23ca895861f26573ad2d3e3c76b9cd47955f637"),
            (10220, "眼前的方块", "155fedecf86f9379beed895553c821c10d4e98ce"),
            (11600, "身后的彩雾", "efc9a0a34e0bf7599c53db649fa4db1119a896c3"),
            (12400, "漩涡深处", "b07d2f7d942bf528243dcb83c7482260bd78c350"),
            (13250, "异星花园", "9c4e46a7f84cb629a73982fed521acd9a424fd9b"),
            (4880, "岛上来信", "7bc5e499a477dffd73168047286b4186a10a385c"),
            (6210, "山坡上的对话", "d25df373d90935eedbb2abf5dbb0b87185b741bb"),
            (9240, "绵羊的疑惑", "f61a61189fb625d3e77ee6c0fbc96fa2ca13f44b"),
            (11540, "夜色中的羊群", "5cedba1e460ee4a25e6952cc944def7dec8aed66"),
        ),
    ),
    "ed": (
        "《大象之梦》", "(c) copyright 2006, Blender Foundation / Netherlands Media Art Institute / www.elephantsdream.org",
        "f85263cf1a9846e202a508aa5040b1a9549a0ce688536c5afbf47aeade1b7b62", "SHA256SUMS", (
            (1380, "光幕前的向导", "80770a1cbedafe6f2aec860e2e3bcf61f2c7d6e25fd211f8aaffc19df9f80cc9"),
            (2170, "浮空小径", "c672f38e0789a61624b59d94c964faecdc526eca3e8d22c111ef91e0f4511ee2"),
            (3150, "线网之间", "8d875325f4578c603be4e81c8276933ae2b4db776640b13f5645f0a8c3d85361"),
            (3850, "红色舞台", "c2f7eae620847787c773ff51bd6b94ce2654a57e3654bb3b58cfb9da0d96f2fa"),
            (5500, "机械回廊", "64567eaf87be9d2af4b55d44e343a3686fc05799000f2c1b1bf5188fe301f4e7"),
            (5700, "背后的亮光", "7b006d61106c63ff6e8c5a74bd2766d13d37d31021c390c92993a4e0a15c03ab"),
            (6120, "高处的平衡", "7269ec658c194eecbcebac2378485c2b50df375f80ae9b9e7e4562af9efbd8a7"),
            (7280, "狭长的升降机", "3e2e758fbfb93e3847bd4fbc48aeb47d23774f8c9e8a84c5a4871371f521a6f8"),
            (6870, "伸向光线", "135af1c4fb8f7e2a741d31e9247182a6b69826e0b0067c226d5b6279982550d8"),
            (9110, "双人浮台", "79a018d4c21423465ef2e7c64c40721c090bc848ab15fb62b59c0a2ef0103c04"),
            (10310, "倾斜的房间", "1fb5268c7d03f87b95de7b6fd5ba19b7353a634c90882f045fb92eb1f8b91fc5"),
            (11320, "墙的另一面", "e641793fb4613114db2252a4d0fe7c9784bfaf35eca8834628f607d9e40fc1c2"),
        ),
    ),
}


def _get(url, limit):
    request = Request(url, headers={"User-Agent": "AI-Rizhi-Photos (github.com/liltzer/ai-rizhi)"})
    with urlopen(request, timeout=18) as response:
        if response.geturl() != url:
            raise ValueError("影片资料地址变动")
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("影片资料过大")
    return data


def _frame(film, day):
    name, folder, pattern, terms = FILMS[film]
    title, author, rights_hash, listing, picks = REVIEWED[film]
    base = f"https://media.xiph.org/{folder}/"
    page = base + "README.txt"
    rights = _get(page, 65_536)
    if hashlib.sha256(rights).hexdigest() != rights_hash:
        return None
    index = _get(base + listing, 2_000_000)
    number, caption, digest = picks[day % len(picks)]
    filename = pattern.format(number)
    if f"{digest}  {filename}".encode("ascii") not in index.splitlines():
        return None
    url = base + filename
    return dict(
        id=f"film-{film}-{number:05}", source="Blender Studio", category="film",
        title=f"{title}· {caption}", originalTitle=f"{name} · Frame {number}",
        author=author, license="CC " + terms.upper().replace("/", " "),
        licenseUrl=f"https://creativecommons.org/licenses/{terms}/",
        page=page, url=url, thumb=url,
    )


def fetch():
    """每次核对五部短片的上游清单。大面积失败时让同步器沿用最近结果。"""
    day = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date().toordinal()

    def attempt(film):
        try:
            return _frame(film, day)
        except (OSError, HTTPException, ValueError):
            return None

    with ThreadPoolExecutor(max_workers=5) as pool:
        rows = [row for row in pool.map(attempt, REVIEWED) if row]
    if len(rows) < 4:
        raise RuntimeError("已核实的 Xiph 影片清单不足四份")
    return rows
