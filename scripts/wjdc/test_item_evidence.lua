-- 隔离实物模拟，与手册 API 分开计数。忽略空槽以外的失败由 Python 断言兜底。
local g = GameSim
local t = {worn={}, bags={[0]={},[1]={},[4]={}}, reads=0, unsafe=0, tips=0, tipTimes={}, wrong=0}
g.items = t
NUM_BAG_SLOTS = 4
function t.add(bag,slot,id,level,effect)
  local item = {id=id, level=level, effect=effect, link="|cffa335ee|Hitem:"..id..":0:"..level.."|h[装备]|h|r"}
  local list = bag == -1 and t.worn or t.bags[bag]
  list[slot] = item
  return item
end
local function slotAt(bag,slot)
  t.reads = t.reads + 1
  if g.combat or g.instance or g.raid or g.group or g.moving or not g.resting or g.boss
    or g.loading or g.dead or g.vehicle or g.taxi or g.journal or WJDCShared.busy() then
    t.unsafe = t.unsafe + 1
  end
  if bag == -1 then return t.worn[slot] end
  if bag < 0 or bag > 4 then t.wrong = t.wrong + 1 end
  return t.bags[bag] and t.bags[bag][slot]
end
local function id(bag,slot)
  local row=slotAt(bag,slot)
  return row and row.id
end
local function link(bag,slot)
  local row=slotAt(bag,slot)
  return row and row.link
end
local function tip(bag,slot)
  t.tips = t.tips+1
  table.insert(t.tipTimes,GetTime())
  local row=slotAt(bag,slot)
  if row.cold and row.cold>0 then row.cold=row.cold-1 return end
  if row.broken then error("API 暂不可用") end
  local data={id=row.id,hyperlink=row.link,lines={
    {leftText="物品名"}, {leftText="|cffff8000物品等级 "..row.level.."|r"},
    {leftText="玩家信息不得写入"}, {leftText=row.effect}, {leftText="装备制造者信息"},
  }}
  if row.swap then row.link=row.link..":changed" end
  return data
end
function issecretvalue(v) return v == "保密" end
function issecrettable(v) return v.secret end
C_Container={ GetContainerItemID=id, GetContainerItemLink=link,
  GetContainerNumSlots=function(bag) slotAt(bag,0) return t.bags[bag] and 32 or 0 end }
function GetInventoryItemID(unit,slot) assert(unit=="player") return id(-1,slot) end
function GetInventoryItemLink(unit,slot) assert(unit=="player") return link(-1,slot) end
C_TooltipInfo={GetBagItem=tip,GetInventoryItem=function(unit,slot) assert(unit=="player") return tip(-1,slot) end}
ItemLocation={CreateFromBagAndSlot=function(_,bag,slot) return {bag,slot} end,
              CreateFromEquipmentSlot=function(_,slot) return {-1,slot} end}
function C_Item.GetCurrentItemLevel(loc)
  local row=slotAt(loc[1],loc[2])
  return row.apiLevel or row.level
end
