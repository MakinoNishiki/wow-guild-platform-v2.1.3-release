'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const verify = require('../../scripts/verify-analytics-contract.cjs');
const read = file=>fs.readFileSync(path.resolve(__dirname,'../..',file),'utf8');
test('发布前检查覆盖登记、上报、接收及中文展示，任何一处脱节均失败',()=>{
  const workflow=read('.github/workflows/deploy.yml');
  assert.match(workflow,/run: node scripts\/verify-analytics-contract\.cjs[\s\S]+name: Configure SSH/);
  const files=workflow.split('sparse-checkout: |')[1].split('\n\n')[0].trim().split(/\s+/).map(s=>s.slice(1));
  assert.ok(files.includes('scripts/verify-analytics-contract.cjs'));
  verify(file=>{
    assert.ok(files.includes(file)||(/^js\/[^/]+\.js$/.test(file)&&files.includes('js/*.js')),file);
    return read(file);
  });
  for(const changed of ['docs/开发规范.md','server.js','js/analyticsBreakdown.js','design-plans/req229-dressing-room/looks.js']){
    assert.throws(()=>verify(file=>file===changed ? read(file).replaceAll('shop_share','unregistered_share') : read(file)));
  }
  for(const [client,markers] of [
    ['js/portalHome.js',['home_keystone_view']],
    ['js/homeCalendar.js',['calendar_season_banner','calendar_season_panel','calendar_season_source','calendar_season_back','calendar_season_plan']],
    ['js/cnLeaderboards.js',['keystone_tab']],
    ['js/updates.js',["'home_fold'","'home_unfold'","'home_all'","'home_a_persist'"]],
    ['js/updatesAdmin.js',["'pin'","'window'"]],
    ['js/mythicPlanner.js',["'submit'","'request_error'","'one'","'tenth'","'recent'","'forget'","'forget_all'",'track(pct)','track(action)']]
  ])for(const marker of markers){
    assert.throws(()=>verify(file=>file===client ? read(file).replaceAll(marker,"'unregistered'") : read(file)),marker);
  }
  for(const key of ['search','search_empty','search_error','search_filter','search_page','search_source','pick','armory_search',
    'realm_open','realm_letter','realm_pick']){
    const marker=new RegExp("\\btrack\\(\\s*['\"]"+key+"['\"]\\s*\\)",'g');
    for(const replacement of ['', "track('"+key+"', {name:'discard',rows:4})"]){
      assert.throws(()=>verify(file=>file==='js/mythicPlanner.js'?read(file).replace(marker,replacement):read(file)),key);
    }
  }
  assert.throws(()=>verify(file=>file==='js/mythicPlanner.js'
    ? read(file).replace("'keystone_'+action)","'keystone_'+action, {name:'discard'})"):read(file)));
  assert.throws(()=>verify(file=>file==='design-plans/loot-refresh/appearance.js'
    ? read(file).replaceAll('look_share','unknown_share') : read(file)));
  for(const action of ['upgrade_open','upgrade_rank','upgrade_target']){
    assert.throws(()=>verify(file=>file==='js/lootExplorer.js'
      ? read(file).replaceAll(action,'unregistered_'+action) : read(file)));
  }
  for(const marker of ['guide_search','攻略搜索','event(events[action][0]']){
    assert.throws(()=>verify(file=>file==='guides/metrics.js'
      ? read(file).replace(marker,'unregistered') : read(file)),marker);
  }
  for(const source of ['guides/app.js','js/blueNews.js']){
    for(const marker of [/'article_share_'|"article_share_"/g,/article_share_receive/g]){
      assert.throws(()=>verify(file=>file===source ? read(file).replace(marker,"'unknown'") : read(file)),source);
    }
  }
  for(const action of ['open','link','copy','poster','download','fallback','error']){
    const marker=new RegExp(`\\btrack\\(\\s*['"]${action}['"]`,'g');
    assert.throws(()=>verify(file=>file==='js/articleShare.js'
      ? read(file).replace(marker,"track('unregistered'") : read(file)),action);
  }
  for(const action of ['class','spec','kind','hero','page','spell_peek','spell_link','talent_link']){
    const marker=new RegExp(`\\btrack\\(\\s*['"]${action}['"]`,'g');
    assert.throws(()=>verify(file=>file==='js/wbTerms.js'
      ? read(file).replace(marker,"track('unregistered'") : read(file)),action);
  }
});
