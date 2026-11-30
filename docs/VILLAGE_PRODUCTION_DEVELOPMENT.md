# Village development overview

Expanded village intel uses two rows: Army Development and Power Development side by side, then Army Composition (300px), a wider Resource Production Development graph, and Account Contribution (260px). Narrow screens stack cards in the same order. The left troop/Smithy count table and the old resource-share bars are removed. The existing village-role selector and troop scanning remain available.

Bottom cards have a fixed 250px height. Account Contribution scrolls internally when unit rows exceed the available space. The village production footnote is omitted. If the village currently has no trained troops, the donut and contribution cards are omitted and production fills the entire bottom row; military history above remains available.

The production chart shares the Account Overview renderer and colors: Wood, Clay, Iron, Crop and Total. It uses only the selected village's saved production readings. Crop retains its signed resource-bar value, including troop upkeep. Account Contribution includes only troop types present in the village.

Production history is stored inside each village's existing production record, under the current server and account. Scan Now appends a point when that village supplies all four resource rates; another village failing does not turn missing rates into zero. Live resource-bar refreshes keep current production/stock data updated without adding repeated graph points.

Early Account Overview builds stored both account totals and a `perVillage` breakdown in each scan. A later build stopped adding that breakdown but retained the old records. The village graph now recovers all valid readings from those older breakdowns, merges them with the latest village reading and dedicated village history, and deduplicates matching timestamps. Dedicated village readings take precedence. Records containing only account totals cannot be split into villages. Use Scan Now to grow the trend.

Validation: `node tests/villageProductionDevelopment.cjs`, `node tests/accountOverviewResourceLegend.cjs`, `node tests/accountOverviewTroopScan.cjs`, and `node tests/accountOverviewFirstClick.cjs`. Visual fixtures were rendered at desktop and narrow widths; a live game check remains useful.
