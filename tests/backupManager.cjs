const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { JSDOM } = require('jsdom');
const root = path.resolve(__dirname, '..');
const source = file => fs.readFileSync(path.join(root, file), 'utf8');
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const host = 'test.kingdoms.com';
const sender = { id: 'test-extension', frameId: 0, url: `https://${host}/`, tab: { id: 1 } };

function harness() {
  let now = new Date(2026, 10, 30, 12).getTime();
  let failWrite = 0;
  let failWriteAt = 0;
  let failRead = false;
  let failDownload = false;
  let listener;
  let onDownload;
  const storage = {};
  const writes = [];
  const downloads = [];
  const downloadStates = new Map();
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
  const chrome = {
    runtime: { id: sender.id, lastError: null, getManifest: () => ({ version: '2.0.192' }), onMessage: { addListener(fn) { listener = fn; } } },
    storage: { local: {
      get(keys, callback) {
        if (failRead) { chrome.runtime.lastError = { message: 'Read failed' }; callback(); chrome.runtime.lastError = null; return; }
        const result = keys === null ? storage : Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter(key => key in storage).map(key => [key, storage[key]]));
        callback(clone(result));
      },
      set(values, callback) {
        const failThisWrite = failWriteAt && --failWriteAt === 0;
        if (failWrite || failThisWrite) { if (failWrite) failWrite--; chrome.runtime.lastError = { message: 'Disk full' }; callback(); chrome.runtime.lastError = null; return; }
        Object.assign(storage, clone(values));
        writes.push(clone(values));
        callback();
      },
      remove(keys, callback) { keys.forEach(key => delete storage[key]); callback(); }
    } },
    downloads: {
      download(options, callback) {
        if (failDownload) { chrome.runtime.lastError = { message: 'Downloads blocked' }; callback(); chrome.runtime.lastError = null; return; }
        downloads.push(options);
        const id = downloads.length;
        downloadStates.set(id, 'in_progress');
        callback(id);
      },
      search({ id }, callback) { callback(downloadStates.has(id) ? [{ id, state: downloadStates.get(id) }] : []); },
      onChanged: { addListener(fn) { onDownload = fn; } }
    }
  };
  const context = vm.createContext({ chrome, TextEncoder, URL, Date: Clock, crypto: { randomUUID }, console });
  context.importScripts = () => vm.runInContext(source('js/core/backupFormat.js'), context);
  vm.runInContext(source('js/background/backupWorker.js'), context);
  const request = (action, extra = {}, origin = sender) => new Promise((resolve, reject) => {
    listener({ source: 'APES_BACKUP', action, ...clone(extra) }, origin, response => response.ok ? resolve(clone(response.result)) : reject(new Error(response.error)));
  });
  chrome.runtime.sendMessage = (message, callback) => listener(clone(message), sender, callback);
  return {
    chrome, context, storage, writes, downloads, request,
    nextDay: () => { now += 86400000; },
    advance: ms => { now += ms; },
    failWrite: count => { failWrite = count; },
    failWriteAt: count => { failWriteAt = count; },
    failRead: value => { failRead = value; },
    failDownload: value => { failDownload = value; },
    downloadChanged(id, state, error) { downloadStates.set(id, state); onDownload({ id, state: { current: state }, error: error ? { current: error } : undefined }); },
    vault: () => clone(storage.APES_BACKUP_VAULT_V1)
  };
}
function payload(playerId = '42', hostname = host) {
  return {
    format: 'APES_QOL_BACKUP', schemaVersion: 1, exportedAt: Date.now(), extensionVersion: '2.0.192',
    source: { hostname, origin: `https://${hostname}`, accounts: [playerId] },
    localStorage: { qol_watchlist_test: 'saved', TravianPassword: 'must be excluded' },
    extensionStorage: { [`apes:v2:${hostname}:${playerId}:cpPlanner:plan`]: { enabled: true }, APES_BACKUP_VAULT_V1: { nested: 'must be excluded' } }
  };
}

