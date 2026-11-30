const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const source = read('js/modules/barracksTraining/dayPlanner.js');
const style = read('css/features/barracksTrainingDayPlanner.css');
const fixtures = ['great-barracks-training.html', 'great-stable-training.html'].map(name => read('tests/fixtures/' + name));
const dom = new JSDOM('<!doctype html><head><style>' + style + '</style></head><body>' + fixtures.join('') + '</body>', {
  runScripts: 'outside-only', url: 'https://test.kingdoms.com/'
});
const w = dom.window;
let tick;
w.setInterval = fn => { tick = fn; };
// Static troop costs from the dumps. Visible costs have the live-world discount.
w.Travian = { Config: { troopConfig: { 11: { costs: { 1: 85, 2: 65, 3: 30 } }, 16: { costs: { 1: 280, 2: 320, 3: 260 } } } } };
w.eval(source);
tick();
assert.equal(w.document.querySelectorAll('.qol-training24-plan').length, 0, 'Existing off-by-default behavior is preserved');
w.localStorage.setItem('qol_barracks24hPlanner', 'true');
tick();
const buildings = [29, 30].map(type => w.document.querySelector('.buildingType' + type));
const expected = [
  { name: 'Great Barracks', seconds: 26, count: 3323, costs: [228, 174, 81], total: '1,605,009', hourly: '66,875.38' },
  { name: 'Great Stable', seconds: 127, count: 680, costs: [756, 864, 702], total: '1,578,960', hourly: '65,790' }
];
function verify(building, item) {
  const plans = building.querySelectorAll('.qol-training24-plan');
  assert.equal(plans.length, 1);
  const plan = plans[0];
  assert.equal(plan.querySelector('.qol-training24-heading').textContent, '24h ' + item.name + ' run');
  assert.equal(plan.querySelector('.qol-training24-units strong').textContent, item.count.toLocaleString('en-US'));
  assert.deepEqual([...plan.querySelectorAll('.qol-training24-resource strong')].map(node => node.textContent), item.costs.map(cost => (cost * item.count).toLocaleString('en-US')));
  assert.equal(plan.querySelector('.qol-training24-total').textContent, `Total: ${item.total} Resources | ${item.hourly} Resources/hour`);
  assert.equal(w.getComputedStyle(building.querySelector('.description')).display, 'none', 'Great buildings use the replacement styles');
  assert.equal(w.getComputedStyle(plan).display, 'flex');
  return plan;
}
buildings.forEach((building, index) => verify(building, expected[index]));
// The live slider value must win over a misleading undiscounted-cost estimate.
for (const [index, building] of buildings.entries()) {
  const item = expected[index];
  const original = verify(building, item);
  const footer = building.querySelector('.costsFooter');
  const input = building.querySelector('input');
  const quantity = index === 0 ? 65 : 50;
  const duration = quantity * item.seconds;
  footer.querySelector('.timeValue').textContent = [Math.floor(duration / 3600), Math.floor(duration / 60) % 60, duration % 60].map(number => String(number).padStart(2, '0')).join(':');
  ['wood', 'clay', 'iron'].forEach((resource, idx) => { footer.querySelector('.' + resource + 'Value .resourceValue').textContent = (item.costs[idx] * quantity).toLocaleString('en-US'); });
  input.value = String(quantity);
  tick();
  assert.equal(verify(building, item), original, 'Batch selection leaves normalized figures unchanged');
  input.value = '';
  if (index === 1) {
    // With no explicit quantity, test inference against the exact Great costs.
    // A discounted batch without its live slider value is inherently ambiguous.
    ['wood', 'clay', 'iron'].forEach((resource, idx) => { footer.querySelector('.' + resource + 'Value .resourceValue').textContent = [840, 960, 780][idx] * quantity; });
    tick();
    verify(building, { ...item, costs: [840, 960, 780], total: '1,754,400', hourly: '73,100' });
    continue;
  }
  tick();
  assert.equal(verify(building, item), original, 'Great multiplier prevents treating each troop as three troops');
}
// Replacing the unit panel must replace the plan, not leave the prior unit's data.
const stable = buildings[1];
stable.querySelector('.unitHeader .unitIcon').setAttribute('data', '15');
stable.querySelector('.costsFooter .timeValue').textContent = '00:02:00';
stable.querySelector('input').value = '1';
['wood', 'clay', 'iron'].forEach((resource, idx) => { stable.querySelector('.' + resource + 'Value .resourceValue').textContent = [900, 450, 600][idx]; });
tick();
assert.equal(stable.querySelector('.qol-training24-units strong').textContent, '720');
assert.match(stable.querySelector('.qol-training24-plan').textContent, /648,000/);
w.localStorage.setItem('qol_barracks24hPlanner', 'false');
tick();
assert.equal(w.document.querySelectorAll('.qol-training24-plan').length, 0);
for (const building of buildings) assert.notEqual(w.getComputedStyle(building.querySelector('.description')).display, 'none', 'Disabling restores the native description');
dom.window.close();
console.log('Great Barracks and Great Stable: supplied costs/times, correct 24h counts, discounts, batch inference, styles, unit switching and shared toggle passed.');
