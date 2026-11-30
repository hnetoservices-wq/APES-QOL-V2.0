# Village development overview

Expanded village intel now shows Army Development and Power Development side by side, followed by Army Composition, Resource Production Development, and Account Contribution. Narrow screens stack the two military graphs. The left troop/Smithy count table and the old resource-share bars are removed. The existing village-role selector and troop scanning remain available.

The production chart shares the Account Overview renderer and colors: Wood, Clay, Iron, Crop and Total. It uses only the selected village's saved production readings. Crop retains its signed resource-bar value, including troop upkeep. Account Contribution includes only troop types present in the village.

Production history is stored inside each village's existing production record, under the current server and account. Scan Now appends a point when that village supplies all four resource rates; another village failing does not turn missing rates into zero. Live resource-bar refreshes keep current production/stock data updated without adding repeated graph points.

Older versions retained only the latest production reading for each village. That reading seeds the new history, when available. Existing account-total history cannot be reconstructed as village history. Use Scan Now to grow the new trend.

Validation: `node tests/villageProductionDevelopment.cjs`, `node tests/accountOverviewResourceLegend.cjs`, `node tests/accountOverviewTroopScan.cjs`, and `node tests/accountOverviewFirstClick.cjs`. Visual fixtures were rendered at desktop and narrow widths; a live game check remains useful.
