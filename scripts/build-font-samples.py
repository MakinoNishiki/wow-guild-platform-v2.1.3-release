"""Build font-manager specimens from approved, SHA-256-pinned originals.

Requires Pillow (with WebP), fontTools and Node.js. Example:
python scripts/build-font-samples.py --font Carlito /downloads/Carlito-Regular.ttf
For ZIP releases, pass the extracted OTF/TTF. Repeat --font to process a batch.
"""

import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
import subprocess

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "font-manager"


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def read_assignment(filename, variable):
    text = (CATALOG / filename).read_text(encoding="utf-8")
    return json.loads(text.split("window." + variable, 1)[1].split("=", 1)[1].strip().removesuffix(";"))


def unicode_ranges(codes):
    ranges = []
    for code in sorted(codes):
        if ranges and code == ranges[-1] + 1:
            ranges[-1] = code
        else:
            ranges.extend((code, code))
    return ranges


def webp(image):
    encoded = io.BytesIO()
    image.save(encoded, format="WEBP", lossless=True, method=3)
    return base64.b64encode(encoded.getvalue()).decode("ascii")


def specimen(font_at, language):
    quest = ("前往提瑞斯法林地。", "前往提瑞斯法林地。", "Travel to Tirisfal Glades.")
    name = ("训练假人", "訓練假人", "Training Dummy")
    damage = ("免疫  1.8万", "免疫  1.8萬", "Immune  +1.8k")
    guild = ("[公会] 今晚集合", "[公會] 今晚集合", "[Guild] Raid tonight")
    party = ("[队伍] 我到了", "[隊伍] 我到了", "[Party] Ready")
    raid = ("[团队] 准备开怪", "[團隊] 準備開怪", "[Raid] Pulling")
    rows = [
        (26, quest[language], 24, "#e5d2a5"),
        (102, name[language], 25, "#e3e7ec"),
        (160, "38,327", 28, "#f8cb52"),
        (200, damage[language], 15, "#c3cbd2"),
        (236, guild[language], 16, "#40ff40"),
        (257, party[language], 16, "#aaaaff"),
        (278, raid[language], 16, "#ff7f00"),
    ]
    image = Image.new("RGB", (385, 304), "#161d24")
    draw = ImageDraw.Draw(image)
    for y, label, size, color in rows:
        draw.text((7, y), label, font=font_at(size), fill=color, anchor="lt")
    return webp(image)


def scene_layers(font_at, language, scene):
    layers = []
    for crop, group in zip(scene["crops"], scene["groups"], strict=True):
        left, top, right, bottom = crop
        image = Image.new("RGBA", (right - left, bottom - top))
        draw = ImageDraw.Draw(image)
        for x, y, size, color, stroke, align, *labels in group:
            draw.text((x - left, y - top), labels[language], font=font_at(size),
                      fill=color, stroke_width=stroke, stroke_fill="#172026",
                      anchor="mt" if align == "center" else "lt")
        layers.append(webp(image))
    return layers


def build(row, path, digest, scene, sets):
    original = path.read_bytes()
    if hashlib.sha256(original).hexdigest() != digest:
        raise ValueError(f"{row['n']}: source SHA-256 mismatch")
    with TTFont(io.BytesIO(original), checkChecksums=2) as font:
        codes = {c for c, glyph in font.getBestCmap().items()
                 if glyph not in (".notdef", ".null") and font.getGlyphID(glyph) > 0}

    language = 0 if row["t"].startswith("简中") else 1 if row["t"].startswith("繁中") else 2
    cache = {}

    def font_at(size):
        if size not in cache:
            face = ImageFont.truetype(str(path), size)
            try:
                axes = face.get_variation_axes()
            except OSError:
                axes = []
            if axes:
                face.set_variation_by_axes([min(a["maximum"], max(a["minimum"], 400))
                                            if a["name"].lower() == b"weight" else a["default"]
                                            for a in axes])
            cache[size] = face
        return cache[size]

    sample = {"r": unicode_ranges(codes), "p": specimen(font_at, language),
              "ink": scene_layers(font_at, language, scene)}
    payload = compact({row["n"]: sample})
    key = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:14]
    (CATALOG / "samples" / (key + ".js")).write_text(
        f'window.WBFontPreview.acceptSamples("{key}",{payload});\n', encoding="utf-8", newline="\n")
    sc, tc = sets
    row.update(s=len(sc & codes), b=len(tc & codes), bothHits=len((sc | tc) & codes), pack=key)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font", nargs=2, metavar=("FAMILY", "FILE"), action="append", required=True)
    args = parser.parse_args()
    rows = read_assignment("font-review-data.js", "FONT_REVIEW")
    by_name = {row["n"]: row for row in rows}
    sources = read_assignment("font-install-sources.js", "WBFontSources")
    scene = read_assignment("scene-samples.js", "WB_SCENE_DATA")
    sets = [{ord(ch) for ch in scene["sets"][key]} for key in ("sc", "tc")]
    for name, path in args.font:
        build(by_name[name], Path(path), sources[name][0], scene, sets)
    (CATALOG / "font-review-data.js").write_text("window.FONT_REVIEW=" + compact(rows) + ";\n",
                                                encoding="utf-8", newline="\n")
    subprocess.run(["node", str(ROOT / "scripts" / "verify-font-library.cjs"), "--update-han"], check=True)


if __name__ == "__main__":
    main()
