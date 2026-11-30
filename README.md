# APES QoL 2.0

APES QoL 2.0 is the current generation of the APES Travian Kingdoms browser extension.

The original v1 extension remains in its own repository. This repository contains the v2 architecture and the actively maintained feature set.

## Community contributions

APES QoL welcomes bug reports and community Pull Requests, subject to maintainer review. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [the collaboration policy](docs/COLLABORATION_AND_RELEASES.md).

> **Unofficial extension and game-rule caution:** APES QoL is not affiliated with or approved by Travian Games. Automation is not accepted in official contributions. Travian Kingdoms rules also restrict some third-party scanning and village-information functionality; using an extension may carry account risk. See [Game rules and contribution review](docs/GAME_RULES_REVIEW.md). Do not assume a feature is permitted simply because it is read-only or manually initiated.

## Current phase

**2.0.193 — Public Beta**

APES QoL 2.0 is in public beta. The core feature set, scoped storage, responsive toolbar, Command Palette, Account Operations Center, backup/storage tools and migrated gameplay features are in place.

Beta development should prioritize bug fixes, gameplay edge cases, storage safety, parser/navigation regressions and UI compatibility. Large new features should wait until after the beta stabilizes.

The manifest is the source of truth for the exact installed build and beta number.

## Beta expectations

- Back up APES data before testing major changes or imports.
- Report reproducible bugs with the feature name, expected result, actual result, server, browser and a screenshot or console error when available.
- Pay particular attention to multi-page scanners, village switching, server/account switching, backup/restore and features that interact with Travian navigation.
- A beta build may contain regressions that are not present in the stable v1 extension.

See [2.0.193 release notes](docs/RELEASE_2.0.193.md) for the latest changes, [Beta 1 release notes](docs/BETA_1_RELEASE_NOTES.md) for the original public-beta scope, and the [release hardening checklist](docs/RELEASE_HARDENING_CHECKLIST.md) for the smoke-test matrix.

## v2 architecture goals

- Shared APES core services instead of duplicated feature infrastructure.
- Server- and player-safe storage.
- APES-owned controls instead of Travian-native button styling.
- Responsive toolbar ownership from one UI layer.
- Searchable registered actions through the Command Palette.
- Account-wide operational data through the Account Operations Center.
- Backup/restore and selective storage management.
- Compatibility with legacy APES data without silently deleting it.

## Release safety rules

- Never mix saved data between Travian servers or logged-in players.
- Never write player-scoped data until the logged-in player identity is resolved.
- Never delete legacy storage automatically during migration.
- Never deduplicate game movements using player, village and timestamp alone.
- Scanners must wait for confirmed rendered state before parsing or moving to the next page.
- Shared UI must use APES-owned classes and controls.

See [docs/V2_ARCHITECTURE.md](docs/V2_ARCHITECTURE.md) for implementation details.
