"""Offline zhCN base costs. Provide WB_CLASS_SOURCE and WB_COST_STUDY outside the repository.
Only writes costs.json and costs-audit.json in WB_COST_STUDY.
"""
import hashlib
import json
import mmap
import os
import re
import struct
from collections import Counter, defaultdict
from pathlib import Path

BUILD = '12.1.7.71586'
HERE = Path(os.environ['WB_COST_STUDY']).resolve()
if HERE.is_relative_to(Path(__file__).resolve().parents[2]):
    raise ValueError('WB_COST_STUDY must be outside the code repository')
BASE = Path(os.environ['WB_CLASS_SOURCE'])
MECH = BASE / 'mechanics'
FIX = Path(os.environ['WOW_ROOT']) / '_retail_/Cache/ADB/zhCN/DBCache.bin'
catalog = json.loads((BASE/'classes.json').read_bytes())
assert (catalog['version'], catalog['locale']) == (BUILD, 'zhCN')
spells = {r['id']:r for r in catalog['spells']}
specs = {r['id']:r for r in catalog['specs']}
scope = {i:{s for x in r['sources'] for s in x['specIds']} for i,r in spells.items()}
raw = {r['id']:r['raw'] for r in json.loads((BASE/'proof.json').read_bytes())['raw']}
assert set(raw) == set(spells)
power_layout = {'SpellPower':'61AD223F', 'SpellPowerDifficulty':'B80F1651',
                'PowerType':'14BBEEA1', 'ChrClassesXPowerTypes':'70DA1F8C'}
cache = FIX.read_bytes()
assert cache[:8] == b'XFTH\x09\x00\x00\x00' and struct.unpack_from('<I',cache,8)[0] == 71586
changed = defaultdict(set)
pos = cache.find(b'XFTH',12)
while 0 < pos <= len(cache)-32:
    assert cache[pos:pos+4] == b'XFTH'
    key, row, size, status = struct.unpack_from('<4I',cache,pos+16)
    changed[key].add(row)
    pos += 32+size
assert pos == len(cache)
digest = hashlib.sha256(cache).hexdigest()
info = {}
def table(name, directory=BASE):
    t = json.loads((directory/BUILD/('zhCN-'+name+'.json')).read_bytes())
    meta = t['meta']
    assert t['build']==BUILD and meta['name']==name
    if name in power_layout:
        assert meta['layout']==power_layout[name]
        assert hashlib.sha256((HERE/(name+'.dbd')).read_bytes()).hexdigest()==meta['dbd']
        assert not changed[meta['tableHash']], 'Fresh client hotfix under '+name
    elif directory == MECH:
        assert meta['hotfix']['cache'] == digest
    elif name!='SkillLineAbility':
        assert not changed[meta['tableHash']], 'Check '+name
    info[name] = {'rows':len(t['rows']), 'db2':meta['db2'], 'hotfixIds':len(changed[meta['tableHash']]), 'tableHash':meta['tableHash']}
    return t['rows']
def selected(name, wanted):
    with (MECH/BUILD/('zhCN-'+name+'.json')).open('rb') as file, mmap.mmap(file.fileno(),0,access=mmap.ACCESS_READ) as buf:
        offset = buf.find(b'"rows":[')
        t=json.loads(buf[:offset-1]+b'}')
        assert t['build']==BUILD and t['meta']['hotfix']['cache']==digest
        pos=offset+8
        for match in re.finditer(br'"SpellID":(\d+)}',buf):
            if int(match[1]) in wanted:
                row=json.loads(buf[pos:match.end()])
                if row['DifficultyID']==0:
                    yield row
            pos=match.end()+1
        assert pos==len(buf)-1

units = {0:'法力值',1:'怒气',2:'集中值',3:'能量',4:'连击点数',5:'符文',6:'符文能量',
         7:'灵魂碎片',8:'星界能量',9:'神圣能量',11:'漩涡值',12:'真气',13:'狂乱值',17:'恶魔之怒',19:'精华'}
powers = {r['PowerTypeEnum']:r for r in table('PowerType',HERE)}
divider = {k:r['DisplayModifier'] for k,r in powers.items()}
assert powers[4]['MaxBasePower']==5
assert all(divider[t] == (10 if t in (1,6,7,8) else 100 if t==13 else 1) for t in units)
valid = {(r['ClassID'],r['PowerType']) for r in table('ChrClassesXPowerTypes',HERE)}
difficulty={r['ID'] for r in table('SpellPowerDifficulty',HERE) if r['DifficultyID']}
by=defaultdict(list)
for e in table('SpellPower',HERE):
    k=e['SpellID']
    if e['ID'] in difficulty or k not in spells or spells[k]['passive']:
        continue
    assert not (e['ManaCostPerLevel'] or e['OptionalCostPct'] or e['PowerDisplayID'] or e['AltPowerBarID'])
    assert e['PowerType']==-2 or (spells[k]['sources'][0]['classId'],e['PowerType']) in valid
    by[k].append(e)
