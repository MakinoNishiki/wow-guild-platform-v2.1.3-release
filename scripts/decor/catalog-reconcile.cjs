'use strict';
// REQ-240. Produces a local review batch only. Never opens a DB connection.
const assert = require('node:assert/strict');
const groups = require('./offers-1217.json');

function by(rows, field) {
  const map = new Map();
  for (const row of rows) {
    const id = row[field];
    assert(Number.isSafeInteger(id) && id > 0 && !map.has(id), 'Invalid or duplicate ' + field + ' ' + id);
    map.set(id,row);
  }
  return map;
}

function aggregate(rows, parent, value) {
  const result = new Map();
  for (const row of rows) {
    const id = row[parent];
    if (!result.has(id)) result.set(id, new Set());
    result.get(id).add(row[value]);
  }
  return result;
}

function plain(html) {
  return html.replace(/<(script|style)\b[\s\S]*?<\/\1>/ig,' ').replace(/<[^>]*>/g,' ')
    .replace(/&nbsp;|&#160;/gi,' ').replace(/\s+/g,' ').trim();
}

// Names from the local client. An announcement only establishes acquisition,
// timing and prices. Missing or amended facts must go back to review.
function offerSource(g, name, cost, article) {
  const {tag,news,from,to} = g;
  let context, sources, description;
  const event = news===24315283?'紊乱时间流':news===24315750?'冬幕节':'奇闻之境';
  const range = from ? from+' 至 '+to : '';
  const vendor = (vendor,zones,price,extra=[]) => ({
    type:'vendor',vendor,zones,...(price?{price:[price]}:{}),context:[...context,...extra]
  });
  if (news===24315283) {
    const [month,day]=from.slice(5).split('-').map(Number);
    assert(article.replace(/[“”]/g,'').includes(month+'月'+day+'日当周 '+tag), 'Week changed '+tag);
    assert(article.includes('时空扭曲徽章') && article.includes(name+' '+tag+' 住宅装饰 '+cost+' '), 'Timewalking price changed '+name);
    context=[{label:'活动',value:event},{label:'轮换',value:range}];
    sources=[vendor(tag+'时空漫游商人',[],{currency_id:1166,amount:cost})];
    description=tag+'时空漫游商人 · '+range+' · '+cost+' 时空扭曲徽章';
  } else if (news===24315750) {
    assert.equal(cost,undefined);
    const start = article.indexOf('乔莉·极爆');
    const city = article.indexOf('麦克斯·考伯宾奇', start);
    const end = article.indexOf('守护住宅区',city);
    assert(start>=0 && city>start && end>city && article.includes('12月15日至1月2日'));
    const residential = tag==='住宅区及主城';
    const section = residential?article.slice(start,city):article.slice(city,end);
    assert((' '+section+' ').includes(' '+name+' '), 'Winter Veil offering changed '+name);
    context=[{label:'节日',value:event+' '+range}];
    const gold=[{label:'价格',value:'金币，金额待核实'}];
    const mixed=[{label:'价格',value:'附魔雪花、金币，具体标价待核实'}];
    sources=[
      ...(residential?[vendor('乔莉·极爆',['烈风海岸'],null,gold),vendor('霍莉·闪亮',['创始者之角'],null,gold)]:[]),
      vendor('麦克斯·考伯宾奇',['奥格瑞玛'],null,mixed),vendor('T·J·吉波克',['铁炉堡'],null,mixed)
    ];
    description=range+' · '+sources.map(s=>s.zones[0]+' '+s.vendor).join(' / ')+' · 价格待核实';
  } else {
    assert.equal(news,24317867);
    assert(article.replace(/： /g,'：').includes(name+' 缚银：'+cost+' '), 'Price changed '+name);
    assert(article.includes('棘坟镇拜访笔尖'));
    context=[{label:'另可前往',value:'角色选择界面或主菜单的奇闻之境商店'}];
    sources=[vendor('笔尖',['棘坟镇'],{currency_id:3361,amount:cost})];
    description='奇闻之境商店 / 棘坟镇 笔尖 · '+cost+' 缚银';
  }
  sources.push({type:'event',event,source_label:news===24315750?'节日':'活动'});
  return {sources,source_text:event+' · '+description};
}

function buildRows(input) {
  const {houses,items,tagLinks,tags,subLinks,subcategories,dyes,currencies,articles,build} = input;
  assert.equal(build,'12.1.7.71586');
  const records=by(houses,'ID'), inventory=by(items,'id'), texts=by(tags,'DataTag');
  const sub=by(subcategories,'ID'), dye=new Set(dyes.map(x=>x.HouseDecorID));
  const categories=aggregate(subLinks,'HouseDecorID','DecorSubcategoryID');
  const labels=aggregate(tagLinks,'HouseDecorID','DataTagID');
  const money=by(currencies,'ID');
  assert.equal(money.get(1166)?.Name_lang,'时空扭曲徽章');
  assert.equal(money.get(3361)?.Name_lang,'缚银');
  const rows=[];
  for (const group of groups) {
    const article = plain(articles[group.news]);
    for (const [record,item,cost] of group.offers) {
      const h=records.get(record), i=inventory.get(item);
      assert(h && i && h.ItemID===item && h.ModelType===1 && h.Flags===3, 'Mismatch '+record);
      assert(h.Name_lang && !/^\[DNT\]/i.test(h.Name_lang) && h.ModelFileDataID>0 && h.ThumbnailFileDataID>0);
      assert.equal(i.quality,h.Field_12_0_0_63534_015);
      const subcategory_ids=[...(categories.get(record)||[])].sort((a,b)=>a-b);
      const category_ids=[...new Set(subcategory_ids.map(id=>sub.get(id).DecorCategoryID))];
      const rowTags={};
      for(const id of labels.get(record)||[]) {
        const text=texts.get(id)?.Description_lang;
        if(text) rowTags[id]=text;
      }
      const sizes=Object.keys(rowTags).map(Number).filter(id=>id>=65 && id<=69);
      assert.equal(sizes.length,1,'Check client size '+record);
      rows.push({
        record_id:record,entry_type:1,item_id:item,name:h.Name_lang,
        icon_file_id:h.ThumbnailFileDataID,asset_id:h.ModelFileDataID,model_scene_id:h.UiModelSceneID||null,
        quality:i.quality,size:sizes[0],placement_cost:h.WeightCost,category_ids,subcategory_ids,
        tags:rowTags,indoors:Boolean(h.Flags&2),outdoors:Boolean(h.Flags&1),
        can_customize:dye.has(record),first_acquisition_bonus:h.FirstTimeAcquisitionXP,
        client_version:'12.1.7',run_id:'req240-71586-01',...offerSource(group,h.Name_lang,cost,article)
      });
    }
  }
  by(rows,'record_id'); by(rows,'item_id');
  assert.equal(rows.length,86,'Unexpected review batch size');
  return rows.sort((a,b)=>a.record_id-b.record_id);
}

function compare(live, input, target, date) {
  const records=by(live,'record_id'), all=by(input.houses,'ID'), items=by(input.items,'id');
  const existing=live.filter(x=>x.entry_type===1);
  const liveItems=new Set(existing.map(x=>x.item_id)), liveNames=new Set(existing.map(x=>x.name));
  const expected=by(target,'record_id');
  const missing=[],conflicts=[],review=[],drift=[],retain=[];
  const windows=groups.map(g=>({
    news:g.news,tag:g.tag,from:g.from,to:g.to,total:g.offers.length,
    window:!g.from?'公告已发布':date<g.from?'待开放':date===g.to?'交接日，以游戏内日历为准':date>g.to?'该期已过':'公告期间'
  }));
  for(const row of target) {
    const before=records.get(row.record_id);
    if (before) {
      if(before.entry_type!==1||before.item_id!==row.item_id) conflicts.push(row.record_id);
      continue;
    }
    if (liveItems.has(row.item_id)||liveNames.has(row.name)) conflicts.push(row.record_id);
    else missing.push(row);
  }
  for(const h of input.houses) {
    const row=records.get(h.ID);
    if(!row) {
      if(!expected.has(h.ID) && items.has(h.ItemID) && !liveItems.has(h.ItemID) && h.Name_lang && !/^\[DNT\]/i.test(h.Name_lang))
        review.push({record_id:h.ID,item_id:h.ItemID,name:h.Name_lang,duplicateName:liveNames.has(h.Name_lang)});
      continue;
    }
    if(row.entry_type!==1)continue;
    for(const [key,value] of Object.entries({
      name:h.Name_lang,item_id:h.ItemID,placement_cost:h.WeightCost,icon_file_id:h.ThumbnailFileDataID,
      ...(h.ModelType===1?{asset_id:h.ModelFileDataID}:{})
    })) if(Object.hasOwn(row,key)&&row[key]!==value)
      drift.push({record_id:h.ID,key,online:row[key],client:value});
  }
  for(const row of existing)if(!all.has(row.record_id))retain.push(row.record_id);
  const report={date,build:input.build,live:live.length,missing:missing.length,conflicts,windows,
    unclassified:target.filter(x=>!x.category_ids.length).map(x=>x.record_id),review,drift,retain};
  return {report,missing,preview:[...live,...missing].sort((a,b)=>a.record_id-b.record_id)};
}

module.exports={buildRows,compare,plain,groups};
