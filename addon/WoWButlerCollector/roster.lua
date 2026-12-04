-- A roster is a point-in-time copy. Inspection results belong only to the unit
-- and capture that requested them. Nothing here changes a player's group.
local API = WBC_Collector
local CSI = C_SpecializationInfo or {}
local panel, active, inspecting
local changed = function() end

local function public(v)
  if issecretvalue and issecretvalue(v) then return nil end
  return v
end
local function read(fn, ...)
  if not fn then return end
  local ok, a, b, c = pcall(fn, ...)
  if ok then return public(a), public(b), public(c) end
end
local function records()
  WoWButlerCollectorSettings.rosters = WoWButlerCollectorSettings.rosters or {}
  return WoWButlerCollectorSettings.rosters
end
local function rosterIdentity(index)
  local unit = "raid" .. index
  local rosterName, _, group = read(GetRaidRosterInfo, index)
  local name, realm = read(UnitFullName, unit)
  local fallbackName, fallbackRealm
  if rosterName then fallbackName, fallbackRealm = rosterName:match("^([^%-]+)%-(.+)$") end
  name = name or fallbackName or rosterName
  if not realm or realm == "" then realm = fallbackRealm or read(GetNormalizedRealmName) end
  local _, classFile = read(UnitClass, unit)
  if not classFile then
    local ok, _, _, _, _, _, file = pcall(GetRaidRosterInfo, index)
    if ok then classFile = public(file) end
  end
  if not name or name == "" or name == UNKNOWNOBJECT or not realm or realm == "" or not group then return end
  return {name=name, realm=realm, classFile=classFile, group=group}
end
local function specID(value)
  if type(value) == "number" and value > 0 then return value end
end
local function invariant(job)
  return inspecting == job and not InCombatLockdown() and not (InspectFrame and InspectFrame:IsShown())
end
local function stop()
  inspecting = nil
end
local function stillSame(entry)
  local guid = read(UnitGUID, entry.unit)
  if not guid or guid ~= entry.guid then return false end
  local now = rosterIdentity(entry.index)
  return now and now.name == entry.row.name and now.realm == entry.row.realm
end
local function nextUnit(job)
  if inspecting ~= job then return end
  if invariant(job) then
    while job.index < #job.queue do
      job.index = job.index + 1
      local e = job.queue[job.index]
      if not e.row.specId and stillSame(e) and read(UnitIsConnected, e.unit) and read(CanInspect, e.unit) then
        job.pending = e
        local attempt = job.pass
        if pcall(NotifyInspect, e.unit) then
          C_Timer.After(5, function()
            if inspecting == job and job.pass == attempt and job.pending == e then
              job.pending = nil
              nextUnit(job)
            end
          end)
          return
        end
        job.pending = nil
      end
    end
    if job.pass == 1 then
      for _, e in ipairs(job.queue) do
        if not e.row.specId and stillSame(e) and read(UnitIsConnected, e.unit) then
          job.index, job.pass = 0, 2
          C_Timer.After(2, function() nextUnit(job) end)
          return
        end
      end
    end
  end
  stop()
  changed()
end

local events = CreateFrame("Frame")
events:RegisterEvent("INSPECT_READY")
events:RegisterEvent("PLAYER_REGEN_DISABLED")
events:SetScript("OnEvent", function(_, event, guid)
  if event == "PLAYER_REGEN_DISABLED" then
    stop()
    if panel then panel:Hide() end
    return
  end
  local job = inspecting
  if not job or not job.pending or public(guid) ~= job.pending.guid then return end
  local e = job.pending
  job.pending = nil
  if invariant(job) and stillSame(e) then
    e.row.specId = specID(read(CSI.GetInspectSpecialization or GetInspectSpecialization, e.unit))
  end
  changed()
  C_Timer.After(2, function() nextUnit(job) end)
end)

