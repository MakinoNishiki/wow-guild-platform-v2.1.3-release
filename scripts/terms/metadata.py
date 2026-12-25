"""Build optional, unbuffed PvE facts for the published CN class catalogue.

Run in the private REQ-200 extractor directory after extract-mechanics.py.
Only the small metadata.json is needed by the next build stage.
"""
import json
import mmap
import re
from collections import Counter, defaultdict
from pathlib import Path

BUILD = '12.1.7.71586'
ROOT = Path('mechanics')
CATALOG = json.loads(Path('classes.json').read_bytes())
if CATALOG['version'] != BUILD or CATALOG['locale'] != 'zhCN':
    raise ValueError('Unsupported class catalogue or locale')
spells = {r['id']: r for r in CATALOG['spells']}
specs = {r['id']: r for r in CATALOG['specs']}
scope = {i: {s for src in row['sources'] for s in src['specIds']} for i, row in spells.items()}
text = {r['id']: r['raw'] for r in json.loads(Path('proof.json').read_bytes())['raw']}
if set(text) != set(spells):
    raise ValueError('Description evidence differs from catalogue')


def rows(name, old=False):
    path = Path(BUILD) if old else ROOT / BUILD
    data = json.loads((path / ('zhCN-' + name + '.json')).read_bytes())
    if data['build'] != BUILD:
        raise ValueError(name)
    return data['rows']


def selected(table, ids):
    # These two very large flat tables have SpellID as their last field.
    # Parse only the rows the catalogue references and verify record counts.
    path = ROOT / BUILD / ('zhCN-Spell' + table + '.json')
    with path.open('rb') as f, mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ) as buf:
        pos = buf.find(b'"rows":[')
        header = json.loads(buf[:pos - 1] + b'}')
        if header['build'] != BUILD or 'hotfix' not in header['meta']:
            raise ValueError('Unverified ' + table)
        pos += 8
        for match in re.finditer(br'"SpellID":(\d+)}', buf):
            if int(match[1]) in ids:
                row = json.loads(buf[pos:match.end()])
                if row['DifficultyID'] == 0:
                    yield row
            pos = match.end() + 1
        if pos != len(buf) - 1:
            raise ValueError('Unexpected row layout ' + table)


def indexed(rows, key='ID'):
    result = {}
    for r in rows:
        if r.get('DifficultyID', 0) != 0:
            continue
        if r[key] in result:
            raise ValueError('Ambiguous ' + key + ' ' + str(r[key]))
        result[r[key]] = r
    return result


def spec_auras():
    # Passive spells on class skill lines and the specialization spell list.
    names = {c['name']: c['id'] for c in CATALOG['classes']}
    lines = {r['ID']: names[r['DisplayName_lang']] for r in rows('SkillLine', True)
             if r['CategoryID'] == 7 and r['DisplayName_lang'] in names}
    learned = defaultdict(set)
    for r in rows('SkillLineAbility', True):
        if r['SkillLine'] in lines:
            cid = lines[r['SkillLine']]
            learned[r['Spell']].update(i for i, s in specs.items() if s['classId'] == cid)
    for r in rows('SpecializationSpells', True):
        if r['SpecID'] in specs:
            learned[r['SpellID']].add(r['SpecID'])
    return learned


learned = spec_auras()
extra = {202164}
ids = set(learned) | set(spells) | extra
misc = indexed(selected('Misc', ids), 'SpellID')
durations = indexed(rows('SpellDuration'))
ranges = indexed(rows('SpellRange'))
restrictions = indexed(rows('SpellTargetRestrictions'), 'SpellID')
cast_targets = defaultdict(set)
categories = indexed(rows('SpellCategories'), 'SpellID')
charge = indexed(rows('SpellCategory'))
cooldowns = indexed(rows('SpellCooldowns'), 'SpellID')
opts = indexed(rows('SpellClassOptions'), 'SpellID')
by_charge = defaultdict(list)
by_family = defaultdict(list)
facts = {k: {} for k in spells}


def duration(i):
    d = durations.get(misc[i]['DurationIndex'])
    if (d and 0 < d['Duration'] == d['MaxDuration'] and not misc[i]['MinDuration']
            and not d['DurationPerLevel'] and not d['DurationPerResource']):
        return d['Duration']


