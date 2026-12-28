"""Build local, version-pinned spell mechanics. No network, character or expression evaluation."""
import argparse
import ast
import hashlib
import json
import math
import mmap
import re
from collections import defaultdict, Counter
from pathlib import Path
from calculation import Calculation
from spell_review import SpellReview


parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('source',type=Path)
parser.add_argument('--output',type=Path)
parser.add_argument('--baseline',type=Path,help='Enable the 118-entry review against the original mechanisms package')
parser.add_argument('--power',type=Path,help='Previously audited cost-study root')
parser.add_argument('--refresh',action='store_true')
args=parser.parse_args()
BASE = args.source
DIR = BASE / 'mechanics'
OUT = args.output or DIR
if args.baseline or args.power:
    if not (args.baseline and args.output and args.power):
        parser.error('review requires --baseline, --output and --power')
    if any(OUT.resolve().is_relative_to(p.resolve()) for p in (BASE,args.baseline,args.power,Path(__file__).parents[2])):
        parser.error('use an independent private output directory')
OUT.mkdir(parents=True,exist_ok=True)
CAT = (BASE / 'classes.json').read_bytes()
catalog = json.loads(CAT)
version = catalog['version']
assert version == '12.1.7.71586' and catalog['locale']=='zhCN'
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
# The zhCN tooltip still points at 383116, while 391271's proc is 1271964.
# Keep the latter in the slice for the explicit trigger check below.
needed.add(1271964)
review=SpellReview(args.baseline,args.power,version,CAT) if args.baseline else None
if review:
    needed.update(review.additional)
variables = lookup('SpellDescriptionVariables',True)
vmap = {r['SpellID']:r['SpellDescriptionVariablesID'] for r in table('SpellXDescriptionVariables',True)}
pending = list(raw.values()) + [variables[v]['Variables'] for k,v in vmap.items() if k in needed and v in variables]
for depth in range(7):
    more = {int(k) for text in pending for k in re.findall(r'\$(?:@spell\w*?|[as])?(\d+)',text)}-needed
    needed.update(more)
    pending = [row['Description_lang']+row['AuraDescription_lang'] for k in more if (row:=descriptions.get(k))]
    # Nested descriptions have their own variable tables, e.g.
    # 1271788 -> 1292321 -> damage variable -> effect of 1292322.
    pending.extend(variables[vmap[k]]['Variables'] for k in more if vmap.get(k) in variables)
radii = lookup('SpellRadius',True)
durations = lookup('SpellDuration',True)
cache = OUT/'mechanism-slice.json'
stamp = [hashlib.sha256(CAT).hexdigest(),hashlib.sha256(json.dumps(sorted(needed)).encode()).hexdigest()]+[(DIR/version/('zhCN-'+s+'.json')).stat().st_mtime_ns for s in ('SpellMisc','SpellEffect')]
pool = json.loads(cache.read_bytes()) if cache.exists() else {}
if pool.get('stamp') != stamp or args.refresh:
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
families = optional('SpellClassOptions','SpellID')
categories = optional('SpellCategories','SpellID')



def n(value):
    return ('%.2f' % round(value,2)).rstrip('0').rstrip('.')


def duration(k):
    item = durations[misc[k]['DurationIndex']]
    if k in (1079,1943) and item['Duration']==item['DurationPerResource']==4000 and item['MaxDuration']==24000:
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
    if code == 'n' and aura.get(k,{}).get('ProcCharges',0)>0:
        return '',aura[k]['ProcCharges']
    if code.lower() in ('u','h','proccooldown'):
        field_name = {'u':'CumulativeAura','h':'ProcChance','proccooldown':'ProcCategoryRecovery'}[code.lower()]
        value = aura[k][field_name]
        if value <= 0 or (code=='h' and (value>100 or aura[k].get('SpellProcsPerMinuteID'))):
            raise ValueError()
        return '',value/(1000 if code=='proccooldown' else 1)
    if code in ('i','I') and targets.get(k,{}).get('MaxTargets',0)>0:
        return '',targets[k]['MaxTargets']
    if code=='r':
        r=ranges[misc[k]['RangeIndex']]['RangeMax']
        if r[0] and (not r[1] or r[1]==r[0]):
            return '',r[0]
        raise ValueError()
    e = fx[k,i]
    if code=='b' and (k,i)==(14161,1) and 0<e['EffectPointsPerResource']<=100:
        return '',e['EffectPointsPerResource']
    if code=='f' and e['EffectChainTargets']>0 and 0<e['EffectChainAmplitude']<=1:
        return '',e['EffectChainAmplitude']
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
# A lowercase m in an arithmetic expression with nonzero variance is not
# an exact hit. Only expose the unmodified AP/SP coefficient for these
# reviewed effects. Keep their original range unresolved in the audit.
BASE_ONLY_SOURCE='仅推导基础系数，未计随机浮动，不代表伤害或治疗量的上下限'
base_effects={
    2098:622,22568:12790,32645:22420,43265:44653,
    190356:278848,194153:284976,196819:288959,197628:290380,
    280719:738432,319175:805458,441591:1136153,
    1226140:1097196,1248829:278848,
}
def lookup_token(m,k,proof,key='single'):
    op,factor,other,code,i=m.groups()
    source,slot=int(other or k),int(i or 1)
    e=fx.get((source,slot))
    if (key!='single' and code=='m' and e and e['ID']==base_effects.get(k)
            and e['Effect'] in (2,10) and abs(e['Variance']-.05)<1e-7):
        unit,val=field(source,'s',slot)
        if unit not in ('攻击强度','法术强度'):
            raise ValueError()
        proof.base_only=True
        proof.sources.append(BASE_ONLY_SOURCE)
    else:
        unit,val=field(source,code,slot)
    proof.record(key,m,unit,val)
    if op:
        val=val*int(factor) if op=='*' else val/int(factor)
    return unit,val