local function capture()
  stop()
  if InCombatLockdown() then return nil, "请在脱战后读取团队。" end
  if not IsInRaid() then return nil, "请先组成团队，或选择下方已保存的阵容。" end
  local rows, seen, queue = {}, {}, {}
  for i=1, GetNumGroupMembers() do
    local unit, row = "raid" .. i, rosterIdentity(i)
    if not row then return nil, "部分角色身份暂不可读，请稍后重新读取。" end
    local key = row.name .. "-" .. row.realm
    if seen[key] then return nil, "团队正在变化，请重新读取。" end
    seen[key] = true
    rows[i] = row
    if read(UnitIsUnit, unit, "player") then
      local spec = read(CSI.GetSpecialization or GetSpecialization)
      if spec then row.specId = specID(read(CSI.GetSpecializationInfo or GetSpecializationInfo, spec)) end
    else
      local guid = read(UnitGUID, unit)
      if guid then queue[#queue + 1] = {unit=unit, index=i, guid=guid, row=row} end
    end
  end
  if #rows == 0 then return nil, "当前团队没有可读角色，请重新读取。" end
  local snapshot = {roster=rows, savedAt=time()}
  if C_Timer and NotifyInspect and #queue > 0 then
    local job = {queue=queue, index=0, pass=1}
    inspecting = job
    nextUnit(job)
  end
  return snapshot
end

local function copyRows(rows)
  local out = {}
  for i,r in ipairs(rows) do
    out[i] = {name=r.name, realm=r.realm, classFile=r.classFile, specId=r.specId, group=r.group}
  end
  return out
end
local function currentMatches(snapshot)
  if InCombatLockdown() or not IsInRaid() or GetNumGroupMembers() ~= #snapshot.roster then return false end
  for i, previous in ipairs(snapshot.roster) do
    local row = rosterIdentity(i)
    if not row or row.name ~= previous.name or row.realm ~= previous.realm or row.group ~= previous.group then return false end
  end
  return true
end
local function rosterNames()
  local names = {}
  for name in pairs(records()) do names[#names+1] = name end
  table.sort(names)
  return names
end

local function makePanel()
  local f = CreateFrame("Frame", "WoWButlerRosterPanel", UIParent, "BasicFrameTemplateWithInset")
  f:SetSize(600, 416)
  f:SetPoint("CENTER")
  f:SetFrameStrata("DIALOG")
  f:SetClampedToScreen(true)
  f:EnableMouse(true)
  f:SetMovable(true)
  f:RegisterForDrag("LeftButton")
  f:SetScript("OnDragStart", f.StartMoving)
  f:SetScript("OnDragStop", f.StopMovingOrSizing)
  f:SetScript("OnHide", stop)
  table.insert(UISpecialFrames, "WoWButlerRosterPanel")
  local function label(name, x, y, width)
    local text = f:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
    text:SetPoint("TOPLEFT", f, "TOPLEFT", x, y)
    text:SetWidth(width)
    text:SetJustifyH("LEFT")
    text:SetText(name)
    return text
  end
  local function button(text, x, y, width, click)
    local b = CreateFrame("Button", nil, f, "UIPanelButtonTemplate")
    b:SetPoint("TOPLEFT", f, "TOPLEFT", x, y)
    b:SetSize(width, 26)
    b:SetText(text)
    b:SetScript("OnClick", click)
    return b
  end
  label("魔兽管家 · 团队阵容", 18, -6, 300)
  local status = label("", 20, -85, 556)
  local scroll = CreateFrame("ScrollFrame", nil, f, "UIPanelScrollFrameTemplate")
  scroll:SetPoint("TOPLEFT", 20, -113)
  scroll:SetSize(526, 166)
  local content = CreateFrame("Frame", nil, scroll)
  content:SetSize(520, 166)
  scroll:SetScrollChild(content)
  local names = content:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
  names:SetPoint("TOPLEFT")
  names:SetWidth(512)
  names:SetJustifyH("LEFT")
  label("阵容名称", 20, -305, 85)
  local input = CreateFrame("EditBox", nil, f, "InputBoxTemplate")
  input:SetPoint("TOPLEFT", f, "TOPLEFT", 109, -296)
  input:SetSize(245, 28)
  input:SetMaxLetters(40)
  input:SetAutoFocus(false)
  input:SetScript("OnEscapePressed", input.ClearFocus)
  local message = label("", 20, -378, 555)
  local selected, save, export, remove, dropdown
  local function ready()
    if not active then return false end
    if inspecting then return false end
    if not selected and not currentMatches(active) then
      message:SetText("团队成员或小队位置已变化，请先重新读取当前团队。")
      return false
    end
    return true
  end
  local function selectSnapshot(name)
    stop()
    selected, active = name, records()[name]
    input:SetText(name)
    message:SetText("")
    changed()
  end
  changed = function()
    local rows = active and active.roster or {}
    local known, groups = 0, {}
    for _,r in ipairs(rows) do
      if r.specId then known = known + 1 end
      groups[r.group] = groups[r.group] or {}
      table.insert(groups[r.group], r.name)
    end
    local lines = {}
    for i=1,8 do
      if groups[i] then lines[#lines+1] = i .. " 队   " .. table.concat(groups[i], "、") end
    end
    names:SetText(table.concat(lines, "\n"))
    content:SetHeight(math.max(166, names:GetStringHeight() + 4))
    local progress = ""
    if inspecting then
      progress = inspecting.pass == 2 and " · 正在重试未读队友" or " · 正逐人读取，请保持窗口开启"
    elseif known < #rows then
      progress = " · 待确认 " .. (#rows - known) .. " 人"
    end
    status:SetText(#rows > 0 and string.format("%s · %d 人 · 专精已读 %d/%d%s",
      selected or "当前团队", #rows, known, #rows, progress) or "尚未载入团队")
    save:SetEnabled(#rows > 0 and not inspecting)
    export:SetEnabled(#rows > 0 and not inspecting)
    remove:SetEnabled(selected ~= nil)
    dropdown:SetText(selected or "选择已保存阵容")
  end
  local function loadCurrent()
    selected = nil
    local err
    active, err = capture()
    input:SetText(date("%m-%d") .. " 开荒团")
    message:SetText(err or "读取结束即可保存或复制。仍有待确认时，可集合后重新读取，或在网页补选。")
    changed()
  end
  f.LoadCurrent = loadCurrent
  button("读取当前团队", 20, -42, 136, loadCurrent)
  dropdown = CreateFrame("DropdownButton", nil, f, "WowStyle1DropdownTemplate")
  dropdown:SetPoint("TOPLEFT", f, "TOPLEFT", 168, -42)
  dropdown:SetWidth(228)
  dropdown:SetupMenu(function(_, root)
    local items = rosterNames()
    if #items == 0 then root:CreateTitle("尚无已保存阵容") end
    for _, name in ipairs(items) do
      root:CreateRadio(name, function(n) return selected == n end, selectSnapshot, name)
    end
  end)
  local function write(name, snapshot)
    records()[name] = snapshot
    selectSnapshot(name)
    message:SetText("已保存，可在重新登录后选取。")
  end
  save = button("保存阵容", 365, -296, 102, function()
    local name = input:GetText():match("^%s*(.-)%s*$")
    if name == "" or name:find("[|%c]") then message:SetText("请填写有效的阵容名称。"); return end
    if not ready() then return end
    local snapshot = {roster=copyRows(active.roster), savedAt=time()}
    if records()[name] then
      StaticPopup_Show("WBC_ROSTER_REPLACE", name, nil, {name=name, snapshot=snapshot})
    else write(name, snapshot) end
  end)
  remove = button("删除", 474, -296, 88, function()
    if selected then
      StaticPopup_Show("WBC_ROSTER_REMOVE", selected, nil, selected)
    end
  end)
  export = button("复制到网页", 20, -337, 160, function()
    if ready() then
      f:Hide()
      API.CopyRoster(active.roster)
    end
  end)
  StaticPopupDialogs["WBC_ROSTER_REPLACE"] = {
    text="覆盖已保存的阵容「%s」？", button1=YES, button2=CANCEL, timeout=0, whileDead=true, hideOnEscape=true,
    OnAccept=function(_, data) if data then write(data.name, data.snapshot) end end,
  }
  StaticPopupDialogs["WBC_ROSTER_REMOVE"] = {
    text="删除已保存的阵容「%s」？", button1=YES, button2=CANCEL, timeout=0, whileDead=true, hideOnEscape=true,
    OnAccept=function(_, name)
      if name then records()[name] = nil end
      if selected == name then active, selected = nil, nil; input:SetText(""); changed() end
    end,
  }
  return f
end

function API.OpenRoster()
  if InCombatLockdown() then print("魔兽管家：请脱战后打开团队阵容。"); return end
  if not panel then panel = makePanel() end
  panel:Show()
  panel.LoadCurrent()
end
