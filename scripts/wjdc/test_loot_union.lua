-- 由 test_loot_pipeline.py 接在插件源码之后执行。所有数值和场景均为模拟，
-- 两把匕首是合成的同名异号用例。此文件不会加载进客户端。
local queue, errors, selected, diff = {}, {}, nil, 99
local function drain()
  local steps = 0
  while #queue > 0 do
    steps = steps + 1
    assert(steps <= 1000, "回调未收敛")
    table.remove(queue, 1)()
  end
end
C_Timer = { After = function(t, f) queue[#queue + 1] = f end }
msg = function() end
err = function(s) errors[#errors + 1] = s end
resetLootFilter = function() end
restoreLootFilter = function() end
captureLootFilter = function() return {} end
lootFilterSnapshotText = function() return "test" end
whenLootListFresh = function(fn) C_Timer.After(0, fn) end
ensureInstanceSelected = function() return true end
isDifficultyValidForInstance = function(id) return id == 1 or id == 2 or id == 23 end
EJ_SetDifficulty = function(id) diff = id end
EJ_GetDifficulty = function() return diff end
EJ_GetInstanceByIndex = function(i, raid)
  if not raid and i == 1 then return 150, "测试地城" end
  if not raid and i == 2 then return 151, "首档为空的地城" end
end
EJ_GetEncounterInfoByIndex = function(i, id)
  if i == 1 then return "测试首领", nil, id == 150 and 7 or 8 end
end
EJ_SelectEncounter = function(id) selected = id end

local legacy = {159254,159257,159318,159370,159374,159424,159439}
local names = { [900001] = "同名匕首", [900002] = "同名匕首", [271680] = "罪炽连发枪" }
local lists = {
  [7] = {
    [1] = {159437,900001,273778,273778}, [2] = {273778},
    [23] = {273778,900002,900002,-42}
  },
  [8] = { [1] = {}, [2] = {}, [23] = {271680} }
}
for n, old in ipairs(legacy) do
  local current = 239030 + n
  table.insert(lists[7][1], old)
  table.insert(lists[7][23], current)
  names[old], names[current] = "返场装备" .. n, "返场装备" .. n
end
C_EncounterJournal = { GetLootInfoByIndex = function(i)
  local id = lists[selected][diff][i]
  if id then
    return { itemID = math.abs(id), encounterID = id < 0 and 999 or selected,
             link = "item:" .. math.abs(id) .. ":" .. diff }
  end
end }

local cold, callbacks = {[271680]=true, [239031]=true}, 0
C_Item = { IsItemDataCachedByID = function(id) return not cold[id] end }
Item = { CreateFromItemID = function(_, id)
  return { ContinueOnItemLoad = function(_, fn)
    C_Timer.After(0, function()
      cold[id] = nil
      callbacks = callbacks + 1
      fn()
      fn() -- 迟到的重复通知不能推进第二次
    end)
  end }
end }
getItemBasics = function(id)
  assert(not cold[id], "冷缓存被提前读取")
  return { name=names[id] or tostring(id), slot="手部", type="板甲", ilvl=1, iconID=id }
end
parseItemDetail = function()
  return {primary={}, secondary={}, effect="基础模板", venomcurse="", primary_values={}, secondary_values={}}
end
statValuesFromApi = function() end
scanLink = function(link)
  local ilvl = ({[1]=63, [2]=276, [23]=292})[diff]
  assert(link:match(":(%d+)$") == tostring(diff), "链接来自错误难度")
  return {"物品等级 " .. ilvl, "+" .. ilvl .. " 暴击", "装备：" .. link}
end
local function run()
  local data, report
  exportInstances(false, "大秘境", true, function(out, rep)
    assert(not data, "重复完成")
    data, report = out, rep
  end, {})
  drain()
  assert(data and report, table.concat(errors, " | "))
  assert(diff == 99, "手册档位没有还原")
  return data, report
end
local out, rep = run()
assert(#errors == 0, table.concat(errors, " | "))
assert(not rep.abnormal and #rep.emptyBosses == 0 and callbacks == 2)
assert(#out == 2 and rep.seen[1].items == 18 and rep.seen[2].items == 1)
local entries = {}
for _, r in ipairs(out[1].bosses[1].loot) do
  assert(not entries[r.id] and r.id ~= 42, "同档重复或混入其他首领")
  entries[r.id] = r
end
local function onlyNormal(row)
  assert(row.ilvl_tiers.normal == 63 and not row.ilvl_tiers.mythic)
  assert(not row.ilvl and not row.secondary_values and row.effect == "")
end
local function onlyMythic(row)
  assert(row.ilvl_tiers.mythic == 292 and not row.ilvl_tiers.normal)
  assert(row.ilvl == 292 and row.secondary_values["爆击"] == 292)
  assert(row.effect == "装备：item:" .. row.id .. ":23" and row.socket_tiers.mythic == 0)
end
for n, old in ipairs(legacy) do
  onlyNormal(entries[old])
  onlyMythic(entries[239030 + n])
  assert(entries[old].name == entries[239030 + n].name)
end
onlyNormal(entries[159437])
onlyNormal(entries[900001])
onlyMythic(entries[900002])
assert(out[2].bosses[1].loot[1].id == 271680)
onlyMythic(out[2].bosses[1].loot[1])
assert(entries[273778].ilvl_tiers.heroic == 276 and entries[273778].ilvl_tiers.mythic == 292)

-- 实际命令入口要能区分旧版、降级采集与启用并集的完整导出。
ejAvailable = function() return true end
EJ_GetCurrentTier = function() end
GetTime = function() return 1 end
GetBuildInfo = function() return "测试", "1", nil, 1 end
date = function() return "测试" end
EXPECTED_INSTANCE_COUNT = {["团本"]=0,["大秘境"]=2}
doExport("all")
drain()
assert(WJDCDump.meta.loot_scan == "tier-union-v1" and not WJDCDump.meta.partial and not WJDCDump.meta.abnormal)
assert(WJDCLastCounts["大秘境/测试地城"] == 18)
local counts = WJDCLastCounts
local readBasics = getItemBasics
getItemBasics = function(id) if id ~= 271680 then return readBasics(id) end end
doExport("all")
drain()
assert(WJDCDump.meta.abnormal and WJDCLastCounts == counts)
assert(WJDCDump.dungeons[2].bosses[1].failed[1] == 271680, "后续档位解析失败须记录编号")
getItemBasics = readBasics
local getInfo = C_EncounterJournal.GetLootInfoByIndex
C_EncounterJournal.GetLootInfoByIndex = function(i)
  local info = getInfo(i)
  if info and info.itemID == 271680 then info.link = "item:900001:23" end
  return info
end
doExport("all")
drain()
assert(WJDCDump.meta.abnormal and WJDCLastCounts == counts)
assert(not WJDCDump.dungeons[2].bosses[1].loot[1].ilvl_tiers, "错位链接不得用于补值")
C_EncounterJournal.GetLootInfoByIndex = getInfo
local full = lists[7][23]
for i=1,41 do full[#full+1] = 300000+i end
doExport("all")
drain()
assert(WJDCDump.meta.abnormal and WJDCLastCounts == counts, "超限并集不得写入基线")
lists[7][23] = {273778}
tierChannelAvailable = function() return false end
doExport("all")
drain()
assert(not WJDCDump.meta.loot_scan and WJDCDump.meta.abnormal and WJDCLastCounts == counts)

-- 增量发现后，在等待缓存的两帧之间切档、撤销、换首领或丢失条目。
local function interrupt(change)
  local rows, result, cancelled = {}, nil, false
  selected, lists[8][23] = 8, {271680}
  collectTiers(rows, {{id=23,key="mythic"}}, {encounterID=8,effectTier="mythic"},
    function(stats) assert(not result) result=stats end,
    {failed={}, aborted=function() return cancelled end})
  table.remove(queue, 1)()
  cancelled = change()
  drain()
  assert(result and not result.hardFail and #rows == 0, "异步期间误采物品")
  assert(cancelled or result.switchFail)
end
interrupt(function() diff = 1 end)
interrupt(function() selected = 7 end)
interrupt(function() lists[8][23] = {} end)
interrupt(function() return true end)
