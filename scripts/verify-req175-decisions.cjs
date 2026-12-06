'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function checkRoutes() {
  const read = name => fs.readFileSync(path.join(__dirname,'../design-plans/req175-trial',name),'utf8');
  const reader = read('story.js').split('const paper = document.querySelector')[0];
  const engine = vm.runInNewContext(read('encounter.js') + '\n' + reader +
    '\n;({chapterScenes,whistleInterlude,nextScene,rankJourney,SPEC_VECTORS,journeyVector})');
  const {chapterScenes,whistleInterlude,nextScene,rankJourney,SPEC_VECTORS} = engine;
  const terms = fs.readFileSync(path.join(__dirname,'../js/wbRaidSpecs.js'),'utf8');
  const forbidden = new Set(['圣光','奥术','吐息','图腾','食尸鬼','冰刺','混乱之箭','毒刃','酒葫芦','炎爆','盾牌格挡','恶魔','虚空','低语','月光','咒印','法术','治疗术','奶妈','坦克','DPS','仆从','潜行','开怪','读条','爆发窗口','猎豹形态','雨水法术']);
  for (const match of terms.matchAll(/\['[A-Z]+',\s*'([^']+)'/g)) forbidden.add(match[1]);
  for (const match of terms.matchAll(/\[\d+,'[^']+','([^']+)'\]/g)) forbidden.add(match[1]);
  const leak = new RegExp([...forbidden].join('|'));
  const samples = [...whistleInterlude.paragraphs];
  for (const step of chapterScenes) {
    assert.equal(step.options.length,4);
    // Every scene has the same neutral centre even when all four actions help the convoy.
    for (const [axis,value] of engine.journeyVector(step.options).entries()) {
      const profiles = Object.values(SPEC_VECTORS);
      const centre = profiles.reduce((sum,v) => sum+v[axis],0) / profiles.length;
      assert.ok(Math.abs(value-centre) < 1e-10,step.title);
    }
    samples.push(step.title,step.intro,step.question,step.caption,step.alt,...(step.recall?.lines || []));
    for (const answer of step.options) {
      samples.push(answer.text,answer.effect,answer.memory);
      assert.equal(answer.delta.length,5);
      assert.ok(answer.delta.every(v => Number.isInteger(v) && v >= -2 && v <= 3));
    }
  }
  for (const line of samples.filter(Boolean)) assert.doesNotMatch(line,leak);
  const examples = new Map(), seen = new Set(), lengths = new Set();
  const hits = Object.fromEntries(Object.keys(SPEC_VECTORS).map(id=>[id,0]));
  let seed = 175, finalChanges = 0, closeCount = 0;
  function nextChoice() {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed >>> 30;
  }
  for (let n = 0; n < 16384; n++) {
    const answers = [], steps = [], acts = [];
    let step;
    while ((step = nextScene(answers))) {
      assert.ok(steps.length < 14);
      seen.add(step);
      acts.push(step.act);
      const choice = nextChoice();
      steps.push(choice);
      answers.push(step.options[choice]);
    }
    assert.deepEqual([...new Set(acts)],[1,2,3,4,5,6]);
    lengths.add(steps.length);
    const [p,s] = rankJourney(answers);
    hits[p.id]++;
    if (p.score-s.score <= 0.035) closeCount++;
    if (!examples.has(p.id)) examples.set(p.id,{
      id:p.id,peer:s.id,steps,choices:answers.map(o=>o.text),effects:answers.map(o=>o.effect)
    });
    const prefix = answers.slice(0,-1);
    const endings = nextScene(prefix).options.map(option => rankJourney([...prefix,option])[0].id);
    if (new Set(endings).size > 1) finalChanges++;
    assert.equal(endings[steps.at(-1)],p.id);
  }
  assert.deepEqual([...examples.keys()].sort(),Object.keys(SPEC_VECTORS).sort());
  assert.equal(seen.size,chapterScenes.length);
  assert.deepEqual([...lengths].sort(),[13,14]);
  assert.ok(finalChanges > 0 && finalChanges < 16384);
  assert.ok(closeCount > 0 && closeCount < 16384);
  return {examples:[...examples.values()],scenes:seen.size,finalChanges,closeCount,hits};
}
module.exports = {checkRoutes};
if (require.main === module) {
  const {examples,scenes,finalChanges,closeCount,hits} = checkRoutes();
  console.log(JSON.stringify({samples:16384,specializations:examples.length,scenes,finalChanges,closeCount,
    fewest:Math.min(...Object.values(hits)),most:Math.max(...Object.values(hits))}));
}