async function workerTests() {
  const h = harness();
  assert.deepEqual((await h.request('status')).settings, { enabled: true, download: false });
  const sameTab = { ...sender, tab: { id: 2 } };
  await Promise.all([h.request('save', { payload: payload(), playerId: '42' }), h.request('save', { payload: payload(), playerId: '42' }, sameTab)]);
  assert.equal(h.vault().worlds[host].backups.length, 1, 'Two tabs create only one daily copy');
  assert.equal(h.downloads.length, 0, 'Downloads are opt-in');
  let item = h.vault().worlds[host].backups[0];
  assert.equal(item.payload.localStorage.TravianPassword, undefined);
  assert.equal(item.payload.extensionStorage.APES_BACKUP_VAULT_V1, undefined, 'Vault is never nested in a snapshot');
  assert.deepEqual(item.accounts, ['42']);
  assert.equal((await h.request('due', { playerId: '42' })).due, false);
  assert.equal((await h.request('due', { playerId: '99' })).due, true, 'Additional account gets captured');
  await h.request('save', { payload: payload('99'), playerId: '99' });
  assert.deepEqual(h.vault().worlds[host].backups[0].accounts, ['42', '99'], 'Today remembers all captured accounts');
  assert.equal(h.vault().worlds[host].backups.length, 1, 'A refresh replaces today only after saving');
  assert.ok(h.writes.some(write => write.APES_BACKUP_VAULT_V1?.worlds[host]?.backups.length === 2), 'New snapshot is committed before pruning the old one');
  for (let day = 0; day < 8; day++) { h.nextDay(); await h.request('save', { payload: payload(), playerId: '42' }); }
  assert.equal(h.vault().worlds[host].backups.length, 7);
  assert.ok(h.writes.some(write => write.APES_BACKUP_VAULT_V1?.worlds[host]?.backups.length === 8), 'Eighth snapshot is saved before oldest is removed');
  const before = h.vault();
  h.nextDay();
  h.failWrite(1);
  await assert.rejects(h.request('save', { payload: payload(), playerId: '42' }), /Disk full/);
  assert.deepEqual(h.vault(), before, 'A failed write preserves every existing copy');
  h.failRead(true);
  await assert.rejects(h.request('save', { payload: payload(), playerId: '42' }), /Read failed/);
  h.failRead(false);
  const empty = payload(); empty.localStorage = {}; empty.extensionStorage = {};
  await assert.rejects(h.request('save', { payload: empty, playerId: '42' }), /No persistent APES data/);
  assert.deepEqual(h.vault(), before, 'Empty snapshots do not rotate history');
  h.failWriteAt(2);
  await h.request('save', { payload: payload(), playerId: '42' });
  assert.equal(h.vault().worlds[host].backups.length, 8, 'Pruning failure keeps both new and old snapshots');
  assert.match(h.vault().worlds[host].error, /could not remove older/);
  await h.request('save', { payload: payload(), playerId: '42', manual: true });
  assert.equal(h.vault().worlds[host].backups.length, 7, 'A later successful save resumes retention');
  await h.request('recovery', { payload: payload() });
  assert.equal(h.vault().worlds[host].backups.length, 7, 'Recovery uses a separate slot');
  assert.equal(h.vault().worlds[host].recovery.kind, 'recovery');
  const other = { ...sender, url: 'https://other.kingdoms.com/' };
  await h.request('save', { payload: payload('88', 'other.kingdoms.com'), playerId: '88' }, other);
  assert.equal((await h.request('status')).worlds.length, 2, 'Coverage spans game worlds');
  await assert.rejects(h.request('get', { id: h.vault().worlds[host].backups[0].id }, other), /no longer available/, 'Cannot restore local storage from another world');
  await assert.rejects(h.request('status', {}, { ...sender, url: 'https://lobby.kingdoms.com/' }), /game world/);
  await assert.rejects(h.request('status', {}, { ...sender, id: 'other-extension' }), /game world/);
  await h.request('settings', { settings: { enabled: false, download: false } });
  const count = h.vault().worlds[host].backups.length;
  await h.request('save', { payload: payload(), playerId: '42' });
  assert.equal(h.vault().worlds[host].backups.length, count);
  assert.equal((await h.request('due', { playerId: '42' })).due, false);
  await h.request('settings', { settings: { enabled: true, download: true } });
  h.failDownload(true);
  await h.request('save', { payload: payload(), playerId: '42' });
  assert.equal(h.vault().worlds[host].backups[0].day, h.context.APESBackupFormat.day(h.context.Date.now()), 'Download failure keeps successful local backup');
  assert.match(h.vault().worlds[host].download.error, /blocked/);
  h.failDownload(false); h.advance(300001);
  await h.request('download');
  assert.equal(h.downloads.length, 1);
  const file = JSON.parse(decodeURIComponent(h.downloads[0].url.split(',').slice(1).join(',')));
  assert.equal(file.format, 'APES_QOL_BACKUP');
  assert.match(h.downloads[0].filename, /^APES-QoL Backups\/APES-QoL-test.kingdoms.com-\d{4}-\d{2}-\d{2}\.json$/);
  h.downloadChanged(1, 'complete');
  await h.request('status'); // Await the worker queue, including onChanged.
  assert.equal(h.vault().worlds[host].download.status, 'complete');
  await h.request('download');
  assert.equal(h.downloads.length, 1, 'One completed daily download');
  return h;
}

