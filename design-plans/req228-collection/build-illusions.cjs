// REQ-228. National retail client only. No network, SQL or production writes.
// node --max-old-space-size=7168 build-illusions.cjs [--icons] [--write]
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {openLocal,SRC,BUILD} = require('../req231-trading-post/check-client.cjs');
const {tableReader} = require('../req231-trading-post/scan-appearances.cjs');
const {encode} = require('../req231-trading-post/icons.cjs');
const {outsideCheckout} = require('../../lib/trading-post/release.cjs');
const root = path.resolve(__dirname,'../..');
assert.equal(BUILD,'12.1.7.71423');

// Matching layout hashes and field order from wowdev/WoWDBDefs, definitions/*.dbd.
// Only the required build, no downloaded binaries, language strings come from CASC.
const layouts = {
  "TransmogIllusion": "DCE032AF $id$ID<32> UnlockConditionID<32> TransmogCost<32> SpellItemEnchantmentID<32> Flags<32>",
  "SpellItemEnchantment": "952B72B2 $noninline,id$ID<32> Name_lang HordeName_lang Duration<32> Charges<32> Effect<32>[3] EffectPointsMin<32>[3] EffectArg<u32>[3] Flags<32> EffectScalingPoints[3] ScalingClass<32> ScalingClassRestricted<32> Condition_ID<32> RequiredSkillID<32> RequiredSkillRank<32> MinLevel<32> MaxLevel<32> IconFileDataID<32> ItemLevelMin<32> ItemLevelMax<32> TransmogUseConditionID<32> TransmogCost<32> ItemSquishEraID<32> ItemVisual<u16> ItemLevel<u16>",
  "PlayerCondition": "1D743D99 $noninline,id$ID<32> Failure_description_lang MinLevel<u16> MaxLevel<u16> ClassMask<32> SkillLogic<u32> LanguageID<32> MinLanguage<u8> MaxLanguage<32> MaxFactionID<u16> MaxReputation<u8> ReputationLogic<u32> CurrentPvpFaction<8> PvpMedal<u8> PrevQuestLogic<u32> CurrQuestLogic<u32> CurrentCompletedQuestLogic<u32> SpellLogic<u32> ItemLogic<u32> ItemFlags<32> AuraSpellLogic<u32> WorldStateExpressionID<u16> WeatherID<32> PartyStatus<u8> LifetimeMaxPVPRank<8> AchievementLogic<u32> Gender<8> NativeGender<8> AreaLogic<u32> LfgLogic<u32> CurrencyLogic<u32> QuestKillID<32> QuestKillLogic<u32> MinExpansionLevel<8> MaxExpansionLevel<8> MinAvgItemLevel<32> MaxAvgItemLevel<32> MinAvgEquippedItemLevel<u16> MaxAvgEquippedItemLevel<u16> PhaseUseFlags<32> PhaseID<u16> PhaseGroupID<u32> Flags<32> ChrSpecializationIndex<8> ChrSpecializationRole<8> ModifierTreeID<u32> PowerType<8> PowerTypeComp<u8> PowerTypeValue<8> MovementFlags<32> WeaponSubclassMask<32> MaxGuildLevel<u8> MinGuildLevel<u8> MaxExpansionTier<8> MinExpansionTier<8> MinPVPRank<8> MaxPVPRank<8> ContentTuningID<32> CovenantID<32> TraitNodeEntryLogic<u32> SkillID<u16>[4] MinSkill<u16>[4] MaxSkill<u16>[4] MinFactionID<u32>[3] MinReputation<u8>[3] PrevQuestID<32>[4] CurrQuestID<32>[4] CurrentCompletedQuestID<32>[4] SpellID<32>[4] ItemID<32>[4] ItemCount<u32>[4] Explored<u16>[2] Time<u32>[2] AuraSpellID<32>[4] AuraStacks<u8>[4] Achievement<u32>[4] AreaID<u16>[4] LfgStatus<u8>[4] LfgCompare<u8>[4] LfgValue<u32>[4] CurrencyID<u32>[4] CurrencyCount<u32>[4] QuestKillMonster<u32>[6] RaceMasks<32>[2] TraitNodeEntryID<32>[4] TraitNodeEntryMinRank<u16>[4] TraitNodeEntryMaxRank<u16>[4]",
  "ItemVisuals": "4D7EF22C $noninline,id$ID<32> SpellVisualKitId1<32> SpellVisualKitId2<32> ModelFileID<32>[5]",
  "ItemVisualsXEffect": "62F4C094 $noninline,id$ID<32> AttachmentID<8> DisplayWeaponSubclassID<8> SpellVisualKitID<32> AttachmentModelFileID<32> Scale $noninline,relation$ItemVisualsID<32>",
  "ItemEffect": "4CA77678 $noninline,id$ID<32> LegacySlotIndex<u8> TriggerType<u8> Charges<16> CoolDownMSec<32> CategoryCoolDownMSec<32> SpellCategoryID<u16> SpellID<32> ChrSpecializationID<u16> PlayerConditionID<32>",
  "ItemXItemEffect": "96F083AD $noninline,id$ID<32> ItemEffectID<32> $noninline,relation$ItemID<32>",
  "SpellEffect": "5362E3D4 $noninline,id$ID<32> EffectAura<16> DifficultyID<16> EffectIndex<32> Effect<u32> EffectAmplitude EffectAttributes<32> EffectAuraPeriod<32> EffectBonusCoefficient EffectChainAmplitude EffectChainTargets<32> EffectItemType<32> EffectMechanic<32> EffectPointsPerResource EffectPos_facing EffectRealPointsPerLevel EffectTriggerSpell<32> BonusCoefficientFromAP PvpMultiplier Coefficient Variance ResourceCoefficient GroupSizeBasePointsCoefficient EffectBasePointsF ScalingClass<32> Node__Field_12_0_0_63534_001<32> EffectMiscValue<32>[2] EffectRadiusIndex<u32>[2] EffectSpellClassMask<32>[4] ImplicitTarget<16>[2] $noninline,relation$SpellID<32>",
  "Achievement": "6FC5281B Description_lang Title_lang Reward_lang $id$ID<32> Instance_ID<16> Faction<8> Supercedes<32> Category<16> Minimum_criteria<8> Points<8> Flags<32> $relation$Ui_order<16> IconFileID<32> RewardItemID<32> Criteria_tree<u32> Shares_criteria<16> CovenantID<32> HiddenBeforeDisplaySeason<32> LegacyAfterTimeEvent<32>"
};
function schema(line) {
  const [hash,...fields] = line.split(' ');
  const columns = fields.map(f=>{
    const name = f.replace(/^\$.+?\$/,'').split(/[<[]/)[0];
    const type = f.includes('<') ? 'int' : name.endsWith('_lang') ? 'locstring' : 'float';
    return type+' '+name;
  });
  return ['COLUMNS',...columns,'','LAYOUT '+hash,'BUILD '+BUILD,...fields,''].join('\n');
}
async function reader(localSource) {
  const source = localSource || await openLocal();
  const db = tableReader(source);
  const BufferWrapper = require(path.join(SRC,'buffer.js'));
  source.cache.getFile = async file=>{
    if (file==='ItemSparse.dbd') {
      return new BufferWrapper(fs.readFileSync(path.join(root,'scripts/decor/out/room-data',file)));
    }
    const key = path.basename(file,'.dbd');
    assert(Object.hasOwn(layouts,key), 'Unknown table '+key);
    return new BufferWrapper(Buffer.from(schema(layouts[key])));
  };
  return {source,read:async name=>(await db(name)).getAllRows()};
}
const distinct = rows=>[...new Set(rows.filter(id=>Number.isSafeInteger(id)&&id>0))];
const unlockClasses = new Map([[8,'潜行者'],[32,'死亡骑士'],[64,'萨满祭司']]);
function add(index,key,value) {
  if (!index.has(key)) index.set(key,[]);
  index.get(key).push(value);
}

// A teaching item can grant multiple appearances. Never infer an item ID from an
// enchantment, an icon, a spell number, a visual or a fuzzy match on a name.
async function teachingItems(read) {
  const spells = new Map(), byIllusion = new Map();
  const itemEffects = await read('ItemEffect');
  for (const x of (await read('ItemXItemEffect')).values()) {
    const spell = itemEffects.get(x.ItemEffectID)?.SpellID;
    if (spell>0) add(spells,spell,x.ItemID);
  }
  const sparse = await read('ItemSparse');
  for (const q of (await read('SpellEffect')).values()) {
    if (q.Effect!==276 || !spells.has(q.SpellID)) continue;
    const target = q.EffectMiscValue[0];
    for (const id of spells.get(q.SpellID)) {
      const name = sparse.get(id)?.Display_lang;
      if (!name) continue;
      // This local row says 钉刺之尘 but references 能量洪流. Defer to live verification.
      if (id===171363 && q.SpellID===308594 && target===14) continue;
      if (!byIllusion.get(target)?.some(i=>i.id===id)) add(byIllusion,target,{id,name,spellId:q.SpellID});
    }
  }
  return byIllusion;
}

async function extract(read) {
  const transmog = await read('TransmogIllusion'), enchant = await read('SpellItemEnchantment');
  const visuals = await read('ItemVisuals'), effects = [...(await read('ItemVisualsXEffect')).values()];
  const conditions = await read('PlayerCondition'), achievements = await read('Achievement');
  const teaching = await teachingItems(read);
  assert.equal(transmog.size,93);
  const illusions = [];
  for (const [id,x] of transmog) {
    const enchantId = x.SpellItemEnchantmentID;
    const e = enchant.get(enchantId);
    if (id===100 || id===34) {
      assert.equal(e.Name_lang,id===100 ? 'Internal Testing Visual Enchant' : '隐藏武器附魔');
      continue;
    }
    const name = e.Name_lang, icon = e.IconFileDataID, visualId = e.ItemVisual;
    assert(name && icon>0 && visualId>0, 'Missing appearance metadata '+id);
    const v = visuals.get(visualId), attachments = effects.filter(r=>r.ItemVisualsID===visualId);
    const models = distinct([...v.ModelFileID,...attachments.map(r=>r.AttachmentModelFileID)]);
    const kits = distinct([v.SpellVisualKitId1,v.SpellVisualKitId2,...attachments.map(r=>r.SpellVisualKitID)]);
    const items = (teaching.get(id)||[]).sort((a,b)=>a.id-b.id);
    const conditionId = x.UnlockConditionID, c = conditions.get(conditionId);
    const titles = distinct(c?.Achievement||[]).map(k=>achievements.get(k)?.Title_lang).filter(Boolean);
    const clue = c?.Failure_description_lang || (titles.length ? '成就：'+titles.join('、')
      : items.length ? '学习物品：'+items.map(t=>t.name).join('、')
      : conditionId ? '获取方式待核实' : '客户端未列出额外解锁条件');
    const classMask = c?.ClassMask||0;
    assert(!classMask || unlockClasses.has(classMask), 'Unknown class condition '+classMask);
    const source = classMask ? clue+' · 解锁职业：'+unlockClasses.get(classMask) : clue;
    illusions.push({id,name,icon,enchantId,visualId,items,source,models,kits,conditionId,classMask});
  }
  illusions.sort((a,b)=>a.id-b.id);
  assert.equal(illusions.length,91);
  assert.equal(new Set(illusions.map(r=>r.enchantId)).size,91);
  assert.equal(distinct(illusions.map(r=>r.visualId)).length,90);
  assert.equal(distinct(illusions.map(r=>r.icon)).length,79);
  assert.equal(illusions.filter(r=>r.items.length).length,70);
  const itemIds = distinct(illusions.flatMap(r=>r.items.map(t=>t.id)));
  assert.equal(itemIds.length,56);
  assert(!itemIds.includes(171363));
  assert(illusions.every(r=>r.models.length || r.kits.length));
  assert.equal(illusions.find(i=>i.id===6)?.items[0]?.id,138797);
  assert.deepEqual(illusions.filter(i=>i.visualId===651).map(i=>i.items[0]?.id),[220765,250776]);
  return {build:BUILD,illusions};
}

async function checkIcons(source,icons,write) {
  const pack = path.join(process.env.LOCALAPPDATA,'WoWButler','preview','req228',BUILD);
  outsideCheckout(root,fs.realpathSync.native(pack));
  const folder = path.join(pack,'illusions');
  if (write) fs.mkdirSync(folder,{recursive:true});
  outsideCheckout(root,fs.realpathSync.native(folder));
  const digest = createHash('sha256');
  let total = 0;
  for (const id of icons.sort((a,b)=>a-b)) {
    const {bytes} = await encode(source,id);
    const file = path.join(folder,id+'.webp');
    if (write && !fs.existsSync(file)) fs.writeFileSync(file,bytes,{flag:'wx'});
    assert(bytes.equals(fs.readFileSync(file)), 'Mismatched icon '+id);
    digest.update(String(id)+':').update(bytes);
    total += bytes.length;
  }
  console.log({icons:icons.length,total,sha256:digest.digest('hex')});
}

async function main() {
  const write = process.argv.includes('--write');
  const {source,read} = await reader(), data = await extract(read), rows = data.illusions;
  const filename = path.join(__dirname,'illusions.json');
  console.log({count:rows.length, names:new Set(rows.map(i=>i.name)).size,
    visuals:distinct(rows.map(i=>i.visualId)).length, withTeachingItem:rows.filter(i=>i.items.length).length,
    items:distinct(rows.flatMap(i=>i.items.map(t=>t.id))).length, models:distinct(rows.flatMap(i=>i.models)).length,
    hasModel:rows.filter(i=>i.models.length).length,hasKit:rows.filter(i=>i.kits.length).length});
  if (process.argv.includes('--icons')) await checkIcons(source,distinct(rows.map(i=>i.icon)),write);
  if (write) fs.writeFileSync(filename,JSON.stringify(data)+'\n');
  assert.deepEqual(JSON.parse(fs.readFileSync(filename,'utf8')),data);
}
module.exports = {reader,extract};
if (require.main===module) main().catch(error=>{console.error(error);process.exitCode=1;});
