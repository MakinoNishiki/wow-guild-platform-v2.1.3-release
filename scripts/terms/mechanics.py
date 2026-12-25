"""Build local, version-pinned spell mechanics. No network, character or expression evaluation."""
import ast
import hashlib
import json
import math
import mmap
import re
import sys
from collections import defaultdict, Counter
from pathlib import Path
from calculation import Calculation


BASE = Path(sys.argv[1])
DIR = BASE / 'mechanics'
CAT = (BASE / 'classes.json').read_bytes()
catalog = json.loads(CAT)
version = catalog['version']
assert version == '12.1.7.71586'
spells = {r['id']: r for r in catalog['spells']}
raw = {r['id']: r['raw'] for r in json.loads((BASE/'proof.json').read_bytes())['raw']}
assert spells.keys() == raw.keys()


def save(file, body):
    tmp = file.with_suffix('.json.tmp')
    tmp.write_text(json.dumps(body, ensure_ascii=False, separators=(',', ':'), allow_nan=False), 'utf8')
    tmp.replace(file)


def table(name, index=False):
    file = (DIR if index else BASE)/version/('zhCN-'+name+'.json')
    t = json.loads(file.read_bytes())
    assert t['build'] == version
    return t['rows']


def lookup(name, index=False):
    return {r['ID']:r for r in table(name, index)}


def subset(name, needed):
    # These two numeric tables can be >400 MB. Map their flat rows, materialising
    # only the spells referenced by the catalogue or its nested tooltips.
    with (DIR/version/('zhCN-'+name+'.json')).open('rb') as file, mmap.mmap(file.fileno(),0,access=mmap.ACCESS_READ) as buf:
        at = buf.find(b'"rows":[')
        assert at > 0 and json.loads(buf[:at-1]+b'}')['build'] == version
        start = at+8
        while start < len(buf)-2:
            end = buf.find(b'}',start)+1
            assert end > start
            hit = re.search(rb'"SpellID":(\d+)',buf[start:end])
            if hit and int(hit[1]) in needed:
                row = json.loads(buf[start:end])
                if not row['DifficultyID']:
                    yield row
            start = end+1


descriptions = lookup('Spell')
names = {r['ID']:r['Name_lang'] for r in table('SpellName')}
specs = lookup('ChrSpecialization')
mastery = {m for r in specs.values() for m in r['MasterySpellID'] if m}
auras = defaultdict(set)
for row in table('SpecializationSpells'):
    auras[row['SpecID']].add(row['SpellID'])
needed = set(raw)
variables = lookup('SpellDescriptionVariables',True)
vmap = {r['SpellID']:r['SpellDescriptionVariablesID'] for r in table('SpellXDescriptionVariables',True)}
pending = list(raw.values()) + [variables[v]['Variables'] for k,v in vmap.items() if k in needed and v in variables]
for depth in range(7):
    more = {int(k) for text in pending for k in re.findall(r'\$(?:@spell\w*?|[as])?(\d+)',text)}-needed
    needed.update(more)
    pending = [row['Description_lang']+row['AuraDescription_lang'] for k in more if (row:=descriptions.get(k))]
radii = lookup('SpellRadius',True)
durations = lookup('SpellDuration',True)
cache = DIR/'mechanism-slice.json'
stamp = [hashlib.sha256(CAT).hexdigest(),len(needed)]+[(DIR/version/('zhCN-'+s+'.json')).stat().st_mtime_ns for s in ('SpellMisc','SpellEffect')]
pool = json.loads(cache.read_bytes()) if cache.exists() else {}
if pool.get('stamp') != stamp or '--refresh' in sys.argv:
    pool = dict(stamp=stamp, misc=list(subset('SpellMisc',needed)), fx=list(subset('SpellEffect',needed)))
    save(cache,pool)
fx = {(e['SpellID'],e['EffectIndex']+1):e for e in pool['fx']}
misc = {e['SpellID']:e for e in pool['misc']}
mastery.update(k for k,v in misc.items() if v['Attributes'][8] & (1 << 29))
assert fx[385391,1]['EffectBasePointsF']==-20 and fx[386628,1]['EffectBasePointsF']==2

