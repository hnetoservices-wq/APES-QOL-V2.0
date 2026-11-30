/* One writer for all tabs: a failed save must never evict a working backup. */
'use strict';
importScripts('../core/backupFormat.js');
const Backup = globalThis.APESBackupFormat;
let queue = Promise.resolve();
function serialized(task) {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}
function api(target, method, ...args) {
  return new Promise((resolve, reject) => {
    target[method](...args, result => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message || String(error))); else resolve(result);
    });
  });
}
async function readVault() {
  const stored = await api(chrome.storage.local, 'get', Backup.VAULT_KEY);
  return stored[Backup.VAULT_KEY] || { settings: { enabled: true, download: false }, worlds: {} };
}
const writeVault = vault => api(chrome.storage.local, 'set', { [Backup.VAULT_KEY]: vault });
function world(vault, host) {
  return vault.worlds[host] ||= { backups: [], recovery: null, error: '', download: null };
}
function metadata(record) {
  if (!record) return null;
  const { payload, ...meta } = record;
  return { ...meta, localCount: Object.keys(payload.localStorage).length, extensionCount: Object.keys(payload.extensionStorage).length };
}
function status(vault) {
  return {
    settings: vault.settings,
    worlds: Object.entries(vault.worlds).map(([host, value]) => ({
      host, error: value.error, download: value.download,
      backups: value.backups.map(metadata), recovery: metadata(value.recovery)
    })).sort((a, b) => a.host.localeCompare(b.host))
  };
}
function record(payload, kind = 'daily') {
  const createdAt = Date.now();
  payload.exportedAt = createdAt;
  const ids = Backup.accounts(payload);
  payload.source.accounts = ids;
  return {
    id: `${kind}-${createdAt}-${crypto.randomUUID()}`, kind, day: Backup.day(createdAt),
    createdAt, bytes: Backup.bytes(payload), accounts: ids, payload
  };
}
async function saveRecord(vault, host, payload, recovery = false) {
  const state = world(vault, host);
  if (!recovery) {
    const today = state.backups.find(entry => entry.day === Backup.day());
    payload.source.accounts = [...new Set([...(today?.accounts || []), ...Backup.accounts(payload)])];
  }
  const item = record(payload, recovery ? 'recovery' : 'daily');
  if (recovery) state.recovery = item;
  else state.backups = [item, ...state.backups];
  state.error = '';
  // Commit the new copy before removing any existing copies, including today's.
  await writeVault(vault);
  if (!recovery) {
    const seen = new Set();
    state.backups = state.backups.filter(entry => !seen.has(entry.day) && seen.add(entry.day)).slice(0, 7);
    try { await writeVault(vault); }
    catch (error) {
      // The first write already saved the new backup. Keeping extra copies is safe.
      state.error = `Backup saved; could not remove older copies: ${error.message}`;
      const committed = await readVault();
      world(committed, host).error = state.error;
      await writeVault(committed);
    }
  }
  return item;
}
async function downloadDaily(vault, host) {
  const state = world(vault, host);
  const item = state.backups.find(entry => entry.day === Backup.day());
  if (!vault.settings.download || !item) return;
  if (state.download?.day === item.day) {
    if (state.download.status === 'complete') return;
    if (state.download.status === 'in_progress') {
      const [existing] = await api(chrome.downloads, 'search', { id: state.download.id });
      if (existing?.state === 'in_progress') return;
      state.download.status = existing?.state || 'interrupted';
      if (state.download.status === 'complete') { await writeVault(vault); return; }
    }
    if (Date.now() - state.download.at < 300000) return;
  }
  try {
    const id = await api(chrome.downloads, 'download', {
      url: `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(item.payload, null, 2))}`,
      filename: `APES-QoL Backups/${Backup.filename(item.payload)}`, conflictAction: 'uniquify', saveAs: false
    });
    state.download = { id, day: item.day, status: 'in_progress', at: Date.now(), error: '' };
  } catch (error) {
    state.download = { day: item.day, status: 'interrupted', at: Date.now(), error: error.message };
  }
  await writeVault(vault);
}
function senderHost(sender) {
  const url = new URL(sender.url || sender.tab?.url || '');
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !/^https?:$/.test(url.protocol) ||
      !url.hostname.endsWith('.kingdoms.com') || url.hostname === 'lobby.kingdoms.com') {
    throw new Error('Backups are only available in a game world.');
  }
  return url.hostname;
}
async function handle(message, sender) {
  const host = senderHost(sender);
  const vault = await readVault();
  const state = world(vault, host);
  switch (message.action) {
    case 'status': return status(vault);
    case 'settings':
      vault.settings = { enabled: !!message.settings.enabled, download: !!message.settings.download };
      await writeVault(vault);
      return status(vault);
    case 'due': {
      const today = state.backups.find(entry => entry.day === Backup.day());
      return { due: vault.settings.enabled && (!today || !today.accounts.includes(String(message.playerId))) };
    }
    case 'save':
    case 'recovery': {
      const recovery = message.action === 'recovery';
      if (!recovery && !message.manual && !vault.settings.enabled) return status(vault);
      const payload = Backup.validate(message.payload, recovery);
      if (payload.source?.hostname !== host || payload.source?.origin !== new URL(sender.url).origin) throw new Error('Backup source does not match this game world.');
      if (!recovery && !message.manual && (!/^\d+$/.test(String(message.playerId)) || !payload.source.accounts?.map(String).includes(String(message.playerId)))) throw new Error('Wait for the current account to finish loading before backing up.');
      const today = state.backups.find(entry => entry.day === Backup.day());
      if (recovery || message.manual || !today || !today.accounts.includes(String(message.playerId))) {
        await saveRecord(vault, host, payload, recovery);
      }
      if (!recovery) await downloadDaily(await readVault(), host);
      return status(await readVault());
    }
    case 'download':
      if (vault.settings.enabled) await downloadDaily(vault, host);
      return status(await readVault());
    case 'get': {
      // A local snapshot is restored only while visiting its own origin.
      const item = [...state.backups, state.recovery].find(entry => entry?.id === message.id);
      if (!item) throw new Error('This backup is no longer available.');
      if (item.payload.source.origin !== new URL(sender.url).origin) throw new Error(`Open ${item.payload.source.origin} to restore this backup.`);
      return item.payload;
    }
    case 'error':
      state.error = String(message.error || 'Backup failed.').slice(0, 350);
      await writeVault(vault);
      return status(vault);
    default: throw new Error('Unknown backup request.');
  }
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.source !== 'APES_BACKUP') return;
  serialized(() => handle(message, sender)).then(
    result => respond({ ok: true, result }),
    error => respond({ ok: false, error: error.message })
  );
  return true;
});
chrome.downloads.onChanged.addListener(delta => {
  if (!delta.state || !['complete', 'interrupted'].includes(delta.state.current)) return;
  void serialized(async () => {
    const vault = await readVault();
    for (const state of Object.values(vault.worlds)) {
      if (state.download?.id !== delta.id) continue;
      state.download.status = delta.state.current;
      state.download.error = delta.error?.current || (delta.state.current === 'interrupted' ? 'Download interrupted. It will retry while this world is open.' : '');
      await writeVault(vault);
      break;
    }
  }).catch(error => console.warn('[APES Backup] Download status could not be saved.', error));
});