known=defaultdict(set)
replace=defaultdict(dict)
for r in table('SpecializationSpells'):
    sid=r['SpecID']
    known[r['SpellID']].add(sid)
    if r['OverridesSpellID'] and sid in specs and r['SpellID'] in spells:
        replace[r['OverridesSpellID']][sid]=r['SpellID']
class_names={c['name']:c['id'] for c in catalog['classes']}
lines={x['ID']:class_names[x['DisplayName_lang']] for x in table('SkillLine')
       if x['CategoryID']==7 and x['DisplayName_lang'] in class_names}
for r in table('SkillLineAbility'):
    if r['SkillLine'] in lines and r['AcquireMethod'] in (2,4):
        assert r['ID'] not in changed[info['SkillLineAbility']['tableHash']]
        known[r['Spell']].update(s for s,v in specs.items() if v['classId']==lines[r['SkillLine']])
levels={r['SpellID']:r['SpellLevel'] for r in table('SpellLevels',MECH) if not r['DifficultyID']}
opts={r['SpellID']:r for r in table('SpellClassOptions',MECH)}
dur={r['ID']:r['Duration'] for r in table('SpellDuration',MECH)}
special={414969,137384,116768,316402,316405,397708,1265570,1249625,1249833,29725,393029,1248837,1277162}
need=set(known)|set(by)|special
misc={r['SpellID']:r for r in selected('SpellMisc',need)}
fx={(e['SpellID'],e['EffectIndex']+1):e for e in selected('SpellEffect',need)}
def points(k,i):
    return fx[k,i]['EffectBasePointsF']
def hit(e,t):
    a=opts.get(e['SpellID'],{})
    b=opts.get(t,{})
    return a.get('SpellClassSet') and a['SpellClassSet']==b.get('SpellClassSet') and any(
        x&y for x,y in zip(e['EffectSpellClassMask'],b['SpellClassMask']))
# Only unconditional specialization/class passives, matched by family, mask
# and resource slot. Hard stop if the current build contains new candidates.
mods={}
for (k,i), e in fx.items():
    if k not in known or not misc[k]['Attributes'][0]&64 or e['Effect']!=6:continue
    assert e['EffectAura'] not in (72,73)
    op=e['EffectMiscValue'][0]
    if e['EffectAura'] not in (107,108) or op not in (14,34,39):continue
    for t in by:
        if not hit(e,t):continue
        for sid in known[k]&scope[t]:
            assert (t,sid) not in mods
            mods[t,sid]=(k,i,(14,34,39).index(op),e['EffectAura'],e['EffectBasePointsF'])
assert {m[0] for m in mods.values()}=={137025,261916,342348,137013,365261,137021,137050,1258138,137023}
def fmt(x):
    return f'{x:.3f}'.rstrip('0').rstrip('.')
def as_row(label,value,note=''):
    r={'label':label,'value':value}
    if note:r['note']=note
    return r
def row_cost(t,sid,e):
    p=e['PowerType']
    if p not in units or e['PowerCostMaxPct']:return '', ''
    flat=e['ManaCost'];pct=round(e['PowerCostPct'],4);extra=e['OptionalCost']
    note=''
    if (t,sid) in mods:
        src,idx,slot,kind,n=mods[t,sid]
        if e['OrderIndex']==slot:
            assert not extra and flat>=0 and not e['PowerPctPerSecond'] and not e['ManaPerSecond']
            if kind==107:
                assert flat and not pct
                flat+=n
            else:
                flat*=1+n/100
                pct*=1+n/100
            assert flat>=0 and pct>=0
            if src==261916:
                assert levels[src]==17 and n==-2
                note='17 级前为 3 真气，习得专精被动后减少 2 点。'
            if src==365261:note='10 级习得专精被动后免去 3 精华消耗。'
            if src==137021:note='基础为 21%，奥术专精降低 67%。'
            if not flat and not pct:
                return ('' if src==365261 else '不消耗'+units[p]),note
        elif t==35395 and src==342348:
            assert n==-80 and levels[src]==11
            note='基础值。11 级习得专精被动后，法力消耗降低 80%。'
        elif t==8936 and src==137013:
            note='基础值，未计入平衡专精修正。'
    if t==365350:
        assert p==0 and extra==2900000 and '当前的所有法力' in raw[t]
        return '全部剩余法力值',''
    portions=[]
    if flat>0:
        value=fmt(flat/divider[p])
        if extra:
            top=(flat+extra)/divider[p]
            if p==4: top=min(top,powers[4]['MaxBasePower'])
            value+='–'+fmt(top)
        portions.append(value+' '+units[p])
    if pct:portions.append(fmt(pct)+'% 基础法力值')
    if e['ManaPerSecond']:portions.append('每秒 '+fmt(e['ManaPerSecond']/divider[p])+' '+units[p])
    if e['PowerPctPerSecond']:portions.append('每秒 '+fmt(e['PowerPctPerSecond'])+'% 基础法力值')
    if pct or e['PowerPctPerSecond']:assert p==0
    if flat<0:
        assert p==6
        note='产生 '+fmt(-flat/divider[p])+' 符文能量。'
    return '，'.join(portions),note