def optional(name, field):
    if not (DIR/version/('zhCN-'+name+'.json')).exists():
        return {}
    return {e[field]:e for e in table(name,True) if not e.get('DifficultyID')}


aura = optional('SpellAuraOptions','SpellID')
targets = optional('SpellTargetRestrictions','SpellID')
ranges = optional('SpellRange','ID')



def n(value):
    return ('%.2f' % round(value,2)).rstrip('0').rstrip('.')


def duration(k):
    item = durations[misc[k]['DurationIndex']]
    if k==1079 and item['Duration']==item['DurationPerResource']==4000 and item['MaxDuration']==24000:
        # Only used inside the 1–5 combo-point rows, scaled by (CP+1)/6.
        return item['MaxDuration']/1000
    if item.get('DurationPerLevel') or item.get('DurationPerResource') or item['Duration'] <= 0:
        raise ValueError()
    return item['Duration']/1000


# unit + scalar. Multiplying two stat-dependent quantities is intentionally
# unsupported, as are procs that would need a character or a target.
def field(k,code,i):
    if code == 'd':
        return '',duration(k)
    if code.lower() in ('u','h','proccooldown'):
        field_name = {'u':'CumulativeAura','h':'ProcChance','proccooldown':'ProcCategoryRecovery'}[code.lower()]
        value = aura[k][field_name]
        if value <= 0 or (code=='h' and (value>100 or aura[k].get('SpellProcsPerMinuteID'))):
            raise ValueError()
        return '',value/(1000 if code=='proccooldown' else 1)
    if code=='i' and targets.get(k,{}).get('MaxTargets'):
        return '',targets[k]['MaxTargets']
    if code=='r':
        r=ranges[misc[k]['RangeIndex']]['RangeMax']
        if r[0] and (not r[1] or r[1]==r[0]):
            return '',r[0]
        raise ValueError()
    e = fx[k,i]
    if code in ('a','A'):
        a,b=e['EffectRadiusIndex']
        r = radii[(a or b) if code=='a' else (b or a)]
        if r['RadiusPerLevel'] or not r['Radius']:
            raise ValueError()
        return '',r['Radius']
    if code in ('t','T') and e['EffectAuraPeriod']:
        return '',e['EffectAuraPeriod']/1000
    if code=='x' and e['EffectChainTargets']:
        return '',e['EffectChainTargets']
    if code=='e' and e['EffectAmplitude']:
        return '',e['EffectAmplitude']
    if code not in ('s','S','m','M','o','sw'):
        raise ValueError()
    # These trigger spells carry a 0.001 placeholder. Their effective bonus
    # depends on separate spell-family mastery modifiers, not the tooltip base.
    if (k,i) in ((86392,1),(191894,1),(343819,1)):
        raise ValueError()
    sp,ap,amount=e['EffectBonusCoefficient'],e['BonusCoefficientFromAP'],e['EffectBasePointsF']
    if (sp and ap) or e['Coefficient'] or e['EffectRealPointsPerLevel'] or e['EffectPointsPerResource'] or e['ResourceCoefficient']:
        raise ValueError()
    if k in mastery and not amount and sp and not ap and code in ('s','m','S'):
        return '精通点数',sp
    if amount and e['Effect']==6 and (e['EffectAura'] in (4,31,33,35,42,107,108,110,129,137,172,193,305,344) or (
            (k,i) in ((118038,2),(186265,4)) and e['EffectAura']==87 and e['EffectMiscValue'][0]==127)):
        # Fixed stat and speed auras can retain a legacy bonus coefficient.
        sp=ap=0
    if amount and e['Effect']==30 and e['EffectMiscValue'][0]==4:
        sp=ap=0  # explicit combo point grants
    if sp or ap:
        if amount or (code in ('m','M') and e['Variance']):
            raise ValueError()
        unit,amount = ('法术强度',sp) if sp else ('攻击强度',ap)
    elif not amount or e['Variance'] or code=='sw':
        raise ValueError()
    else:
        unit=''
    if code=='o':
        ticks = duration(k)*1000/e['EffectAuraPeriod']
        if not ticks.is_integer() or ticks>1000:
            raise ValueError()
        amount*=ticks
    return unit,amount


