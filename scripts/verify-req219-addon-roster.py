"""Exercise the real Lua 5.1 addon against simulated retail controls and raid events."""
import importlib.util
import json
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
ADDON = ROOT / 'addon/WoWButlerCollector'
spec = importlib.util.spec_from_file_location('panel', ROOT / 'scripts/verify-collector-panel.py')
panel = importlib.util.module_from_spec(spec)
spec.loader.exec_module(panel)

WORLD = r'''
function GetNormalizedRealmName() return '白银之手' end
function IsInRaid() return raid ~= false end
function GetNumGroupMembers() return 20 end
function idx(u) return tonumber(u:match('%d+')) end
function unitName(i) return (i==1 or i==2) and '逐月' or '队员'..i end
function GetRaidRosterInfo(i)
  return unitName(i)..(i==2 and '-鹰巢山' or ''),0,math.ceil(i/5),90,'法师','MAGE'
end
function UnitFullName(u) local i=idx(u); return unitName(i), i==2 and '鹰巢山' or nil end
function UnitClass() return '法师','MAGE' end
function UnitGUID(u) return u..(changedSlot==u and '-new' or '-old') end
function UnitIsUnit(u) return u=='raid1' end
function UnitIsConnected(u) return u~='raid3' end
function CanInspect(u) return idx(u)<=4 end
function GetInspectSpecialization(u) return idx(u)==2 and 63 or 64 end
function NotifyInspect(u) notified=u end
C_SpecializationInfo={GetSpecialization=function()return 1 end,GetSpecializationInfo=function()return 62 end}
function date() return '11-30' end
YES='是'; CANCEL='取消'; UNKNOWNOBJECT='未知'
delayed={}
C_Timer.After=function(delay,fn) table.insert(delayed,{delay,fn}) end
function after(delay)
  for i,t in ipairs(delayed) do if t[1]==delay then table.remove(delayed,i)[2](); return end end
  error('timer missing')
end
function StaticPopup_Show(key,name,_,data) popup=key; popupData=data; return {} end
function accept() StaticPopupDialogs[popup].OnAccept(nil,popupData); popup=nil end
function get(kind,text)
  for i=#widgets,1,-1 do local f=widgets[i]; if f.kind==kind and (not text or f.text==text) then return f end end
  error(kind..(text or ''))
end
function button(text) click(get('Button',text)) end
function setName(value)
  for _,w in ipairs(widgets) do
    if w.kind=='EditBox' and w.parent==WoWButlerRosterPanel then w:SetText(value);return end
  end
  error('missing roster name')
end
local m=getmetatable(UIParent).__index
function m:GetText() return self.text or '' end
function m:GetStringHeight() return 100 end
function m:SetupMenu(cb) self.menu=cb end
function pick(name)
  local match=false
  get('DropdownButton'):menu({
    CreateRadio=function(_,n,_,select,data) if n==name then select(data); match=true end end,
    CreateTitle=function()end,
  })
  assert(match,name)
end
'''


def runtime(saved=None):
    lua = panel.runtime()
    lua.execute(WORLD)
    if saved is not None:
        lua.globals().WoWButlerCollectorSettings.rosters = lua.table_from(saved, recursive=True)
    lua.execute((ADDON / 'roster.lua').read_text(encoding='utf-8'))
    return lua


def decoded(lua):
    return json.loads(lua.globals().WoWButlerExportFrame.editBox.text)