def pack(k):
    active=scope[k]-set(replace[k])
    parts=defaultdict(list)
    notes=[]
    for sid in specs:
        if sid not in active: continue
        details=[]; msgs=[]
        for e in sorted(by[k],key=lambda x:x['OrderIndex']):
            aura=e['RequiredAuraSpellID']
            if aura and sid not in known.get(aura,()): continue
            value,note=row_cost(k,sid,e)
            if value:details.append(value)
            if note:msgs.append(note)
        if details:
            parts[' + '.join(details),' '.join(msgs)].append(sid)
    rows=[]
    for (value,note),sids in parts.items():
        label='、'.join(specs[s]['name'] for s in sids)
        if len(sids)>1 and set(sids)==scope[k]:
            label='通用'
        rows.append(as_row(label,value,note))
    if k==100784:
        assert known[137025]=={269} and len(by[k])==1 and by[k][0]['RequiredAuraSpellID']==137025
        assert rows[0]['label']=='踏风' and rows[0]['value']=='1 真气'
        rows.append(as_row('酒仙、织雾','不消耗真气'))
        assert hit(fx[116768,1],k) and points(116768,1)==-100 and points(137384,1)==8
        assert dur[misc[116768]['DurationIndex']]==15000
        assert hit(fx[1249625,7],k) and points(1249625,7)==-1
        notes=['踏风连击使猛虎掌有 8% 几率让 15 秒内的下一次幻灭踢免费。','乾元之巅期间，真气消耗再降低 1 点。']
    elif k==163201:
        assert replace[k][72]==5308 and rows==[as_row('武器、防护','20–40 怒气')]
        assert points(k,2)==10 and '返还' in raw[316405] and '返还' in raw[397708] and points(29725,1)==40
        rows[0]['note']='至少消耗 20 怒气，最多额外消耗 20 点。'
        notes=['武器点出强化斩杀，或防护习得同名被动后，若目标存活，返还本次消耗的 10%。','武器的猝死触发后，下次斩杀不消耗怒气，按 40 怒气计算伤害。']
    elif k==5308:
        assert rows==[as_row('狂怒','20–40 怒气')]
        assert all(hit(fx[316402,j],k) for j in [1,2,3])
        assert points(316402,1)==-100 and points(316402,2)==-200 and points(316402,3)==200
        assert hit(fx[1265570,1],k) and points(1265570,1)==50
        rows[0]['note']='未选强化斩杀时的基础消耗。'
        rows.append(as_row('强化斩杀','不消耗怒气','点出该天赋后，每次产生 20 怒气。'))
        notes=['点出处决者的愤怒后，斩杀额外产生 5 怒气。']
    elif k==355913:
        # The Preservation tooltip overrides the raw cost. Its $s2 is a
        # display effect, not another additive modifier to SpellPower.
        assert active=={1467,1468,1473}
        assert {n['label']:n['value'] for n in rows}=={
            '湮灭、增辉':'15% 基础法力值','恩护':'3 精华 + 3.53% 基础法力值'}
        assert all(mods[k,s]==(365261,1,0,107,-3) for s in (1467,1473))
        assert known[365262]=={1468} and levels[365262]==levels[365261]==10
        assert '消耗$s2点精华' in raw[365262] and points(365262,2)==2
        assert spells[414969]['sources']==[dict(classId=13,specIds=[1473],kind='trait',tree='spec')]
        assert '消耗$s1点精华' in raw[414969]
        # Only the third power slot is affected by Dream of Spring.
        slot=next(e for e in by[k] if e['OrderIndex']==2)
        assert slot['PowerType']==0 and known[slot['RequiredAuraSpellID']]=={1473}
        assert slot['PowerCostPct']==15
        for source,index,kind,op,amount in [(365262,1,108,11,-100),(414969,1,107,14,3),
                                            (414969,3,108,11,-100),(414969,5,108,39,-40)]:
            mod=fx[source,index]
            assert hit(mod,k) and mod['Effect']==6 and mod['EffectAura']==kind
            assert mod['EffectMiscValue'][0]==op and points(source,index)==amount
        mana=slot['PowerCostPct']*(1+points(414969,5)/100)
        rows=[as_row('湮灭','15% 基础法力值'),
              as_row('恩护','2 精华 + 3.53% 基础法力值'),
              as_row('增辉（未点）','15% 基础法力值'),
              as_row('增辉（春晖梦晓）','3 精华 + '+fmt(mana)+'% 基础法力值','法力为推算值，待实机核实。')]
    elif k==20484:
        assert by[k][0]['RequiredAuraSpellID']==5487 and by[k][0]['ManaCost']==300
        rows=[as_row('基础','2% 基础法力值'),as_row('熊形态','30 怒气')]
    elif k==22842:
        rows=[as_row('熊形态','10 怒气')]
    elif k==53600:
        assert points(1277162,2)==2
        notes=['防护点出圣裁之器后，可额外消耗最多 2 点神圣能量。']
    elif k in (185123,1217413):
        src=by[k][0]['RequiredAuraSpellID']
        value,_=row_cost(k,0,by[k][0])
        assert src in (393029,1248837) and points(src,1)==by[k][0]['ManaCost']
        sid=next(iter(scope[src]))
        rows=[as_row(specs[sid]['name'],value,'仅在选取「'+spells[src]['name']+'」时消耗。')]
    elif k in (1752,344862):
        # All trained specializations have a replacement. This base spell
        # still exists in the class spellbook prior to specialization.
        assert not active and len(by[k])==1 and not by[k][0]['RequiredAuraSpellID']
        cost,_=row_cost(k,0,by[k][0])
        rows=[as_row('初始',cost,'选定专精后，请查看对应替代技能的消耗。')]
    elif k==22568:
        assert points(k,2)==25 and '最多额外消耗' in raw[k]
        notes=['基础消耗外，最多可再消耗 25 能量提高伤害。']
    if rows and any(e['PowerType']==4 for e in by[k]) and spells[k]['sources'][0]['classId']==4:
        notes.append('基础上限为 5 个连击点数，天赋可提高上限。')
    if rows: return {'rows':rows, 'notes':notes}

