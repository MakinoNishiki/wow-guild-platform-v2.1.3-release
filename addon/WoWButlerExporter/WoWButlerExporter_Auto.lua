-- REQ-236 / 237 · 国服正式服维护端。无 OnUpdate、无弹窗、无网络、无自动重载。
local shared = WJDCShared
local frame = CreateFrame("Frame")
local DAY, LOGIN_DELAY, RETRY, TIMEOUT = 86400, 60, 1800, 300
local world, running, restore, wake, earliest = false, nil, nil, 0, 0
-- BUG-201. A journal cache miss may own its lock for five minutes.
-- Give the independent, short checks the first safe slot on each world entry.
local spellAt, priorityUntil = 0, nil
local settled = {done=true, empty=true, cached=true, partial=true, api=true, unsupported=true}
local function yieldToSpells(s)
  local fields = s.capture
  if not C_SpellBook or not fields then return false end
  if settled[fields.skills] and settled[fields.mechanics] then return false end
  -- Bound the wait even if the spell API never becomes ready. Only reached
  -- after the normal solo/rest/idle checks, never while in combat or a group.
  priorityUntil = priorityUntil or (GetTime() + 75)
  return GetTime() < priorityUntil
end
local poll

local function state()
  if type(WJDCAutoState) ~= "table" then WJDCAutoState = {} end
  if WJDCAutoState.enabled == nil then WJDCAutoState.enabled = true end
  return WJDCAutoState
end

local function build()
  local version, number = GetBuildInfo()
  return version .. "." .. number
end

local function now() return GetServerTime() end

-- 只记本轮固定状态，不能用旧手册样本或存档时间推断本轮曾经采集。
local function mark(field, value)
  if world and WJDCAutoState and WJDCAutoState.capture then
    WJDCAutoState.capture[field] = value
  end
end

-- 检查顺序很重要。战斗和副本内不查询手册、移动或物品。
local function busy()
  if not world then return "loading" end
  if InCombatLockdown() or UnitAffectingCombat("player") then return "combat" end
  if IsInInstance() then return "instance" end
  if IsInGroup() or IsInRaid() then return "group" end
  if IsEncounterInProgress and IsEncounterInProgress() then return "combat" end
  if IsPlayerInWorld and not IsPlayerInWorld() then return "loading" end
  if EncounterJournal and EncounterJournal:IsShown() then return "journal" end
end

local function blocked()
  local reason = busy()
  if reason then return reason end
  if not IsResting() or (UnitIsDeadOrGhost and UnitIsDeadOrGhost("player"))
     or (UnitOnTaxi and UnitOnTaxi("player")) or (UnitInVehicle and UnitInVehicle("player"))
     or not GetUnitSpeed or GetUnitSpeed("player") ~= 0
     or (UnitCastingInfo and UnitCastingInfo("player"))
     or (UnitChannelInfo and UnitChannelInfo("player")) then return "rest" end
  if running and GetTime() - running.start >= TIMEOUT then return "timeout" end
end

local function restoreIfSafe()
  if not restore then return end
  local ok, reason = pcall(busy)
  if not ok then return end
  if reason == "journal" then restore = nil return end
  if reason or shared.busy() then return end
  local action = restore
  restore = nil
  pcall(action)
end

local function schedule(delay)
  wake = wake + 1
  local ticket = wake
  if not world then return end
  C_Timer.After(math.max(1, delay), function()
    if world and ticket == wake then poll() end
  end)
end

