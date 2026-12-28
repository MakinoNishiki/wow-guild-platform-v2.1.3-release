"""Pinned second pass for zhCN 12.1.7.71586. Do not repair by slot proximity."""
from hashlib import sha256
import json
from collections import Counter

from spell_notes import evidence, pending

PREVIOUS = 'a02625b3a56494e381a0cf5f63362da5f88f99ca63fc4bf84e10f4410df14884'
# Exact exports from the prior cost audit (no outstanding hotfix records).
POWER_FILES = {
    'SpellPower':'dc0d30e6b593c950a6b8ba03947747605d2e1b145a44a92353120807e8b3a724',
    'SpellPowerDifficulty':'cf5a7885abb1b4bd343c7f452da4bb44c7fa3f3843c5eba15b25010f8ddee30e',
    'PowerType':'1263e6d611f271ad286bec7a8ad5ee31dd62a3221d1d83c2bd2219ffff713088',
}

# Slot -> DB2 operations for a flat bonus to that slot. Limit to effects
# used below. Class, bit masks, resource, spec and tooltip branch must agree.
OPS = {2:12, 3:23, 5:33}
# spell: spec, slot, grant row, power, divisor, modifier spell, slot, row, old field
GRANTS = {
    8092:   (258, 2, 139174, 13, 100, 137033, 6, 260937, '$s2'),
    450983: (258, 2,1151264, 13, 100, 137033, 6, 260937, '$s2'),
    32379:  (258, 5,1101755, 13, 100, 137033, 7, 260938, '$s5'),
    8921:   (102, 3, 324055,  8,  10, 197911, 3, 350584, '$m3'),
    93402:  (102, 3, 324054,  8,  10, 197911, 3, 350584, '$m3'),
    190984: (102, 2, 280099,  8,  10, 197911, 2, 349879, '$m2'),
    100780: (269, 2, 134420, 12,   1,1258122, 1,1266481, '$s2'),
}


def require(ok,what):
    if not ok:
        raise RuntimeError('Review evidence no longer matches: '+str(what))


def pinned(path,digest):
    b=path.read_bytes()
    require(sha256(b).hexdigest()==digest,path.name)
    return json.loads(b)


def matches_family(families,mod,target):
    a=families.get(mod['SpellID'],{})
    b=families.get(target,{})
    return bool(a.get('SpellClassSet') and a['SpellClassSet']==b.get('SpellClassSet') and
                any(i&j for i,j in zip(mod['EffectSpellClassMask'],b['SpellClassMask'])))


