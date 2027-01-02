// REQ-231. Only this sanitized public index is served. No routes to the workspace.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {outsideCheckout, checkedFile} = require('./release.cjs');
const root = path.resolve(__dirname,'../..');
const filename = 'monthly.json';
const maxBytes = 4 * 1024 * 1024;
const date = s => typeof s==='string' && /^20\d\d-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
const validText = s => typeof s==='string' && s.trim().length>0 && s.length<=256 && !/[<>\x00-\x1f]/.test(s);
const safeImage = value => /^https:\/\/(?:wow|nie)\.res\.netease\.com\/[\w./%-]+\.(?:png|jpe?g|webp)$/i.test(value);
const editionUrl = m => 'https://db.damijing.com/trading/'+m.slice(0,4)+'/'+Number(m.slice(-2));
const only = (obj,fields) => obj && typeof obj==='object' && Object.keys(obj).every(k=>fields.includes(k));

// Cross-checked January listings only. Do not admit arbitrary international
// catalogs or promote a provisional price list to an official CN edition.
const januaryPrices = {
  286634:525,288214:500,260409:500,286654:350,288203:700,249946:440,250911:440,
  260411:150,288181:135,288180:135,260934:100,270288:50,274628:50,279436:50,
  274058:40,288217:40,288176:150,288160:150,288159:150,288173:150,288177:150,
  288212:135,288182:135,288205:135,288179:135,288207:135,248727:95,260394:80
};
function checkedJanuary(m) {
  return m.month==='2027-01' && m.source==='https://www.todayinwow.com/trading-post/2027/january' &&
    m.build==='12.1.7.71586' && m.startsOn==='2027-01-02' &&
    m.rewards?.length===1 && m.rewards[0].id===286635 &&
    m.items?.length===Object.keys(januaryPrices).length &&
    m.items.every(i=>Object.hasOwn(januaryPrices,i.id) && januaryPrices[i.id]===i.price);
}

function validated(months) {
  assert(Array.isArray(months) && new Set(months.map(m=>m.month)).size===months.length,'重复或格式错误的月单');
  for (const m of months) {
    assert(only(m,['auto','month','source','published','availableFrom','startsOn','items','rewards','build','note','provisional','idSource']));
    assert(m.auto===true && typeof m.provisional==='boolean' && date(m.published) && date(m.startsOn) &&
      m.startsOn.slice(0,7)===m.month && validText(m.availableFrom) && /^\d+\.\d+\.\d+\.\d+$/.test(m.build));
    assert(m.provisional ? m.source===editionUrl(m.month) || checkedJanuary(m) : /^https:\/\/wow\.blizzard\.cn\/news\/\d+\/(?:index|\d+_\d+)\.html$/.test(m.source));
    if (m.idSource!==undefined) assert.equal(m.idSource,editionUrl(m.month));
    if (m.note!==undefined) assert(validText(m.note));
    const names = new Set(), ids = new Set();
    for (const list of [m.rewards,m.items]) {
      assert(Array.isArray(list) && list.length>0 && list.length<=1500,'月单缺少奖励或商品');
      for (const item of list) {
        assert(only(item,['name','id','type','alias','note','price','status','image','shop']));
        assert(validText(item.name) && validText(item.type));
        if (item.alias!==undefined) assert(validText(item.alias));
        if (item.note!==undefined) assert(validText(item.note));
        if (item.image!==undefined) assert(typeof item.image==='string' && safeImage(item.image));
        assert([undefined,'返场','待核'].includes(item.status) && [undefined,'分销'].includes(item.shop));
        if (list===m.rewards) assert(!('price' in item));
        else assert(Number.isSafeInteger(item.price) && item.price>=0 && item.price<100000);
        assert(!names.has(item.name) && !names.has(item.alias),'重复商品或奖励 '+item.name);
        names.add(item.name);
        if (item.alias) names.add(item.alias);
        if (item.id!==undefined) {
          assert(Number.isSafeInteger(item.id) && item.id>0 && !ids.has(item.id),'物品编号无效或重复');
          ids.add(item.id);
        } else assert(item.status==='待核','未知编号必须标注待核');
      }
    }
  }
  return months;
}
function directory(dir) {
  assert(dir && path.isAbsolute(dir),'需指定仓库外的 WB_TRADING_POST_MONTHLY_DIR 绝对目录');
  const real = fs.realpathSync.native(dir);
  outsideCheckout(root,real);
  return real;
}
function readMonthly(dir=process.env.WB_TRADING_POST_MONTHLY_DIR) {
  if (!dir || !fs.existsSync(dir)) return [];
  const real = directory(dir);
  if (!fs.existsSync(path.join(real,filename))) return [];
  const file = checkedFile(real,filename);
  assert(fs.statSync(file).size<=maxBytes,'活动月单过大');
  return validated(JSON.parse(fs.readFileSync(file,'utf8')));
}
function atomic(dir,name,bytes,mode=0o640) {
  const tmp = path.join(dir,'.'+randomUUID()+'.tmp');
  fs.writeFileSync(tmp,bytes,{flag:'wx',mode});
  fs.renameSync(tmp,path.join(dir,name));
  assert(fs.readFileSync(checkedFile(dir,name)).equals(bytes));
}
function saveMonth(dir,month,privateDir=dir) {
  const real = directory(dir);
  const state = directory(privateDir);
  validated([month]);
  // Single-writer guard. Refuse to discard an existing month on partial parses.
  const lock = path.join(state,'.monthly.lock');
  fs.writeFileSync(lock,String(process.pid),{flag:'wx'});
  try {
    const before = readMonthly(real);
    const old = before.find(d=>d.month===month.month);
    if (old) {
      if (!old.provisional && month.provisional) return 'kept';
      if (old.provisional && month.provisional) month={...month,published:old.published};
      if (JSON.stringify(month)===JSON.stringify(old)) return 'unchanged';
      assert(old.source===month.source || old.provisional,'来源冲突，需核对');
      const all = [...month.rewards,...month.items];
      for (const prev of [...old.items,...old.rewards]) {
        const next = all.find(it=>prev.id ? it.id===prev.id : it.name===prev.name || it.alias===prev.name);
        assert(next && ('price' in next)===('price' in prev),'月单缺失或改变奖励 '+prev.name);
      }
    }
    const output = [...before.filter(m=>m!==old),month].sort((a,b)=>b.month.localeCompare(a.month));
    const bytes = Buffer.from(JSON.stringify(validated(output)));
    assert(bytes.length<=maxBytes,'活动月单过大');
    if (old) atomic(state,'previous.json',Buffer.from(JSON.stringify(before)),0o600);
    atomic(real,filename,bytes);
    assert.deepEqual(readMonthly(real),output);
    return old?'updated':'added';
  } finally { fs.unlinkSync(lock); }
}
module.exports = {readMonthly,saveMonth,validated,atomic,directory,editionUrl,safeImage,date};
