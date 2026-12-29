-- REQ-200. Current specialization only. All work is timer-sliced behind Auto's
-- idle gate. No combat log, frames, scans of other players, UI actions or HTTP.
local shared = WJDCShared
local list = shared.MechanicTargets
local DAY, RETRY, STEP = 86400, 1800, 0.5

-- Check before *any* comparison, concatenation or traversal. A restricted API,
-- unexpected return type or transient exception invalidates only this attempt.
local function public(v)
  if issecretvalue(v) or (type(v) == "table" and (issecrettable(v)
     or (canaccesstable and not canaccesstable(v)))) then error("restricted") end
  return v
end

local function positive(n)
  return type(public(n)) == "number" and n > 0 and n % 1 == 0
end

local function identity()
  if not issecretvalue or not issecrettable or not C_Secrets or not C_Secrets.ShouldUnitStatsBeSecret
     or public(C_Secrets.ShouldUnitStatsBeSecret()) ~= false then return nil, "api" end
  local version, number = GetBuildInfo()
  if version .. "." .. number ~= list.build or GetLocale() ~= list.locale
     or GetCurrentRegion() ~= 5 then return nil, "unsupported" end
  local _, _, cls = UnitClass("player")
  local index = C_SpecializationInfo.GetSpecialization()
  if not positive(index) then return nil, "identity" end
  local spec = C_SpecializationInfo.GetSpecializationInfo(index)
  local level, effective = UnitLevel("player"), UnitEffectiveLevel("player")
  if not positive(cls) or not positive(spec) or not positive(level) or level > 90
     or not positive(effective) or effective ~= level then return nil, "identity" end
  local scope = list.bySpec[spec]
  if not scope or scope.classId ~= cls then return nil, "empty" end
  local config = C_ClassTalents.GetActiveConfigID()
  if not positive(config) then return nil, "identity" end
  local a,b,c = C_Traits.GetStagedChanges(config)
  if public(a) and next(a) or public(b) and next(b) or public(c) and next(c) then return nil, "busy" end
  local hero = public(C_ClassTalents.GetActiveHeroTalentSpec())
  if hero == 0 then hero=nil end
  if hero ~= nil and not positive(hero) then return nil, "identity" end
  return {cls=cls,spec=spec,level=level,hero=hero,config=config,targets=scope.targets,
          key=cls .. "/" .. spec,signature=level .. "/" .. (hero or 0)}
end

local function same(a,b)
  return b and a.key == b.key and a.signature == b.signature and a.config == b.config
end