local function start(s)
  local job = {start=GetTime(), blocked=blocked}
  s.attempt, s.status, s.reason = now(), "running", "ready"
  s.attemptBuild = build()
  running = job
  job.stop = function(reason, dump)
    if running ~= job then return end
    shared.releaseAuto(job)
    running = nil
    restore = job.restore
    if reason == "journal" then restore = nil end
    if reason ~= "combat" and reason ~= "instance" and reason ~= "group" and reason ~= "leave" then restoreIfSafe() end
    s.reason = reason
    if dump then
      WJDCAutoDump = dump
      s.status, s.success, s.build, s.retry = "done", now(), build(), nil
      schedule(DAY)
      return
    end
    local failed = reason == "timeout" or reason == "incomplete" or reason == "error"
    s.status = not s.enabled and "disabled" or failed and "failed" or "interrupted"
    s.retry = failed and now() + RETRY or nil
    earliest = GetTime() + LOGIN_DELAY
    schedule(LOGIN_DELAY)
  end
  -- 物品缓存回调可能永不返回。截止时只取消这一轮，不解开手动任务的锁。
  C_Timer.After(TIMEOUT, function()
    if running == job then job.stop("timeout") end
  end)
  shared.beginAuto(job)
end

poll = function()
  restoreIfSafe()
  local s = state()
  if not world or running then return end
  if not s.enabled then
    s.status, s.reason = "disabled", "disabled"
    if restore then schedule(30) end
    return
  end
  local clock = now()
  if s.build == build() and type(s.success) == "number" and type(WJDCAutoDump) == "table"
     and WJDCAutoDump.meta and WJDCAutoDump.meta.automatic and not WJDCAutoDump.meta.partial
     and not WJDCAutoDump.meta.abnormal and clock >= s.success and clock - s.success < DAY then
    s.status, s.reason = "done", "ready"
    schedule(DAY - (clock - s.success))
    return
  end
  if s.attemptBuild == build() and type(s.retry) == "number" and s.retry > clock and s.retry - clock <= RETRY then
    schedule(restore and 30 or s.retry - clock)
    return
  end
  local delay = earliest - GetTime()
  if delay > 0 then schedule(delay) return end
  local ok, reason = pcall(blocked)
  if not ok then reason = "error" end
  if not reason and shared.busy() then reason = "manual" end
  if reason then
    s.status, s.reason = "waiting", reason
    schedule(30)
    return
  end
  if yieldToSpells(s) then schedule(15) return end
  start(s)
end

-- 实物与手册独立。只保留本季五件装备的已知升级档，绝不把模板提示当作实物。
local referenceBuild = "12.1.7.71586"
local wanted = {[158367]="使用",[158374]="装备",[159618]="使用",[159644]="装备",[250255]="使用"}
local levels = {}
for _, ilvl in ipairs({295,298,302,305,308,311,315,318,321,324,328,331,334,341}) do levels[ilvl] = true end

local function itemState()
  if type(WJDCItemEvidence) ~= "table" then
    WJDCItemEvidence = {schema=1, addon=shared.version, build=build(), rows={}, status="waiting"}
  end
  return WJDCItemEvidence
end

local function available(value)
  if issecretvalue and issecretvalue(value) then return false end
  return not (type(value) == "table" and issecrettable and issecrettable(value))
end

local function slotID(bag, slot)
  if bag == -1 then return GetInventoryItemID("player", slot) end
  return C_Container.GetContainerItemID(bag, slot)
end

local function slotLink(bag, slot)
  if bag == -1 then return GetInventoryItemLink("player", slot) end
  return C_Container.GetContainerItemLink(bag, slot)
end

