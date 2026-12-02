# Visual Tribe Skin

Choose Roman, Teuton or Gaul buildings and Standard, Halloween or Winter artwork from the cosmetic feature. Server default follows the native season. Preferences remain local to the browser/server origin and are included in APES backups. No new permissions are required.

## Winter artwork

The supplied 0.120.33 village and resource views use ordinary building images with separate snow overlays: `building/thumb/g46_t20.png` is paired with `themes/winter/building/w46_t20.png`. Winter therefore keeps the selected tribe's ordinary building image and adds its matching snow layer, rather than looking for a winter replacement building folder. Generic buildings, warehouse/granary fill variants and wall filenames are supported. Missing snow assets leave the ordinary building visible without a broken-image icon.

`seasonalArtwork.js`, loaded after the feature, manages these cosmetic layers. It reuses correctly positioned native snow when possible, hides mismatched native snow, and keeps added layers aligned with buildings moved by the village layout designer. Added snow cannot intercept clicks. New village views and changed building images are observed automatically.

An explicit artwork choice also selects the corresponding village/resource background. Winter includes snowy resource field distributions, the water layer and premium building-slot backgrounds, using the current game asset version. Standard and Halloween choices hide native winter snow. Server default removes APES background overrides; disabling the feature also restores native buildings and snow layers. The native season, server configuration and map terrain remain under the game's control.

## Night mode

Night mode is off by default. **Off follows the game's normal day/night cycle**, including Night Truce servers; it no longer forces daytime. Enabling Visual Tribe Skin alone does not remove darkness, filters, lights or map shading. The obsolete `qol-daylight-enabled` root class is cleared on startup and preference changes.

Turning Night mode on forces a cosmetic night appearance using an APES root class and the existing night-scene module. The MAIN-world map bridge wraps the active map's `Hi(intensity)` visual method and forwards intensity one while remembering the latest native intensity. Turning it off restores that intensity and the original method. No server time, Night Truce rules or game configuration changes are made. Late map initialization and replacement are handled; unavailable methods are skipped safely.

The current boolean preference is `apes_visual_tribe_skin_night_v2`. Existing saved Night mode selections are preserved. The legacy remove-night preference defaults to native appearance; its compatibility API cannot force daytime. Storage Manager treats artwork, tribe and night preferences as protected preferences.

## Validation

Run `node tests/visualTribeSkins.cjs`, `node tests/winterArtwork.cjs` and `node tests/nightOverlay.cjs`, or `npm test` from `tests/`. Tests cover seasonal selections, native/ordinary worlds, snow visibility, tribe matching, missing assets, designer positions, click preservation, disabling/restoration, native day/night transitions, map replacement, saved preferences and localization. The winter fixture contains fabricated content based on the supplied HTML; it does not execute game scripts or contain account data. Automated DOM checks do not replace a live-game visual check.