token = re.compile(r'\$(?:([*/])(\d+);)?(\d*)([a-zA-Z]+)(\d*)')
def lookup_token(m,k,proof,key='single'):
    op,factor,other,code,i=m.groups()
    unit,val=field(int(other or k),code,int(i or 1))
    proof.record(key,m,unit,val)
    if op:
        val=val*int(factor) if op=='*' else val/int(factor)
    return unit,val


def formula(text,k,proof):
    values={'AP':('攻击强度',1),'SP':('法术强度',1),'MHP':('最大生命值',1),
            'AGI':('敏捷',1),'STR':('力量',1),'INT':('智力',1),'CAP':('折算攻击强度',1)}
    def arg(m):
        code=m[4]
        if code in ('min','max','abs','floor','ceil'):
            return code
        if code.upper() in values and not m[3] and not m[5]:
            return code.upper()
        key='v'+str(len(values))
        values[key]=lookup_token(m,k,proof,key)
        return key
    def walk(node):
        if isinstance(node,ast.Constant) and type(node.value) in (float,int):
            return '',node.value
        if isinstance(node,ast.Name):
            return values[node.id]
        if isinstance(node,ast.UnaryOp) and isinstance(node.op,ast.USub):
            u,a=walk(node.operand)
            return u,-a
        if isinstance(node,ast.BinOp):
            u,a=walk(node.left)
            v,b=walk(node.right)
            if isinstance(node.op,ast.Mult) and u=='攻击强度' and v=='折算攻击强度':
                return '攻击强度×折算攻击强度',a*b
            if isinstance(node.op,ast.Div) and u=='攻击强度×折算攻击强度' and v=='攻击强度':
                return '折算攻击强度',a/b
            if isinstance(node.op,ast.Mult) and not (u and v):
                return u or v,a*b
            if isinstance(node.op,ast.Div) and (not v or u==v):
                return ('' if u==v else u),a/b
            if u==v and isinstance(node.op,(ast.Add,ast.Sub)):
                return u,a+b if isinstance(node.op,ast.Add) else a-b
        if isinstance(node,ast.Call) and isinstance(node.func,ast.Name) and not node.keywords and node.args:
            pairs=[walk(x) for x in node.args]
            if all(not u for u,v in pairs):
                fn={'max':max,'min':min,'abs':abs,'floor':math.floor,'ceil':math.ceil}[node.func.id]
                return '',fn(*(v for u,v in pairs))
        raise ValueError()
    if len(text)>380 or not re.fullmatch(r'[\w\s.$(),+*/;-]+',text):
        raise ValueError()
    tree=ast.parse(token.sub(arg,text).strip(),mode='eval')
    proof.tree=tree
    return walk(tree.body)


def pick(text,sid,known):
    def test(cond):
        cond=cond.strip('() ?').replace('&?','&').replace('|?','|')
        if not re.fullmatch(r'!?[acsACS]\d+(?:[|&]!?[acsACS]\d+)*',cond):
            return False
        def token_ok(t):
            word=t.lstrip('!')
            value=int(word[1:])
            ok=value==specs[sid]['OrderIndex']+1 if word[0].lower()=='c' else value in known
            return not ok if t.startswith('!') else ok
        return any(all(map(token_ok,g.split('&'))) for g in cond.split('|'))
    def choose(m):
        for c,body in re.findall(r'\?([^\[\]]{1,180})\[([^\[\]]*)\]',m[0]):
            if test(c):
                return body
        return m[1] or ''
    for _ in range(12):
        t=re.sub(r'\$(?:\?[^\[\]]{1,180}\[[^\[\]]*\])+(?:\[([^\[\]]*)\])?',choose,text)
        if t==text:
            break
        text=t
    return text


