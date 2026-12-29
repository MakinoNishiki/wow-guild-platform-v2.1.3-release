-- No client calls. Test-only API signatures from the 12.1.7.71586 UI archive.
local g,s = GameSim,GameSim.skills
local m={hero=nil,active={},entries={},defs={},lookup={},examples={},calls={},loads=0,
         tips=0,restricted=false,unsafe=0,config=42,access=0,mods={}}
g.mechanic=m
local secret={}
local old=issecretvalue
function issecretvalue(x) return x==secret or old(x) end
function canaccesstable(x) return not x.blocked end
local function check()
  m.access=m.access+1
  if g.combat or g.fighting or g.raid or g.group or g.instance or g.boss or g.moving or g.dead
     or g.vehicle or g.taxi or g.journal or g.loading or not g.resting or s.casting or s.channel
     or WJDCShared.busy() then m.unsafe=m.unsafe+1 end
end
C_Secrets={ShouldUnitStatsBeSecret=function() check() return m.restricted end}
C_ClassTalents={
  GetActiveConfigID=function() check() return m.config end,
  GetActiveHeroTalentSpec=function() return m.hero end,
}
C_Traits={
  GetStagedChanges=function() if m.staged then return {},{1},{} end end,
  GetNodeInfo=function(config,node) check() return m.active[node] end,
  GetEntryInfo=function(config,entry) return m.entries[entry] end,
  GetDefinitionInfo=function(def) return m.defs[def] end,
}
function m.select(cls,spec,hero)
  s.class,s.spec,m.hero=cls,spec,hero
  m.active,m.entries,m.defs,m.lookup={},{},{},{}
  if not WJDCShared.MechanicTargets.bySpec[spec] then return end
  for _,t in ipairs(WJDCShared.MechanicTargets.bySpec[spec].targets) do
    m.lookup[t.id]=t
    if t.links then
      local n=t.links[#t.links]
      m.active[n[1]]={isVisible=true,activeRank=1,activeEntry={entryID=n[2],rank=1},
                      subTreeActive=true,subTreeID=t.hero}
      m.entries[n[2]]={definitionID=n[3],id=t.id}
      m.defs[n[3]]={spellID=t.id}
    end
  end
end
C_Spell.GetBaseSpell=function(id) check() return m.base or (id==1250273 and 172 or id) end
C_Spell.GetOverrideSpell=function(id) return m.over or id end
C_Spell.GetSpellName=function(id) return m.wrongName and "其他技能" or m.lookup[id].name end
C_Spell.IsSpellDataCached=function(id) return m.uncached~=id end
C_Spell.RequestLoadSpellData=function(id) check() m.loads=m.loads+1 end
C_Spell.GetSpellDescription=function(id)
  check()
  table.insert(m.calls,{id=id,at=g.now})
  if m.broken then error("private error") end
  if m.secretText then return secret end
  if m.blank then return "" end
  return m.examples[id] or "测试条件下效果为10点。"
end
local known=C_SpellBook.IsSpellKnown
C_SpellBook.IsSpellKnown=function(id,bank)
  if m.mods[id]~=nil then return m.mods[id] end
  return known(id,bank)
end
local function tip(id)
  check()
  m.tips=m.tips+1
  if m.noTip or m.blank then return end
  return {secretTable=m.secretTip,blocked=m.blocked,lines={{leftText="不含数值的标题"},
      {leftText=m.secretLine and secret or m.examples[id] or "测试条件下效果为10点。"},
      {leftText="|Hplayer:private-1|h角色|h"},{leftText="Player-123-4"},
      {leftText="private@invalid.123"},{leftText="|T123:16|t"}}}
end
C_TooltipInfo=C_TooltipInfo or {}
C_TooltipInfo.GetSpellBookItem=function(slot,bank) return tip(s.id) end
C_TooltipInfo.GetTraitEntry=function(entry,rank) return tip(m.entries[entry].id) end
C_TooltipInfo.GetSpellByID=function(id) return tip(id) end
Enum.PowerType={Mana=0}
function UnitPowerMax() return 250000 end
function UnitStat() return 901,1104 end
function GetHaste() return 13.1234567 end
function GetMastery() return 20 end
function GetMasteryEffect() return 10,0.5 end
function GetSpellBonusDamage(n) return 1100+n end
function GetSpellBonusHealing() return 1150 end
function UnitAttackPower() return m.secretStat and secret or 2345,33,-1 end
CR_VERSATILITY_DAMAGE_DONE=29
function GetVersatilityBonus() return 0.5 end
function GetCombatRatingBonus() return 5 end
