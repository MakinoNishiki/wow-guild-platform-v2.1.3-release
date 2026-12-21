"""Build reference candidates, never markup, for REQ-200 skill text.

Run in the private class exporter directory after export:
    python -X utf8 <repo>/scripts/terms/links.py
Use --catalog to verify the exact classes.json selected for distribution.
links.json maps source spell ID -> spec ID (0 = all applicable) -> label -> ID.
Only use a label when it still occurs in the rendered text. Prefer longer
labels, and for a merged paragraph require agreement of every listed spec.
"""
import argparse
import json
import re
from collections import Counter, defaultdict
from pathlib import Path


# Ambiguous school terms, states, pet families and verbs. A spellname token in
# the client may prove an exact identity even when the bare noun cannot.
AMBIGUOUS = set("""
攻击 冻结 敏锐 招架 格挡 传送 利刃 复制 传送门 强风 过载 坚韧 狡诈
烟雾 强效 双武器 幽灵狼 地狱火 爆发 沉默 眩晕 狂乱 粉碎 碎冰 病变 持续治疗 冰霜疫病
""".split())
# Never link a common verb merely because this spec has a spell by that name.
CONTEXT = {
    '致命一击': r'变成致命一击|[、和]致命一击|致命一击的伤害',
    '激活': r'清除腐蚀[、和]激活|施放激活|激活的冷却',
    '复生': r'(?<!恢)复生(?!命)',
    '毁灭': r'重殴或毁灭|施放毁灭|毁灭的伤害',
    '嘲讽': r'嘲讽的(?:剩余)?冷却|施放嘲讽',
    '燃烧': r'施放燃烧|燃烧(?:期间|和|或|、|将|激活|未激活|使|获得|现在|的冷却|效果|大幅)',
    '猛击': r'(?<!碎甲)猛击(?:造成|、|或|和|的伤害|的怒气|消耗|额外|可以|会)|施放猛击',
    '恐惧': r'恐惧术|恐惧的(?:冷却|施法)|施放恐惧',
    '灼烧': r'灼烧的伤害|下一个灼烧|施放灼烧',
    '旋风': r'旋风、|施放旋风|旋风的',
    '搜索': r'搜索和闷棍|施放搜索',
    '闪避': r'闪避(?:的|使|还会|时躲闪)|施放闪避',
    '黑暗': r'黑暗的(?:持续|冷却)|施放黑暗',
    '碎裂': r'碎裂的爆击',
    '重伤': r'(?<!造成)重伤(?!目标)',
    '扩散': r'凋零缠绕[、或和]扩散|扩散的伤害|施放扩散',
    '收割': r'收割(?:会|的|获得|收集|最多|升级|额外|对|和)|施放收割',
    '吞噬': r'吞噬(?:现在|会|和|的伤害|有几率|额外|造成)|施放吞噬',
    '腐化': r'腐化(?:的|使你|使枯萎|会)|施放腐化',
    '狂暴': r'狂暴(?:期间|的冷却|效果)|施放狂暴|获得狂暴',
    '升腾': r'升腾(?:会|的|效果|期间)|激活升腾|施放升腾',
}
CONTROL = re.compile(r'\$@(spellname|spelldesc|spellaura|spelltooltip)(\d+)')


def read(path):
    return json.loads(path.read_bytes())