# ImplicitTarget 25 allows any unit but can also be a dummy effect on e.g.
# Frozen Orb or the one-button assistant. Require a verified unit choice in
# the CN description for those entries. Wild Growth uses a targeted unit's
# position (63) as the center of its separate area heal.
unit_choices = {921, 1462, 20473, 47540, 47541, 108199, 114165, 115546, 157980, 361469, 421453}
# Dummy target helpers on guardian summons and automatic area attacks do
# not independently establish a player-selected target in the CN tooltip.
unclear_target = {114050, 132578, 198103, 1264359, 1276452, 1276672}


def cast_range(i):
    # Only the base distance for selecting a unit or a ground destination.
    # Never derive it from EffectRadiusIndex, movement speed or a tooltip.
    r = ranges.get(misc[i]['RangeIndex'])
    # Self, combat reach, sight, interaction, anywhere and 300-yard internal
    # range on this build are not evidence for fixed player casting distances.
    if not r or r['ID'] in (1, 2, 6, 12, 13, 187) or r['Flags'] or i in unclear_target:
        return []
    targets = cast_targets[i]
    flags = restrictions.get(i, {}).get('Targets', 0)
    ground = flags & 0x40
    any_unit = (25 in targets and i in unit_choices) or (63 in targets and i == 48438)
    enemy = any_unit or bool(targets & {6, 53})
    ally = any_unit or bool(flags & 0x8000 or targets & {21, 45, 57, 118, 132})
    if not (enemy or ally or ground):
        return []
    return range_rows(r, enemy, ally)


def range_rows(r, enemy, ally):
    # RangeMin and RangeMax are parallel arrays, hostile then friendly.
    # Comparing both bounds matters even when the maxima match (e.g. #202).
    hostile, friendly = zip(r['RangeMin'], r['RangeMax'])
    if hostile == friendly:
        candidates = [('施法距离', hostile)]
    else:
        candidates = []
        if enemy:
            candidates.append(('敌方距离', hostile))
        if ally:
            candidates.append(('友方距离', friendly))
    return [dict(label=label, min=lo, max=hi) for label, (lo, hi) in candidates
            if 0 <= lo < hi <= 60 and hi > 5]


for i, row in spells.items():
    if row['passive']:
        continue
    info = facts[i]
    if duration(i):
        info['durationMs'] = duration(i)
    c = categories.get(i, {}).get('ChargeCategory', 0)
    cd = cooldowns.get(i, {})
    if c:
        # RecoveryTime often describes only the lockout between two casts.
        group = charge[c]
        recovery = group['ChargeRecoveryTime']
        if group['MaxCharges'] > 1:
            info['charges'] = group['MaxCharges']
        by_charge[c].append(i)
    else:
        # Deliberately ignore StartRecoveryTime, the global cooldown.
        recovery = max(cd.get('RecoveryTime', 0), cd.get('CategoryRecoveryTime', 0))
    if recovery > 0:
        info['cooldownMs'] = recovery
        if i in opts and opts[i]['SpellClassSet']:
            by_family[opts[i]['SpellClassSet']].append(i)


def matches(e):
    # Family masks are meaningful only within the same SpellClassSet.
    group = opts.get(e['SpellID'], {}).get('SpellClassSet')
    for target in by_family[group]:
        if any(a & b for a, b in zip(e['EffectSpellClassMask'], opts[target]['SpellClassMask'])):
            yield target


haste = defaultdict(set)
deltas = defaultdict(lambda: defaultdict(set))
landing = None
# SpellAuraDefines.h: 416 affects cooldown, 417 only affects the GCD.
# Auras 456/457 target a charge group, not a spell family.
for e in selected('Effect', ids):
    source, aura, category = e['SpellID'], e['EffectAura'], e['EffectMiscValue'][0]
    if e['Effect'] and source in spells and not spells[source]['passive']:
        cast_targets[source].update(e['ImplicitTarget'])
    if e['Effect'] != 6:
        continue
    if source == 202164 and aura == 31 and e['EffectIndex'] == 0:
        landing = e['EffectBasePointsF']
    if source in learned and misc.get(source, {}).get('Attributes', [0])[0] & 64:
        if aura in (347, 416, 456, 457):
            targets = by_charge[category] if aura in (456, 457) else matches(e)
            for target in targets:
                if 'cooldownMs' in facts[target]:
                    haste[target].update(learned[source] & scope[target])
    if source not in spells or not spells[source]['passive']:
        continue
    # Only literal single-rank additive or percentage modifiers. Never
    # sum effects from simultaneous talents, procs or repeated ranks.
    if aura in (411, 453, 454):
        targets = by_charge[category]
        kind = {411: 'count', 453: 'flat', 454: 'percent'}[aura]
    elif aura in (107, 108) and category == 11:
        targets = [t for t in matches(e) if not categories.get(t, {}).get('ChargeCategory')]
        kind = 'flat' if aura == 107 else 'percent'
    else:
        continue
    value = e['EffectBasePointsF']
    if not value or e['Coefficient'] or e['EffectRealPointsPerLevel']:
        continue
    desc = text[source]
    if re.search(r'每次|每当|几率|触发后|期间|持续时间内|施放后|下一个|下一次', desc):
        continue
    for target in targets:
        if not scope[source] & scope[target] or spells[target]['name'] not in desc:
            continue
        if kind == 'count' and not re.search('额外|充能|使用', desc):
            continue
        if kind != 'count' and '冷却' not in desc:
            continue
        deltas[target, source][kind].add(value)

