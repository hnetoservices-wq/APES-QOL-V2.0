const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const flush = () => new Promise(resolve => setTimeout(resolve, 45));
const base = 'https://static.kingdoms.com/game/0.120.33/layout/images/';
const openWindows = new Set();
async function setup(winter = true) {
  const dom = new JSDOM(read('tests/fixtures/winterArtwork.html'), { url: 'https://test.kingdoms.com/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, timers = [];
  openWindows.add(w);
  let enabled = true;
  if (!winter) { w.document.body.classList.remove('winter'); w.document.querySelectorAll('.buildingThemeOverlay').forEach(node => node.remove()); }
  w.isQolEnabled = () => enabled;
  w.setInterval = fn => { timers.push(fn); return timers.length; };
  w.eval(read('js/features/visualTribeSkins.js'));
  w.eval(read('js/modules/visualTribeSkins/seasonalArtwork.js'));
  await flush();
  return { w, d: w.document, api: w.APES_TRIBE_SKINS, dom, async sync() { timers.forEach(fn => fn()); await flush(); }, async disable() { enabled = false; w.dispatchEvent(new w.CustomEvent('qol_setting_changed', { detail: { key: 'visualTribeSkins', enabled: false } })); timers.forEach(fn => fn()); await flush(); } };
}
(async () => {
  for (const isWinter of [true, false]) {
    const e = await setup(isWinter), { w, d, api } = e;
    const image = d.querySelector('.villageBackground img.location');
    const native = image.parentElement.querySelector('.buildingThemeOverlay:not([data-qol-season-owned])');
    assert.equal(d.documentElement.classList.contains('qol-daylight-enabled'), false);
    assert.equal(api.getEffectiveArtwork(), isWinter ? 'winter' : 'standard');
    api.set('gaul'); await e.sync();
    assert.equal(image.src, base + 'building/thumb/g46_g20.png');
    assert.equal(image.parentElement.querySelector('[data-qol-season-owned]')?.src,
      isWinter ? base + 'themes/winter/building/w46_g20.png' : undefined,
      'Server default matches winter snow to the selected tribe');
    const winterChoice = d.querySelector('[data-artwork="winter"]');
    assert.ok(winterChoice, 'Winter is selectable');
    winterChoice.click(); await e.sync();
    assert.equal(api.getArtwork(), 'winter');
    assert.equal(w.localStorage.getItem('apes_visual_tribe_skin_artwork_v1'), 'winter');
    assert.equal(d.querySelector('.village.viewBackground').style.getPropertyValue('--qol-season-background'), `url("${base}themes/winter/illustration/villageView/village_view_water.jpg")`);
    assert.match(d.querySelector('.resources.viewBackground').style.getPropertyValue('--qol-season-background'), /themes\/winter.*resources_view/);
    assert.match(d.querySelector('.resDistribution').style.getPropertyValue('--qol-season-background'), /themes\/winter.*resources11115/);
    assert.match(d.querySelector('.waterOverlay').style.getPropertyValue('--qol-season-background'), /themes\/winter.*resources_waterlayer/);
    assert.match(d.querySelector('.premiumLocationBackground').style.getPropertyValue('--qol-season-background'), /themes\/winter.*premiumLocation_1/);
    api.set('gaul'); await e.sync();
    assert.equal(image.src, base + 'building/thumb/g46_g20.png');
    let snow = image.parentElement.querySelector('[data-qol-season-owned]');
    assert.equal(snow.src, base + 'themes/winter/building/w46_g20.png');
    assert.equal(w.getComputedStyle(snow).display, 'none', 'Pending snow cannot show a broken-image icon');
    snow.dispatchEvent(new w.Event('load'));
    assert.equal(snow.hasAttribute('data-qol-season-loaded'), true);
    assert.equal(w.getComputedStyle(snow).display, 'block', 'Winter snow displays even on non-winter servers');
    assert.equal(w.getComputedStyle(snow).pointerEvents, 'none');
    if (native) assert.equal(native.hasAttribute('data-qol-season-hidden'), true, 'Native Teuton snow cannot cover a Gaul building');
    // Position changes from the village layout designer must move the overlay.
    image.style.top = '50px'; image.style.left = '70px'; await e.sync();
    assert.equal(snow.style.top, '50px'); assert.equal(snow.style.left, '70px');
    api.set('roman'); await e.sync();
    assert.equal(snow.isConnected, false);
    snow = image.parentElement.querySelector('[data-qol-season-owned]');
    assert.equal(snow.src, base + 'themes/winter/building/w46_r20.png');
    snow.dispatchEvent(new w.Event('error')); await e.sync();
    assert.equal(image.parentElement.querySelector('[data-qol-season-owned]'), null, 'Missing winter details retain ordinary tribe art');
    assert.equal(image.src, base + 'building/thumb/g46_r20.png');
    api.setArtwork('standard'); await e.sync();
    assert.equal(d.querySelectorAll('[data-qol-season-owned]').length, 0);
    assert.match(d.querySelector('.village.viewBackground').style.getPropertyValue('--qol-season-background'), /images\/illustration\/villageView\/village_view_water/);
    if (native) assert.equal(w.getComputedStyle(native).display, 'none');
    api.setArtwork('halloween'); await e.sync();
    assert.equal(image.src, base + 'halloween/building/thumb/g46_r20.png');
    assert.match(d.querySelector('.village.viewBackground').style.getPropertyValue('--qol-season-background'), /halloween.*village_view_water_d/);
    api.setArtwork('server'); await e.sync();
    assert.equal(d.querySelectorAll('.qol-season-background').length, 0, 'Server default restores native scene styling');
    assert.equal(api.getEffectiveArtwork(), isWinter ? 'winter' : 'standard');
    api.setArtwork('winter'); await e.sync();
    let clicks = 0;
    d.querySelector('.buildingStatusButton').addEventListener('click', () => clicks++);
    d.querySelector('.buildingStatusButton').click(); assert.equal(clicks, 1);
    await e.disable();
    assert.equal(d.querySelectorAll('[data-qol-season-owned],[data-qol-season-hidden],.qol-season-background').length, 0);
    assert.equal(image.src, base + 'building/thumb/g46_t20.png');
    assert.equal(d.body.classList.contains('winter'), isWinter, 'Native server season is unchanged');
    assert.equal(d.querySelector('.ingameContentContainer').classList.contains('nightMode'), true, 'Native Night Truce mode is unchanged');
    e.dom.window.close();
    openWindows.delete(w);
  }
  const localized = await setup(false), { w, d } = localized;
  w.APES = {};
  w.chrome = { runtime: {}, storage: { local: { get: (_, cb) => cb({}), set: (_, cb) => cb() }, onChanged: { addListener() {} } } };
  w.eval(read('js/locales/catalogs.js')); w.eval(read('js/core/i18n.js'));
  await w.APES.i18n.ready;
  for (const { code } of w.APES.i18n.languages) {
    await w.APES.i18n.setLanguage(code);
    assert.equal(d.querySelector('[data-artwork="winter"] [data-apes-i18n]').textContent, w.APES.i18n.t('Winter'));
  }
  localized.dom.window.close(); openWindows.delete(w);
  const manifest = JSON.parse(read('manifest.json'));
  const scripts = manifest.content_scripts.find(group => group.js.includes('js/features/visualTribeSkins.js')).js;
  assert.ok(scripts.indexOf('js/modules/visualTribeSkins/seasonalArtwork.js') > scripts.indexOf('js/features/visualTribeSkins.js'));
  console.log('Winter artwork: native/ordinary worlds, tribe snow layers, winter scenes/fields, missing assets, layouts, restore and clicks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => { for (const w of openWindows) w.close(); });
