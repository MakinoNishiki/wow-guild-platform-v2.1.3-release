// REQ-237 · 仅访问本机预览。可通过 --client 提供同版本客户端的 DB2 JSON 目录。
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {create} = require('../js/lootRewards.js');
const {resolve, price, list, render, preview} = require('../js/lootUpgrades.js');
const season = require('../data/loot-checks-s2.json').scope.current;
const origin = 'http://127.0.0.1:' + Number(process.argv[2] || 55884);
const tracks = ['adventurer','veteran','champion','hero','myth'];
const levels = [266,279,292,305,318].map(n => [0,3,6,10,13,16].map(d => n + d));
const selected = (raw, params) => {
  const c = create(new URLSearchParams(params));
  const row = {raw};
  c.apply([row]);
  return resolve(row,c.state);
};

function checkClient(dir, current, plans) {
  const read = name => JSON.parse(fs.readFileSync(path.join(dir,name + '.json'),'utf8'));
  const byId = name => new Map(read(name).map(x => [x.ID,x]));
  const group = read('ItemBonusListGroupEntry');
  const cost = byId('ItemExtendedCost'), currency = byId('CurrencyTypes');
  const config = byId('ItemScalingConfig');
  const scale = new Map(read('ItemBonus').filter(x => x.Type === 49).map(x => [x.ParentItemBonusListID,x.Value[0]]));
  const level = entry => config.get(scale.get(entry.ItemBonusListID)).ItemLevel;
  const tree = byId('ModifierTree'), effects = byId('SpellEffect'), reagents = byId('SpellReagents');
  assert.equal(byId('ItemCondition').get(effects.get(1338226).EffectMiscValue[0]).ModifierTreeID,457986);
  assert.equal(tree.get(457987).Parent,457986);
  const types = new Set([...tree.values()].filter(n => n.Parent === 457987 && n.Type === 364).map(n => n.Asset));
  const items = byId('Item');
  const gear = current.filter(x => x.slot !== '套装兑换物');
  let allowed = 0;
  for (const raw of gear) {
    const can = types.has(items.get(+raw.official_item_id).InventoryType);
    const plan = selected(raw,{difficulty:'heroic',level:10});
    assert.equal(Boolean(plan.stone),can,raw.official_item_id);
    if (can) allowed++;
  }
  assert.equal(allowed,131);
  tracks.forEach((key,i) => {
    const plan = plans.get(key);
    const entries = group.filter(e => e.ItemBonusListGroupID === 614+i);
    const base = entries.filter(e => e.SequenceValue >= 1 && e.SequenceValue <= 6).sort((a,b) => a.SequenceValue-b.SequenceValue);
    assert.deepEqual(base.map(level),plan.track.levels);
    for (const entry of base.slice(1)) {
      const fee = cost.get(entry.ItemExtendedCostID);
      assert.equal(currency.get(fee.CurrencyID[0]).Name_lang,plan.track.name + '迷雾纹章');
      assert.equal(fee.CurrencyCount[0],20);
      assert.equal(Number(fee.Money)/10000,plan.track.gold);
    }
    if (i < 3) return;
    const effect = effects.get(i === 3 ? 1338236 : 1338234);
    const material = reagents.get(i === 3 ? 39192 : 39191);
    assert.equal(tree.get(i === 3 ? 458000 : 457999).Asset,base[5].ItemBonusListID);
    assert.equal(material.SpellID,effect.SpellID);
    assert.deepEqual([material.Reagent[0],material.ReagentCount[0]],[280562,10]);
    assert.equal(level(entries.find(x => x.ID === effect.EffectMiscValue[0])),plan.track.ascended);
  });
  console.log('PASS 客户端 30 档、25 笔逐级费用、309 件部位、两条晋升配方和上限');
}