for i, row in spells.items():
    if not row['passive'] and (distances := cast_range(i)):
        facts[i]['range'] = distances

for i, affected in haste.items():
    # A generic "scales with haste" badge must hold across applicable specs.
    if affected and affected == scope[i]:
        facts[i]['haste'] = True


def seconds(value):
    return f'{round(value / 1000, 3):g} 秒'


def affected_specs(target, source, values):
    # The catalogue already renders conditional talent descriptions per spec.
    # Intersect that evidence with the class-mask hit. A shared hero talent
    # can name a different cooldown for each eligible specialization.
    possible = scope[target] & scope[source]
    name = spells[target]['name']
    summary = spells[source]['summary'] or ''
    parts = re.split(r'(?:^| )(\S+) · ', summary)
    if len(parts) == 1:
        return possible if name in summary or not re.search(r'\?!?[ac]', text[source]) else set()
    return {s for s in possible for labels, body in zip(parts[1::2], parts[2::2])
            if specs[s]['name'] in labels.split('、') and name in body
            and ('count' not in values or re.search('额外|充能|使用', body))
            and (not {'flat', 'percent'} & values.keys() or '冷却' in body)}


for (i, source), values in sorted(deltas.items()):
    if any(len(v) != 1 for v in values.values()) or {'flat','percent'} <= values.keys():
        continue
    pieces = []
    before = facts[i].get('charges', 1)
    after = before + next(iter(values.get('count', {0})))
    if after > before and after <= 10:
        pieces.append(f'充能次数 {before} → {after:g}')
    if 'cooldownMs' in facts[i] and ('flat' in values or 'percent' in values):
        cd = facts[i]['cooldownMs']
        delta = next(iter(values['flat'])) if 'flat' in values else cd * next(iter(values['percent'])) / 100
        # Removing a cooldown is a scoped rule, never a permanent zero on
        # the base spell. Require both a matching aura and literal evidence.
        if (before == after == 1 and values.get('percent') == {-100}
                and re.search(r'不再(?:具)?有冷却时间', text[source])):
            affected = affected_specs(i, source, values)
            if affected:
                facts[i].setdefault('cooldownRemovedBy', []).append(
                    {'id':source, 'specs':sorted(affected)})
        if 0 < cd + delta < cd:
            kind = '每次恢复' if after > 1 else '冷却时间'
            pieces.append(f'{kind} {seconds(cd)} → {seconds(cd + delta)}')
    if (i, source) == (6544, 202163) and landing and duration(202164):
        pieces.append(f'落地后移动速度提高 {landing:g}%，持续 {seconds(duration(202164))}')
    if pieces:
        affected = affected_specs(i, source, values)
        if not affected:
            continue
        prefix = '' if affected == scope[i] else '、'.join(specs[s]['name'] for s in sorted(affected)) + ' · '
        if source in learned:
            prefix += '专精被动 · '
        facts[i].setdefault('modifiers', []).append({'id':source, 'text':prefix + '，'.join(pieces) + '。'})

assert facts[23920]['cooldownMs'] == 25000 and facts[23920]['durationMs'] == 5000
assert facts[774]['durationMs'] == 12000
assert facts[12294]['cooldownMs'] == 6000 and facts[12294]['haste']
assert facts[109132]['charges'] == 2 and facts[109132]['cooldownMs'] == 20000
assert facts[6544]['cooldownMs'] == 45000
for i, lo, hi in ((100, 8, 25), (6544, 8, 40), (774, 0, 40)):
    assert facts[i]['range'] == [dict(label='施法距离', min=lo, max=hi)]
assert all('range' not in facts[i] for i in (109132, 12294, 23920, 1680, 781, 363916, 84714, 1229376))
assert all('range' not in facts[i] for i, r in spells.items() if r['passive'])
assert range_rows(ranges[160], True, True) == [
    dict(label='敌方距离', min=0, max=30), dict(label='友方距离', min=0, max=40)]
