"""资源后台受限图片/字体检查；输出JSON，不修改应用源码或生成可执行脚本。"""
import hashlib
import io
import importlib.util
import json
import re
import sys
import warnings
from pathlib import Path

try:
    import resource
    resource.setrlimit(resource.RLIMIT_AS, (768 * 1024**2, 768 * 1024**2))
    resource.setrlimit(resource.RLIMIT_CPU, (120, 120))
except ImportError:
    pass  # Windows由调用进程的时间/输入预算限制；生产Linux再加内存和CPU硬限。

from PIL import Image
Image.MAX_IMAGE_PIXELS = 40_000_000
warnings.simplefilter("error", Image.DecompressionBombWarning)

kind, source, destination, language = sys.argv[1:5]
source = Path(source)
destination = Path(destination)
if source.parent.resolve() != destination.parent.resolve():
    raise ValueError("处理结果必须在当前任务目录")

if kind == "model":
    raw = source.read_bytes()
    json_length = int.from_bytes(raw[12:16], "little")
    document = json.loads(raw[20:20 + json_length])
    binary = raw[28 + json_length:]
    total = 0
    textures = []
    for item in document.get("images", []):
        view = document["bufferViews"][item["bufferView"]]
        start = view.get("byteOffset", 0)
        encoded = binary[start:start + view["byteLength"]]
        with Image.open(io.BytesIO(encoded)) as image:
            if image.format not in ("PNG", "JPEG", "WEBP"):
                raise ValueError("不支持的模型纹理格式")
            width, height = image.size
            total += width * height
            if total > 40_000_000:
                raise Image.DecompressionBombError("模型纹理合计超出4000万像素")
            image.verify()
        with Image.open(io.BytesIO(encoded)) as image:
            image.load()
        textures.append({"width": width, "height": height})
    result = {"kind": "model", "extension": "glb", "mime": "model/gltf-binary", "metadata": {"textures": textures}}
elif kind == "image":
    with Image.open(source) as image:
        if image.format != "PNG":
            raise ValueError("仅支持真实PNG文件")
        width, height = image.size
        image.verify()
    with Image.open(source) as image:
        image.load()
    result = {"kind": "image", "extension": "png", "mime": "image/png",
              "metadata": {"width": width, "height": height}}
elif kind == "font":
    from fontTools.ttLib import TTFont
    with source.open("rb") as file:
        signature = file.read(4)
    if signature not in (b"\x00\x01\x00\x00", b"OTTO", b"true"):
        raise ValueError("仅支持单字体TTF或OTF原件")
    with TTFont(source, checkChecksums=2) as font:
        codes = {c for c, glyph in (font.getBestCmap() or {}).items()
                 if glyph not in (".notdef", ".null") and font.getGlyphID(glyph) > 0}
        if not codes:
            raise ValueError("字体没有可用的Unicode字符")
        weight = next((int(axis.defaultValue) for axis in font["fvar"].axes
                       if axis.axisTag == "wght"), None) if "fvar" in font else None
    root = Path(__file__).resolve().parents[2]
    spec = importlib.util.spec_from_file_location("wb_font_samples", root / "scripts/build-font-samples.py")
    builder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(builder)
    scene = builder.read_assignment("scene-samples.js", "WB_SCENE_DATA")
    lang = 1 if language.startswith("繁") else 2 if language.startswith("外") else 0
    cache = {}

    def font_at(size):
        if size not in cache:
            cache[size] = builder.ImageFont.truetype(str(source), size)
        return cache[size]

    sample = {"r": builder.unicode_ranges(codes), "p": builder.specimen(font_at, lang),
              "ink": builder.scene_layers(font_at, lang, scene)}
    if weight is not None:
        sample["defaultWeight"] = weight
    sample_file = source.parent / "sample.json"
    sample_file.write_text(json.dumps(sample, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    sc, tc = ({ord(c) for c in scene["sets"][key]} for key in ("sc", "tc"))
    han_source = (root / "font-manager/font-han.js").read_text(encoding="utf-8")
    han_block = han_source.split("const ideographs = [", 1)[1].split("];", 1)[0]
    han_limits = [int(value, 16) for value in re.findall(r"0x[0-9a-f]+", han_block)]
    han_ranges = list(zip(han_limits[::2], han_limits[1::2]))
    result = {"kind": "font", "extension": "otf" if signature == b"OTTO" else "ttf",
              "mime": "font/otf" if signature == b"OTTO" else "font/ttf",
              "metadata": {"s": len(sc & codes), "b": len(tc & codes),
                           "bothHits": len((sc | tc) & codes),
                           "hanCount": sum(1 for c in codes if any(a <= c <= b for a, b in han_ranges))},
              "sample": {"path": str(sample_file), "bytes": sample_file.stat().st_size,
                         "sha256": hashlib.sha256(sample_file.read_bytes()).hexdigest()}}
else:
    raise ValueError("不支持的资源类型")
destination.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