function checkAll(rows) {
  const current = rows.filter(x => x.season_id === season);
  const old = rows.filter(x => x.season_id !== season);
  assert.equal(old.length,308);
  for (const x of old) assert.equal(selected(x,{difficulty:'heroic',level:10}),null);
  const raids = current.filter(x => x.source === 'raid');
  const dungeons = current.filter(x => x.source === 'dungeon');
  assert.deepEqual([raids.length,dungeons.length],[123,207]);
  let n = 0, pairs = 0, fixed = 0, tokens = 0, ascensions = 0;
  const plans = new Map();
  function check(raw,params,index,expected) {
    n++;
    const plan = selected(raw,params);
    assert.ok(plan,JSON.stringify([raw.official_item_id,params]));
    if (expected === 344) {
      assert.deepEqual(plan,{fixed:true,max:344});
      assert.equal(price(plan,1,6),null);
      assert.ok(!render(plan).includes('select'));
      fixed++;
      return plan;
    }
    plans.set(plan.key,plan);
    assert.equal(plan.key,tracks[index]);
    assert.equal(plan.rank,levels[index].indexOf(expected)+1);
    assert.equal(plan.token,raw.slot === '套装兑换物');
    if (plan.token) {
      tokens++;
      assert.equal(list(plan),'');
      assert.equal(plan.stone,null);
    }
    assert.equal(price(plan,plan.rank-1,6),null);
    assert.equal(price(plan,plan.rank,7),null);
    assert.equal(price(plan,6,5),null);
    assert.equal(plan.max,plan.stone || levels[index][5]);
    for (let a = plan.rank; a <= 6; a++) {
      for (let b = a; b <= 6; b++) {
        assert.deepEqual(price(plan,a,b),{steps:b-a,crests:(b-a)*20,gold:(b-a)*(index+1)*10,
          ilvl:levels[index][b-1],stones:0});
        pairs++;
      }
      if (!plan.stone) assert.equal(price(plan,a,'stone'),null);
      else {
        assert.deepEqual(price(plan,a,'stone'),{steps:6-a,crests:(6-a)*20,gold:(6-a)*(index+1)*10,
          ilvl:index === 3 ? 328 : 341,stones:10});
        ascensions++;
      }
    }
    return plan;
  }
  ['lfr','normal','heroic','mythic'].forEach((difficulty,i) => {
    const all = raids.map(raw => check(raw,{difficulty},i+1,raw.ilvl_tiers[difficulty]));
    assert.equal(all.filter(x => x.stone).length,[0,0,48,35][i]);
    if (i === 2) assert.deepEqual(raids.filter((x,j) => x.venomcurse && all[j].stone)
      .map(x => +x.official_item_id).sort(),[268202,268207,268215,268265]);
  });
  for (const raw of dungeons) {
    check(raw,{level:'heroic'},0,276);
    check(raw,{level:0},2,292);
  }
  const drops = [295,295,298,302,305,305,308,308,311], vault = [305,305,308,308,311,315,315,315,318];
  for (const reward of ['drop','vault']) for (let level=2;level<=10;level++) {
    const index = reward === 'drop' ? level < 6 ? 2 : 3 : level < 10 ? 3 : 4;
    const target = (reward === 'drop' ? drops : vault)[level-2];
    const plans = dungeons.map(raw => check(raw,{level,reward},index,target));
    assert.equal(plans.filter(x => x.stone).length,index >= 3 ? 83 : 0);
  }
  assert.deepEqual([n,fixed,tokens],[4632,26,84]);
  const neck = raids.find(x => +x.official_item_id === 268265);
  for (const patch of [{slot:'未知'},{ilvl_tiers:null},{season_id:'future'}]) {
    assert.equal(selected({...neck,...patch},{difficulty:'heroic'}),null);
  }
  assert.equal(selected({...neck,ilvl_tiers:{...neck.ilvl_tiers,mythic:324}},{difficulty:'mythic'}),null);
  assert.equal(selected(dungeons[0],{level:18,reward:'vault'}).key,'myth');
  const base = [n,pairs,ascensions];
  for (const raidReward of ['roll','vault']) {
    ['lfr','normal','heroic','mythic'].forEach((difficulty,i) => {
      for (const raw of raids) {
        const params = {raidReward,difficulty};
        if (raw.slot === '套装兑换物') {
          assert.equal(selected(raw,params),null);
          continue;
        }
        const level = [292,305,318,raw.ilvl_tiers.mythic === 344 ? 344 : 334][i];
        const plan = check(raw,params,[2,3,4,4][i],level);
        if (!plan.fixed) assert.equal(plan.rank,i === 3 ? 6 : 1);
        const c = create(new URLSearchParams(params));
        const row = {raw,upgrade:plan};
        c.apply([row]);
        assert.equal(row.ilvl,level);
        if (plan.fixed) continue;
        const view = preview(row,level,plan.max);
        assert.ok(view.before && view.after);
        assert.equal(view.before.ilvl,level);
        assert.equal(view.after.ilvl,plan.max);
        assert.doesNotMatch(c.details(row,view),/NaN|undefined|Infinity/);
      }
    });
  }
  assert.equal(n-base[0],816);
  assert.equal(selected(neck,{difficulty:'heroic',raidReward:'roll'}).max,341);
  assert.equal(selected(neck,{difficulty:'heroic',raidReward:'constructor'}).max,328);
  console.log('PASS '+n+' 个掉落档（额外投掷及宝库新增 816 档），'+pairs+' 个常规组合、'+ascensions+' 个晋升组合，26 件固定档，21 件兑换物，308 件往期隔离');
  const arg = process.argv.indexOf('--client');
  if (arg >= 0) checkClient(process.argv[arg+1],current,plans);
}