def render(k,text,sid,missing,proofs,seen=()):
    if k in seen or len(seen)>5:
        raise ValueError()
    text=pick(re.sub(r'\]\s+\[','][',text.replace('\ufeff','')),sid,auras[sid])
    text=text.replace('$L层','层')
    text=re.sub(r'\|[Cc][a-fA-F0-9]{8}|\|[rR]|\|T.*?\|t|\|A.*?\|a|\$@spellicon\d+','',text)
    text=text.replace('|n','\n').replace('$z','你的家')
    text=re.sub(r'\$@spellname(\d+)',lambda m:names[int(m[1])],text)
    def nested(m):
        key=int(m[2])
        label='AuraDescription_lang' if m[1]=='spellaura' else 'Description_lang'
        return render(key,descriptions[key][label],sid,missing,proofs,seen+(k,))
    text=re.sub(r'\$@(spelldesc|spellaura|spelltooltip)(\d+)',nested,text)
    text=re.sub(r'\$[lL][^:;\n]*:[^;\n]*;','',text)
    def emit(m):
        proof=Calculation(k,fx,duration)
        try:
            if m[0].startswith('$'+'{'):
                unit,v=formula(m[0][2:m[0].rindex('}')],k,proof)
                suffix=''
            else:
                unit,v=lookup_token(m,k,proof)
                suffix='秒' if m[4]=='d' else ''
            if not math.isfinite(v) or abs(v)>100000 or (unit and abs(v)>200) or (not v and unit):
                raise ValueError()
            if unit=='攻击强度×折算攻击强度':
                raise ValueError()
            if unit:
                amount=('%.4f' % abs(v)).rstrip('0').rstrip('.') if unit=='精通点数' else n(abs(v)*100)
                result='〔'+unit+' × '+amount+'%〕'
                proofs.append(proof.finish(result,unit,v))
                return '\ue000'+str(len(proofs)-1)+'\ue001'+result
            if suffix=='秒' and v>=60 and v%60==0:
                return n(v/3600)+'小时' if v%3600==0 else n(v/60)+'分钟'
            return n(abs(v))+suffix
        except (KeyError,ValueError,ZeroDivisionError,TypeError,SyntaxError,OverflowError,IndexError):
            missing.add((k,m[0]))
            return '¤'
    if '$<' in text:
        def var(m):
            info=variables.get(vmap.get(k)) or {}
            expr=info.get('Variables','')
            val=re.search(r'(?im)^\$'+re.escape(m[1])+r'\s*=\s*(.*)',expr)
            if val:
                rhs=val[1].split('--')[0].strip()
                if m[1]=='CAP' and rhs=='$?$OWB==0[${$AP*0.98}][${($AP+$OAP)*2/3}]':
                    return '$CAP'
                if re.search(r'\?[^cas!ACS(]',rhs):
                    missing.add((k,m[0]))
                    return '¤'
                if rhs.startswith('{?') and rhs.endswith(']'):
                    rhs='$'+rhs[1:]
                value=pick(rhs,sid,auras[sid])
                return re.sub(r'^\{(\$\{[^{}]+\})\}$',r'\1',value)
            missing.add((k,m[0]))
            return '¤'
        for _ in range(4):
            text=re.sub(r'\$<(\w+)>',var,text)
            if '$<' not in text or len(text)>6000:break
    for _ in range(5):
        if not re.search(r'\$\{[^{}]*\$\{',text):break
        text=re.sub(r'(\$\{[^{}]*)\$\{([^{}]*)\}',r'\1(\2)',text)
    text=re.sub(r'\$\{[^{}]*\}(?:\.\d+)?',emit,text)
    text=token.sub(emit,text)
    text=re.sub(r'\$@switch<(1|2)>\[([^\[\]]*)\]\[([^\[\]]*)\]',lambda m:m[int(m[1])+1],text)
    text=re.sub(r'(〔精通点数 × [0-9.]+%〕)%',r'\1',text)
    text=re.sub(r'〕点','〕',text)
    text=re.sub(r'〕(?=(?:[\u4e00-\u9fa5]{0,4}伤害|生命值|治疗量))',lambda m:'〕' if text[m.end():].startswith('的') else '〕的',text)
    text=re.sub(r'(?<=\d)秒秒','秒',text)
    text=re.sub(r'\s+',' ',text).strip()
    return text