-- No player, item or chat tooltips. Only numeric lines of the built-in spell
-- description and the matched book/trait tooltip. Never persist raw API data.
local function numeric(text)
  if type(public(text)) ~= "string" or #text > 8192 then return end
  local out, size = {}, 0
  text = text:gsub("|[cC]%x%x%x%x%x%x%x%x",""):gsub("|[rR]","")
             :gsub("|T.-|t",""):gsub("|A.-|a","")
  for line in text:gmatch("[^\r\n]+") do
    line = line:gsub("%s+", " "):match("^%s*(.-)%s*$")
    if line:find("%d") and not line:find("[|<>@%$%c]") and not line:find("https?:")
       and not line:find("Player%-") and not line:find("%d%d%d%d%d%d%d%d%d%d%d") then
      if size + #line + 1 > 1200 then break end
      out[#out+1], size = line, size + #line + 1
    end
  end
  if #out > 0 then return table.concat(out,"\n") end
end

local function tipText(data)
  if type(public(data)) ~= "table" or type(public(data.lines)) ~= "table" then return end
  local out = {}
  for i=1,math.min(#data.lines,24) do
    local line = public(data.lines[i])
    if type(line) == "table" then
      local value = numeric(line.leftText)
      if value then out[#out+1] = value end
    end
  end
  return numeric(table.concat(out,"\n"))
end

local function trait(t, ctx, row)
  if t.hero and ctx.hero ~= t.hero then return false end
  for _, link in ipairs(t.links) do
    local node = public(C_Traits.GetNodeInfo(ctx.config,link[1]))
    if node and public(node.isVisible) == true and positive(node.activeRank) then
      local entry = public(node.activeEntry)
      if entry and public(entry.entryID) == link[2] and public(entry.rank) == node.activeRank
         and (not t.hero or (public(node.subTreeActive) == true and public(node.subTreeID) == t.hero)) then
        local info = public(C_Traits.GetEntryInfo(ctx.config,link[2]))
        if not info or public(info.definitionID) ~= link[3] then return nil end
        local def = public(C_Traits.GetDefinitionInfo(link[3]))
        if not def or public(def.spellID) ~= t.id then return nil end
        row.nodeId, row.entryId, row.definitionId, row.rank = link[1],link[2],link[3],node.activeRank
        row.displayId = link[4] > 0 and link[4] or t.id
        return true
      end
    end
  end
  return false
end

local function book(t,row)
  local slot,bank = C_SpellBook.FindSpellBookSlotForSpell(t.id,false,false,false,false)
  if not positive(slot) or public(bank) ~= Enum.SpellBookSpellBank.Player then return false end
  local item = public(C_SpellBook.GetSpellBookItemInfo(slot,bank))
  if not item then return nil end
  if public(item.itemType) ~= Enum.SpellBookItemType.Spell or public(item.isOffSpec) ~= false
     or public(item.spellID) ~= t.id or public(item.actionID) ~= t.id then return false end
  if public(C_SpellBook.IsSpellKnown(t.id,bank)) ~= true then return false end
  return true,slot,bank
end

local function attributes(t)
  if not t.stats then return end
  local stats = {}
  local function put(key,n)
    if type(public(n)) == "number" and n >= 0 and n < 1000000000 then stats[key]=math.floor(n*1000+0.5)/1000 end
  end
  if t.stats == "mana" then
    put("maxMana",UnitPowerMax("player",Enum.PowerType.Mana))
  else
    if t.stats == "stat" then
      if GetMastery then put("mastery",GetMastery()) end
      if GetMasteryEffect then
        local effect, coefficient = GetMasteryEffect()
        put("masteryEffect",effect)
        put("masteryCoeff",coefficient)
      end
      if GetHaste then put("haste",GetHaste()) end
      if UnitStat then
        local _,intellect = UnitStat("player",4)
        put("intellect",intellect)
      end
    end
    if UnitAttackPower then
      local base,pos,neg = UnitAttackPower("player")
      if public(base) and public(pos) and public(neg) then put("ap",base+pos+neg) end
    end
    if GetSpellBonusDamage then
      local best
      for school=2,7 do
        local n=public(GetSpellBonusDamage(school))
        if n then best=math.max(best or 0,n) end
      end
      put("sp",best)
    end
    if GetSpellBonusHealing then put("heal",GetSpellBonusHealing()) end
    if GetVersatilityBonus and GetCombatRatingBonus and CR_VERSATILITY_DAMAGE_DONE then
      local id=CR_VERSATILITY_DAMAGE_DONE
      put("versatility",public(GetCombatRatingBonus(id))+public(GetVersatilityBonus(id)))
    end
  end
  if next(stats) then return stats end
end

local function inspect(t,ctx,second)
  local row = {id=t.id,displayId=t.id,name=t.name,classId=ctx.cls,specId=ctx.spec,
               playerLevel=ctx.level,effectiveLevel=ctx.level,heroId=ctx.hero,
               source=t.links and "trait" or "book",known=true}
  local selected,slot,bank
  if t.links then selected=trait(t,ctx,row) else selected,slot,bank=book(t,row) end
  if selected == nil then return "partial" end
  if not selected or public(C_LevelLink.IsSpellLocked(t.id)) ~= false then return "skip" end
  row.baseId=public(C_Spell.GetBaseSpell(t.id))
  row.overrideId=public(C_Spell.GetOverrideSpell(t.id))
  if not positive(row.baseId) or not positive(row.overrideId) then return "partial" end
  local alias = t.id == 1250273 and row.displayId == 105174 and row.definitionId == 130665
  if (row.baseId ~= t.id and not (alias and row.baseId == 172))
     or (row.overrideId ~= t.id and not (alias and row.overrideId == row.displayId)) then return "skip" end
  if C_Spell.IsSpellDataCached and public(C_Spell.IsSpellDataCached(t.id)) == false then
    if not second and C_Spell.RequestLoadSpellData then C_Spell.RequestLoadSpellData(t.id) end
    return "load"
  end
  if public(C_Spell.GetSpellName(t.id)) ~= t.name then return "partial" end
  row.description=numeric(C_Spell.GetSpellDescription(t.id))
  local tooltip
  if row.entryId then
    tooltip=C_TooltipInfo.GetTraitEntry(row.entryId,row.rank)
  else
    tooltip=C_TooltipInfo.GetSpellBookItem(slot,bank)
  end
  row.tooltip=tipText(tooltip)
  if not row.tooltip and C_TooltipInfo.GetSpellByID then
    row.tooltip=tipText(C_TooltipInfo.GetSpellByID(row.displayId,false,false,true))
  end
  if not row.description and not row.tooltip then return "load" end
  if t.mods then
    local mods={}
    for _,id in ipairs(t.mods) do
      local known=public(C_SpellBook.IsSpellKnown(id,Enum.SpellBookSpellBank.Player))
      if type(known)=="boolean" then mods[tostring(id)]=known and 1 or 0 end
    end
    if next(mods) then row.modifiers=mods end
  end
  row.stats=attributes(t)
  row.at=GetServerTime()
  return "row",row
end

local function save(e,row)
  local key=row.id .. "/" .. row.classId .. "/" .. row.specId .. "/" .. row.at
  if e.rows[key] then return end
  local oldest,count=nil,0
  for k,prev in pairs(e.rows) do
    if prev.id==row.id and prev.classId==row.classId and prev.specId==row.specId then
      count=count+1
      if not oldest or prev.at < e.rows[oldest].at then oldest=k end
    end
  end
  -- Keep a small rolling window of contexts, not a log of play sessions.
  if count >= 3 then e.rows[oldest]=nil end
  e.rows[key]=row
end

local function evidence()
  if WJDCMechanicEvidence==nil then
    WJDCMechanicEvidence={schema=1,addon=shared.version,build=list.build,locale=list.locale,
                           batch=list.batch,status="waiting",rows={},checked={}}
  end
  local e=WJDCMechanicEvidence
  if type(e)=="table" and e.schema==1 and e.build==list.build and e.addon==shared.version
     and e.locale==list.locale and e.batch==list.batch and type(e.rows)=="table"
     and type(e.checked)=="table" then return e end
end

function shared.makeMechanicScanner(delay, mark)
  local scanner, timer, job = {}, nil, nil
  local tick
  local changed, retryAPI, previousConfig = false, true, nil
  local function cancel()
    if timer then timer:Cancel() timer=nil end
    if job then job.e.status="interrupted" job=nil end
  end
  local function queue(seconds)
    local nextTimer
    nextTimer=C_Timer.NewTimer(seconds,function()
      if timer~=nextTimer then return end
      timer=nil
      if not pcall(tick) then
        cancel()
        mark("api")
        if retryAPI then retryAPI=false queue(RETRY) end
      end
    end)
    timer=nextTimer
  end
  local function safe()
    local wait,reason=delay()
    if not wait or wait>0 then
      cancel()
      mark(reason or "delay")
      if wait then queue(math.max(15,wait)) end
      return false
    end
    return true
  end
  tick=function()
    if not safe() then return end
    local ctx,reason=identity()
    if not ctx then
      cancel()
      mark(reason)
      if reason=="busy" or reason=="identity" or reason=="api" then
        if retryAPI then retryAPI=false queue(60) end
      end
      return
    end
    if job and not same(job.ctx,ctx) then cancel() mark("identity") queue(30) return end
    if not job then
      local e=evidence()
      if not e then mark("unsupported") return end
      if previousConfig and previousConfig ~= ctx.config then changed=true end
      previousConfig=ctx.config -- session only, not a saved loadout identifier
      local last=e.checked[ctx.key]
      local retry=false
      if last and positive(last.at) and last.signature==ctx.signature then
        local age=GetServerTime()-last.at
        local interval=((last.partial and not last.retried) or changed) and RETRY or DAY
        if age < interval then
          mark(last.partial and "partial" or last.empty and "empty" or "cached")
          queue(interval-math.max(0,age))
          return
        end
        retry=last.partial and age<DAY
      end
      changed=false
      job={ctx=ctx,e=e,index=1,retry=retry}
      e.status="running"
      mark("running")
    end
    local current=job
    local ok,state,row=pcall(inspect,ctx.targets[current.index],ctx,current.second)
    if job~=current or not safe() then return end
    if ok and state=="load" and not current.second then
      -- No work in load callbacks. Re-enter through every safety gate once.
      current.second=true
      queue(2)
      return
    end
    if ok and state=="row" then
      if not same(ctx,identity()) then cancel() mark("identity") queue(30) return end
      save(current.e,row)
      current.seen=true
    elseif not ok or state~="skip" then
      current.partial=true
    end
    current.index,current.second=current.index+1,nil
    if current.index<=#ctx.targets then queue(STEP) return end
    current.e.checked[ctx.key]={at=GetServerTime(),playerLevel=ctx.level,signature=ctx.signature,
       partial=current.partial,retried=current.retry or nil,empty=not current.seen or nil}
    current.e.status=current.partial and "partial" or "done"
    mark(current.partial and "partial" or current.seen and "done" or "empty")
    job=nil
    queue(current.partial and not current.retry and RETRY or DAY)
  end
  function scanner.context(stop,talents)
    cancel()
    if stop then mark(stop) return end
    retryAPI=true
    if talents then changed=true end
    local ok,wait,reason=pcall(delay)
    if not ok then mark("api") return end
    mark(reason or "delay")
    -- Let manual work and the level scanner go first. Hard blocks rely
    -- solely on the existing resume events, with no poll in groups/combat.
    if wait then queue(math.max(15,wait+5)) end
  end
  function scanner.summary()
    local e=WJDCMechanicEvidence
    if not e then return " · 技能数值等待空闲" end
    if type(e)~="table" or type(e.rows)~="table" or e.batch~=list.batch or e.build~=list.build
       or e.addon~=shared.version then return " · 技能数值版本待核对" end
    local count,seen=0,{}
    for _,row in pairs(e.rows) do
      if type(row)=="table" and type(row.id)=="number" and not seen[row.id] then
        count,seen[row.id]=count+1,true
      end
    end
    local names={waiting="等待空闲",partial="部分待核实",done="已检查",interrupted="已暂停"}
    return " · 技能数值"..(job and "检查中" or names[e.status] or "等待").."，留存 "..count.." 项"
  end
  return scanner
end
