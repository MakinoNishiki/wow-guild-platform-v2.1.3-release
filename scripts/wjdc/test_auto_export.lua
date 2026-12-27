-- 仅供离线测试。模拟游戏 API 和帧时钟，插件按真实 TOC 加载，不替换其内部函数。
local frames, queue = {}, {}
local g = {
  now = 0, epoch = 1797782400, build = "71586", locale = "zhCN", resting = true,
  reads = 0, writes = 0, loads = 0, chats = {}, characterReads = 0,
  diff = 15, class = 1, spec = 71, slot = 3, perBoss = 5, tier = 8,
  tips = 0, maxTips = 0, seenDungeon = false,
}
GameSim = g
SlashCmdList = {}
WOW_PROJECT_ID, WOW_PROJECT_MAINLINE = 1, 1
DEFAULT_CHAT_FRAME = { AddMessage = function(_, s) table.insert(g.chats, s) end }
function GetTime() return g.now end
function GetServerTime() return g.epoch + math.floor(g.now) end
time = GetServerTime
function date(format, when) return os.date("!" .. format, when or time()) end
function GetBuildInfo() return "12.1.7", g.build, nil, 120107 end
function GetLocale() return g.locale end
function GetCurrentRegion() return 5 end
function IsInInstance() return not not g.instance, g.instance and "party" or "none" end
function IsInRaid() return not not g.raid end
function IsInGroup() return not not g.group end
function IsResting() return g.resting end
function InCombatLockdown() return not not g.combat end
function UnitAffectingCombat() return not not g.fighting end
function IsEncounterInProgress() return not not g.boss end
function IsPlayerInWorld() return not g.loading end
function UnitIsDeadOrGhost() return not not g.dead end
function UnitOnTaxi() return not not g.taxi end
function UnitInVehicle() return not not g.vehicle end
function GetUnitSpeed() return g.moving and 7 or 0 end
function UnitName() g.characterReads = g.characterReads + 1; return "模拟角色" end
function GetRealmName() return "模拟服务器" end
function UnitFactionGroup() return "Alliance" end
function UnitRace() return "人类" end
function UnitClass() return "战士", "WARRIOR" end
function UnitLevel() return 90 end
function GetAverageItemLevel() return 300, 300 end
function GetGuildInfo() return nil end

-- After(0) 在下一帧执行。支持停在任意一次回调前模拟进本、开怪等。
C_Timer = {}
function C_Timer.NewTimer(seconds, fn)
  local timer = { at = g.now + math.max(seconds, 1/60), fn = fn }
  function timer:Cancel() self.cancelled = true end
  function timer:IsCancelled() return not not self.cancelled end
  table.insert(queue, timer)
  return timer
end
function C_Timer.After(seconds, fn) C_Timer.NewTimer(seconds, fn) end
function g.advance(seconds, stop)
  local finish = g.now + seconds
  for n = 1, 30000 do
    if stop and stop() then return end
    local index
    for i, timer in ipairs(queue) do
      if timer.at <= finish and (not index or timer.at < queue[index].at) then index = i end
    end
    if not index then g.now = finish; return end
    local timer = table.remove(queue, index)
    g.now = timer.at
    g.tips = 0
    if not timer.cancelled then timer.fn(timer) end
    g.maxTips = math.max(g.maxTips, g.tips)
  end
  error("回调未收敛")
end
function g.fire(event, ...)
  for _,frame in ipairs(frames) do
    if frame[event] then frame.OnEvent(frame, event, ...) end
  end
end
function g.login()
  g.fire("ADDON_LOADED", "WoWButlerExporter")
  g.fire("PLAYER_LOGIN")
  g.fire("PLAYER_ENTERING_WORLD", true, false)
end
function g.command(cmd) SlashCmdList.WJDC(cmd) end
function g.activity() return g.reads, g.writes, g.loads end
function g.filters() return g.diff, g.class, g.spec, g.slot, g.tier end

