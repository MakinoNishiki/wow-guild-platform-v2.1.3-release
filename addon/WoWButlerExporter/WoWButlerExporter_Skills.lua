-- REQ-200 · 限国服发行包里未核实的职业/专精技能。无 UI 操作、无联网、无 OnUpdate。
local shared = WJDCShared
local targets = shared.SkillLevelTargets
local DAY, RETRY, STEP = 86400, 1800, 0.25

local function visible(v)
  return not (issecretvalue and issecretvalue(v))
     and not (type(v) == "table" and issecrettable and issecrettable(v))
end

local function positive(n)
  return visible(n) and type(n) == "number" and n > 0 and n % 1 == 0
end

local function identity()
  if not IsResting() or not GetUnitSpeed then return end
  local speed = GetUnitSpeed("player")
  if not visible(speed) or speed ~= 0 then return end
  local casting, channel = UnitCastingInfo("player"), UnitChannelInfo("player")
  if not visible(casting) or not visible(channel) or casting or channel then return end
  local _, _, classId = UnitClass("player")
  local _, _, raceId = UnitRace("player")
  local index = C_SpecializationInfo.GetSpecialization()
  if not positive(index) then return end
  local specId = C_SpecializationInfo.GetSpecializationInfo(index)
  local level, effective = UnitLevel("player"), UnitEffectiveLevel("player")
  if not positive(classId) or not positive(raceId) or not positive(specId)
     or not positive(level) or level > 90 or not positive(effective) or effective ~= level then return end
  return classId, specId, raceId, level
end

