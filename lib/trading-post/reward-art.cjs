'use strict';
// The base inventory stays immutable. Only reviewed supplements next to the monthly lists are published.
const fs=require('node:fs');
const path=require('node:path');
const {checkedFile,outsideCheckout,sha}=require('./release.cjs');
const januaryItems=require('./january-2027-art.json');
const rewards = [
  {month:'2027-01',id:286635,build:'12.1.7.71586', files:[
    ['icons/286635.webp',4540,'e437c5d86bfbb973e4dee5a3b1e4dd03ba05011a88c37f99d34d75e0371b01fb'],
    ['models/286635.jpg',150176,'678996a1ed733012bb8d3200070e874600f6d83fb2bc98259d0b8972cbac2213'],
    ['models/286635.webp',172124,'240e6f94ae4ac0493fb0b359f948f432cc8eeca2f161e91d9878a4b7efae0f4a'],
    ['models/286635.glb',1554112,'1710c4bd9c31b7bd82d8fcf3698207180b412c2c01ac36bfb670da51ccf60a45']
  ]}
];
function readRewardArt(repo,monthlyDir,root=process.env.WB_TRADING_POST_REWARDS_ROOT){
  const result={files:new Map(),ids:[]};
  const folder=root || (monthlyDir && path.join(monthlyDir,'reward-art'));
  if(!folder || !path.isAbsolute(folder) || !fs.existsSync(folder))return result;
  const dir=fs.realpathSync.native(folder);
  outsideCheckout(repo,dir);
  result.dir=dir;
  for(const reward of [...rewards,...januaryItems]){
    if(!rewards.includes(reward) && !reward.files.some(([key])=>fs.existsSync(path.join(dir,key)))) continue;
    try {
      for(const [key,bytes,digest] of reward.files){
        const file=checkedFile(dir,key);
        if(fs.statSync(file).size!==bytes||sha(fs.readFileSync(file))!==digest)throw Error('invalid file');
      }
      for(const [key,bytes,sha256] of reward.files)result.files.set(key,{bytes,sha256});
      result.ids.push(reward.id);
    }catch{console.warn('[trading-post] 商栈资源未通过校验',reward.id);}
  }
  return result;
}
module.exports={readRewardArt,rewards};