def normalize(text):
    # Only amounts adjacent to an explicit quantity noun can safely be
    # omitted without changing the meaning of the other clauses.
    text=text.replace('直到防止¤点伤害','直到达到吸收上限')
    text=text.replace('下¤次','接下来若干次').replace('下¤个','接下来若干个')
    text=re.sub(r'¤点(?=(?:[\u4e00-\u9fa5]{0,6}(?:伤害|治疗|生命值|法力值)))','',text)
    text=text.replace('¤%的几率','一定几率').replace('¤%几率','一定几率')
    text=re.sub(r'¤点(?=星界能量|怒气|生命值|狂乱值|真气|符文能量|能量值|连击点数|怒火|恶魔之怒)','',text)
    text=re.sub(r'(提高|降低|增加|减少|缩短|加快|减慢|延长)¤%',r'\1一定比例',text)
    text=text.replace('¤%的最大生命值','一定比例的最大生命值')
    text=text.replace('¤层','若干层')
    text=text.replace('¤秒内','一段时间内').replace('持续¤秒','持续一段时间')
    text=text.replace('¤码范围内','附近').replace('¤码内','附近')
    text=re.sub(r'(?<=[%秒])持续(?=[0-9])','，持续',text)
    text=text.replace('。。','。').replace('，，','，').strip()
    if re.search(r'\d若干|〔(?:攻击强度|法术强度) × 0%〕',text):
        raise ValueError()
    if not text or len(text)>1300 or re.search(r'[\$|{}<>\[\]@\\¤?]|〕%|，。|，，|^\W*[,，。]',text):
        raise ValueError()
    return text

def fallback(row,sid):
    summary = row['summary']
    if ' · ' in summary:
        lines=re.split(r' (?=[^ ]+ · )',summary)
        for line in lines:
            label,sep,body=line.partition(' · ')
            if sep and specs[sid]['Name_lang'] in label.split('、'):
                return body
    return summary


def compile_spell(row):
    k=row['id']
    result={}
    misses=set()
    for sid in sorted({i for s in row['sources'] for i in s['specIds']}):
        ordered=[]
        try:
            # Nested tooltips, expressions and direct fields are substituted
            # in separate passes. Bind by surviving position, not by value.
            proofs=[]
            text=render(k,raw[k],sid,misses,proofs)
            def take(m):
                ordered.append(proofs[int(m[1])])
                return ''
            value=normalize(re.sub(r'\ue000(\d+)\ue001',take,text))
        except (KeyError,ValueError,IndexError):
            value=fallback(row,sid)
            ordered=[]
            misses.add((k,'fallback'))
        assert [p['result'] for p in ordered]==re.findall('〔[^〕]+〕',value),(k,sid)
        assert '\ue000' not in value and '\ue001' not in value
        group=result.setdefault(value,dict(text=value,specs=[]))
        group['specs'].append(sid)
        if ordered:
            paths=group.setdefault('calculations',[])
            # Same text and rounded result may have distinct effect IDs.
            for path in paths:
                if path['items']==ordered:
                    path['specs'].append(sid)
                    break
            else:
                paths.append(dict(specs=[sid],items=ordered))
    if misses:
        audit[k]=sorted(misses)
    return dict(parts=list(result.values()), partial=bool(misses))


# Protected phrases include verbs, names of other skills, and plain nouns.
# Store the relevant longer phrases so the renderer skips the same substrings.
protected={86949:('燃烧',),79096:('潜行者',),5211:('乌索克之魂',),
           453799:('精神鞭笞：狂',),453828:('精神鞭笞：狂',),453783:('精神鞭笞：狂',),
           453172:('暗影箭雨',),1256682:('逆转为',)}