-- 一次只查一个目标提示。nil 表示缓存/位置/装等尚不能确认，稍后重试。
local function inspect(bag, slot, id)
  local link = slotLink(bag, slot)
  if not available(link) or not link or tonumber(link:match("item:(%d+)")) ~= id then return end
  local tip
  if bag == -1 then tip = C_TooltipInfo.GetInventoryItem("player", slot)
  else tip = C_TooltipInfo.GetBagItem(bag, slot) end
  if not available(tip) or not tip or not available(tip.lines) or not tip.lines then return end
  if not available(tip.hyperlink) or (tip.hyperlink and tonumber(tip.hyperlink:match("item:(%d+)")) ~= id) then return end

  local ilvl, lines = nil, {}
  for _, line in ipairs(tip.lines) do
    if not available(line) or not available(line.leftText) then return end
    local text = line.leftText
    if text and text ~= "" then
      if text == RETRIEVING_ITEM_INFO then return end
      local plain = shared.stripLineCodes(text:gsub("|c%x%x%x%x%x%x%x%x",""):gsub("|r",""))
      local level = plain:gsub("^物品等级%s*：%s*", "物品等级 ")
      local n = tonumber(level:match("^物品等级%s*:?%s*(%d+)%s*$"))
      if n and ilvl and n ~= ilvl then return end
      ilvl = n or ilvl
      if plain:match("^" .. wanted[id]) then lines[#lines + 1] = plain end
    end
  end
  if not ilvl then return end
  if C_Item and C_Item.GetCurrentItemLevel and ItemLocation then
    local loc
    if bag == -1 then loc = ItemLocation:CreateFromEquipmentSlot(slot)
    else loc = ItemLocation:CreateFromBagAndSlot(bag, slot) end
    local current = C_Item.GetCurrentItemLevel(loc)
    if not available(current) or current ~= ilvl then return end
  end
  local after = slotLink(bag, slot)
  if not available(after) or link ~= after or slotID(bag, slot) ~= id then return end
  if ilvl <= 292 then return true end
  if not levels[ilvl] then return end

  local d = {primary={}, secondary={}, primary_values={}, secondary_values={}, effect=""}
  shared.parseStatLines(lines, d)
  if not d.effect:find("%d") or #d.effect > 2048 or d.effect:find("|")
     or d.effect:find("剩余冷却") or d.effect:find("冷却时间剩余") then return end
  local key = id .. "/" .. ilvl
  local rows = itemState().rows
  local prior = rows[key]
  if not prior then
    rows[key] = {id=id, ilvl=ilvl, effect=d.effect}
  else
    local function normalized(s) return (s:gsub("%s+", ""):gsub("(%d),(%d%d%d)%f[%D]", "%1%2")) end
    if normalized(prior.effect) ~= normalized(d.effect) then prior.conflict = true end
  end
  return "captured"
end

-- 只遍历身上和随身普通背包 0..4，不触碰银行、战团仓库、邮件或其他玩家。
local function slice(job)
  for _ = 1, 6 do
    while job.slot > job.limit do
      job.bag, job.slot = job.bag + 1, 1
      if job.bag > (NUM_BAG_SLOTS or 4) then return true end
      job.limit = C_Container.GetContainerNumSlots(job.bag)
    end
    local bag, slot = job.bag, job.slot
    job.slot = slot + 1
    local id = slotID(bag, slot)
    if not available(id) then
      job.pending = job.pending + 1
    elseif wanted[id] then
      local ok, valid = pcall(inspect, bag, slot, id)
      if not ok or not valid then job.pending = job.pending + 1
      elseif valid == "captured" then job.captured = true end
      return false
    end
  end
  return false
end

local itemTimer, batch, attempt, nextScan = nil, nil, 0, 0
local watch = CreateFrame("Frame")
local itemTick
local function cancelItems()
  if itemTimer then itemTimer:Cancel() itemTimer = nil end
  if batch then itemState().status = "interrupted" batch = nil end
end
local function queueItems(delay)
  if itemTimer then itemTimer:Cancel() end
  itemTimer = C_Timer.NewTimer(delay, function()
    itemTimer = nil
    itemTick()
  end)
end

itemTick = function()
  if not world or not state().enabled then return end
  local ok, reason = pcall(blocked)
  if not ok or reason or running or shared.busy() or restore then
    cancelItems()
    mark("items", not ok and "api" or reason or "busy")
    if reason ~= "combat" and reason ~= "instance" and reason ~= "group" then queueItems(30) end
    return
  end
  if not batch then
    local delay = math.max(earliest, nextScan) - GetTime()
    if delay > 0 then queueItems(delay) return end
    batch = {bag=-1, slot=1, limit=19, pending=0}
    attempt = attempt + 1
  end
  local success, done = pcall(slice, batch)
  if success and not done then queueItems(0.2) return end
  local e = itemState()
  e.addon = shared.version  -- 1.0.31 实物结构不变，续采保留已有实物及冲突
  e.lastScan, e.pending = now(), success and batch.pending or batch.pending + 1
  e.status = e.pending > 0 and "partial" or "done"
  mark("items", e.pending > 0 and "partial" or batch.captured and "done" or "empty")
  batch = nil
  nextScan = GetTime() + 15
  if e.pending > 0 and attempt < 3 then queueItems(15 * attempt) end
end

local function requestItems()
  cancelItems()
  attempt = 0
  if itemState().status ~= "interrupted" then itemState().status = "waiting" end
  mark("items", "delay")
  queueItems(math.max(5, earliest - GetTime() + 1, nextScan - GetTime()))
end
watch:SetScript("OnEvent", requestItems)

-- 在组队、战斗和副本内直接解除背包监听，退出后再合并检查一次。
local function itemContext(stop)
  cancelItems()
  watch:UnregisterEvent("BAG_UPDATE_DELAYED")
  watch:UnregisterEvent("PLAYER_EQUIPMENT_CHANGED")
  if not world then return end
  if not C_Container or not C_TooltipInfo then mark("items", "api") return end
  local e = itemState()
  if e.schema ~= 1 or type(e.rows) ~= "table"
     or (e.addon ~= shared.version and e.addon ~= "1.0.31" and e.addon ~= "1.0.32" and e.addon ~= "1.0.33")
     or e.build ~= referenceBuild or build() ~= referenceBuild then
    e.status = "unsupported" mark("items", "unsupported") return
  end
  if not state().enabled then e.status = "disabled" mark("items","disabled") return end
  if stop then mark("items", stop) return end
  local ok, reason = pcall(busy)
  if not ok or reason == "combat" or reason == "instance" or reason == "group" then
    mark("items", ok and reason or "api") return
  end
  watch:RegisterEvent("BAG_UPDATE_DELAYED")
  watch:RegisterEvent("PLAYER_EQUIPMENT_CHANGED")
  requestItems()
end

local function itemSummary()
  local e = WJDCItemEvidence
  if not e or type(e.rows) ~= "table" then return "" end
  local count = 0
  for _ in pairs(e.rows) do count = count + 1 end
  local labels = {waiting="等待空闲", partial="部分待复查", done="已检查", interrupted="已暂停",
                  disabled="已关闭", unsupported="版本待核对"}
  return " · 实物" .. (batch and "检查中" or labels[e.status] or "等待") .. "，留存 " .. count .. " 档"
end

-- 复用主采集入口的开关、登录延迟与安全检查。强阻断只等事件，不轮询。
local function skillDelay()
  if not world or not state().enabled then return nil, "disabled" end
  local reason = blocked()
  if reason == "combat" or reason == "instance" or reason == "group" then return nil, reason end
  if reason or running or restore or batch or shared.busy() then return 30, reason or "busy" end
  return math.max(0, spellAt - GetTime())
end
local skills = shared.makeSkillScanner and shared.makeSkillScanner(skillDelay, function(reason)
  mark("skills", reason)
end)
local mechanics = shared.makeMechanicScanner and shared.makeMechanicScanner(function()
  local wait, reason = skillDelay()
  if wait and skills and skills.running() then return 15, "busy" end
  return wait, reason
end, function(reason) mark("mechanics", reason) end)
local function skillContext(stop)
  if skills then skills.context(stop) else mark("skills", "api") end
  if mechanics then mechanics.context(stop) else mark("mechanics", "api") end
end

local reasonNames = {
  group="已组队", instance="在副本中", combat="战斗中", journal="正在查看冒险手册",
  rest="等待单人停留在休息区", loading="等待进入世界", disabled="已关闭",
  timeout="上次超时，稍后重试", incomplete="本轮不完整，保留上次记录",
  error="手册暂时不可用，稍后重试", leave="已离开世界", manual="手动操作优先", ready="就绪"
}
shared.autoCommand = function(cmd)
  local s = state()
  if cmd == "off" then
    s.enabled = false
    itemContext("disabled")
    skillContext("disabled")
    if running then running.stop("disabled") end
    s.status, s.reason = "disabled", "disabled"
    if not restore then wake = wake + 1 end
  elseif cmd == "on" then
    s.enabled = true
    itemContext()
    skillContext()
    if s.status == "disabled" then s.status, s.reason = "waiting", "rest" end
    schedule(1)
  elseif cmd ~= "" and cmd ~= "status" then
    DEFAULT_CHAT_FRAME:AddMessage("[wjdc] /wjdc auto on | off | status")
    return
  end
  local text = running and "正在后台读取手册" or s.status == "done" and "本轮已完成" or reasonNames[s.reason] or "等待安全时机"
  local when = type(s.success) == "number" and date("%m-%d %H:%M",s.success) or "暂无"
  DEFAULT_CHAT_FRAME:AddMessage("|cffffd200[wjdc]|r 自动采集" .. (s.enabled and "已开启" or "已关闭")
    .. " · " .. text .. " · 上次完成 " .. when .. itemSummary() .. (skills and skills.summary() or "")
    .. (mechanics and mechanics.summary() or ""))
end

shared.beforeManual = function()
  restoreIfSafe()
  restore = nil
  earliest = GetTime() + LOGIN_DELAY
  spellAt, priorityUntil = earliest + 30, nil
  itemContext()
  skillContext()
end

local stops = {
  PLAYER_REGEN_DISABLED="combat", ENCOUNTER_START="combat", PLAYER_LEAVING_WORLD="leave",
  PLAYER_LOGOUT="leave"
}
frame:SetScript("OnEvent", function(_, event)
  if event == "PLAYER_ENTERING_WORLD" then
    if (WOW_PROJECT_MAINLINE and WOW_PROJECT_ID ~= WOW_PROJECT_MAINLINE)
       or (GetLocale and GetLocale() ~= "zhCN") then return end
    if running then running.stop("leave") end
    world, earliest = true, GetTime() + LOGIN_DELAY
    spellAt, priorityUntil = earliest + 30, nil
    local s = state()
    s.capture = {addon=shared.version, build=build(), skills="delay", items="delay", mechanics="delay"}
    if s.status == "running" then s.status, s.reason = "interrupted", "leave" end
    schedule(LOGIN_DELAY)
    itemContext()
    skillContext()
    return
  end
  if not world then return end
  if event == "TRAIT_CONFIG_UPDATED" or event == "PLAYER_TALENT_UPDATE" then
    if mechanics then mechanics.context(nil, true) end
    return
  end
  if event == "PLAYER_LEVEL_UP" or event == "ACTIVE_PLAYER_SPECIALIZATION_CHANGED" then
    skillContext()
    return
  end
  local stop = stops[event]
  if stop == "leave" then world = false wake = wake + 1 end
  itemContext(stop)
  skillContext(stop)
  if running then
    if stop then running.stop(stop) return end
    local ok, reason = pcall(blocked)
    if not ok or reason then running.stop(ok and reason or "error") end
  elseif restore and not stop then
    restoreIfSafe()
  end
end)
for _, event in ipairs({"PLAYER_ENTERING_WORLD", "PLAYER_LEAVING_WORLD", "PLAYER_LOGOUT",
    "PLAYER_REGEN_DISABLED", "PLAYER_REGEN_ENABLED", "GROUP_ROSTER_UPDATE", "ENCOUNTER_START",
    "PLAYER_UPDATE_RESTING", "ZONE_CHANGED_NEW_AREA", "ENCOUNTER_END",
    "PLAYER_LEVEL_UP", "ACTIVE_PLAYER_SPECIALIZATION_CHANGED", "TRAIT_CONFIG_UPDATED", "PLAYER_TALENT_UPDATE"}) do
  frame:RegisterEvent(event)
end