local lines = {}
function CreateFrame(kind, name)
  local frame = {}
  if kind == "GameTooltip" then
    function frame:SetOwner() end
    function frame:NumLines() return #lines end
    function frame:ClearLines() lines = {} end
    function frame:SetHyperlink(link)
      g.reads = g.reads + 1
      local diff = tonumber(link:match(":(%d+)$"))
      if diff ~= 0 then g.tips = g.tips + 1 end
      lines = {"物品等级 " .. (300 + diff), "+40 力量", "+50 急速", "装备：模拟效果"}
      for i,text in ipairs(lines) do
        _G[name .. "TextLeft" .. i] = {GetText = function() return text end}
      end
    end
    function frame:SetItemByID(id) self:SetHyperlink("item:" .. id .. ":0") end
  else
    table.insert(frames, frame)
    function frame:RegisterEvent(event) self[event] = true end
    function frame:UnregisterEvent(event) self[event] = nil end
    function frame:SetScript(key, fn) self[key] = fn end
  end
  return frame
end
EncounterJournal = {IsShown = function() return not not g.journal end}
C_AddOns = {
  IsAddOnLoaded = function() return g.loaded end,
  LoadAddOn = function(name)
    assert(name == "Blizzard_EncounterJournal")
    g.loads = g.loads + 1
    g.loaded = true
    return true
  end,
}
local instance, boss
local function name(id) return "模拟副本" .. id end
function EJ_GetCurrentTier() g.reads = g.reads + 1; return g.tier end
function EJ_GetNumTiers() return 12 end
function EJ_SelectTier(id) g.tier = id; g.writes = g.writes + 1 end
function EJ_GetDifficulty() return g.diff end
function EJ_SetDifficulty(n) g.diff = n; g.writes = g.writes + 1 end
function EJ_GetLootFilter() return g.class, g.spec end
function EJ_SetLootFilter(c,s) g.class, g.spec = c, s; g.writes = g.writes + 1 end
function EJ_ResetLootFilter() EJ_SetLootFilter(0,0) end
function EJ_GetInstanceByIndex(i, raid)
  g.reads = g.reads + 1
  g.sampledTier = g.tier
  if not raid then g.seenDungeon = true end
  local id = raid and i + 100 or i
  if i <= (raid and 4 or 8) then return id, name(id) end
end
function EJ_SelectInstance(id) instance = id; g.writes = g.writes + 1 end
function EJ_GetInstanceInfo() return name(instance) end
function EJ_IsValidInstanceDifficulty() return true end
function EJ_GetEncounterInfoByIndex(i, id)
  if i == 1 then return "模拟首领"..id, nil, id + 1000 end
end
function EJ_SelectEncounter(id) boss = id; g.writes = g.writes + 1 end
function EJ_IsLootListOutOfDate() return false end
C_EncounterJournal = {}
function C_EncounterJournal.GetLootInfoByIndex(index)
  g.reads = g.reads + 1
  if index > g.perBoss or g.noLoot then return end
  local id = boss * 10 + index
  return {itemID = id, encounterID = boss, link = "item:" .. id .. ":" .. g.diff}
end
function C_EncounterJournal.GetSlotFilter() return g.slot end
function C_EncounterJournal.SetSlotFilter(s) g.slot = s; g.writes = g.writes + 1 end
function C_EncounterJournal.ResetSlotFilter() C_EncounterJournal.SetSlotFilter(15) end
INVTYPE_HAND = "手部"
C_Item = {}
function C_Item.IsItemDataCachedByID() return not g.cold end
function C_Item.GetItemInfo(id)
  g.reads = g.reads + 1
  return "测试装备" .. id, "item:" .. id .. ":0", 4, 300, 90, "护甲", "板甲", 1, "INVTYPE_HAND", 1234
end
Item = {}
function Item:CreateFromItemID(id)
  return {ContinueOnItemLoad = function(_,fn) g.pending = fn end}
end
function g.waitCold()
  g.cold = true
  g.advance(150, function() return g.pending ~= nil end)
  assert(g.pending, "未停在物品缓存等待点")
  g.cold = false
end
function g.waitPhase(key)
  g.advance(150, function() return g[key] and g[key] ~= 0 end)
  assert(g[key] and g[key] ~= 0, "未进入指定阶段")
end
