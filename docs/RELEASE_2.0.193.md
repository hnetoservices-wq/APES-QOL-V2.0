# APES QoL 2.0.193

## Changes since 2.0.192

- Automatic daily backups: seven daily copies per game world, dated restore previews, recovery copies and optional JSON downloads. Downloaded files use the new `downloads` permission; automatic JSON downloads are off by default.
- 24h Training Planner now supports Great Barracks and Great Stables, including displayed costs, discounts and selected batch quantities.
- Watchlists show the latest five population and village scan totals, with olive, mustard and red text for increases, unchanged values and decreases.
- Village Dashboard uses two military graphs above compact, equal-height composition, village production and contribution cards. Contribution scrolls inside its card; villages with no current trained troops receive full-width production. The village production footnote is removed.
- Village production history preserves signed crop rates and recovers surviving `perVillage` readings from older Account Overview scans. Totals-only records cannot be divided into villages.
- Manifest `version` and `version_name` both read `2.0.193`, correcting the outdated display version. The short description and proposed store listing now describe the current feature set.
- Completed nine-language translations for four CP Planner labels. Updated stale test expectations for the current reminder menu/icon layout and normalized test arrays across JavaScript contexts; feature behavior is unchanged by those test fixes.

## Store copy

- Full description: [description-en.txt](store/description-en.txt).
- Permission explanations: [permissions-en.txt](store/permissions-en.txt).

The ZIP package contains `manifest.json` at its root and the runtime `js`, `css`, `icons` and `images` folders. Tests, development tools, repository history and store-copy documents are excluded.

## Validation

- Full `npm test --prefix tests` passed.
- All 162 manifest-referenced assets exist, and all 138 runtime JavaScript files parse.
- Manifest summary is 119 characters and both version fields match.
- Package content and manifest are verified after ZIP creation.

Packaging reference: [Chrome Web Store preparation guide](https://developer.chrome.com/docs/webstore/prepare).