def disambiguate(k,parts,groups):
    # The same text may refer to different spell IDs across specializations.
    result=[]
    for part in parts:
        text=part['text']
        variants={}
        for sid in part['specs']:
            links={**groups.get('0',{}),**groups.get(str(sid),{})}
            if k in (387046,454484) and sid==268:
                links['醉拳大师']=117906
            skipped=set(protected.get(k,()))
            picked={word:i for word,i in links.items() if word in text and i in spells and i!=k and word not in skipped}
            words=sorted(skipped.union(picked),key=lambda x:(-len(x),x))
            seen={m[0] for m in re.finditer('|'.join(map(re.escape,words)),text)} if words else set()
            hits={w:picked[w] for w in sorted(seen) if w in picked}
            key=tuple(hits.items())
            if key not in variants:
                info=variants[key]=dict(text=text,specs=[])
                if hits:
                    info['links']=hits
                    if seen & skipped:
                        info['skip']=sorted(seen & skipped)
            variants[key]['specs'].append(sid)
        if 'calculations' in part:
            for info in variants.values():
                info['calculations']=[dict(specs=used,items=p['items']) for p in part['calculations']
                                      if (used:=[sid for sid in p['specs'] if sid in info['specs']])]
        result.extend(variants.values())
    return result


audit={}
rows={k:compile_spell(row) for k,row in spells.items()}
save(DIR/'resolved.json',rows)
save(DIR/'unresolved.json',audit)
print(len(rows),'unresolved',len(audit),'including fallback',sum(any(e=='fallback' for i,e in v) for v in audit.values()))
print('Most frequent',Counter(re.sub(r'\d+','n',e) for v in audit.values() for i,e in v).most_common(12))

meta=json.loads((DIR/'metadata.json').read_bytes())
mapping=json.loads((DIR/'links.json').read_bytes())
assert len(meta)==len(spells)
mentions=defaultdict(set)
report=defaultdict(Counter)
for k,row in rows.items():
    groups=mapping.get(str(k),{})
    source=spells[k]
    allids={sid for s in source['sources'] for sid in s['specIds']}
    stats=report[source['sources'][0]['classId']]
    stats['entries']+=1
    stats['variants']+=int(len(row['parts'])>1)
    stats['partial']+=int(row['partial'])
    if k in (76806,117907,446260,325197):
        row['masteryScaling']=True
    facts=meta[str(k)].copy()
    stats['withRange']+=int(bool(facts.get('range')))
    if any(n in facts for n in ('durationMs','cooldownMs','charges')):
        stats['withTiming']+=1
    row['parts']=disambiguate(k,row['parts'],groups)
    stats['withSpecGroups']+=int(len(row['parts'])>1)
    for part in row['parts']:
        for target in part.get('links',{}).values():
            mentions[target].add(k)
    # A tooltip condition is not necessarily a selectable talent. Only include
    # active-tree entries with shared specializations and an explicit condition.
    conditions=[]
    for cond in re.findall(r'\?([^\[\]]{1,120})\[',raw[k]):
        for tid in map(int,re.findall(r'(?<!!)[sSaA](\d+)',cond)):
            if tid==k or tid not in spells or tid in conditions:
                continue
            if any(src['kind'] in ('trait','hero') and allids.intersection(src['specIds']) for src in spells[tid]['sources']):
                conditions.append(tid)
    if conditions:
        row['conditions']=conditions
    if facts:
        row['facts']=facts
    if any(p.get('links') for p in row['parts']):
        stats['linked']+=1
    # Show tick values separately only when the client tooltip refers to a
    # periodic total and the interval is fixed and divides the full duration.
    periodic=[]
    for target,idx in re.findall(r'\$(\d*)o(\d+)(?=点)',raw[k]):
        if target and int(target)!=k:
            continue
        e=fx.get((k,int(idx)))
        if not e or e['EffectAura'] not in (3,8) or not e['EffectAuraPeriod']:
            continue
        try:
            unit,base=field(k,'s',int(idx))
            seconds=e['EffectAuraPeriod']/1000
            count=duration(k)/seconds
            total=n(abs(base)*count*100)
            if unit and count.is_integer() and all(unit+' × '+total+'%' in p['text'] for p in row['parts']):
                periodic.append(dict(interval=seconds,count=int(count),coefficient=n(abs(base)*100),stat=unit))
        except (KeyError,ValueError,ZeroDivisionError):
            continue
    if len(periodic)==1:
        row['periodic']=periodic[0]
    if any('折算攻击强度' in p['text'] for p in row['parts']):
        row['weaponPower']=True
    if any(u in facts for u in ('durationMs','cooldownMs','charges','range')) or periodic or any(re.search(r'\d',p['text']) for p in row['parts']):
        stats['numeric']+=1