assert range_rows(ranges[202], True, True) == [
    dict(label='敌方距离', min=10, max=40), dict(label='友方距离', min=0, max=40)]
assert range_rows(ranges[202], False, True) == [dict(label='友方距离', min=0, max=40)]
assert any(m['id'] == 202163 and '30 秒' in m['text'] and '70%' in m['text'] for m in facts[6544]['modifiers'])
assert any(m['id'] == 115173 and '15 秒' in m['text'] and '→ 3' in m['text'] for m in facts[109132]['modifiers'])
assert all(0 < v['cooldownMs'] <= 86400000 for v in facts.values() if 'cooldownMs' in v)
def learning_facts():
    # SpellLevel is the ability's level requirement. It is neither a talent
    # unlock nor a profession rank. Never carry a level over an override edge.
    native = {i for i, item in spells.items()
              if any(s['kind'] in ('class', 'spec') for s in item['sources'])}
    levels = indexed(rows('SpellLevels'), 'SpellID')
    for i in native:
        r = levels.get(i)
        if not r:
            continue
        level = r['SpellLevel']
        base = any(s['kind'] == 'class' for s in spells[i]['sources'])
        # Low-level spec spells can inherit a starting or replaced ability's
        # requirement, which does not prove an independent unlock at that level.
        if (1 if base else 10) <= level <= 90 and r['BaseLevel'] in (0, level):
            facts[i]['learnLevel'] = level

    for r in rows('SpecializationSpells', True):
        i, old, spec = r['SpellID'], r['OverridesSpellID'], r['SpecID']
        if not old or i not in native or old not in spells or spec not in scope[old]:
            continue
        if any(s['kind'] == 'spec' and spec in s['specIds'] for s in spells[i]['sources']):
            facts[i].setdefault('replaces', []).append({'spec': spec, 'id': old})

    # The rank is explicit in the localized client subtitle. Do not infer rank 1
    # or a missing rank 2, and do not use TraitNodeEntry.MaxRanks for this.
    for r in rows('Spell', True):
        i = r['ID']
        rank = re.fullmatch(r'等级 (\d+)', r['NameSubtext_lang'])
        if i in native and rank:
            facts[i]['skillRank'] = int(rank[1])

    # Reviewed 71586 pairs only. Several same-name records have a different
    # class or identical ranks; keep ambiguous entries unpaired. Target can
    # itself be a talent and then has no automatic learning level.
    rank_base = {
        159456:783, 231811:20707, 261916:100784, 270100:5487, 315867:20271,
        315921:85673, 317907:76671, 318044:188196, 319158:34428, 319473:76803,
        320364:258920, 320377:258920, 320402:188499, 320639:212084, 320962:204021,
        321028:203720, 321299:203747, 322102:322101, 325095:322109, 325215:322109,
        325554:1233448, 327980:26573, 342348:35395, 342914:5782, 343238:339,
        343730:101546, 358934:353367, 1279401:197835, 326646:8921, 327977:20271
    }
    for i, base in rank_base.items():
        assert facts[i]['skillRank'] > 1 and not facts[base].get('skillRank')
        assert spells[i]['name'] == spells[base]['name'] and scope[i] & scope[base], (i, base)
        facts[i]['rankOf'] = base
    assert len(native) == 578 and sum('learnLevel' in f for f in facts.values()) == 481
    assert facts[109132]['learnLevel'] == 3 and facts[319158]['skillRank'] == 2
    assert facts[5308]['replaces'] == [{'spec': 72, 'id': 163201}]
    assert all('learnLevel' not in facts[i] for i in (774, 124146, 115173, 1272844, 316402))


learning_facts()
assert facts[163201]['cooldownRemovedBy'] == [
    {'id':316405, 'specs':[71]}, {'id':397708, 'specs':[73]}]
assert facts[397708]['learnLevel'] == 10 and 'learnLevel' not in facts[316405]
assert facts[163201]['cooldownMs'] == facts[5308]['cooldownMs'] == 6000
assert 'cooldownRemovedBy' not in facts[5308]
output = ROOT / 'metadata.json'
temp = output.with_suffix('.json.tmp')
temp.write_text(json.dumps(facts, ensure_ascii=False, separators=(',',':')), encoding='utf-8')
temp.replace(output)
print(len(facts), 'class spells', Counter(k for item in facts.values() for k in item))