local function suitable(classId, specId)
  local ids = {}
  for _, target in ipairs(targets.byClass[classId] or {}) do
    for _, candidate in ipairs(target.specs) do
      if specId == candidate then
        ids[#ids+1] = target.id
        break
      end
    end
  end
  return ids
end

-- 第三路仅查双读数一致的那一级。列表无此 ID 时不作“没有”或“免费习得”推断。
local function confirm(id, level)
  if not C_SpellBook.GetCurrentLevelSpells then return end
  local spells = C_SpellBook.GetCurrentLevelSpells(level)
  if not visible(spells) or type(spells) ~= "table" then return end
  for _, spell in ipairs(spells) do
    if positive(spell) and spell == id then return level end
  end
end

local function inspect(e, id, key, classId, specId, raceId, level)
  -- 不查隐藏/飞出/未来/非当前专精技能，也不把宠物、被替换或临时变体归到基底。
  local slot, bank = C_SpellBook.FindSpellBookSlotForSpell(id, false, false, false, false)
  if not visible(slot) or not visible(bank) then return false end
  if not slot then return true end
  if not positive(slot) or bank ~= Enum.SpellBookSpellBank.Player then return true end
  local info = C_SpellBook.GetSpellBookItemInfo(slot, bank)
  if not visible(info) or type(info) ~= "table" or not visible(info.itemType)
     or not visible(info.isOffSpec) or not visible(info.spellID) or not visible(info.actionID) then return false end
  if info.itemType ~= Enum.SpellBookItemType.Spell or info.isOffSpec ~= false
     or info.spellID ~= id or info.actionID ~= id then return true end
  local known = C_SpellBook.IsSpellKnown(id, bank)
  local locked = C_LevelLink.IsSpellLocked(id)
  if not visible(known) or not visible(locked) then return false end
  if known ~= true or locked ~= false then return true end
  local spell = C_Spell.GetSpellLevelLearned(id)
  local book = C_SpellBook.GetSpellBookItemLevelLearned(slot, bank)
  if not positive(spell) or not positive(book) or spell > level or book > level then return false end
  local current
  if spell == book then
    local ok, result = pcall(confirm, id, spell)
    if ok and positive(result) then current = result end
  end
  local rowKey = id .. "/" .. key
  local prev = e.rows[rowKey]
  if prev and (prev.spellLevel ~= spell or prev.bookLevel ~= book or prev.conflict) then
    prev.conflict = true
    return false
  end
  e.rows[rowKey] = {id=id, classId=classId, specId=specId, raceId=raceId,
    playerLevel=level, spellLevel=spell, bookLevel=book, at=GetServerTime(),
    currentLevel=current or (prev and prev.currentLevel), conflict=spell ~= book or nil}
  return spell == book, true
end

function shared.makeSkillScanner(delay, mark)
  local scanner, timer, job = {}, nil, nil
  local tick
  local function cancel()
    if timer then timer:Cancel() timer = nil end
    if job then
      job.e.status = "interrupted"
      job = nil
    end
  end
  local function queue(seconds)
    local pending
    pending = C_Timer.NewTimer(seconds, function()
      if timer ~= pending then return end
      timer = nil
      if not pcall(tick) then
        cancel()
        mark("api")
        queue(RETRY)
      end
    end)
    timer = pending
  end
  local function schedule()
    local wait, reason = delay()
    mark(reason or "delay")
    if wait then queue(math.max(wait, 15)) end
  end

  local function evidence()
    local version, build = GetBuildInfo()
    local ref = version .. "." .. build
    if not targets or version ~= targets.version or tonumber(build) ~= targets.build then return end
    if WJDCSkillEvidence == nil then
      WJDCSkillEvidence = {schema=1,addon=shared.version,build=ref,status="waiting",rows={},checked={}}
    end
    local e = WJDCSkillEvidence
    if type(e) == "table" and e.schema == 1 and e.build == ref
       and (e.addon == shared.version or e.addon == "1.0.32" or e.addon == "1.0.33")
       and type(e.rows) == "table" and type(e.checked) == "table" then
      e.addon = shared.version
      return e
    end
  end

  tick = function()
    local wait, reason = delay()
    if not wait or wait > 0 then
      cancel()
      mark(reason or "delay")
      if wait then queue(wait) end
      return
    end
    if not C_SpecializationInfo or not C_LevelLink or not C_SpellBook or not C_Spell
       or not C_SpecializationInfo.GetSpecialization or not C_SpecializationInfo.GetSpecializationInfo
       or not C_LevelLink.IsSpellLocked or not C_SpellBook.FindSpellBookSlotForSpell
       or not C_SpellBook.GetSpellBookItemInfo or not C_SpellBook.IsSpellKnown
       or not C_Spell.GetSpellLevelLearned or not C_SpellBook.GetSpellBookItemLevelLearned then
      cancel() mark("api") queue(RETRY) return
    end
    local classId, specId, raceId, level = identity()
    if not classId then cancel() mark("identity") queue(30) return end
    local key = classId .. "/" .. specId .. "/" .. raceId
    if job and (job.key ~= key or job.level ~= level) then cancel() queue(15) return end
    local now = GetServerTime()
    if not job then
      local e = evidence()
      if not e then mark("unsupported") return end
      local last = e.checked[key]
      -- 一个职业/专精/种族/等级组合最多补查一次。重登、换区和组队不重置次数。
      local retry = false
      if type(last) == "table" and last.playerLevel == level and positive(last.at) and now >= last.at then
        local age = now - last.at
        local interval = last.partial and not last.retried and RETRY or DAY
        if age < interval then
          e.status = last.partial and "partial" or "done"
          mark(last.partial and "partial" or last.empty and "empty" or "cached")
          queue(interval - age)
          return
        end
        retry = last.partial and age < DAY
      end
      local ids = suitable(classId, specId)
      if #ids == 0 then mark("empty") return end
      job = {e=e, ids=ids, index=1, key=key, level=level, retried=retry}
    end
    local ok, done, observed = pcall(inspect, job.e, job.ids[job.index], key, classId, specId, raceId, level)
    if not ok or not done then job.partial = true end
    if observed then job.observed = true end
    job.index = job.index + 1
    if job.index <= #job.ids then queue(STEP) return end
    local e = job.e
    e.lastScan, e.status = now, job.partial and "partial" or "done"
    e.checked[key] = {at=now, playerLevel=level, partial=job.partial, retried=job.retried,
                      empty=not job.observed}
    mark(job.partial and "partial" or job.observed and "done" or "empty")
    local interval = job.partial and not job.retried and RETRY or DAY
    job = nil
    queue(interval)
  end

  function scanner.context(stop)
    cancel()
    if stop == "disabled" then
      mark("disabled")
      if type(WJDCSkillEvidence) == "table" then WJDCSkillEvidence.status = "disabled" end
      return
    end
    if stop then mark(stop) return end
    if not pcall(schedule) then cancel() mark("api") end
  end

  function scanner.running() return job ~= nil end

  function scanner.summary()
    -- 状态查询只读存档，尤其不能在队伍或副本内触发技能查询。
    local e = WJDCSkillEvidence
    if not e then return " · 技能等级暂无记录" end
    local version, build = GetBuildInfo()
    if type(e) ~= "table" or type(e.rows) ~= "table" or e.build ~= version .. "." .. build
       or e.addon ~= shared.version or e.schema ~= 1 then return " · 技能等级版本待核对" end
    local seen, count = {}, 0
    for _, row in pairs(e.rows) do
      if type(row) == "table" and positive(row.id) and not row.conflict and not seen[row.id] then
        seen[row.id] = true
        count = count + 1
      end
    end
    local names = {waiting="等待空闲", partial="部分待核实", done="已检查",
                   interrupted="已暂停", disabled="已关闭"}
    return " · 技能等级" .. (job and "检查中" or names[e.status] or "等待") .. "，留存 " .. count .. " 项"
  end
  return scanner
end
