"""Intersect Housing Codex patch facts with this site's current mainland decor catalog."""
import argparse
import collections
import hashlib
import json
from pathlib import Path
import re
import textwrap

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("patch_file", type=Path, help="HousingCodex/Core/DecorPatchData.lua")
parser.add_argument("--batch-only", action="store_true", help="Keep all existing facts, add the 86 approved REQ-240 records only")
args = parser.parse_args()
source = args.patch_file.read_bytes()
patches = {int(record): patch for record, patch in re.findall(
    r'\[(\d+)\]\s*=\s*"(\d+\.\d+\.\d+)"', source.decode("utf-8-sig")
)}
catalog = json.loads((root / "data/task083/catalog-current-2335.json").read_text(encoding="utf-8-sig"))
output = root / "js/decorIntroducedPatches.js"
offers = json.loads(Path(__file__).with_name("offers-1217.json").read_text(encoding="utf-8-sig"))
batch = {offer[0] for group in offers for offer in group["offers"]}
if len(batch) != 86 or any(patches.get(record) != "12.1.7" for record in batch):
    raise ValueError("重新核对 12.1.7 的加入版本资料")
legacy = {row["record_id"] for row in catalog if row["entry_type"] == 1}
if legacy & batch:
    raise ValueError("补录编号与旧目录重叠")
if args.batch_only:
    # Retain the reviewed intersection. Other old records with newly available
    # patch information must be reviewed separately.
    text = output.read_text(encoding="utf-8")
    current = {int(record): patch for patch, ids in re.findall(
        r'"([\d.]+)": \[([\d\s,]+)\]', text
    ) for record in re.findall(r'\d+', ids)}
    if not current or any(patches.get(record) != patch for record, patch in current.items()):
        raise ValueError("已有版本信息发生变化，须单独核对")
    legacy.intersection_update(current)
groups = collections.defaultdict(list)
for record in sorted(legacy | batch):
    if record in patches:
        groups[patches[record]].append(record)
if not groups:
    raise ValueError("输入文件没有与当前图鉴匹配的加入版本")
lines = [
    "// Record IDs grouped by introduced patch. Source: HousingCodex/Core/DecorPatchData.lua",
    "// Source SHA-256: " + hashlib.sha256(source).hexdigest(),
    "// Regenerate with scripts/decor/import_introduced_patches.py.",
    "window.DecorIntroducedPatches = {"
]
for version in sorted(groups, key=lambda s: tuple(map(int, s.split(".")))):
    lines.append(f'  "{version}": [')
    lines.extend("    " + line for line in textwrap.wrap(", ".join(map(str, sorted(groups[version]))), width=108))
    lines.append("  ],")
lines.append("};")
output.write_text("\n".join(lines) + "\n", encoding="utf-8")
print({k: len(v) for k, v in groups.items()})