async function uiTests() {
  const h = harness();
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="qol-modal"><div class="qol-footer-left"></div></div></body></html>', { runScripts: 'outside-only', url: sender.url });
  const w = dom.window;
  w.chrome = h.chrome;
  w.Date = h.context.Date;
  w.TextEncoder = TextEncoder;
  let player = '42';
  w.APES = { context: { getPlayerId: () => player } };
  w.localStorage.setItem('qol_watchlist_test', 'original');
  w.localStorage.setItem('qol_added', 'from backup');
  h.storage.qol_added_extension = 'from backup';
  w.localStorage.setItem('travian_login', 'secret');
  w.eval(source('js/core/backupFormat.js'));
  w.eval(source('js/ui/backupManager.js'));
  await new Promise(resolve => w.setTimeout(resolve, 0));
  const tick = () => new Promise(resolve => setTimeout(resolve, 15));
  const snapshot = playerId => w.dispatchEvent(new w.MessageEvent('message', {
    source: w, origin: w.location.origin,
    data: { source: 'APES_QOL_VILLAGE_DASHBOARD_BRIDGE', type: 'VILLAGE_SNAPSHOT', payload: { playerId, villages: [{ villageId: '10', playerId }] } }
  }));
  player = 'unknown'; snapshot('42'); await tick();
  assert.equal(h.vault(), undefined, 'Unresolved identity cannot trigger a backup');
  player = '42'; snapshot('99'); await tick();
  assert.equal(h.vault(), undefined, 'A foreign player snapshot cannot trigger a backup');
  snapshot('42'); await tick();
  assert.equal(h.vault().worlds[host].backups.length, 1, 'Loaded own village triggers backup');
  assert.equal(h.vault().worlds[host].backups[0].payload.localStorage.travian_login, undefined);
  w.localStorage.clear();
  delete h.storage.qol_added_extension;
  assert.equal(h.vault().worlds[host].backups[0].payload.localStorage.qol_watchlist_test, 'original', 'Clearing site storage leaves extension snapshot intact');
  await w.APES_BACKUP.open();
  assert.ok(w.document.querySelector('#apes-backup-history').textContent.includes('Today'));
  assert.ok(w.document.querySelector('#apes-backup-history').textContent.includes('Account #42'));
  assert.equal(w.document.querySelector('#apes-backup-download').checked, false);
  assert.equal(w.document.querySelector('#apes-backup-auto').checked, true);
  if (process.env.APES_BACKUP_PREVIEW) {
    const document = w.document.documentElement.cloneNode(true);
    const style = w.document.createElement('style');
    style.textContent = ':root{--qol-border:#514836;--qol-accent-outline:#716348;--qol-accent:#9a834c;--qol-accent-mid:#8c794d;--qol-accent-dark:#574928;--qol-action-border:#6a572f}body{margin:0;background:#35462c}';
    document.querySelector('head').appendChild(style);
    for (const input of document.querySelectorAll('input[type="checkbox"]')) {
      if (w.document.getElementById(input.id)?.checked) input.setAttribute('checked', '');
    }
    fs.writeFileSync(process.env.APES_BACKUP_PREVIEW, '<!doctype html>' + document.outerHTML);
  }
  const restore = () => [...w.document.querySelectorAll('.apes-backup-history-row [role="button"]')].find(control => !control.parentElement.textContent.includes('Before last restore'));
  w.localStorage.setItem('qol_watchlist_test', 'changed');
  restore().click(); await tick();
  assert.equal(w.localStorage.getItem('qol_watchlist_test'), 'changed', 'Review does not change data');
  assert.match(w.document.querySelector('#apes-backup-preview').textContent, /Watchlists/);
  h.failWrite(1);
  w.document.querySelector('#apes-backup-import').click(); await tick();
  assert.equal(w.localStorage.getItem('qol_watchlist_test'), 'changed', 'Failed recovery save aborts restore');
  assert.equal(h.vault().worlds[host].recovery, null);
  assert.match(w.document.querySelector('.apes-backup-status').textContent, /No data was changed/);
  h.failWriteAt(2);
  w.document.querySelector('#apes-backup-import').click(); await tick();
  assert.equal(w.localStorage.getItem('qol_watchlist_test'), 'changed', 'Extension write failure rolls local values back');
  assert.equal(w.localStorage.getItem('qol_added'), null, 'Rollback removes locally introduced data');
  assert.equal(h.storage.qol_added_extension, undefined);
  w.document.querySelector('#apes-backup-import').click(); await tick();
  assert.equal(w.localStorage.getItem('qol_watchlist_test'), 'original');
  assert.equal(w.localStorage.getItem('qol_added'), 'from backup');
  assert.equal(h.storage.qol_added_extension, 'from backup');
  assert.equal(h.vault().worlds[host].recovery.payload.localStorage.qol_watchlist_test, 'changed', 'Pre-restore copy contains prior state');
  assert.equal(h.vault().worlds[host].backups.length, 1);
  dom.window.close(); // Stop reload and periodic timers.

  // New page/tab: recover the pre-restore state, including removal of added keys.
  const d2 = new JSDOM('<!doctype html><head></head><body></body>', { runScripts: 'outside-only', url: sender.url });
  const v = d2.window;
  v.chrome = h.chrome; v.TextEncoder = TextEncoder; v.APES = { context: { getPlayerId: () => '42' } };
  v.Date = h.context.Date;
  v.localStorage.setItem('qol_watchlist_test', 'original');
  v.localStorage.setItem('qol_added', 'from backup');
  v.eval(source('js/core/backupFormat.js')); v.eval(source('js/ui/backupManager.js'));
  await v.APES_BACKUP.open();
  [...v.document.querySelectorAll('.apes-backup-history-row [role="button"]')].find(control => control.parentElement.textContent.includes('Before last restore')).click();
  await tick(); v.document.querySelector('#apes-backup-import').click(); await tick();
  assert.equal(v.localStorage.getItem('qol_watchlist_test'), 'changed', 'Recovery restores previous value');
  assert.equal(v.localStorage.getItem('qol_added'), null, 'Recovery removes local entries introduced by the restore');
  assert.equal(h.storage.qol_added_extension, undefined, 'Recovery removes extension entries introduced by the restore');
  d2.window.close();

  const cleanup = new JSDOM('<!doctype html><head></head><body><div id="qol-modal"><div class="qol-clear-cache-btn"></div></div></body>', { runScripts: 'outside-only', url: sender.url });
  const c = cleanup.window;
  c.chrome = h.chrome; c.TextEncoder = TextEncoder;
  c.localStorage.setItem('qol_watchlist_test', 'cache');
  c.localStorage.setItem('APES_BACKUP_test.kingdoms.com', 'protected');
  h.storage['APES_BACKUP_test.kingdoms.com'] = 'protected';
  const vaultBeforeCleanup = h.vault();
  c.eval(source('js/ui/storageManager.js'));
  await tick(); c.document.querySelector('.qol-clear-cache-btn').click(); await tick();
  for (const control of c.document.querySelectorAll('.apes-storage-checkbox')) control.click();
  c.document.querySelector('#apes-storage-clear-selected').click();
  c.document.querySelector('#apes-storage-clear-selected').click(); await tick();
  assert.equal(c.localStorage.getItem('qol_watchlist_test'), null, 'Cleanup still removes ordinary APES data');
  assert.equal(c.localStorage.getItem('APES_BACKUP_test.kingdoms.com'), 'protected');
  assert.equal(h.storage['APES_BACKUP_test.kingdoms.com'], 'protected');
  assert.deepEqual(h.vault(), vaultBeforeCleanup, 'Actual storage cleanup preserves saved snapshots');
  cleanup.window.close();
  const manifest = JSON.parse(source('manifest.json'));
  assert.equal(manifest.background.service_worker, 'js/background/backupWorker.js');
  const scripts = manifest.content_scripts.find(entry => entry.js.includes('js/ui/backupManager.js')).js;
  assert.ok(scripts.indexOf('js/core/backupFormat.js') < scripts.indexOf('js/ui/backupManager.js'));
}

(async () => {
  await workerTests();
  await uiTests();
  console.log('Automatic backups: rotation, concurrency, account/world scope, storage failures, download retries, restore confirmation and recovery passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
