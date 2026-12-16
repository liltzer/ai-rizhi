"""校验已人工选定的 Blender 电影剧照与署名。默认仅离线检查。

python3 scripts/photos_film.py
python3 scripts/photos_film.py --restore  # 仅 macOS，按 film.json 补齐缺失的 JPEG

每部电影使用 Xiph 分发目录中 README.txt 对该组帧文件的许可。
补图调用 macOS 自带的 sips 保留完整画幅，并将原片名、原图链接、版权、
许可与处理说明写入 JPEG。EXIF ASCII 字段以 (c) 表示 ©。
"""
import argparse
import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen

SITE = Path(__file__).resolve().parents[1] / "site"
FILMS = {
    "tearsofsteel": ("Tears of Steel", "tearsofsteel/tearsofsteel-1080-png", "graded_edit_final_{:05}.png", "by/3.0"),
    "sintel": ("Sintel", "sintel/sintel-1080-png", "{:08}.png", "by/3.0"),
    "bbb": ("Big Buck Bunny", "BBB/BBB-1080-png", "big_buck_bunny_{:05}.png", "by/3.0"),
    "cosmos": ("Cosmos Laundromat: First Cycle", "cosmoslaundromat/Cosmos_Laundromat_1-2k-png", "{:05}.png", "by-sa/4.0"),
    "ed": ("Elephants Dream", "ED/ED-1080-png", "{:05}.png", "by/2.5"),
}


def restore_jpeg(url, path, copyright_line, description):
    request = Request(url, headers={"User-Agent": "AI-Rizhi film archive (github.com/liltzer/ai-rizhi)"})
    with urlopen(request, timeout=60) as response:
        data = response.read(12_000_000)
    if not (data.startswith(b"\x89PNG\r\n\x1a\n") and data.endswith(b"IEND\xaeB\x60\x82")):
        raise ValueError(f"原图不完整 {url}")
    path.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=path.parent) as temp:
        source, result = Path(temp) / "original.png", Path(temp) / "export.jpg"
        source.write_bytes(data)
        subprocess.run([
            "sips", "-s", "format", "jpeg", "-s", "formatOptions", "76",
            "-s", "copyright", copyright_line, "-s", "description", description,
            "-Z", "1600", str(source), "--out", str(result),
        ], check=True)
        result.replace(path)


def check(row, restore=False):
    _, film, frame = row["id"].split("-")
    title, folder, pattern, terms = FILMS[film]
    number = int(frame)
    base = f"https://media.xiph.org/{folder}/"
    url = base + pattern.format(number)
    local = f"photos/film/{film}-{number:05}.jpg"
    expected = dict(
        id=f"film-{film}-{number:05}", category="film", source="Blender Studio",
        local=local, url=url, page=base + "README.txt", originalTitle=f"{title} · Frame {number}",
        license="CC " + terms.upper().replace("/", " "),
        licenseUrl=f"https://creativecommons.org/licenses/{terms}/",
    )
    for field, value in expected.items():
        if row.get(field) != value:
            raise ValueError(f"{row['id']} 的 {field} 应为 {value}")
    copyright_line = row["author"].replace("©", "(c)")
    description = (
        f"{title} | Frame {number} | {url} | {row['license']} {row['licenseUrl']} "
        "| Resized and compressed as JPEG."
    )
    path = SITE / local
    if restore and not path.exists():
        restore_jpeg(url, path, copyright_line, description)
    image = path.read_bytes()
    if not (image.startswith(b"\xff\xd8") and image.endswith(b"\xff\xd9")):
        raise ValueError(f"JPEG 不完整 {path}")
    if not all(text and text.encode("ascii") in image[:65536] for text in (copyright_line, description)):
        raise ValueError(f"内嵌署名与目录不符 {path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--restore", action="store_true", help="从 Xiph 补齐缺图（需要 macOS sips）")
    args = parser.parse_args()
    rows = json.loads((SITE / "photos/film.json").read_text(encoding="utf-8"))
    if not rows or len({row["id"] for row in rows}) != len(rows):
        raise ValueError("剧照目录为空或有重复条目")
    for item in rows:
        check(item, args.restore)
    print(f"已核对 {len(rows)} 张电影剧照及内嵌署名。")
