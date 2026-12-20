'use strict';
// This lint checks registrations, not runtime delivery. §7.0 also requires an isolated click-to-report test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
function verify(read = file => fs.readFileSync(path.join(root,file),'utf8')) {
  const registry = read('docs/开发规范.md').split('### 7.2 ')[1]?.split('\n>')[0];
  assert.ok(registry,'缺少开发规范 §7.2 的事件登记表');
  const documented = [...registry.matchAll(/^\|\s*([a-z][a-z0-9_]*(?:\s*\/\s*[a-z][a-z0-9_]*)*)\s*\|/gm)]
    .flatMap(row=>row[1].split(/\s*\/\s*/));
  const array = read('server.js').match(/const TRACK_EVENTS\s*=\s*(\[[^\]]+\])/);
  assert.ok(array,'未找到接收清单 TRACK_EVENTS');
  const accepted = JSON.parse(array[1]);
  assert.ok(accepted.length && accepted.includes('page_view'));
  const labels = read('js/analyticsBreakdown.js').match(/const ANX_EVENT_LABEL\s*=\s*\{([^}]+)\}/);
  assert.ok(labels,'未找到访问统计的事件中文名称');
  const named = [...labels[1].matchAll(/(\w+)\s*:\s*['"][^'"]*[\u4e00-\u9fff][^'"]*['"]/g)].map(match=>match[1]);
  for(const [key,names] of [['登记表',documented],['接收清单',accepted],['统计中文名称',named]]) {
    assert.equal(new Set(names).size,names.length,key+' 有重复事件');
    assert.deepEqual(names.sort(),accepted.sort(),key+'与服务端接收清单不一致');
  }
  // Scan literal names in the public clients. Dynamic names still need scenario tests.
  const clients = ['js/app.js','js/auth-email/view.js','js/blueNews.js','js/decorData.js','js/homeTools.js','js/homeLayout.js','js/wbTerms.js',
    'js/personAttendance.js','js/portalHome.js','js/tradingPostHome.js','js/raidReview.js','js/homeCalendar.js','js/wowToken.js',
    'js/track.js','js/lootExplorer.js','font-manager/font-install-panel.js','design-plans/req219-tactics/roster-import.js',
    'design-plans/req228-collection/analytics.js','guides/metrics.js',
    'design-plans/req231-trading-post/shop.js','design-plans/req229-dressing-room/room.js',
    'design-plans/req229-dressing-room/looks.js'];
  const sent = new Set();
  for(const file of clients) {
    const src=read(file);
    if (file==='guides/metrics.js') {
      assert.match(src,/WBTrack\?\.event\(events\[action\]\[0\],\{\}\)/,'攻略事件须只发送动作名');
      const defs=[...src.matchAll(/:\s*\['(guide_[a-z_]+)','([^']+)'\]/g)];
      assert.equal(defs.length,50,'攻略动作表覆盖不全');
      for(const [,key,label] of defs) {
        assert.ok(labels[1].includes(key+":'"+label+"'"),'攻略动作和看板名称不一致 '+key);
        assert.ok(!sent.has(key),'攻略动作名重复 '+key);
        sent.add(key);
      }
    }
    if (file==='js/lootExplorer.js') {
      // 试衣间和外观子页复用商栈控件，只有经父页面映射的动作进入掉落统计。
      assert.match(src,/LootAppearance\??\.mount\([^;]*,\s*track\s*\)/,'掉落试穿须传入掉落页统计入口');
      const events=read('design-plans/loot-refresh/appearance.js').match(/const\s+events\s*=\s*\{([^}]+)\}/);
      assert.ok(events,'缺少掉落试穿动作映射');
      for(const [,action] of events[1].matchAll(/:\s*['"]([a-z][a-z0-9_]*)['"]/g)) {
        sent.add('lootdrop_'+action);
      }
    }
    for(const [,kind,event] of src.matchAll(/(WBTrack\??\.event\(|\btrack\(|\bnewsEvent\(|\bevent:)\s*['"]([a-z][a-z0-9_]*)['"]\s*(?=[,)}])/g)) {
      if (kind==='track(' && file==='js/blueNews.js') continue; // action in blue_news_interaction
      const prefix = kind==='track(' && src.match(/WBTrack\??\.event\(['"](\w+)['"]\s*\+/);
      const name = prefix ? prefix[1]+event : event;
      assert.ok(accepted.includes(name),file+' 上报了未登记事件 '+name);
      sent.add(name);
    }
  }
  assert.deepEqual([...sent].sort(),accepted,'有登记事件缺少上报点。新增模块或动态命名需同步核对清单。');
  return accepted.length;
}
if (require.main===module) console.log('统计登记、上报点、服务端和看板一致，事件数',verify());
module.exports = verify;