def formula(text,k,proof):
    values={'AP':('攻击强度',1),'SP':('法术强度',1),'MHP':('最大生命值',1),
            'AGI':('敏捷',1),'STR':('力量',1),'INT':('智力',1),'CAP':('折算攻击强度',1)}
    # Show unmodified coefficients, never infer a character's versatility.
    # Only factor out this exact multiplier. Other dynamic inputs still fail.
    if '*(1+$@versadmg)' in text:
        text=text.replace('*(1+$@versadmg)','*1')
        proof.without_versatility=True
    # These three level curves are constant from level 20 onward.
    if ((k in (53,193315) and '$max(0,$min($pl-10,10))' in text) or
            (k==193455 and '$min($pl-1,19)' in text)) and text.count('$pl')==1:
        text=text.replace('$pl','20')
        proof.sources.append('仅适用于角色 20 级及以上，等级倍率在 20 级达到上限')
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


# Stale slot references with independent evidence. Only substitute when the
# expected effect ID still modifies the named spell via the same family mask.
# owner -> (old token, effect ID, linked spell, aura, modifier operation)
family_corrections={
    320402:('$s0',807448,188499,107,11),       # 刃舞
    344359:('$s0',868594,115078,107,11),       # 分筋错骨, not 扫堂腿 (slot 2)
    322102:('$s2',810239,322101,107,11),       # 移花接木
    388039:('$s2',1023497,264735,107,1),       # 优胜劣汰
    459507:('$s2',1166370,19577,107,11),       # 胁迫
    469325:('$s2',1183618,115750,107,11),      # 盲目之光
    1258404:('$s2',1267050,186257,107,1),      # 猎豹守护
    109215:('$s2',120617,118922,107,3),        # 迅疾如风 -> 移动速度
    1261562:('$s2',1271379,498,107,3),         # 圣佑术
    403664:('$s2',1050748,35395,108,0),        # 十字军打击
}

# In these cases the referenced aura itself explicitly names its first
# effect in the matching description and links back to the referring spell.
# owner -> (aura spell, effect ID, aura description token, type)
aura_corrections={
    1239356:(1239385,1237115,'$w1',219),
    390786:(390787,1027856,'$w1',108),
    432181:(432180,1120518,'$w1',87),
    467778:(468226,1181751,'$w1',129),
    1244941:(1244947,1245769,'$s1',108),
}

