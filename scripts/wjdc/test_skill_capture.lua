-- 合成数据、时钟及事件。只供 test_skill_capture.py 在离线 Lua 5.1 中使用。
local g = GameSim
local secret = {}
local s = {class=1, spec=71, race=1, level=90, spell=13, book=13,
           reads=0, bookReads=0, ids={}, times={}, unsafe=0, wrong=0}
g.skills = s
function issecretvalue(v) return v == secret end
function issecrettable(t) return t.secretTable == true end
function UnitRace() return "人类","Human",s.race end
function UnitClass() return "战士","WARRIOR",s.class end
function UnitLevel() return s.level end
function UnitEffectiveLevel() return s.effective or s.level end
function UnitCastingInfo() return s.casting end
function UnitChannelInfo() return s.channel end
C_SpecializationInfo = {
  GetSpecialization = function() return 1 end,
  GetSpecializationInfo = function() return s.spec end
}
Enum = {SpellBookSpellBank={Player=0}, SpellBookItemType={Spell=1}}
C_LevelLink = {IsSpellLocked=function() return not not s.locked end}
C_Spell = {GetSpellLevelLearned=function(id)
  s.reads = s.reads+1
  if s.broken then error("inaccessible") end
  if s.secretSpell then return secret end
  return s.spell
end}
C_SpellBook = {
  FindSpellBookSlotForSpell=function(id,hidden,flyout,future,off)
    if hidden ~= false or flyout ~= false or future ~= false or off ~= false then s.wrong = s.wrong + 1 end
    table.insert(s.ids,id)
    table.insert(s.times, g.now)
    if g.combat or g.fighting or g.group or g.raid or g.instance or g.boss or g.moving or g.dead
       or g.vehicle or g.taxi or g.journal or g.loading or not g.resting or WJDCShared.busy()
       or s.casting or s.channel or (s.effective and s.effective ~= s.level) then s.unsafe=s.unsafe+1 end
    if s.unknown or (s.slots and not s.slots[id]) then return end
    if s.secretSlot then return secret,0 end
    s.id = id
    return 14,s.pet and 1 or 0
  end,
  GetSpellBookItemInfo=function(slot,bank)
    if slot~=14 or bank~=0 then s.wrong=s.wrong+1 end
    return {itemType=s.future and 2 or 1, isOffSpec=not not s.off,
            spellID=s.override or (s.secretId and secret or s.id),
            actionID=s.base or s.id, secretTable=s.secretInfo}
  end,
  IsSpellKnown=function(id,bank) return not s.unlearned end,
  GetSpellBookItemLevelLearned=function(slot,bank)
    if slot~=14 or bank~=0 then s.wrong=s.wrong+1 end
    s.bookReads=s.bookReads+1
    return s.secretBook and secret or s.book
  end,
  GetCurrentLevelSpells=function(level)
    if s.noList then return end
    if s.listError then error("list unavailable") end
    if level~=s.book then s.wrong=s.wrong+1 end
    return {444, s.id}
  end,
}
function s.skipJournal()
  WJDCAutoDump={meta={automatic=true}}
  WJDCAutoState={success=GetServerTime(), build="12.1.7."..g.build, enabled=true}
end