for k,ids in mentions.items():
    rows[k]['mentions']=sorted(ids)
assert rows[774]['periodic']['count']==4
assert rows[386628]['parts'][0]['links']['致死打击']==12294
assert rows[386628]['parts'][1]['links']['嗜血']==23881
assert rows[6544]['facts']['cooldownMs']==45000
assert 202163 in rows[6544]['mentions']
save(DIR/'report.json',report)

# Private audit. Keep raw condition strings, build artifacts and the review
# list outside the web root and the repository.
def describe_gap(k):
    if not raw[k]:
        return '客户端未提供独立说明'
    if rows[k].get('masteryScaling'):
        return '精通效果需合并额外修正，已屏蔽占位系数'
    tags=set()
    for base,expr in audit[k]:
        if expr=='fallback':
            continue
        if any(x in expr for x in ('$@versa','$MHP','$PL','$pl')):
            tags.add('受角色属性或等级影响')
        for other,code,idx in re.findall(r'\$(\d*)([A-Za-z]+)(\d*)',expr):
            target=int(other or base)
            if code.lower() in ('d','t'):
                tags.add('持续或间隔时间需复核')
            elif code in ('A','a','r'):
                tags.add('距离或范围待核实')
            elif code in ('u','n','i','I','h'):
                tags.add('次数、上限或触发条件待核实')
            elif code in ('s','m','M','S','o','sw'):
                effect=fx.get((target,int(idx or 1)),{})
                if not effect:
                    tags.add('引用的效果行缺失')
                elif effect['Effect']==30:
                    tags.add('资源获取量需核实')
                elif effect['EffectRealPointsPerLevel'] or effect['EffectPointsPerResource'] or effect['ResourceCoefficient']:
                    tags.add('受等级或消耗资源影响')
                elif effect['Variance']:
                    tags.add('数值区间或浮动系数需核实')
                elif not any(effect[x] for x in ['EffectBasePointsF','EffectBonusCoefficient','BonusCoefficientFromAP']):
                    tags.add('未找到有效基础值')
                else:
                    tags.add('多项系数或计算方式待核实')
    return '、'.join(sorted(tags)) if tags else '客户端条件分支或公式无法安全展开'


lines=['# 技能数值待核实清单','',version+' · '+str(len(audit))+' 条，按职业和法术编号排列。可在资料库按编号查询。','',
       '「摘要」表示至少一个专精使用原机制摘要，其他专精仍保留能确认的内容。「部分」表示剔除了未确认的值。']
for c in catalog['classes']:
    group=sorted(k for k in audit if spells[k]['sources'][0]['classId']==c['id'])
    lines.extend(['','## '+c['name']+' · '+str(len(group))+' 条','','|法术 ID|词条|正文|待核实项|','|---|---|---|---|'])
    for k in group:
        state='摘要' if any(expr=='fallback' for _,expr in audit[k]) else '部分'
        lines.append(f"|{k}|{spells[k]['name']}|{state}|{describe_gap(k)}|")
(DIR/'待核实词条.md').write_text('\n'.join(lines)+'\n',encoding='utf8')
print('metrics',sum(report.values(),Counter()),'reverse',len(mentions))
save(DIR/'mechanics.json',dict(schema=1,calculations=1,version=version,catalog=hashlib.sha256(CAT).hexdigest(),rows=rows))
