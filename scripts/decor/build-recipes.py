"""REQ-260. Compile a small, read-only profession index from local CN DB2 exports.
See docs/REQ-260-家宅制造与用料.md for inputs. No network or DB writes.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
import mmap
from pathlib import Path
import re
import struct

VERSION = '12.1.7.71586'


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def read(path):
    return json.loads(path.read_bytes())


def changes(path):
    # Check for any change to dependencies. Never quietly use a stale base table.
    data = path.read_bytes()
    require(struct.unpack_from('<II', data, 4) == (9, 71586), 'Review hotfix layout')
    result = defaultdict(dict)
    pos = 44
    while pos < len(data):
        require(data[pos:pos + 4] == b'XFTH', 'Invalid hotfix record')
        table, key, size, status = struct.unpack_from('<IIII', data, pos + 16)
        pos += 32 + size
        result[table][key] = status
    require(pos == len(data), 'Incomplete hotfix record')
    return result


def effects(path):
    # SpellEffect is >400 MB. The exporter writes flat records, arrays and numbers.
    with path.open('rb') as file, mmap.mmap(file.fileno(), 0, access=mmap.ACCESS_READ) as mm:
        require(json.loads(mm[:mm.find(b'"rows":[')] + b'"rows":[]}')['build'] == VERSION, 'Effect build')
        for m in re.finditer(rb'"Effect":(?:24|157|288),', mm):
            before = mm.rfind(b'{', 0, m.start())
            after = mm.find(b'}', m.end())
            yield json.loads(mm[before:after + 1])


def expand(inputs, resolve):
    """Parents first. Pool all demand for each item before rounding whole crafts."""
    order, resolving, recipes, blocked = [], [], {}, {}

    def visit(item):
        if item in resolving:
            for key in resolving[resolving.index(item):]:
                blocked[key] = 'cycle'
            return
        if item in recipes or item in blocked:
            return
        recipe = resolve(item)
        if isinstance(recipe, str):
            blocked[item] = recipe
            return
        resolving.append(item)
        for child, count in recipe[2]:
            require(count > 0, 'Missing reagent count')
            visit(child)
        resolving.pop()
        if item not in blocked:
            recipes[item] = recipe
            order.append(item)

    demand = Counter()
    for item, count in inputs:
        require(count > 0, 'Missing direct count')
        visit(item)
        demand[item] += count

    steps = []
    for item in reversed(order):
        needed = demand.pop(item, 0)
        if not needed:
            continue
        spell, produced, parts = recipes[item]
        require(produced > 0 and isinstance(produced, int), 'Unknown yield')
        crafts = (needed + produced - 1) // produced
        steps.append([item, needed, crafts, produced, spell])
        for child, count in parts:
            demand[child] += count * crafts
    return [[key, qty, blocked[key]] for key, qty in demand.items()], steps


def compile_book(args):
    hotfix = changes(args.cache)

    def table(name):
        data = read(args.tables / ('zhCN-' + name + '.json'))
        require(data['build'] == VERSION and data['meta']['name'] == name, name)
        change = hotfix[data['meta']['tableHash']]
        if name == 'SkillLineAbility':
            # Player skill and talent hotfixes unrelated to trade skills.
            require(not [r for r in data['rows'] if r['ID'] in change and r['TradeSkillCategoryID']], name)
        elif name != 'ItemSparse':
            require(not any(op != 2 for op in change.values()), 'Review new hotfix for ' + name)
        return [r for r in data['rows'] if change.get(r['ID']) != 2]

    def by_id(name):
        return {r['ID']: r for r in table(name)}

    catalog = {x['item_id']: x for x in read(args.catalog) if x['entry_type'] == 1 and x.get('item_id')}
    trades = by_id('SkillLine')
    ability = defaultdict(set)
    for row in table('SkillLineAbility'):
        ability[row['Spell']].add(row['SkillLine'])
    labels = read(args.names)
    spells = read(args.spells)
    crafted = by_id('CraftingData')
    qualities = defaultdict(set)
    for r in table('CraftingDataItemQuality'):
        qualities[r['CraftingDataID']].add(r['ItemID'])
    fixed = {r['SpellID']: r for r in table('SpellReagents')}
    currency = {r['SpellID'] for r in table('SpellReagentsCurrency')}
    slots = by_id('ModifiedCraftingReagentSlot')
    categories = defaultdict(set)
    for row in table('MCRSlotXMCRCategory'):
        categories[row['ModifiedCraftingReagentSlotID']].add(row['ModifiedCraftingCategoryID'])
    reagent_items = by_id('ModifiedCraftingReagentItem')
    materials = defaultdict(set)
    for row in table('ItemSparse'):
        # Only include same-name quality variants from this exact material slot.
        cat = row.get('ModifiedCraftingReagentItemID', row.get('cat'))
        if cat and cat in reagent_items:
            materials[reagent_items[cat]['ModifiedCraftingCategoryID']].add(row['ID'])
    variants = {}
    groups = defaultdict(list)
    for row in table('ModifiedCraftingSpellSlot'):
        key = row['ModifiedCraftingReagentSlotID']
        slot = slots.get(key)
        if slot and slot['ReagentType'] == 2:
            continue  # Optional finishing reagents, never count in requirements.
        ids = tuple(sorted({i for cat in categories[key] for i in materials[cat]}))
        if not slot or slot['ReagentType'] != 1 or not ids or len({labels.get(str(i)) for i in ids}) != 1:
            groups[row['SpellID']].append((0, -1))
            continue
        require(variants.setdefault(ids[0], ids) == ids, 'Ambiguous quality group')
        groups[row['SpellID']].append((ids[0], row['ReagentCount']))

    def parts(sid):
        r = fixed.get(sid)
        pairs = list(zip(r['Reagent'], r['ReagentCount'], strict=True)) if r else []
        sums = Counter()
        for item, count in pairs + groups[sid]:
            if item or count:
                if item <= 0 or count <= 0 or not labels.get(str(item)):
                    return []
                sums[item] += count
        return list(sums.items()) if sid not in currency else []

    products = defaultdict(list)
    for fx in effects(args.effects):
        sid = fx['SpellID']
        if fx['DifficultyID'] or not ability[sid]:
            continue
        keys = {fx['EffectItemType']}
        if fx['Effect'] == 288:
            cd_id = fx['EffectMiscValue'][0]
            keys = qualities[cd_id] | {crafted.get(cd_id, {}).get('CraftedItemID')}
        for item in keys - {0, None}:
            products[item].append(fx)

    def resolve(item):
        # A transmute / grind / quality upgrade is an alternative acquisition path.
        # Do not force it instead of buying, collecting or using an existing stock.
        candidates, rejected = {}, set()
        for key in variants.get(item, (item,)):
            for fx in products[key]:
                sid = fx['SpellID']
                if not fixed.get(sid) and not groups[sid]:
                    continue
                inputs = parts(sid)
                if not inputs:
                    rejected.add('unresolved')
                elif any(i == item for i, _ in inputs) or spells.get(str(sid), '').startswith(
                        ('转化', '精制', '提炼', '精炼', '分解', '批量研磨', '碎裂')):
                    rejected.add('convert')
                elif fx['Effect'] == 157 or fx['Variance'] or fx['Coefficient'] or fx['EffectIndex']:
                    rejected.add('variable')
                else:
                    value = fx['EffectBasePointsF']
                    if not isinstance(value, int) or value < 1:
                        rejected.add('variable')
                    else:
                        candidates[(value, tuple(sorted(inputs)))] = (sid, value, inputs)
        if len(candidates) == 1 and not rejected:
            return next(iter(candidates.values()))
        if len(candidates) > 1 or (candidates and rejected):
            return 'choice'
        return next((r for r in ['unresolved', 'variable', 'convert'] if r in rejected), '')

    recipes, professions, used = {}, {}, set()
    for item, row in sorted(catalog.items()):
        routes = [fx for fx in products[item] if fx['SpellID'] in fixed or groups[fx['SpellID']]]
        reported = [r['profession'] for r in row['sources'] if r['type'] == 'profession']
        require(routes or not reported, 'Missing recipe ' + str(item))
        if not routes:
            continue
        require(len(routes) == 1, 'Review alternate recipes ' + str(item))
        sid = routes[0]['SpellID']
        require(len(ability[sid]) == 1, 'Ambiguous profession')
        job = next(iter(ability[sid]))
        job_name = trades[job]['DisplayName_lang']
        require(not reported or any(job_name[:2] in name for name in reported), 'Profession mismatch')
        direct = parts(sid)
        require(direct, 'Incomplete direct requirements ' + str(item))
        basic, steps = expand(direct, resolve)
        for part in direct + basic + steps:
            used.add(part[0])
        professions[job] = job_name
        recipes[row['record_id']] = [item, sid, job, direct, basic, steps]
    require(len(recipes) == 353 and len(professions) == 10, 'Review catalog coverage')
    return dict(build=VERSION, jobs=professions, materials={i: labels[str(i)] for i in used}, recipes=recipes)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    for arg in ['catalog', 'tables', 'effects', 'names', 'spells', 'cache', 'output']:
        cli.add_argument('--' + arg, required=True, type=Path)
    args = cli.parse_args()
    obj = compile_book(args)
    data = json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode('utf-8')
    args.output.write_bytes(data)
    print(len(obj['recipes']), len(obj['materials']), len(data), hashlib.sha256(data).hexdigest())
