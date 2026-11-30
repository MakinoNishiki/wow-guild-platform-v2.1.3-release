// Run the production allocation rules without starting a server or changing a saved roster.
const assert = require('node:assert/strict');
global.window = global;
for (const file of ['js/masterDataSnapshot.js', 'js/wbSkillTags.js',
  ...['catalog', 'assignment', 'duty-planner', 'skill-modifiers-data', 'skill-control-modifiers']
    .map(name => 'design-plans/req219-tactics/' + name + '.js')]) require('../' + file);

const { spells, baseCd, alwaysKnown } = TacticsData;
const classes = new Map(MASTER_DATA_SNAPSHOT.classes.map(c => [c.class_key, c.name_zh]));
const specs = MASTER_DATA_SNAPSHOT.specs.map(s => classes.get(s.class_key) + '·' + s.name_zh);
assert.equal(new Set(specs).size, 40);
assert.equal(new Set(spells.map(s => s.id)).size, spells.length);

function duties(people, scenario, raid, row, key, windows) {
  const sheet = { edits: { [row]: { primaryKey: key } }, added: [] };
  const draft = { people, windows, duties: { scenario, sheets: { [scenario]: sheet } } };
  const result = TacticsDuties.snapshot(draft, 'practice', raid).rows.find(r => r.id === row);
  assert.ok(result, row);
  return result.used === key;
}

function probe(spec, skill) {
  const entry = { id: skill.id, cd: baseCd(skill, spec), charges: 1, devotion: true };
  const person = { name: '受测角色', spec, load: [entry] };
  const key = JSON.stringify([person.name, skill.id]);
  const people = [person, { name: '回蓝目标', spec: '牧师·神圣', load: [] }];
  const windows = [{ name: '幽魂盘卷', spellId: 1299010, start: 45000, end: 49000, formation: 'stack', school: '自然' }];
  const axes = [];
  if (TacticsAssignment.raidPlan(windows, people, { 0: key })[0] === key) axes.push('伤前保护');
  if (duties(people, 'm8', true, 'w0heal', key, windows)) axes.push('伤后治疗');
  if (duties(people, 'm8', true, 'mana', key, windows)) axes.push('法力支援');
  if (TacticsAssignment.solve([45000], people, { 0: key })[0] === key) axes.push('外部减伤');
  if (duties(people, 'm8', false, 'malice', key, windows)) axes.push('打断');
  if (duties(people, 'm7', false, 'cc1', key, windows)) axes.push('群控');
  return axes;
}

const rows = specs.map(spec => {
  const abilities = spells.filter(s => s.specs.includes(spec)).map(s => ({
    id: s.id, name: s.name, axes: probe(spec, s), innate: alwaysKnown(s, spec),
    self: s.scope === '自身' && s.targetSide === '友方', modifiers: Boolean(TacticsModifiersData[s.id]),
  }));
  const empty = TacticsAssignment.availableLoad({ name: '受测角色', spec, load: [] });
  assert.deepEqual(empty.map(s => s.id).sort(), abilities.filter(s => s.innate).map(s => s.id).sort());
  return { spec, abilities };
});
if (process.argv.includes('--json')) process.stdout.write(JSON.stringify(rows));
else {
  const axes = ['伤前保护','伤后治疗','法力支援','外部减伤','打断','群控'];
  for (const axis of axes) console.log(axis, rows.filter(r => r.abilities.some(a => a.axes.includes(axis))).length + '/' + rows.length);
}
