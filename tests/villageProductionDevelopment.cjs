const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const resources = ['wood', 'clay', 'iron', 'crop'];
const ids = Array.from({ length: 10 }, (_, index) => 11 + index);
const troopCounts = [[100, 12, 10, 2, 5, 3, 4, 1, 1, 1], [300, 0, 0, 0, 0, 1, 0, 0, 0, 0]];
const villages = [101, 102].map((id, index) => ({
  villageId: String(id), name: index === 0 ? '01. Caesar' : '02. Maurice', playerId: 42, tribeId: 2, population: 1000,
  stationaryTroops: [{ playerId: 42, units: troopCounts[index] }]
}));

(async () => {
  const dom = new JSDOM(`<!doctype html><head></head><body>
    <div id="resourceBar">${resources.map(resource => `<div ng-repeat="resource"><div class="stockContainer ${resource}"><div class="progressbar" value="10000" max-value="100000"></div></div><div class="production"><span class="value">0</span></div></div>`).join('')}</div>
    <div id="apes-v2-village-overlay" class="open"><div class="apes-v2-village-dashboard"><div class="apes-vd-body">
      ${villages.map(village => `<div class="apes-vd-row"><div class="apes-vd-village" data-village-id="${village.villageId}">${village.name}</div></div>`).join('')}
    </div></div></div>
    <div class="tabOwnTroops activeTab currentTab"><div class="ownTroops"><table class="villagesTable">
      <thead class="troopsIconRow"><tr><th></th>${ids.map(id => `<th><i unit-icon data="${id}"></i></th>`).join('')}</tr></thead>
      <tbody>${villages.map((village, index) => `<tr data-village-id="${village.villageId}"><td><a href="#/page:village/villId:${village.villageId}">${village.name}</a></td>${troopCounts[index].map(count => `<td>${count}</td>`).join('')}</tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td>${ids.map((_, index) => `<td>${troopCounts[0][index] + troopCounts[1][index]}</td>`).join('')}</tr></tfoot>
    </table></div></div>
  </body>`, { url: 'https://test.kingdoms.com/#/page:village/villId:101', runScripts: 'outside-only' });
  const w = dom.window;
  const timers = [];
  const nativeTimeout = w.setTimeout.bind(w);
  w.setInterval = (fn, delay) => { timers.push({ fn, delay }); return timers.length; };
  w.setTimeout = (fn, delay) => delay < 200 ? nativeTimeout(fn, delay) : 0;
  w.postMessage = () => {};
  let now = new Date(2026, 10, 30, 12).getTime();
  const OriginalDate = w.Date;
  w.Date = class extends OriginalDate { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } };
  let player = '42';
  w.APES = { context: { getPlayerId: () => player } };
  w.APES_VILLAGE_PALETTE = { getVillages: () => villages };
  const key = suffix => 'apes_qol_village_resource_production_v1:test.kingdoms.com:' + suffix;
  const legacy = { wood: 100, clay: 200, iron: 300, crop: 400 };
  w.localStorage.setItem(key('42'), JSON.stringify({ villages: {
    101: { production: legacy, scannedAt: now - 86400000 },
    102: { production: { wood: 9000, clay: 8000, iron: 7000, crop: 6000 }, scannedAt: now - 86400000 }
  } }));
  w.localStorage.setItem('apes_qol_account_resource_production_history_v1:test.kingdoms.com:42', JSON.stringify([
    { timestamp: now - 2 * 86400000, captured: 2, villages: 2, complete: true, totals: { wood: 999999, clay: 999999, iron: 999999, crop: 999999 } }
  ]));
  w.localStorage.setItem(key('99'), JSON.stringify({ villages: { 101: { production: { wood: 1, clay: 2, iron: 3, crop: 4 }, scannedAt: now - 10000 } } }));
  const setRates = rates => resources.forEach(resource => {
    w.document.querySelector(`#resourceBar .stockContainer.${resource}`).parentElement.querySelector('.production .value').textContent = String(rates[resource] ?? '');
  });
  w.eval(read('js/modules/villageDashboard/resourceProduction.js'));
  const api = w.APES.villageResourceProduction;
  assert.equal(api.historyForVillage('101').length, 1, 'Legacy village reading is kept');
  assert.equal(api.historyForVillage('101')[0].production.crop, 400);
  assert.equal(api.historyForVillage('101').length, 1, 'Account totals cannot create village history');
  const emptyChart = () => w.APES_ACCOUNT_OVERVIEW.resourceDevelopmentHtml([], { villageName: 'Empty village' });
  const rates = { wood: 150, clay: 250, iron: 350, crop: -450 };
  setRates(rates);
  assert.ok(api.captureForScan('101'));
  assert.equal(api.historyForVillage('101').length, 2);
  assert.equal(api.historyForVillage('101').at(-1).production.crop, -450, 'Net crop deficit is preserved');
  assert.equal(api.historyForVillage('102').length, 1, 'Another village is untouched');
  const saved = JSON.parse(w.localStorage.getItem(key('42'))).villages['101'];
  assert.equal(saved.productionHistory.length, 2, 'History is persisted with the scoped village record');
  assert.equal(saved.stock.crop.amount, 10000, 'Storage forecast data is retained');
  now += 10000;
  setRates({ wood: 200, clay: 300, iron: 400, crop: -500 });
  assert.ok(api.captureForScan('101'));
  assert.equal(api.historyForVillage('101').length, 3, 'Later captures append without replacing older points');
  now += 10000;
  setRates({ wood: 999, clay: 300, iron: 400 });
  assert.equal(api.captureForScan('101'), null, 'Incomplete scan is not graphed');
  assert.equal(api.capture(), true, 'Partial current reading remains available to existing consumers');
  assert.equal(api.historyForVillage('101').length, 3, 'Merged partial data does not become a complete historical reading');
  player = '99';
  assert.equal(api.historyForVillage('101').length, 1);
  assert.equal(api.historyForVillage('101')[0].production.crop, 4, 'Sitter/player data is isolated');
  player = 'unknown';
  assert.equal(api.historyForVillage('101').length, 0);
  setRates(rates);
  assert.equal(api.captureForScan('101'), null, 'Unresolved account cannot write village history');
  player = '42';
  // A failed write must preserve old points and allow the identical reading to retry.
  const storageSet = w.Storage.prototype.setItem;
  w.Storage.prototype.setItem = () => { throw new Error('Simulated storage failure'); };
  const length = api.historyForVillage('101').length;
  assert.equal(api.capture(), false);
  assert.equal(api.historyForVillage('101').length, length);
  w.Storage.prototype.setItem = storageSet;
  assert.equal(api.capture(), true);
  assert.equal(api.get('101').production.crop, -450, 'Failed reading can be retried successfully');
  assert.equal(api.historyForVillage('101').length, length, 'Live refreshes do not flood the dated scan history');
  // Early Account Overview versions persisted perVillage before switching to
  // totals-only rows. Recover real old readings without fabricating the gaps.
  const accountKey = 'apes_qol_account_resource_production_history_v1:test.kingdoms.com:42';
  const accountRows = JSON.parse(w.localStorage.getItem(accountKey));
  const totalFields = { captured: 2, villages: 2, complete: true, totals: { wood: 999999, clay: 999999, iron: 999999, crop: 999999 } };
  accountRows.push(
    { ...totalFields, timestamp: now - 3 * 86400000, perVillage: { 101: { wood: 10, clay: 20, iron: 30, crop: -40 }, 102: { wood: 777777, clay: 777777, iron: 777777, crop: 777777 } } },
    { ...totalFields, timestamp: now - 2 * 86400000 + 1000, captured: 1, complete: false, perVillage: { 101: { wood: 11, clay: 21, iron: 31, crop: -41 } } },
    { ...totalFields, timestamp: api.historyForVillage('101')[0].timestamp, perVillage: { 101: { wood: 777, clay: 777, iron: 777, crop: 777 } } },
    { ...totalFields, timestamp: now - 4 * 86400000, perVillage: { 101: { wood: 10, clay: 20, iron: 30, crop: null } } },
    { ...totalFields, timestamp: now - 4 * 86400000 + 1000, perVillage: { 102: { wood: 777777, clay: 777777, iron: 777777, crop: 777777 } } }
  );
  const oldAccountJson = JSON.stringify(accountRows);
  w.localStorage.setItem(accountKey, oldAccountJson);
  const villageJson = w.localStorage.getItem(key('42'));
  const recovered = api.historyForVillage('101');
  assert.equal(recovered.length, length + 2, 'Valid older breakdowns are merged; totals-only and incomplete village values are skipped');
  assert.equal(recovered[0].production.crop, -40);
  assert.equal(recovered[1].production.crop, -41, 'A valid village reading remains usable even when another village failed in that account scan');
  assert.equal(recovered[2].production.crop, 400, 'Dedicated village reading wins over the same legacy timestamp');
  assert.equal(w.localStorage.getItem(accountKey), oldAccountJson, 'Recovering history does not rewrite the original account records');
  assert.equal(w.localStorage.getItem(key('42')), villageJson);
  player = '99';
  assert.equal(api.historyForVillage('101').length, 1, 'Older breakdowns stay within their account');
  player = '42';
  for (const file of ['expandedVillageIntel.js', 'expandedVillageIntelUiFix.js', 'expandedVillageIntelLayout.js', 'expandedVillageInteractionGuard.js', 'expandedVillageRefinementsSafe.js', 'accountOverview.js']) {
    w.eval(read('js/modules/villageDashboard/' + file));
  }
  const manifest = JSON.parse(read('manifest.json'));
  const cssFiles = manifest.content_scripts.find(group => group.css?.includes('css/modules/villageDashboard/armyDevelopmentBalance.css')).css;
  for (const file of cssFiles.filter(file => file.includes('villageDashboard'))) {
    const style = w.document.createElement('style'); style.textContent = read(file); w.document.head.appendChild(style);
  }
  w.dispatchEvent(new w.MessageEvent('message', { source: w, origin: w.location.origin, data: {
    source: 'APES_QOL_VILLAGE_DASHBOARD_BRIDGE', type: 'VILLAGE_SNAPSHOT', payload: { playerId: 42, activeVillageId: '101', villages }
  } }));
  w.document.querySelector('[data-apes-vd-expand="101"]').click();
  await new Promise(resolve => setTimeout(resolve, 60));
  for (const delay of [350, 450, 900]) timers.filter(timer => timer.delay === delay).forEach(timer => timer.fn());
  await new Promise(resolve => setTimeout(resolve, 20));
  let detail = w.document.querySelector('.apes-vd-expanded-intel[data-village-id="101"]');
  assert.ok(detail);
  assert.equal(detail.querySelector('.apes-vd-intel-units'), null, 'Unit counter is removed from markup');
  assert.equal(detail.querySelector('.apes-vd-resource-card'), null, 'Old resource percentage card is not recreated');
  const grid = detail.querySelector('.apes-vd-intel-grid-history');
  assert.deepEqual([...grid.children].map(node => node.className), ['apes-vd-intel-controls', 'apes-vd-development', 'apes-vd-intel-summary']);
  const summary = grid.querySelector('.apes-vd-intel-summary');
  assert.deepEqual([...summary.children].map(node => node.className), ['apes-vd-defense-donut-card', 'apes-vd-dev-card apes-vd-production-development', 'apes-vd-contribution']);
  assert.equal(w.getComputedStyle(summary).gridTemplateColumns, '300px minmax(0,1fr) 260px', 'Compact side cards flank the wider production graph');
  const heights = [...summary.children].map(card => w.getComputedStyle(card).height);
  assert.equal(new Set(heights).size, 1, 'Summary cards use matching heights');
  assert.ok(heights[0] && heights[0] !== 'auto', 'Summary height is fixed');
  assert.equal(w.getComputedStyle(summary.querySelector('.apes-vd-contribution-list')).overflowY, 'auto', 'Unit contribution can scroll inside its card');
  assert.equal(w.getComputedStyle(grid.querySelector('.apes-vd-development')).gridTemplateColumns, 'repeat(2,minmax(0,1fr))');
  assert.match(detail.querySelector('.apes-vd-defense-donut-title').textContent, /Army Composition/);
  const chart = detail.querySelector('.apes-vd-production-development');
  assert.equal(chart.querySelectorAll('polyline').length, 5, 'Village chart has four resources plus Total');
  assert.equal(chart.querySelector('.apes-ao-chart-foot'), null, 'Village production footnote is removed');
  assert.match(chart.textContent, /01\. Caesar/);
  assert.doesNotMatch(chart.textContent, /Account totals|999,999|02\. Maurice/);
  assert.doesNotMatch(chart.textContent, /777,777/);
  assert.match(chart.querySelector('svg').textContent, /Wood: 10\/h/, 'Village graph includes the recovered historical breakdown');
  assert.match(chart.textContent, /-450\/h/);
  assert.match(chart.querySelector('svg').textContent, /Total: 300\/h/, 'Village total sums its own resources, including negative crop');
  assert.equal(detail.querySelectorAll('.apes-vd-contribution-row').length, 10, 'Contribution can display all ten trained unit types');
  assert.match(detail.querySelector('.apes-vd-contribution-row').title, /100 of 400 account-wide/);
  // Role changes still filter military charts, with composition retained below.
  const role = detail.querySelector('.apes-vd-role-select'); role.value = 'Defense';
  role.dispatchEvent(new w.Event('change', { bubbles: true }));
  detail = w.document.querySelector('.apes-vd-expanded-intel[data-village-id="101"]');
  assert.match(detail.querySelector('.apes-vd-defense-donut-title').textContent, /Defensive Army Composition/);
  assert.match(detail.querySelectorAll('.apes-vd-development .apes-vd-dev-card')[1].textContent, /Anti Infantry/);
  assert.match(emptyChart(), /No production history for this village/);
  assert.doesNotMatch(emptyChart(), /NaN|Account totals/);
  const accountChart = w.APES_ACCOUNT_OVERVIEW.resourceDevelopmentHtml([{ timestamp: now, complete: true, captured: 1, villages: 1, totals: legacy }]);
  assert.match(accountChart, /Each point represents one complete Scan Now pass/, 'Account Overview retains its own chart footnote');
  async function showTroops(counts) {
    const table = w.document.querySelector('.ownTroops table');
    const cells = table.querySelector('tbody tr').querySelectorAll('td');
    const totals = table.querySelectorAll('tfoot td');
    counts.forEach((count, index) => {
      cells[index + 1].textContent = String(count);
      totals[index + 1].textContent = String(count + troopCounts[1][index]);
    });
    assert.equal(await w.APES.villageDashboardIntel.refreshTroops(), true);
    return w.document.querySelector('.apes-vd-expanded-intel[data-village-id="101"]');
  }
  detail = await showTroops([1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(detail.querySelectorAll('.apes-vd-contribution-row').length, 1);
  assert.equal(detail.querySelector('.apes-vd-intel-summary').children.length, 3, 'One troop keeps both side cards');
  detail = await showTroops(Array(10).fill(0));
  const productionOnly = detail.querySelector('.apes-vd-intel-summary');
  assert.ok(productionOnly.classList.contains('apes-vd-production-only'));
  assert.equal(productionOnly.children.length, 1, 'Zero trained troops leaves just village production');
  assert.equal(productionOnly.querySelector('.apes-vd-contribution,.apes-vd-defense-donut-card'), null);
  assert.equal(w.getComputedStyle(productionOnly).gridTemplateColumns, 'minmax(0,1fr)', 'Production uses the full available width');
  assert.equal(detail.querySelectorAll('.apes-vd-development > .apes-vd-dev-card').length, 2, 'Military development cards are retained');
  detail = await showTroops(troopCounts[0]);
  if (process.env.APES_VILLAGE_PREVIEW) {
    // Fixture data for visual QA; assertions above use the real capture path.
    const store = JSON.parse(w.localStorage.getItem(key('42')));
    store.villages['101'].productionHistory = Array.from({ length: 32 }, (_, index) => ({
      timestamp: now - (31 - index) * 86400000,
      production: { wood: 5000 + index * 100, clay: 4600 + index * 80, iron: 4200 + index * 75, crop: 6000 + index * 250 - (index > 20 ? (index - 20) * 1600 : 0) }
    }));
    w.localStorage.setItem(key('42'), JSON.stringify(store));
    const armyKey = 'apes_qol_village_army_history_v1:test.kingdoms.com:42';
    const armyStore = JSON.parse(w.localStorage.getItem(armyKey));
    armyStore.villages['101'] = Array.from({ length: 32 }, (_, index) => ({
      timestamp: now - (31 - index) * 86400000, day: '2026-11-' + String(index + 1).padStart(2, '0'),
      tribeId: 2, counts: troopCounts[0].map(count => Math.round(count * (index + 1) / 32))
    }));
    w.localStorage.setItem(armyKey, JSON.stringify(armyStore));
    const previewRole = detail.querySelector('.apes-vd-role-select'); previewRole.value = 'Offense'; previewRole.dispatchEvent(new w.Event('change', { bubbles: true }));
    timers.filter(timer => timer.delay === 900).forEach(timer => timer.fn());
    await new Promise(resolve => setTimeout(resolve, 20));
    const style = w.document.createElement('style');
    style.textContent = 'body{margin:0;background:#313a28}body>:not(#apes-v2-village-overlay){display:none!important}#apes-v2-village-overlay{position:static!important;display:block!important;padding:16px!important;font-family:Arial,sans-serif!important}.apes-v2-village-dashboard{width:100%!important;max-height:none!important}.apes-vd-body{overflow:visible!important;max-height:none!important}.apes-vd-row{display:none!important}';
    w.document.head.appendChild(style);
    fs.writeFileSync(process.env.APES_VILLAGE_PREVIEW, '<!doctype html>' + w.document.documentElement.outerHTML);
    await showTroops([1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    fs.writeFileSync(process.env.APES_VILLAGE_PREVIEW.replace(/\.html$/, '-single.html'), '<!doctype html>' + w.document.documentElement.outerHTML);
    await showTroops(Array(10).fill(0));
    fs.writeFileSync(process.env.APES_VILLAGE_PREVIEW.replace(/\.html$/, '-empty.html'), '<!doctype html>' + w.document.documentElement.outerHTML);
  }
  dom.window.close();
  console.log('Village production: scoped persistent history, legacy seed, signed crop, partial/failed reads, layout order, five-series graph, role selection and contribution passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
