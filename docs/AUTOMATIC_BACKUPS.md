# Automatic APES backups

Open **APES settings → Backup & Restore**. Daily browser backups are on by default; daily JSON downloads are off by default.

- After a game world successfully loads its own village data and account identity, APES saves its persistent data. This reads existing game data without starting a game scan or taking game actions.
- Each world keeps seven daily snapshots. Visiting an additional account not already covered refreshes today's snapshot. **Back Up Now** also refreshes today's copy.
- The history shows the date, size, numeric account IDs, last successful backup, errors, and how recently each world was covered. An unvisited world cannot supply its website storage. Open worlds are checked periodically, including across midnight; closed worlds wait until the next visit.
- **Review & Restore** previews the saved data and requires a separate confirmation. Before changing anything, APES must successfully save a recovery copy. The separate recovery copy does not use one of the seven daily slots. Only the most recent recovery is retained.
- Restores merge APES entries and overwrite matching entries. Recovery also removes entries that the preceding restore added. No game/account credentials, session storage, or non-APES data are included.
- The existing `APES_QOL_BACKUP` schema v1 is retained: website storage from the source origin, plus APES extension storage across saved worlds/accounts. Review this scope before restoring; extension data can include other worlds. The vault itself is excluded from exports and imports to prevent nested backups or overwriting backup history.
- Clearing website data or using APES storage cleanup leaves the backup vault intact. Browser snapshots are local to this browser profile; uninstalling the extension or deleting its extension data removes them. They are not cloud backups.
- Enable **Also download a daily JSON file** for a portable copy in the browser's download location under `APES-QoL Backups`. This uses the manifest's `downloads` permission. Downloads happen only after a browser copy has been saved; failure is shown separately and retried while the world is open. One completed file per world per day is downloaded. Files already saved to disk are retained until the user removes them; the seven-copy rotation applies to browser snapshots.

## Implementation and verification

`js/core/backupFormat.js` defines shared filtering/validation. `js/background/backupWorker.js` serializes vault writes across tabs, saves before pruning, tracks download completion, and rejects requests from outside game worlds. `js/ui/backupManager.js` collects origin storage, waits for the existing village bridge, and provides controls and restore previews. No game endpoints are called.

Run `node tests/backupManager.cjs` and `node tests/settingsMenu.cjs`. Browser smoke checks: allow the world to load, inspect the first dated copy, enable downloads, inspect the downloaded JSON, restore a selected copy, and test recovery after clearing website data. Real Chrome download dialogs and a live Travian session require a browser smoke test.
