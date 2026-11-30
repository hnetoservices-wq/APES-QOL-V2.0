/* Shared by the isolated content script and the backup service worker. */
(() => {
  'use strict';
  const VAULT_KEY = 'APES_BACKUP_VAULT_V1';
  const prefixes = ['qol_', 'apes_', 'apes:', 'restos_qol_'];
  const isDataKey = key => {
    const text = String(key || '').toLowerCase();
    return !text.startsWith('apes_backup_') && prefixes.some(prefix => text.startsWith(prefix));
  };
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const clean = value => Object.fromEntries(Object.entries(value).filter(([key]) => isDataKey(key)));
  function validate(payload, allowEmpty = false) {
    if (!object(payload) || payload.format !== 'APES_QOL_BACKUP') throw new Error('This is not an APES QoL backup.');
    if (Number(payload.schemaVersion) !== 1) throw new Error('Unsupported backup format version.');
    if (!object(payload.localStorage) || !object(payload.extensionStorage)) throw new Error('Backup storage sections are invalid.');
    const result = { ...payload, localStorage: clean(payload.localStorage), extensionStorage: clean(payload.extensionStorage) };
    if (!allowEmpty && !Object.keys(result.localStorage).length && !Object.keys(result.extensionStorage).length) {
      throw new Error('No persistent APES data was found. Existing backups were kept.');
    }
    return result;
  }
  function day(timestamp = Date.now()) {
    const date = new Date(timestamp);
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  }
  function accounts(payload) {
    const ids = new Set((payload.source?.accounts || []).map(String).filter(id => /^\d+$/.test(id)));
    const host = payload.source?.hostname;
    for (const key of [...Object.keys(payload.localStorage), ...Object.keys(payload.extensionStorage)]) {
      const match = key.match(/^apes:v2:([^:]+):(\d+):/);
      if (match?.[1] === host) ids.add(match[2]);
    }
    return [...ids].sort((a, b) => Number(a) - Number(b));
  }
  globalThis.APESBackupFormat = Object.freeze({
    VAULT_KEY, isDataKey, validate, day, accounts,
    bytes: payload => new TextEncoder().encode(JSON.stringify(payload)).length,
    filename: payload => `APES-QoL-${String(payload.source.hostname).replace(/[^a-z0-9.-]/gi, '_')}-${day(payload.exportedAt)}.json`
  });
})();