async function browserCheck() {
  const {chromium} = require('playwright');
  const b = await chromium.launch({channel:'chrome',headless:true});
  const dir = path.join(process.env.LOCALAPPDATA || require('node:os').tmpdir(),'WoWButler/preview/loot-refresh/checks/upgrade');
  try {
    fs.mkdirSync(dir,{recursive:true});
    const p = await b.newPage({viewport:{width:1366,height:910},reducedMotion:'reduce'});
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on('pageerror',e => errors.push(e.message));
    p.on('response',r => {
      if (r.status() >= 400 && /loot-currency|lootUpgrade/.test(r.url())) errors.push(r.url());
    });
    await p.route('**/*',r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    const q = s => p.locator(s);
    const go = async id => {
      await p.goto(origin+'/?item='+id+'#/lootdrop');
      await q('#dpx-info .id').waitFor();
    };
    const choose = (key,v) => q('#dpx-rewards [data-choice='+key+']').selectOption(v);
    const change = (key,v) => q('#dpx-upgrade-'+key).selectOption(v);
    const summary = () => q('.up-summary').innerText();
    async function fits(label) {
      await p.waitForFunction(() => [...document.querySelectorAll('#dpx-info .cover img,.loot .icon img,.up-icon')].every(img => {
        const rect = img.getBoundingClientRect();
        return !rect.width || rect.top >= innerHeight || rect.bottom <= 0 || img.naturalWidth > 0;
      }));
      assert.deepEqual(await q('#dpx-upgrade, #dpx-upgrade *, .up-fixed, .up-level, .up-roll, #dpx-stats, #dpx-rewards').evaluateAll(nodes =>
        nodes.filter(x => x.offsetWidth && x.scrollWidth > x.clientWidth+1).map(x => x.id || x.className || x.tagName)),[],label);
      await p.screenshot({path:path.join(dir,label+'.png')});
    }
    await go('268265&difficulty=heroic');
    assert.match(await summary(),/英雄 4\/6 → 6\/6 · 321.*40.*80 金.*10.*321 → 328/s);
    assert.equal(await q('.loot[data-id="268265"] .up-limit').first().innerText(),'满 328');
    const attrs = await q('#dpx-info .secondaries').innerText();
    await q('#dpx-upgrade summary').press('Enter');
    await q('.up-path').waitFor();
    await q('#dpx-stats .up-compare').waitFor();
    const greens = () => q('#dpx-stats .gain b').allTextContents();
    assert.deepEqual(await greens(),Array(4).fill('94'));
    assert.match(await q('.primaries').innerText(),/1895.*127/s);
    assert.match(await q('#dpx-stats .effect').innerText(),/7%.*12秒/s);
    assert.equal(await q('#dpx-stats .up-change').count(),2);
    assert.match(await q('.up-path').innerText(),/315 → 318 → 321/);
    await fits('hero');
    await change('target','5');
    assert.match(await summary(),/318.*20.*40 金/s);
    assert.deepEqual(await greens(),Array(4).fill('92'));
    assert.equal(await q('.up-stone').count(),0);
    await change('rank','6');
    assert.deepEqual(await q('#dpx-upgrade-target option').allTextContents(),['6/6 · 321','晋升 · 328']);
    assert.match(await summary(),/已满.*321 → 328/s);
    assert.equal(await q('.up-change').count(),0);
    await change('target','stone');
    assert.deepEqual(await greens(),Array(4).fill('98'));
    assert.match(await q('.primaries').innerText(),/2053.*158/s);
    await q('#dpx-upgrade summary').click();
    await q('.up-compare').waitFor({state:'detached'});
    assert.equal(await q('#dpx-info .secondaries').innerText(),attrs);
    await choose('raidReward','roll');
    assert.match(await summary(),/神话 1\/6.*334.*100.*250 金/s);
    assert.equal(await q('.up-roll img').getAttribute('src'),'/assets/loot-currency/v1/3418.png');
    assert.deepEqual(await greens(),Array(4).fill('92'));
    await q('#dpx-upgrade summary').click();
    await change('target','5');
    assert.match(await summary(),/331.*80.*200 金/s);
    await change('target','stone');
    assert.match(await summary(),/晋升 · 341.*100.*250 金.*毒液石 × 10/s);
    assert.deepEqual(await greens(),Array(4).fill('105'));
    assert.match(await q('.primaries').innerText(),/2382.*552/s);
    assert.deepEqual(await q('.gain .diff').allTextContents(),Array(4).fill('＋13'));
    assert.equal(await q('.up-change').count(),2);
    await fits('roll');
    await choose('raidReward','vault');
    assert.match(await summary(),/神话 1\/6/);
    assert.equal(await q('.up-roll').count(),0);
    await choose('difficulty','mythic');
    await q('.up-fixed').waitFor();
    assert.equal(await q('#dpx-upgrade').count(),0);
    await fits('fixed');
    await go('270909&difficulty=mythic');
    assert.match(await summary(),/兑换后预估.*3\/6.*334/s);
    await go('271874&difficulty=heroic');
    await q('#dpx-upgrade summary').click();
    assert.match(await q('.up-result').innerText(),/此部位不能/);
    await go('273793&level=10&reward=vault');
    assert.match(await summary(),/神话 1\/6.*100.*250 金.*334 → 341/s);
    await q('#dpx-upgrade summary').click();
    await change('target','stone');
    assert.deepEqual(await greens(),['58','46']);
    assert.match(await q('.primaries').innerText(),/586/);
    await choose('reward','drop');
    assert.match(await summary(),/英雄 3\/6.*60.*120 金/s);
    await choose('level','heroic');
    assert.match(await summary(),/冒险者 4\/6.*40.*20 金/s);
    assert.equal(await q('[data-choice=reward]').count(),0);
    await go('268265&difficulty=heroic&raidReward=roll&target=stone');
    await q('#dpx-stats .up-compare').waitFor();
    assert.match(await q('#dpx-stats .effect').innerText(),/7%.*427（＋53）.*71（多降 9）.*12秒/s);
    for (const type of ['3446','3418','gold','280562']) {
      const icon = q('#dpx-info .up-icon[src$="/'+type+'.png"]');
      await icon.evaluate(img=>img.decode());
      assert.deepEqual(await icon.evaluate(img=>[img.naturalWidth,img.naturalHeight]),[64,64]);
    }
    await q('#dpx-stats').scrollIntoViewIfNeeded();
    await q('#dpx-info').screenshot({path:path.join(dir,'roll-effect.png')});
    await change('rank','6');
    assert.match(await summary(),/常规升级已满.*毒液石 × 10/s);
    assert.match(await q('#dpx-stats .effect').innerText(),/427（＋17）.*71（多降 2）/);
    await go('268265&difficulty=lfr&target=6');
    assert.match(await q('#dpx-stats .effect').innerText(),/降低7%/);
    assert.doesNotMatch(await q('#dpx-stats .effect').innerText(),/其他次要属性/);
    await go('270168&difficulty=heroic&target=stone');
    await q('#dpx-stats .up-change').first().waitFor();
    assert.match(await q('#dpx-stats .effect').innerText(),/约/);
    await go('250255&level=10&reward=vault&target=stone');
    await q('#dpx-stats .up-minus').first().waitFor();
    assert.match(await q('#dpx-stats .effect').innerText(),/多消耗/);
    await go('281056&difficulty=heroic&raidReward=roll&target=stone');
    await q('#dpx-stats .up-change').first().waitFor();
    assert.match(await q('.primaries').innerText(),/智力/);
    await q('#dpx-appearance').waitFor();
    assert.ok((await q('#dpx-appearance').getAttribute('href')).includes('/281056/'));
    for (const width of [390,320]) {
      // 相同 hash 地址再次 goto 只会在原页定位，先离开上一轮的史诗档。
      await p.goto('about:blank');
      await p.setViewportSize({width,height:840});
      await go('268265&difficulty=heroic');
      await q('#dpx-upgrade summary').click();
      await change('rank','5');
      assert.match(await summary(),/5\/6.*20.*40 金/s);
      const close = await q('#dpx-close').boundingBox();
      const content = await q('#dpx-info .content').boundingBox();
      assert.ok(close.y + close.height <= content.y, '关闭按钮不得遮住切档控件');
      await fits('narrow-'+width);
      await q('#dpx-detailChoices [data-choice=raidReward]').selectOption('roll');
      await q('#dpx-upgrade summary').click();
      await change('target','stone');
      assert.deepEqual(await greens(),Array(4).fill('105'));
      await fits('roll-'+width);
      await q('#dpx-detailChoices [data-choice=difficulty]').selectOption('mythic');
      await q('.up-fixed').waitFor();
    }
    assert.deepEqual(errors,[]);
    // 图标加载失败只隐藏装饰图，计数和费用必须可读。
    await p.route('**/loot-currency/**',r=>r.abort());
    await go('268265&difficulty=heroic&target=stone');
    await q('.up-icon[hidden]').first().waitFor({state:'attached'});
    assert.match(await summary(),/英雄迷雾纹章 × 40.*80 金.*晋升毒液石 × 10/s);
    assert.deepEqual(errors,[]);
    console.log('PASS Chrome 键盘、改档、费用、固定装备、兑换物、地下城、宝库、窄屏，截图 '+dir);
  } finally { await b.close(); }
}
(async () => {
  const pack = require('./package-loot-currency.cjs').readCurrencyPack();
  assert.equal(pack.size,8);
  for (const [name,bytes] of pack) {
    const img = await fetch(origin+'/assets/loot-currency/v1/'+name,{redirect:'error'});
    assert.equal(img.headers.get('content-type'),'image/png');
    assert.ok(bytes.equals(Buffer.from(await img.arrayBuffer())));
  }
  for (const key of ['v1/manifest.json','v1/3447.png','v1/gold.jpg','v1/foo/gold.png']) {
    assert.equal((await fetch(origin+'/assets/loot-currency/'+key,{redirect:'error'})).status,404);
  }
  console.log('PASS 8 枚货币图标原图逐字节核对、4 个白名单外地址拒绝');
  const response = await fetch(origin+'/fixture/rest/v1/rpc/get_public_loot_detail',{method:'POST',redirect:'error'});
  assert.ok(response.ok);
  checkAll(await response.json());
  await browserCheck();
})().catch(e => {console.error(e);process.exitCode=1;});