data={k:r for k in sorted(by) if (r:=pack(k))}
assert all(not spells[k]['passive'] for k in data)
for k,row in data.items():
    assert row['rows'] and all(x['label'] and x['value'] for x in row['rows'])
    assert len(set(x['label'] for x in row['rows']))==len(row['rows'])
    assert '2900000' not in str(row) and '-' not in str(row)
def check(k,label,value):
    assert any(row['label']==label and row['value']==value for row in data[k]['rows']), (k,data[k])
check(355913,'增辉（春晖梦晓）','3 精华 + 9% 基础法力值')
check(774,'恢复','1.89% 基础法力值')
check(107428,'踏风','2 真气')
check(107428,'织雾','2.5% 基础法力值')
check(115175,'织雾','每秒 0.4% 基础法力值')
check(100780,'踏风','60 能量')
check(100780,'酒仙','25 能量')
check(100780,'织雾','不消耗能量')
check(30449,'奥术','6.93% 基础法力值')
check(100784,'踏风','1 真气')
check(5308,'强化斩杀','不消耗怒气')
assert set(by)-set(data)=={2096,47528}
check(1752,'初始','45 能量')
check(51690,'狂徒','45 能量 + 1–5 连击点数')
assert 261916 not in data and 109132 not in data and 47528 not in data and 2096 not in data
assert '产生 10 符文能量' in str(data[49184]) and '1 符文' in str(data[49184])
assert '全部剩余法力值' in str(data[365350])
classes=Counter(spells[k]['sources'][0]['classId'] for k in data)
assert len(classes)==13
audit={'build':BUILD,'cache':digest,'tables':info,'sourceSpells':len(by),
       'sourceRows':sum(map(len,by.values())),'spells':len(data),'classes':classes,
       'multi':sum(len(x['rows'])>1 for x in data.values()),
       'withNotes':sum(bool(x['notes']) or any(r.get('note') for r in x['rows']) for x in data.values()),
       'excluded':{k:spells[k]['name'] for k in sorted(set(by)-set(data))},
       'permanent':[dict(spell=t,spec=s,source=m[0],effect=m[1],slot=m[2],aura=m[3],delta=m[4])
                    for (t,s),m in sorted(mods.items())],
       'proof':{k:[e['ID'] for e in by[k]] for k in data}}
print({k:v for k,v in audit.items() if k not in ('proof','permanent','tables','cache')})
for name,doc in [('costs-audit',audit),('costs',data)]:
    dest=HERE/(name+'.json')
    tmp=dest.with_suffix('.tmp')
    tmp.write_text(json.dumps(doc,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf-8')
    tmp.replace(dest)
