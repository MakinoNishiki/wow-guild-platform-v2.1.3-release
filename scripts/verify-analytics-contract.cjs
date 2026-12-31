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
  const breakdown = read('js/analyticsBreakdown.js');
  const labels = breakdown.match(/const ANX_EVENT_LABEL\s*=\s*\{([^}]+)\}/);
  assert.ok(labels,'未找到访问统计的事件中文名称');
  const named = [...labels[1].matchAll(/(\w+)\s*:\s*['"][^'"]*[\u4e00-\u9fff][^'"]*['"]/g)].map(match=>match[1]);
  for(const [key,names] of [['登记表',documented],['接收清单',accepted],['统计中文名称',named]]) {
    assert.equal(new Set(names).size,names.length,key+' 有重复事件');
    assert.deepEqual(names.sort(),accepted.sort(),key+'与服务端接收清单不一致');
  }
  const history = breakdown.match(/const ANX_RETIRED_EVENT_LABEL\s*=\s*\{([^}]+)\}/);
  assert.ok(history,'未找到历史事件名称');
  const retired = [...history[1].matchAll(/(\w+)\s*:\s*['"][^'"]*（历史）['"]/g)].map(match=>match[1]);
  assert.equal(new Set(retired).size,retired.length,'历史事件名称重复');
  for(const event of retired)assert.ok(!accepted.includes(event),'已下线的事件仍在接收 '+event);
  for(const event of ['home_guides_tab','home_terms_tab','home_terms_entry']){
    assert.ok(retired.includes(event),'旧首页事件须保留历史名称 '+event);
  }
  // Scan literal names in the public clients. Dynamic names still need scenario tests.
  const clients = ['js/mythicPlanner.js','js/cnLeaderboards.js','js/updates.js','js/app.js','js/auth-email/view.js','js/blueNews.js','js/decorData.js','js/decorModelPreview.js','js/homeTools.js','js/homeLayout.js','js/wbTerms.js',
    'js/personAttendance.js','js/portalHome.js','js/portalAdmin.js','js/tradingPostHome.js','js/raidReview.js','js/homeCalendar.js','js/wowToken.js',
    'js/track.js','js/libraryNav.js','js/lootExplorer.js','js/lootHistory.js','font-manager/font-install-panel.js','design-plans/req219-tactics/roster-import.js',
    'design-plans/req228-collection/analytics.js','guides/metrics.js','guides/app.js','js/articleShare.js',
    'design-plans/req231-trading-post/shop.js','design-plans/req229-dressing-room/room.js',
    'design-plans/req229-dressing-room/looks.js'];
  const sent = new Set();
  for(const file of clients) {
    const src=read(file);
    const articlePage = file==='js/blueNews.js' || file==='guides/app.js';
    if (articlePage) {
      // 两个宿主页各自确认分享回流，并将分享面板的动作接到同一组空参数事件。
      assert.ok(/WBTrack\??\.event\(\s*['"]article_share_['"]\s*\+\s*\w+\s*,\s*\{\s*\}\s*\)/.test(src),file+' 缺少分享操作上报');
      assert.ok(/WBTrack\??\.event\(\s*['"]article_share_receive['"]\s*,\s*\{\s*\}\s*\)/.test(src),file+' 缺少分享回流上报');
    }
    if (file==='js/libraryNav.js') {
      assert.match(src,/WBTrack\??\.event\(metric\)/,'资料库栏目点击缺少统计');
      const links = [...src.matchAll(/\[\s*'([a-z-]+)',\s*'[^']+',\s*'(library_[a-z_]+)'\s*\]/g)];
      const metrics = links.map(([,key,name])=>[key,name]);
      assert.deepEqual(Object.fromEntries(metrics),{
        collection:'library_collection',loot:'library_drops',sets:'library_sets',terms:'library_terms','trading-post':'library_shop'
      },'资料库导航和目标事件不一致');
      assert.equal(metrics.length,5,'资料库导航重复登记');
      for(const [,name] of metrics)sent.add(name);
    }
    if (file==='guides/metrics.js') {
      assert.match(src,/WBTrack\?\.event\(events\[action\]\[0\],\{\}\)/,'攻略事件须只发送动作名');
      const defs=[...src.matchAll(/:\s*\['(guide_[a-z_]+)','([^']+)'\]/g)];
      assert.equal(defs.length,48,'攻略动作表覆盖不全');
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
    if(file==='js/mythicPlanner.js'){
      assert.match(src,/WBTrack\??\.event\(\s*['"]keystone_['"]\s*\+\s*action\s*\)/,'规划器统计只发动作名');
      assert.doesNotMatch(src,/\btrack\(\s*['"]realm_(?:open|letter|pick)['"]\s*,/,'选服只报动作，不附带字母或服务器');
      assert.doesNotMatch(src,/\btrack\(\s*['"](?:search|search_empty|search_error|search_filter|search_page|search_source|pick|armory_search)['"]\s*,/,'跨服搜索埋点不附带输入或结果');
      // 动态事件取自真实调用参数，避免只登记名称却没有触发位置。
      assert.match(src,/if\s*\(pct\)\s*track\(pct\)/);
      assert.match(src,/if\s*\(action\)\s*track\(action\)/);
      for(const [,key] of src.matchAll(/\b(?:scoreButton|saveRecent)\([^;\n]*?,\s*'([a-z_]+)'\s*\)/g)) {
        sent.add('keystone_'+key);
      }
    }
    if(file==='js/updates.js'){
      const admin=read('js/updatesAdmin.js'),portal=read('js/portalAdmin.js');
      assert.match(src,/actions\.has\(action\).*WBTrack\?\.event\(action,\{\}\)/);
      assert.ok(portal.includes("window.WBUpdates.track('admin_'+key)")&&admin.includes("track(action)"));
      const map=src.match(/const actions=new Set\(\[([^\]]+)\]/);
      assert.ok(map,'缺少管家更新动作定义');
      for(const [,event] of map[1].matchAll(/'(update_\w+)'/g)){
        const key=event.replace(/^update_(admin_)?/,'');
        const call=event.startsWith('update_admin_')?admin:src+read('js/app.js');
        if(/^home_[abs]$/.test(key))assert.match(call,/track\([^;\n]*'home_'\s*\+\s*item\.level\.toLowerCase\(\)/);
        else if(key==='home_all'){
          assert.match(src,/data-wu="home_all"/);
          assert.match(src,/if\s*\(key!==['"]home_all['"]\s*\|\|\s*!showAll\)\s*track\(key\)/);
        }
        else if(key==='home_a_persist')assert.match(src,/track\([^;\n]*'home_a_persist'/);
        else if(key==='window'||key==='pin')assert.match(admin,new RegExp("\\btrack\\([^;\\n]*'"+key+"'"));
        else assert.ok(call.includes("'"+key+"'")||call.includes('"'+key+'"'),'缺少公告操作 '+key);
        sent.add(event);
      }
      continue;
    }
    const prefix = file==='js/lootHistory.js' ? 'lootdrop_' : file==='js/articleShare.js' ? 'article_share_' : src.match(/WBTrack\??\.event\(['"](\w+)['"]\s*\+/)?.[1];
    for(const [,kind,event] of src.matchAll(/(WBTrack\??\.event\(|\btrack\(|\bnewsEvent\(|\bevent:)\s*['"]([a-z][a-z0-9_]*)['"]\s*(?=[,)}])/g)) {
      if (kind==='track(' && articlePage) continue; // blue_news_interaction 或 guides/metrics.js
      const name = kind==='track(' && prefix ? prefix+event : event;
      assert.ok(accepted.includes(name),file+' 上报了未登记事件 '+name);
      sent.add(name);
    }
  }
  assert.deepEqual([...sent].sort(),accepted,'有登记事件缺少上报点。新增模块或动态命名需同步核对清单。');
  return accepted.length;
}
if (require.main===module) console.log('统计登记、上报点、服务端和看板一致，事件数',verify());
module.exports = verify;