class SpellReview:
    additional={137033,197911,1258122,342246,110909,405350,1301098,444995,195302,36032,
                231042,187827,263642,203782,153561,417489,342249,457974,192090,393427,
                1271702,1265804,466867,466872,1248812,378443,73921,212084,212106}

    def __init__(self,baseline,power,version,catalog):
        data=pinned(baseline/'mechanics.json',PREVIOUS)
        require(data['version']==version and data['catalog']==sha256(catalog).hexdigest(),version)
        self.old={int(k):v for k,v in data['rows'].items()}
        self.ids={k for k,r in self.old.items() if r['partial']}
        require(len(self.old)==3834 and len(self.ids)==118,'catalog')
        tables={}
        for name,hash_ in POWER_FILES.items():
            table=pinned(power/version/('zhCN-'+name+'.json'),hash_)
            require(table['build']==version,name)
            tables[name]=table['rows']
        self.power={r['PowerTypeEnum']:r for r in tables['PowerType']}
        excluded={r['ID'] for r in tables['SpellPowerDifficulty'] if r['DifficultyID']}
        self.costs={r['ID']:r for r in tables['SpellPower'] if r['ID'] not in excluded}

    def bind(self,fx,misc,descriptions,families,aura,auras,duration,traits,raw,levels):
        self.fx,self.misc,self.desc,self.fam=fx,misc,descriptions,families
        self.aura,self.specs,self.duration=aura,auras,duration
        self.counts=Counter(k for k,i in fx)
        self.visible={r['ID']:r['VisibleSpellID'] for r in traits if r['SpellID']==455630}
        self.raw=raw
        self.levels=levels

    def field(self,k,i,rid,typ,sub=0):
        e=self.fx.get((k,i),{})
        require((e.get('ID'),e.get('Effect'),e.get('EffectAura'))==(rid,typ,sub),(k,i,rid))
        return e

    def desc_has(self,k,word,aura=False):
        key='AuraDescription_lang' if aura else 'Description_lang'
        require(word in self.desc.get(k,{}).get(key,''),(k,word))

    def cost(self,spell,row,kind,pct=False):
        r=self.costs.get(row,{})
        require(r.get('SpellID')==spell and r['PowerType']==kind and self.power[kind]['DisplayModifier']==1
                and not any(r[f] for f in ('RequiredAuraSpellID','OptionalCost','OptionalCostPct',
                    'ManaCostPerLevel','PowerCostMaxPct','ManaPerSecond','PowerPctPerSecond',
                    'PowerDisplayID','AltPowerBarID','ManaCost' if pct else 'PowerCostPct')),row)
        v=r['PowerCostPct' if pct else 'ManaCost']
        require(v>0 and int(v)==v,row)
        return str(int(v))

    def grant(self,k,sid,text):
        spec,slot,rid,resource,scale,src,i,uid,old=GRANTS[k]
        formula=old if scale==1 else '${'+old+'/'+str(scale)+'}'
        if sid!=spec:
            require(formula not in text,(k,sid))
            return text
        e=self.field(k,slot,rid,30)
        m=self.field(src,i,uid,6,107)
        require(src in self.specs[sid] and formula in text and matches_family(self.fam,m,k)
                and not e['EffectBasePointsF'] and e['EffectMiscValue'][0]==resource
                and self.power[resource]['DisplayModifier']==scale
                and m['EffectMiscValue'][0]==OPS[slot] and m['EffectBasePointsF']>0,k)
        return text.replace(formula,formula.replace(old,f'${src}s{i}'))

    def reviewed(self,owner,k,text,sid,missing):
        # Called after branch selection, including any nested tooltips.
        if k in GRANTS:
            return self.grant(k,sid,text)
        f,has=self.field,self.desc_has
        if k in (1098,111673):
            has(205364,'等级不超过你的等级+1')
            for spell,rid,level_id in ((205364,303229,35962),(1098,394,202),(111673,124129,20351)):
                e=f(spell,1,rid,6,6)
                level=self.levels[spell]
                require(e['EffectMiscValue']==[1,0] and e['ImplicitTarget']==[6,0]
                        and e['EffectRealPointsPerLevel']==1 and level['ID']==level_id
                        and not (level['MaxLevel'] or e['Coefficient'] or e['ScalingClass'] or e['Variance'])
                        and level['BaseLevel']==level['SpellLevel']==e['EffectBasePointsF']-1,spell)
            return text.replace('$s1','你当前等级加1')
        if k==155580:
            return text.replace('$155625c',self.cost(155625,9195,3))
        if k==1263657:
            require(f(22568,2,12791,62)['EffectMiscValue'][0]==3,k)
            return text.replace('$22568c',self.cost(22568,939,3))
        if k==473728:
            has(1213649,'$@spelldesc473728')
            text=text.replace('$1213649c',self.cost(1213649,310205,17)).replace('$c',self.cost(k,310553,17))
        if k==115869:
            f(k,1,130022,6,4)
            return text.replace('${$c*$s1}点法力值','相当于基础法力值${'+self.cost(k,305364,0,True)+'*$s1}%的法力值')
        if k==24858 and '$h' in text:
            m=f(231042,1,348377,6,107)
            has(231042,'单目标攻击有$s1%的几率使你的下一个星火术变为瞬发')
            require(231042 in self.specs[sid] and matches_family(self.fam,m,k) and m['EffectMiscValue'][0]==18,k)
            return text.replace('$h','$231042s1')
        if k==190427:
            for i in range(1,5):
                e=f(k,i,279060+i,6,396)
                require((e['EffectBasePointsF'],e['EffectTriggerSpell'],e['EffectMiscValue'][0])==(i,36032,16),k)
            require(sid==62 and not text and self.power[16]['MaxBasePower']==4 and
                    all(self.aura[a]['CumulativeAura']==4 for a in (36032,195302)),k)
            has(30451,'每层奥术充能使伤害提高$36032s1%，消耗的法力提高$36032s5%，施法时间缩短$36032s4%')
            has(44425,'每层奥术充能使伤害提高$36032s2%')
            has(44425,'消耗所有的奥术充能')
            has(153626,'施放时获得一层奥术充能，每造成一次伤害获得一层奥术充能')
            return ('奥术法师的资源，最多$36032u层。施放奥术宝珠时获得1层，每造成一次伤害再获得1层。'
                    '每层使奥术冲击的伤害提高$36032s1%，法力消耗提高$36032s5%，施法时间缩短$36032s4%。'
                    '每层使奥术弹幕的伤害提高$36032s2%，施放时消耗所有充能。')
        if k==271877:
            has(271881,'$@spelldesc271877')
            require(f(271881,3,1268864,3)['EffectBasePointsF']>0,k)
            return text.replace('超过$271881sw3个目标','超过$271881s3个目标')
        if k==320639:
            has(212084,'$?s320639[造成伤害时同时为你恢复生命值，最多恢复${$212106s1*(2/$t1)}')
            has(212106,'$@spelldesc212084')
            require(f(212084,1,314393,6,23)['EffectAuraPeriod']==200 and self.duration(212084)==2,k)
            return text.replace('2/$t1','2/$212084t1')
        if k==320962:
            has(204021,'$?s320962[，并在$207771d内造成${$207771s5*$207771d}')
            has(207771,'每$t5秒受到火焰伤害',True)
            require(f(207771,5,1083817,6,3)['EffectAuraPeriod']==1000,k)
            return text.replace('$207771t3','$207771t5').replace('$207771s3','$207771s5')
        if k==321067:
            has(187827,'$?s321067[。当处于变身状态时，破裂会额外产生一个小型灵魂残片')
            has(203782,'$?a187827[两块][一块]小型灵魂残片')
            mod=f(187827,9,775931,6,107)
            require(matches_family(self.fam,mod,263642) and mod['EffectMiscValue'][0]==3 and mod['EffectBasePointsF']==1,k)
            return text.replace('$s1枚','$187827s9枚')
        if k==342245:
            trigger=f(k,2,843169,64)
            require(trigger['EffectTriggerSpell']==342246 and f(342246,1,843171,6,332)['EffectMiscValue'][0]==k
                    and self.duration(342246)==self.duration(110909) and f(k,3,843170,3)['EffectBasePointsF']==0,k)
            return text.replace('${$110909d+$s3}秒','$342246d')
        if k==373280:
            # The proc lives for 3050 ms. Its own display field specifies
            # 3 seconds, enough for exactly four or twelve whole intervals.
            for target,periodic,display in ((1243113,1243041,1293182),(1243114,1243042,1293183)):
                has(target,'$@spelldesc373280')
                e=f(target,1,periodic,6,24)
                span=f(target,2,display,3)['EffectBasePointsF']
                dt=e['EffectAuraPeriod']/1000
                require(span==3 and self.duration(target)==3.05 and (span/dt).is_integer()
                        and self.duration(target)-span<dt and e['EffectMiscValue'][0]==13
                        and self.power[13]['DisplayModifier']==100,k)
                text=text.replace(f'${target}o1',f'${target}s1*${target}s2/${target}t1')
            return text
        if k==405355:
            n=f(k,1,1053573,6,4)['EffectBasePointsF']
            require(n==2 and self.counts[k]==1,k)
            ap=[]
            for i,uid,t,hit in ((4,1053555,405345,1053556),(5,1053567,405350,1053566)):
                trigger=f(255937,i,uid,64)
                require(trigger['EffectTriggerSpell']==t and trigger['EffectMiscValue'][0]==(i-3)*450,k)
                has(t,'$@spelldesc255937')
                ap.append(f(t,1,hit,2)['BonusCoefficientFromAP'])
            require(ap[0]==ap[1]>0,k)
            return text.replace('$s2次，造成','$s1次，每次造成')
        if k==455630:
            require(self.visible=={122486:444995,131947:444995,132197:444995}
                    and self.raw[k]==self.desc[444995]['Description_lang']
                    and f(444995,3,1322409,3)['EffectBasePointsF']==1000*self.duration(444995),k)
            return text.replace('$d','$444995d')
        if k==1254857:
            has(153561,'$?a1254857[距离流星撞击中心最近的敌人额外受到$1254857s1%的伤害。]')
            f(k,1,1261454,6,4)
            return text.replace('$s3','$s1')
        if k==1248812 and owner==1268807:
            has(457974,'对你前方的$s2个敌人造成$1248815s1点伤害')
            has(1248815,'$@spelldesc457974')
            require(f(k,1,1251982,3)['EffectBasePointsF']==f(457974,2,1251978,6,4)['EffectBasePointsF'],k)
            return text.replace('$s2名敌人','$s1名敌人')
        if k==1268807:
            # The same-build enUS text includes the percent sign omitted in zhCN.
            f(k,2,1313370,6,4)
            return text.replace('以$s2的效果','以$s2%的效果')
        if k==1273128:
            has(466867,'瞄准射击$?a1273128[和急速射击][]对该目标造成的伤害提高$466872s1%')
            has(1301098,'$@spelldesc466867')
            has(1301098,'你的下一次急速射击对该目标造成的伤害提高',True)
            require(f(1301098,1,1326051,6,271)['EffectBasePointsF']==
                    f(466872,1,1179729,6,271)['EffectBasePointsF'],k)
            return text.replace('$466872s3','$466872s1')
        if k in (185358,1265804):
            # Only a direct damage effect of exactly the named school.
            uid,school,old=(269119,64,'$sw2') if k==185358 else (1277783,80,'$s2')
            e=f(k,1,uid,2)
            require(self.counts[k]==1 and self.misc[k]['SchoolMask']==school and
                    bool(e['BonusCoefficientFromAP'])!=bool(e['EffectBonusCoefficient']),k)
            return text.replace(old,'$s1')
        if k==1248749:
            has(417489,'你从所有来源获得的急速属性额外提高$s2%')
            require(self.counts[k]==1 and f(k,1,1251878,6,405)['EffectMiscValue']==
                    f(417489,2,1089137,6,405)['EffectMiscValue']==[917504,0],k)
            return text.replace('$s2','$s1')
        if k==1270847:
            require(self.counts[k]==1 and f(k,1,1283221,6,219)['EffectMiscValue'][0]==
                    f(342249,1,843174,6,219)['EffectMiscValue'][0]==11,k)
            has(342249,'冷却时间缩短${$s1/-1000}')
            return text.replace('$s2/1000','$s1/1000')
        if k==117014:
            # Explicitly named coefficient, unlike a character's $mas.
            has(173184,'精通提高${$s1*$168534bc1}%')
            has(173184,'精通提高${$s1*$168534bc1}%',True)
            require(sid==262 and f(173184,1,246377,6,318)['EffectBasePointsF']==3
                    and f(168534,1,238582,6,4)['EffectBonusCoefficient']==1.875,k)
            return text.replace('${$173184s1*$168534bc1}%','$173184s1点（元素过载每点增加1.875个百分点，共5.625个百分点）')
        if k in (204066,377226,393822,452412,455088):
            return self.mastery_points(k,text)
        return self.partial(k,text,missing)

    def mastery_points(self,k,text):
        # Preserve the actual gain in mastery points. The character-specific
        # conversion to a displayed percentage is not a fixed percent bonus.
        src,i,uid,old,new={
            204066:(204066,2,1084210,'${$s2*$mas}%','$s2点'),
            377226:(377253,1,1004988,'${$377253s1*$mastery}%精通，最多${$s2*$mastery*$377253u}%',
                    '$377253s1点精通，最多叠加$377253u层，共${$377253s1*$377253u}点'),
            393822:(393822,1,1032991,'${$s1*$mas}.1%','$s1点'),
            452412:(453239,1,1154926,'${$453239s1*$mas}.1%','$453239s1点'),
            455088:(455089,1,1158271,'${$455089s1*$mas}%的精通','$455089s1点精通'),
        }[k]
        amt=self.field(src,i,uid,6,318)['EffectBasePointsF']
        require(amt>0 and old in text,k)
        if k==377226:
            require(amt==self.field(k,2,1004950,6,4)['EffectBasePointsF'],k)
        if k==204066:
            self.desc_has(414613,'$@spelldesc204066')
            require(self.field(414613,1,1083866,2)['EffectRadiusIndex']==[0,14],k)
            text=text.replace('$A1码内最多$s3名其他敌人','$414613A1码内最多$s3名其他敌人')
        return text.replace(old,new)+'（精通点数对应的加成按专精换算）'

    def partial(self,k,text,missing):
        # Keep unfounded values unresolved while retaining confirmed clauses.
        # Never globally substitute a zero field or delete numeric tokens.
        def replace(old,new,*tokens):
            nonlocal text
            if old in text:
                missing.update((k,t) for t in tokens)
                text=text.replace(old,new)
        if k==390808:
            e=self.field(k,1,1027898,6,4)
            require(e['EffectBasePointsF']==3 and e['Variance'] and not e['ScalingClass'],k)
            replace('$m1-$M1点恶魔之怒','恶魔之怒（基础值为3点，实际数值会浮动）','$m1','$M1')
        if k==399226:
            replace('附近的$s3名盟友','附近的盟友','$s3')
        if k==390152:
            replace('回复最多${$212106s1*(2/$t1)}点生命值','回复生命值','${$212106s1*(2/$t1)}')
        if k==30884:
            self.desc_has(31616,'$@spelldesc30884')
            replace('${$31616s1*(1+$s2/100)}%的最大生命值','生命值，基础治疗量为最大生命值的$31616s1%','$s2')
        if k==128595:
            replace('在$128531d内额外造成','额外造成','$128531d')
        if k==157047:
            replace('，吸收量最多提高当前生命值的$s3%','','$s3')
        if k==185314:
            replace('当前额外持续时间：${$s1/1000}.2秒','','$s1')
        if k==196976:
            require(self.field(196980,1,289234,6,24)['EffectMiscValue'][0]==3,k)
            replace('将在$196980d内获得 ${$196980s1*$196980d/$196980t1+$196980s2}点能量',
                    '在$196980d内每$196980t1秒获得$196980s1点能量','$196980s2')
        if k==197147:
            replace('在一个目标身上最多可叠加$194310u次。','','$194310u')
        if k in (370965,1246167):
            replace('路径上最多$370967s2名敌人','路径上的敌人','$370967s2')
        if k==375576:
            replace('$375609s2%效果的神圣震击','神圣震击','$375609s2')
        if k==445034:
            replace('，产生$458221s2%的效果','','$458221s2')
        if k==451235:
            replace('${$34433s4/10}.1%的法力值','法力值','${$34433s4/10}.1')
        if k==473728:
            replace('在$d后或恶魔之怒达到$s4点时，效果结束。','最多持续$d，也可能因恶魔之怒不足而提前结束。','$s4')
        if k==1271171:
            replace('附近最多$s2名敌人','附近的敌人','$s2')
        if k==1280868:
            replace('生成$s2块灵魂裂片','生成灵魂裂片','$s2')
        if k==105174:
            e=self.field(104317,1,113739,28)
            self.desc_has(104317,'$@spelldesc105174')
            require(self.counts[104317]==1 and e['EffectMiscValue'][0]==55659 and e['EffectBasePointsF']==1,k)
            text=text.replace('召唤${$m1*$104317m2}','最多召唤${$m1*$104317m1}')+'（按最多召唤3个小鬼计算基础伤害，未计随机浮动）'
            replace('最多${$m1*$86040m1}','${$m1*$86040s1}','${$m1*$86040m1}')
        if k==73920:
            self.desc_has(73921,'$@spelldesc73920')
            replace('为最多$s4个盟友恢复${$73921m1*6*2/$t2}点生命值',
                    '为最多$s4名盟友恢复生命值，单次治疗的基础系数为$73921s1','${$73921m1*6*2/$t2}')
        if k==1253799:
            e=self.field(k,1,1259838,6,107)
            twin=self.field(393427,2,1085174,6,107)
            require(all(matches_family(self.fam,m,192090) and m['EffectMiscValue'][0]==37
                        for m in (e,twin)) and e['EffectBasePointsF']==5,k)
            replace('可额外叠加$s1次','可额外叠加，基础上限增加5层','$s1')
        if k in (162243,203555):
            src,i,rid=(162243,3,287985) if k==162243 else (203796,2,300652)
            e=self.field(src,i,rid,30)
            require(e['EffectMiscValue'][0]==17 and e['Variance']>0 and self.power[17]['DisplayModifier']==1,k)
            lo,hi=('$m3','$M3') if k==162243 else ('$203796m2','$203796M2')
            replace(lo+('到' if k==162243 else '-')+hi+'点恶魔之怒',
                    '恶魔之怒（基础值为'+str(int(e['EffectBasePointsF']))+'点，实际数值会浮动）',lo,hi)
        return text

    def coefficients(self,owner,k,text,missing):
        # Match the complete formula, not just part of the multiplier.
        # Explain any factor left symbolic. Leave the raw formula in the audit.
        rules={
            42650:[
                ('0.30*$1294264s1*(1+$mas/100)','0.30*$1294264s1',''),
                ('$s5/100*(0.21*($1247379s1)*(1+$@versadmg)*(((100+$77515m1)/100)))',
                 '$s5/100*(0.21*$1247379s1)','两项均列基础系数，未计精通等加成')],
            288848:[('0.21*($1247379s1)*(1+$@versadmg)*(((100+$77515m1)/100))',
                     '0.21*$1247379s1','未计全能和精通加成')],
            206416:[('(3*$199552sw2+$200685sw2)*(100+$206416s1)/100*(((100+$185164m1)/100))',
                     '(3*$199552sw2+$200685sw2)*(100+$206416s1)/100','未计混乱伤害的精通加成')],
            378285:[('$378286s1*(1+($378285s2/100))','$378286s1','仅列基础伤害，额外倍率待核实')],
            360827:[('$INT*0.6*(1+$@versadmg)*$pctD','$INT*0.6','未计全能和额外伤害修正')],
            410261:[('$INT*(2.69)*(1)*(1+$@versadmg)*$pctD','$INT*2.69','未计全能和额外伤害修正')],
            434300:[('$INT*4.75*(1+$@versadmg)*$pctD*(1)','$INT*4.75','未计全能和额外伤害修正')],
            91778:[(f'1*($AP*{amount})*(1+$@versadmg)*2*(1+($77515m1/100))',
                    f'$AP*{amount}*2','未计全能和精通加成') for amount in ('0.17155125','0.2484')],
            390378:[('$361237s1*((1+$393014s1/100)*(1+$393014s3/100))','$361237s1','星界伤害再分别乘以自然和奥术的精通倍率')],
            394046:[('$s3*((1+$393014s1/100)*(1+$393014s3/100))','$s3','星界伤害再分别乘以自然和奥术的精通倍率')],
            433831:[('$433850s1*(1+$393014s3/100)','$433850s1','未计自然伤害的精通加成')],
        }
        if k==315341:
            e=self.field(k,1,799020,2)
            require(abs(e['Variance']-.05)<1e-7 and e['BonusCoefficientFromAP']>0,k)
            for cp in range(1,6):
                token='${($m1*(($AP+$OAP)*2/3)/$AP)*'+str(cp)+'}'
                require(token in text,k)
                missing.add((k,token))
                text=text.replace(token,'${$s1*'+str(cp)+'*$CAP/$AP}')
            return text+'（双持时按主手与副手攻击强度之和的三分之二计算，未计随机浮动）'
        notes=[]
        for original,base,note in rules.get(k,()):
            token='${'+original+'}'
            if token in text:
                missing.add((k,token))
                text=text.replace(token,'${'+base+'}')
                if note and note not in notes:
                    notes.append(note)
        if k in (358267,431874):
            original='${6*(1+$406380s2/100)+(0)}.1秒' if k==358267 else '${$460688d*(1+$406380s2/100)}.1秒'
            if original in text:
                require(self.field(406380,2,1082679,6,108)['EffectBonusCoefficient']==0.5,k)
                missing.add((k,original[:-1]))
                text=text.replace(original,('6秒' if k==358267 else '$460688d')+'（基础时长，每点精通延长0.5%）')
        return text+''.join('（'+n+'）' for n in notes)

    def annotate(self,rows,audit):
        require(rows.keys()==self.old.keys() and set(audit)<=self.ids,'coverage')
        require(pending.keys()==set(audit) and evidence.keys()==self.ids-set(audit),
                ('review list changed',set(audit)^pending.keys()))
        notes={}
        changed={k for k in rows if self.old[k]!=rows[k]}
        for k in changed-self.ids:
            require({p:v for p,v in self.old[k].items() if p!='mentions'}==
                    {p:v for p,v in rows[k].items() if p!='mentions'},k)
        print('Changed entries',len(changed&self.ids),'reverse links only',sorted(changed-self.ids))
        for k in sorted(self.ids):
            incomplete=k in audit
            if incomplete:
                group,reason=pending[k]
                rows[k]['pendingReason']=reason
            else:
                group,reason=evidence[k]
            notes[k]=dict(group=group,reason=reason,partial=incomplete,changed=k in changed)
        return notes
