// Exercise the real main site shell locally; all browser traffic stays on loopback.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const rules=require('./tracks.js');
const path=require('node:path'), fs=require('node:fs');
const dir=path.join(process.env.LOCALAPPDATA,'WoWButler','preview','loot-history');
const origin='http://127.0.0.1:'+Number(process.argv[2]||55968);
const expected={df1:315,df2:309,df3:316,df4:493,tww1:321,tww2:323,tww3:302,mid1:328,mid2:330};
const raw=require(path.join(dir,'../loot-refresh/raw.json'));
const seasons={...Object.fromEntries(Object.keys(expected).map(k=>[k,k])),...Object.fromEntries(raw.seasons.map(s=>['mid'+s.name.slice(-1),s.id]))};
const sets=require(path.join(dir,'sets.json'));
const tokens=require(path.join(dir,'tokens.json'));
const raidSpecs=require('../../js/wbRaidSpecs.js');
const artwork=require(path.join(dir,'artwork/index.json'));
const {bonuses,tierSets}=require('./bonus-check.cjs').load();
raw.tierSets=tierSets;
const {seasons:tables}=require(path.join(dir,'attribute-values.json'));
for(const [season,items] of Object.entries(tables))require('./stat-extra.cjs').attach(season,items);
const checkedArt=new Set();
const count={tiers:0,raids:0,sets:0,bonuses:0,links:0};
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  try {
    const p=await browser.newPage({viewport:{width:1366,height:940}});
    const ctx=p.context();
    await ctx.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin!==origin && /^https?:/.test(u.protocol) || u.pathname==='/api/track'){
        errors.push('unexpected '+u.origin+u.pathname);return route.abort();
      }
      return route.continue();
    });
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
    p.setDefaultTimeout(8000);
    const go=async q=>{
      await p.goto(origin+(q.includes('view=sets')?'/library/sets/?':'/library/loot/?')+q.replace(/view=sets&?/,''));
      await p.locator('#dpx-season').waitFor();
    };
    const by=(k,v)=>p.selectOption('[data-history="'+k+'"]',String(v));
    const text=s=>p.locator(s).innerText();
    const tab=async k=>{
      if(k==='sets')await p.locator('[data-library-link=sets]:visible').first().click();
      else{
        if(new URL(p.url()).pathname.endsWith('/sets/'))await p.locator('[data-library-link=loot]:visible').first().click();
        await p.click('#dpx-sources [data-source="'+k+'"]');
      }
    };
    const season=k=>p.selectOption('#dpx-season',seasons[k]);
    const shot=f=>p.screenshot({path:path.join(dir,'../nine-1225/verified-'+f+'.png')});
    const fits=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    async function verifyArt(cls, sample, specs) {
      const result=await p.locator('.hx-sets').evaluate(async (root,args)=>{
        const [name,code,helm,specs]=args;
        const imgs=[...root.querySelectorAll('.hx-class-icon,.hx-art,.hx-helm,.hx-spec-icon,.hx-role-icon')];
        await Promise.all(imgs.map(n=>n.decode()));
        const src=node=>node.getAttribute('src');
        const roles={TANK:'坦克',HEALER:'治疗',DAMAGE:'输出'};
        return imgs.length===15+2*specs.length &&
          (specs.length>0 || src(root.querySelector('.hx-art'))==='/hist/artwork/'+code+'.webp') &&
          src(root.querySelector('.hx-helm'))==='/hist/pieces/'+helm+'.png' &&
          src(root.querySelector('[data-class][aria-pressed=true] img'))==='/'+window.IconMap.classIcon(name) &&
          specs.every(spec=>{
            const node=root.querySelector('[data-spec="'+spec.id+'"]');
            return src(node.querySelector('.hx-spec-icon'))==='/'+window.IconMap.specIcon(name,spec.name_zh) &&
              src(node.querySelector('.hx-role-icon'))==='/'+window.IconMap.roleIcon(roles[spec.role]);
          });
      },[cls.name_zh,cls.name_en,sample.pieces.find(p=>p.slot==='头部').icon,specs]);
      assert(result,cls.name_zh+' art '+sample.id);
    }
    await go('item=268265');
    assert.match(await text('#dpx-info'),/亚基克星藏骨匣[\s\S]*344[\s\S]*固定插槽[\s\S]*2 个/);
    assert.equal(await p.locator('#dpx-season option').count(),9);
    for(const [k,v] of Object.entries(rules)){
      await season(k);
      await tab('raid');
      const totals=await p.locator('#dpx-sources small').allTextContents();
      assert.equal(totals.reduce((n,x)=>n+Number(x),0),expected[k],k);
      for(const [diff,ilvl] of Object.entries(v.raidLevels)){
        await by('difficulty',diff);
        assert((await text('.hx-value')).includes(ilvl), k+' '+diff);
        count.raids++;
      }
      if(v.earlyTracks) {
        await by('early',1);
        if(k==='df2') assert.match(await text('.hx-value'),/未开放/);
        else assert.equal(await p.locator('.hx-path li').count(),6);
        await by('early',0);
      }
      if(k!=='df1'){
        for (const t of v.tracks){
          await by('track',t.name);
          assert((await text('.hx-value')).includes(String(t.levels.at(-1))));
        }
      } else assert.equal(await p.locator('.hx-path li').count(),0);
      await tab('dungeon');
      assert.equal(await p.locator('#dpx-instances button').count(),8);
      for(const reward of ['drop','vault']){
        await by('reward',reward);
        for(const key of v.keystones){
          await by('level',key.level);
          const value=await text('.hx-value');
          assert(value.includes(String(key[reward])),k+' '+value);
          const rank=key[reward+'Rank'];
          if(rank)assert((await text('.hx-path li[aria-current]')).includes(String(key[reward])));
          else assert.equal(await p.locator('.hx-path li').count(),0);
          count.tiers++;
        }
      }
      if(k==='tww3')await shot('season');
    }
    console.log('Historical tiers',count);
    await season('mid2');
    assert.equal(await p.locator('#dpx-history:visible').count(),0);
    await tab('sets');
    for(const k of Object.keys(expected)){
      await season(k);
      console.log('套装',k);
      for(const cls of raw.classes){
        await p.click('[data-class="'+cls.name_en+'"]');
        const id={warrior:1,paladin:2,hunter:3,rogue:4,priest:5,dk:6,shaman:7,mage:8,warlock:9,druid:11,monk:10,dh:12,evoker:13}[cls.name_en];
        const sample=sets.find(s=>s.season===k&&s.classId===id);
        assert.equal(await text('.hx-title h2'),sample.name);
        assert.equal(await p.locator('.hx-piece').count(),5);
        const links=await p.locator('.hx-piece').evaluateAll(nodes=>nodes.map(n=>({
          text:n.querySelector('summary').innerText,
          urls:[...n.querySelectorAll('a')].map(a=>a.href)
        })));
        for(const piece of sample.pieces){
          const row=links.find(x=>x.text.includes('ID '+piece.id));
          assert(row && row.text.includes(piece.name));
          const sources=tokens.filter(t=>t.season===k&&t.classId===id&&t.slot===piece.slot);
          assert.equal(row.urls.length,k==='df4'?3:1);
          for(const t of sources) {
            assert(row.urls.some(u=>new URL(u).searchParams.get('item')===String(t.id)&&new URL(u).searchParams.get('raid')===t.raid));
            count.links++;
          }
        }
        await p.waitForSelector('.hx-line .attr');
        const values=await p.locator('.hx-piece').evaluateAll(cards=>cards.map(card=>({
          id:card.dataset.id,
          attrs:[...card.querySelectorAll('.hx-line .attr')].map(n=>n.textContent.replace('★','').trim()).sort()
        })));
        const ilvl=await p.inputValue('#dpx-sets [data-history=ilvl]');
        const current=await p.locator('[data-spec][aria-pressed=true]').evaluate(n=>n.querySelector('span').firstChild.textContent);
        const primary=await p.evaluate(([c,s])=>getPrimaryStat(c==='盗贼'?'潜行者':c,s),[cls.name_zh,current]);
        for(const record of values){
          const line=tables[k][record.id].values[ilvl];
          assert(line.primary[primary],k+cls.name_zh+current+record.id);
          const attrs=Object.entries({[primary]:line.primary[primary],...(line.stamina?{'耐力':line.stamina}:{}),...line.secondary,...(line.armor?{'护甲':line.armor}:{})});
          assert.deepEqual(record.attrs,attrs.map(pair=>pair.join(' ')).sort());
        }
        const pool=k.startsWith('mid') ? raw.tierSets.filter(t=>t.season_id===seasons[k]) : bonuses.filter(t=>t.season===k);
        const specs=raw.specs.filter(x=>x.class_id===cls.id && pool.some(t=>t.spec_id===x.id));
        await verifyArt(cls,sample,specs);
        assert.equal(await p.locator('[data-spec]').count(),specs.length);
        for(const spec of specs){
          await p.click('[data-spec="'+spec.id+'"]');
          const id=await p.locator('.hx-art').evaluate(async img=>{
            await img.decode();
            if(img.hidden || img.naturalWidth!==1056 || img.naturalHeight!==416)return 0;
            return Number(img.getAttribute('src').match(/^\/hist\/artwork\/(\d+)\.webp$/)?.[1]);
          });
          assert.equal(raidSpecs.byId(id)?.name,cls.name_zh+'·'+spec.name_zh);
          checkedArt.add(id);
          const bonus=pool.find(t=>t.spec_id===spec.id);
          const actual=await text('.hx-set');
          assert.equal(await p.locator('.hx-bonuses').count(),k==='tww3'?2:1);
          for(const item of bonus.heroes?.length ? bonus.heroes : [bonus]){
            if(bonus.heroes?.length && item.name)assert(actual.includes(item.name));
            for(const n of [2,4])assert(actual.includes(item['bonus_'+n].replace(/x点/g,'一定量的').trim()),k+cls.name_zh+spec.name_zh);
          }
          count.bonuses++;
        }
        count.sets++;
      }
    }
    assert.equal(count.bonuses,352);
    assert.equal(checkedArt.size,40);
    assert.equal(new Set(artwork.images.map(img=>img.sha256)).size,40);
    await p.click('[data-class=paladin]');
    await p.locator('.hx-piece summary').first().click();
    await shot('sets');
    for(const width of [809,827]){
      await p.setViewportSize({width,height:900});
      assert(await p.locator('.hx-classes').evaluate(n=>n.scrollWidth===n.clientWidth));
      await fits();
    }
    await p.setViewportSize({width:1366,height:940});
    await p.click('.hx-local summary');
    await p.locator('.hx-local .anx-panel').first().waitFor();
    // 117 class views, minus the initial warrior, plus the final paladin click.
    assert.equal(await p.getByText('切换套装职业',{exact:true}).locator('..').locator('dd').innerText(),'117');
    await fits();
    await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));
    await shot('counters');
    await season('df4');
    await p.click('[data-class=warrior]');
    await p.locator('.hx-piece summary').nth(1).click();
    await p.locator('.hx-piece[open] a').nth(1).click();
    await p.waitForSelector('#dpx-info .unlock');
    assert.match(await text('#dpx-info'),/天顶同步时缕[\s\S]*217220[\s\S]*奈萨里奥的回响/);
    await p.fill('#dpx-search','217220');
    assert.equal(await p.locator('.loot').count(),3);
    await p.fill('#dpx-search','no_item_xyz');
    await p.click('#dpx-clear');
    await season('mid2');
    await p.fill('#dpx-search','268265');
    assert.match(await text('#dpx-info'),/固定插槽/);
    await go('era=mid1&item=193714');
    await p.waitForSelector('#dpx-appearance:visible');
    const gallery=p.waitForEvent('popup');
    await p.click('#dpx-appearance');
    const g=await gallery;
    await g.getByText('狂根腕扣',{exact:true}).first().waitFor();
    await g.close();
    await p.setViewportSize({width:390,height:860});
    await go('view=sets&era=mid1');
    await p.click('[data-class=priest]');
    await fits();
    await shot('mobile-sets');
    await season('df1');
    await tab('dungeon');
    await fits();
    await p.locator('.loot').first().click();
    await p.waitForSelector('#dpx-sheet.show');
    await p.click('#dpx-close');
    await fits();
    assert.deepEqual(errors,[]);
    await go('view=sets&spec=267');
    assert.match(await text('[data-spec][aria-pressed=true]'),/毁灭/);
    await p.route('**/hist/artwork/266.webp',r=>r.abort());
    await p.locator('[data-spec]').filter({hasText:'恶魔学识'}).click();
    await p.waitForSelector('.hx-art[src="/hist/artwork/warlock.webp"]:visible');
    await p.locator('.hx-art').evaluate(n=>n.decode());
    assert.match(await text('[data-spec][aria-pressed=true]'),/恶魔学识/);
    await p.locator('[data-spec]').filter({hasText:'痛苦'}).click();
    await p.waitForSelector('.hx-art[src="/hist/artwork/265.webp"]:visible');
    await p.route('**/hist/artwork/*.webp',r=>r.abort());
    await p.route('**/icons/specs/*.png',r=>r.abort());
    await go('view=sets');
    await p.click('[data-class=paladin]');
    await p.locator('[data-spec]').last().click();
    await p.waitForSelector('.hx-art[hidden]',{state:'attached'});
    assert.match(await text('[data-spec][aria-pressed=true]'),/惩戒/);
    assert.equal(await p.locator('.hx-spec-icon:visible').count(),0);
    await fits();
    assert.deepEqual(errors,[]);
    console.log('OK',count);
  } finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