lua = runtime()
lua.execute("""
  click(WoWButlerCollectorRosterButton)
  assert(notified=='raid2')
  assert(not get('Button','保存阵容').enabled and not get('Button','复制到网页').enabled)
  handler(nil,'INSPECT_READY','raid19-old'); assert(notified=='raid2')
  handler(nil,'INSPECT_READY','raid2-old'); after(2); assert(notified=='raid4')
  changedSlot='raid4'; handler(nil,'INSPECT_READY','raid4-old'); after(2); after(2)
  setName('固定团');button('保存阵容');button('复制到网页')
""")
payload = decoded(lua)
assert payload['format'] == 'wowbutler-raid' and payload['version'] == 1 and len(payload['roster']) == 20
a, b, offline, shifted = payload['roster'][:4]
assert a == {'name': '逐月', 'realm': '白银之手', 'classFile': 'MAGE', 'specId': 62, 'group': 1}
assert b == dict(a, realm='鹰巢山', specId=63)
assert 'specId' not in offline and 'specId' not in shifted
assert [p['group'] for p in payload['roster']] == [g for g in range(1, 5) for _ in range(5)]
lua.execute("""
  SlashCmdList.WBC('roster');handler(nil,'INSPECT_READY',UnitGUID('raid2')); after(2)
  handler(nil,'INSPECT_READY',UnitGUID('raid4')); after(2); after(2)
  setName('替补团');button('保存阵容')
  assert(WoWButlerCollectorSettings.rosters['固定团'] and WoWButlerCollectorSettings.rosters['替补团'])
  pick('固定团');button('保存阵容');assert(popup=='WBC_ROSTER_REPLACE');accept()
  pick('替补团');button('删除');assert(popup=='WBC_ROSTER_REMOVE');accept()
  assert(not WoWButlerCollectorSettings.rosters['替补团'])
  button('读取当前团队')
  local old=unitName; unitName=function(i) return i==4 and '换人' or old(i) end
  handler(nil,'INSPECT_READY',UnitGUID('raid2')); after(2); after(2)
  button('保存阵容'); assert(hasText('团队成员或小队位置已变化'))
  handler(nil,'PLAYER_REGEN_DISABLED'); assert(not WoWButlerRosterPanel.visible)
  combat=true; SlashCmdList.WBC('roster'); assert(not WoWButlerRosterPanel.visible)
""")
# Reopen a new addon process with the exported rows persisted as a saved snapshot.
reopened = runtime({'固定团': {'roster': payload['roster'], 'savedAt': 1}})
reopened.execute("""
  raid=false; SlashCmdList.WBC('roster');assert(hasText('请先组成团队'))
  pick('固定团');button('复制到网页')
""")
assert decoded(reopened) == payload

# A full raid with one timeout and one zero response must still export all 20 specs.
complete = runtime()
complete.execute("""
  function CanInspect() return true end
  function UnitIsConnected() return true end
  local waited=false
  C_SpecializationInfo.GetInspectSpecialization=function(u)
    if u=='raid3' and not waited then waited=true; return 0 end
    return 63
  end
  SlashCmdList.WBC('roster'); setName('完整专精')
  button('保存阵容'); button('复制到网页'); assert(not (WoWButlerCollectorSettings.rosters or {})['完整专精'])
  after(5); assert(notified=='raid3')
  for i=3,20 do assert(notified=='raid'..i); handler(nil,'INSPECT_READY',UnitGUID(notified)); after(2) end
  after(2); assert(notified=='raid2'); handler(nil,'INSPECT_READY',UnitGUID(notified)); after(2)
  assert(notified=='raid3'); handler(nil,'INSPECT_READY',UnitGUID(notified)); after(2)
  assert(hasText('专精已读 20/20'))
  button('保存阵容');button('复制到网页')
""")
assert [row['specId'] for row in decoded(complete)['roster']] == [62] + [63] * 19

artifact = ROOT / 'assets/downloads/WoWButlerCollector.zip'
expected = sorted(p for p in ADDON.rglob('*') if p.is_file())
if '--package' in sys.argv:
    artifact.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(artifact, 'w') as package:
        for p in expected:
            entry = ZipInfo('WoWButlerCollector/' + p.relative_to(ADDON).as_posix())
            package.writestr(entry, p.read_bytes().replace(b'\r\n', b'\n'), compress_type=ZIP_DEFLATED)
with ZipFile(artifact) as package:
    assert set(package.namelist()) == {'WoWButlerCollector/' + p.relative_to(ADDON).as_posix() for p in expected}
    for p in expected:
        zipped = package.read('WoWButlerCollector/' + p.relative_to(ADDON).as_posix())
        assert zipped.replace(b'\r\n', b'\n') == p.read_bytes().replace(b'\r\n', b'\n')

print("Lua 5.1 verified: 20 players, realm identity, group order, inspect GUID, offline and combat guards, "
      "snapshot save/select/replace/delete, export, fresh-session readback, downloadable package.")