# Same-name child spells that explicitly point back to the parent tooltip.
# Pin the single effect and school used by that wording, including resource
# type for grants. Never substitute a nearby spell or infer a missing row by
# name alone. (owner, child, row ID, effect, school, resource, old fields)
child_corrections=(
    (100,126664,160971,2,1,None,('s2',)),             # physical impact
    (51690,57841,51139,2,1,None,('s2',)),             # paired with 57842
    (51690,1235074,1229873,30,1,4,('m2',)),           # combo points
    (58423,98440,105435,30,1,3,('s2',)),              # energy
    (196277,196278,288084,2,36,None,('A3','s2')),     # shadowflame
    (199484,199486,293565,2,32,None,('A2',)),         # damage radius
    (426591,1309274,1338215,6,1,None,('s2',)),        # finisher damage share
    (443028,443038,1138663,2,8,None,('A2',)),         # nature damage radius
    (446260,446264,1143578,3,1,None,('A2',)),         # targeting radius only
    (450595,450596,1150601,6,9,None,('A2',)),         # slow radius
    (1215265,1215266,1198113,10,2,None,('A2',)),      # healing radius
    (1244878,1270083,1281956,65,2,None,('s4',)),      # health threshold
    (1267028,1277365,1289704,136,32,None,('s2',)),    # percent health
)
verified_children=defaultdict(dict)
effect_count=Counter(k for k,i in fx)
for parent,child,uid,kind,school,resource,fields in child_corrections:
    e=fx.get((child,1),{})
    if (e.get('ID')!=uid or effect_count[child]!=1 or e['Effect']!=kind or
            misc.get(child,{}).get('SchoolMask')!=school or
            (resource is not None and e['EffectMiscValue'][0]!=resource) or
            not names.get(child) or names[child]!=names.get(parent) or
            descriptions.get(child,{}).get('Description_lang')!=f'$@spelldesc{parent}'):
        continue
    if child==1309274 and not (
            fx.get((parent,3),{}).get('EffectTriggerSpell')==child and
            e['EffectAura']==4 and 0<e['EffectBasePointsF']<=100):
        continue
    if child==1270083 and not (
            fx.get((parent,4),{}).get('EffectTriggerSpell')==child and
            e['EffectAura']==468 and e['EffectMiscValue'][0]==1 and e['EffectTriggerSpell']==1270102 and
            descriptions.get(1270102,{}).get('Description_lang')==f'$@spelldesc{parent}'):
        continue
    for old in fields:
        if old[0]=='A' and not e['EffectRadiusIndex'][1]:
            continue
        verified_children[parent][f'${child}{old}']=f'${child}{old[0]}1'


def referenced_fields(k,text):
    for old,new in verified_children.get(k,{}).items():
        text=re.sub(re.escape(old)+r'(?!\d)',new,text)
    return text


def verified_slot(k,text):
    if k in family_corrections:
        token,uid,target,kind,op=family_corrections[k]
        source=fx.get((k,1),{})
        a,b=families.get(k,{}),families.get(target,{})
        if (source.get('ID')==uid and (k,int(token[-1])) not in fx and
                source['EffectAura']==kind and source['EffectMiscValue'][0]==op and
                a.get('SpellClassSet') and a['SpellClassSet']==b.get('SpellClassSet') and
                any(x & y for x,y in zip(source['EffectSpellClassMask'],b['SpellClassMask']))):
            return re.sub(re.escape(token)+r'(?!\d)','$s1',text)
    if k in aura_corrections:
        key,uid,slot,kind=aura_corrections[k]
        source=fx.get((key,1),{})
        desc=descriptions.get(key,{})
        if (source.get('ID')==uid and source['EffectAura']==kind and (key,2) not in fx and
                desc.get('Description_lang')==f'$@spelldesc{k}' and
                re.search(re.escape(slot)+r'(?!\d)',desc.get('AuraDescription_lang',''))):
            return re.sub(re.escape(f'${key}s2')+r'(?!\d)',f'${key}s1',text)
    if k==320378:
        e=fx.get((k,1),{})
        if (e.get('ID')==807417 and e['EffectAura']==453 and
                e['EffectMiscValue'][0]==categories.get(258920,{}).get('ChargeCategory')):
            return text.replace('$s0/1000','$s1/1000')
    if k==474456 and '$@spellname264662' in text:
        # Tenacity's explicitly embedded health passive agrees on all rows.
        effects=[fx.get(ref,{}) for ref in ((474456,1),(264662,1),(264662,2))]
        if all(e.get('EffectAura')==133 for e in effects) and len({e['EffectBasePointsF'] for e in effects})==1:
            return text.replace('最大生命值提高$s2%','最大生命值提高$264662s1%')
    return text


