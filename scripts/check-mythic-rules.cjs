'use strict';

// 运营提出复核或赛季客户端更新时手动运行。只查公开公告，不修改线上规则。
const { checkNotices } = require('../lib/mythicNotices.cjs');
checkNotices().then(({checkedAt,sources,alerts})=>{
  console.log(JSON.stringify({checkedAt,sources,alerts},null,2));
  if (sources.some(s=>!s.ok)) process.exitCode=1;
  else if (alerts.length) process.exitCode=2;
}).catch(()=>{console.error('公告读取失败，请核对官网。');process.exitCode=1;});