def compile_links(root, catalog):
    db = read(catalog)
    proof = read(root / 'proof.json')
    raw = {r['id']: r['raw'] for r in proof['raw']}
    spells = {r['id']: r for r in db['spells']}
    if db['locale'] != 'zhCN' or raw.keys() != spells.keys() or len(spells) != len(db['spells']):
        raise ValueError('Unexpected locale or mismatched proof IDs')
    signatures = {r['name']: r['db2'] for r in proof['tables']}

    def table(name):
        data = read(root / db['version'] / ('zhCN-' + name + '.json'))
        if data['build'] != db['version'] or data['meta']['db2'] != signatures[name]:
            raise ValueError('Mismatched build or DB2 source for ' + name)
        return data['rows']

    # Class spells and their specialization replacements both have records.
    superseded = defaultdict(set)
    for row in table('SpecializationSpells'):
        superseded[row['SpecID'], row['SpellID']].add(row['OverridesSpellID'])
    for row in table('TraitDefinition'):
        if row['SpellID'] in spells and row['OverridesSpellID']:
            for src in spells[row['SpellID']]['sources']:
                for spec in src['specIds']:
                    superseded[spec, row['SpellID']].add(row['OverridesSpellID'])

    client_names = {r['ID']: r['Name_lang'] for r in table('SpellName')}
    tooltip = {r['ID']: r for r in table('Spell')}
    scopes = defaultdict(lambda: defaultdict(set))
    by_name = defaultdict(set)
    for key, entry in spells.items():
        by_name[entry['name']].add(key)
        for source in entry['sources']:
            for spec in source['specIds']:
                scopes[key][spec].add(source.get('heroId', 0))
    # Match before restricting candidates to a spec. A longer foreign spell
    # must not expose a spurious short suffix in this spec's dictionary.
    names = sorted(by_name, key=lambda n: (-len(n), n))
    pattern = re.compile('|'.join(re.escape(name) for name in names if len(name) >= 2))
    counts = Counter()
    missing = Counter()
    result = {}

    def resolve(source, spec, label, explicit):
        origin = scopes[source][spec]
        candidates = set()
        for target in by_name[label]:
            # Passive ranks may be named after the action they modify. Only
            # point from the rank to an actual action with matching English.
            if spells[source]['name'] == label and (
                    not spells[source]['passive'] or spells[target]['passive'] or
                    spells[source]['en'] != spells[target]['en']):
                continue
            group = scopes[target].get(spec)
            if group and (0 in origin or 0 in group or origin & group):
                candidates.add(target)
        if not candidates:
            return None
        if len(by_name[label]) > 1:
            counts['same_name_considered'] += 1
        named = by_name[label] & explicit
        if named:
            if len(named) == 1 and named <= candidates:
                counts['client_spellname'] += 1
                return next(iter(named))
            return None
        if len(candidates) == 1:
            return next(iter(candidates))
        replaced = set().union(*(superseded[spec, target] for target in candidates))
        if replaced & candidates:
            counts['override'] += 1
            candidates -= replaced
        # Passive tooltip rows often describe ranks of the button of the
        # same name. Only link when there is a single castable ability.
        active = {k for k in candidates if not spells[k]['passive']}
        if active and active != candidates:
            counts['active_variant'] += 1
            candidates = active
        if len(candidates) == 1:
            return next(iter(candidates))
        missing[label] += 1
        return None

    for key, entry in sorted(spells.items()):
        explicit = set()
        external = set()

        def expand(text, seen):
            def replace(match):
                what, ident = match[1], int(match[2])
                # Explicit off-catalogue effects may share the name of a
                # different passive (e.g. 55095 and 195621). Never substitute.
                if ident not in spells:
                    external.add(client_names.get(ident))
                if what == 'spellname':
                    if ident in spells:
                        explicit.add(ident)
                        return spells[ident]['name']
                    return ' '
                if ident in seen or len(seen) > 5:
                    return ' '
                field = 'AuraDescription_lang' if what == 'spellaura' else 'Description_lang'
                return expand(tooltip.get(ident, {}).get(field, ''), seen | {ident})
            return CONTROL.sub(replace, text)

        # Include reviewed wording as well as the client text. Exclude the
        # specialization titles used by the existing compact summary.
        summary = re.sub(r'(?:^| )[\u4e00-\u9fff、]+ · ', ' ', entry['summary'])
        text = expand(raw[key], {key}) + '\n' + summary
        found = {m[0] for m in pattern.finditer(text)} - external
        grouped = defaultdict(dict)
        applicable = sorted(scopes[key])
        for label in sorted(found, key=lambda n: (-len(n), n)):
            if not by_name[label] & explicit:
                if label in AMBIGUOUS:
                    continue
                if label in CONTEXT and not re.search(CONTEXT[label], text):
                    continue
            resolved = {spec: resolve(key, spec, label, explicit) for spec in applicable}
            targets = set(resolved.values())
            if len(targets) == 1 and None not in targets:
                grouped[0][label] = next(iter(targets))
            else:
                for spec, target in resolved.items():
                    if target is not None:
                        grouped[spec][label] = target

        # Reject a small label if the text walker could also pick up an
        # unrelated occurrence of it in the same paragraph.
        for spec, links in grouped.items():
            for label in list(links):
                if label == '复生' and '恢复生' in text:
                    del links[label]
                elif label != entry['name'] and label in entry['name'] and entry['name'] in text:
                    del links[label]
        if any(grouped.values()):
            result[key] = {spec: links for spec, links in sorted(grouped.items()) if links}

    pairs = set()
    for key, grouped in result.items():
        for spec, links in grouped.items():
            for name, target in links.items():
                allowed = [spec] if spec else scopes[key].keys()
                if target == key or spells[target]['name'] != name or not all(
                        sid in scopes[key] and sid in scopes[target] for sid in allowed):
                    raise ValueError(f'Invalid scope {key}/{spec} -> {name} {target}')
                pairs.add((key, target))
    if db['version'] == '12.1.7.71586':
        assert result[386628][0]['剑刃风暴'] == 227847
        assert result[386628][71]['致死打击'] == 12294
        assert result[386628][72]['嗜血'] == 23881
        assert result[202163][0]['英勇飞跃'] == 6544
        assert result[115173][0]['滚地翻'] == 109132
        assert result[318044][0]['闪电箭'] == 188196
        assert set(result[315867]) == {65, 66, 70}
        assert result[315867][65]['审判'] == 275773
        assert result[315867][66]['审判'] == 275779
        assert result[315867][70]['审判'] == 20271
        assert not any('毁灭' in v or '猛击' in v for v in result[6544].values())
        assert not any('冰霜疫病' in v for v in result.get(49184, {}).values())
        assert not any('致命一击' in v for v in result.get(1293135, {}).values())
        assert not any('复生' in v for v in result.get(774, {}).values())
    print('sources', len(result), 'pairs', len(pairs),
          'classes', len({c['classId'] for k in result for c in spells[k]['sources']}),
          'specs', len({s for k in result for s in scopes[k]}),
          'same-name labels in catalog', sum(len(v) > 1 for v in by_name.values()))
    print('resolution per source/spec', dict(counts), 'unresolved', dict(missing))
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path.cwd())
    parser.add_argument('--catalog', type=Path)
    args = parser.parse_args()
    root = args.root.resolve()
    output = root / 'mechanics' / 'links.json'
    links = compile_links(root, args.catalog or root / 'classes.json')
    output.parent.mkdir(exist_ok=True)
    tmp = output.with_suffix('.tmp')
    tmp.write_text(json.dumps(links, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    tmp.replace(output)