# Repairs to the pinned zhCN templates only. Keep the operands from the
# client, and do not remap a missing effect number to an arbitrary neighbour.
def reviewed_template(k,text):
    if k==391271:
        # Read both duration and amount from the actual interrupt proc.
        trigger=fx.get((k,5),{})
        hit=fx.get((1271964,1),{})
        desc=descriptions.get(1271964,{})
        if (trigger.get('ID')==1284983 and trigger['EffectTriggerSpell']==1271964 and
                hit.get('ID')==1284981 and hit['EffectAura']==270 and hit['EffectMiscValue'][0]==127 and
                desc.get('Description_lang')=='$@spelldesc391271' and
                desc.get('AuraDescription_lang')=='受到$@auracaster的伤害提高$w1%。'):
            return text.replace('$383116s2%，持续$383116d','$1271964s1%，持续$1271964d')
        return text
    if k in verified_children:
        text=referenced_fields(k,text)
        if k==51690:
            return re.sub(r'([1-5]点：)(\$\{[^{}]+\}\.2秒内)(?=\$\{)',r'\1在\2造成',text)
        return text
    if k in family_corrections or k in aura_corrections or k in (320378,474456):
        return verified_slot(k,text)
    if k==1804:
        return text.replace('需要开锁技能达到$PL点的锁住的箱子和门','开锁要求不超过你当前角色等级的箱子和门')
    if k==1943:
        return re.sub(r'([1-5]点：)(\d+秒内)(?=\$\{\$o1)',r'\1在\2造成',text)
    if k==255937:
        # The unsuffixed period accompanies the periodic damage in slot 2.
        e=fx.get((403695,2),{})
        if e.get('EffectAura')==3 and e.get('EffectAuraPeriod') and not fx[403695,1]['EffectAuraPeriod']:
            return text.replace('$403695d/$403695t+1','$403695d/$403695t2+1')
    if k==390670:
        return text.replace('${$s1/-1000)}','${$s1/-1000}')
    if k==236068 and aura.get(135700,{}).get('CumulativeAura') and fx[k,1]['EffectMiscValue'][0]==37:
        return text.replace('${$s135700u+$s1}','${$135700u+$s1}')
    if k==434905:
        return text.replace('$?a137008][','$?a137008[')
    if k==449638 and text.endswith('每个碎片内含一个诱人灵魂。'):
        return text.replace('幽冥收割]法术','幽冥收割法术').replace('召唤恶魔暴君]法术','召唤恶魔暴君法术')+']'
    if k==461261:
        return text.replace('节能施法]时?a137020','节能施法]?a137020').replace('炽热连击]使','炽热连击]时，使')
    if k==1265574:
        return text.replace('持续$1236822d。$?c1','持续$1236822d。]$?c1')
    if k==1269658:
        return text.replace('$?s400254][','$?s400254[')
    if k in (108503,111400,199736):
        target=196099 if k==108503 else k
        item=durations.get(misc[target]['DurationIndex'],{})
        if item.get('Duration')==item.get('MaxDuration')==-1:
            return text.replace('持续$196099d或者直到','效果持续到').replace('持续$d。','无固定持续时间。')
    return text


def render(k,text,sid,missing,proofs,seen=()):
    if k in seen or len(seen)>5:
        raise ValueError()
    text=reviewed_template(k,text)
    text=pick(re.sub(r'\]\s+\[','][',text.replace('\ufeff','')),sid,auras[sid])
    owner=seen[0] if seen else k
    if review and owner in review.ids:
        text=review.reviewed(owner,k,text,sid,missing)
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
        if review and owner in (105174,1250273,315341) and k in (105174,315341):
            proof.sources.append(BASE_ONLY_SOURCE)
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
                if proof.base_only:
                    missing.add((k,m[0]))
                proofs.append((proof.finish(result,unit,v),proof.without_versatility,proof.base_only))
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
                rhs=referenced_fields(k,val[1].split('--')[0].strip())
                if k in (35395,24275) and m[1]=='pvp' and rhs in ('$?a134735[${1.3}][${1}]}','$?a134735[${1.15}][${1}]}'):
                    rhs=rhs[:-1]
                if k==421453 and m[1] in ('penancedamage','penancehealing'):
                    rhs=rhs.replace('s1>*($421434d/$421434t2)','s1*($421434d/$421434t2)')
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
    if review and owner in review.ids:
        text=review.coefficients(owner,k,text,missing)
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
            without_versatility=base_only=False
            def take(m):
                nonlocal without_versatility,base_only
                item,base,interval=proofs[int(m[1])]
                base_only|=interval
                without_versatility|=base
                ordered.append(item)
                return ''
            value=normalize(re.sub(r'\ue000(\d+)\ue001',take,text))
            if k in (53,193315,193455) and ordered:
                value='20级及以上：'+value
            if base_only:
                value+='（仅列基础系数，未计随机浮动）'
            if without_versatility:
                value+='（未计全能加成）'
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


if review:
    review.bind(fx,misc,descriptions,families,aura,auras,duration,table('TraitDefinition'),raw,
                optional('SpellLevels','SpellID'))
audit={}
rows={k:compile_spell(row) for k,row in spells.items()}
save(OUT/'resolved.json',rows)
save(OUT/'unresolved.json',audit)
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
    if k!=315341 and any('折算攻击强度' in p['text'] for p in row['parts']):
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
save(OUT/'report.json',report)
if review:
    save(OUT/'reasons.json',review.annotate(rows,audit))

# Private audit. Keep raw condition strings, build artifacts and the review
# list outside the web root and the repository.
def describe_gap(k):
    if review:
        return rows[k]['pendingReason']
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
(OUT/'待核实词条.md').write_text('\n'.join(lines)+'\n',encoding='utf8')
print('metrics',sum(report.values(),Counter()),'reverse',len(mentions))
save(OUT/'mechanics.json',dict(schema=1,calculations=1,version=version,catalog=hashlib.sha256(CAT).hexdigest(),rows=rows))
