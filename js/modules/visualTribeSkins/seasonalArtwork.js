(() => {
  'use strict';
  const FLAG = '__APES_QOL_SEASONAL_ARTWORK__';
  if (window[FLAG]) return;
  window[FLAG] = true;
  const OWNED = 'data-qol-season-owned';
  const HIDDEN = 'data-qol-season-hidden';
  const overlays = new Map();
  const backgrounds = new Set();
  let queued = false;
  const style = document.createElement('style');
  style.textContent = `
    .ingameContentContainer .qol-season-background{background-image:var(--qol-season-background)!important}
    .ingameContentContainer img[${HIDDEN}]{display:none!important}
    .ingameContentContainer img[${OWNED}]{display:block!important;position:absolute!important;pointer-events:none!important}
    .ingameContentContainer img[${OWNED}]:not([data-qol-season-loaded]){display:none!important}
    html.qol-season-no-snow body.winter.snowfall .viewBackground:before,
    html.qol-season-no-snow body.winter.snowfall #overlayMarkers:before{content:none!important}
  `;
  document.head.append(style);
  function release(image, record) {
    record.overlay.remove();
    overlays.delete(image);
  }
  function clearBackgrounds() {
    for (const node of backgrounds) {
      node.classList.remove('qol-season-background');
      node.style.removeProperty('--qol-season-background');
    }
    backgrounds.clear();
  }
  function background(node, url) {
    if (!node) return;
    const value = `url("${url}")`;
    if (node.style.getPropertyValue('--qol-season-background') !== value) node.style.setProperty('--qol-season-background', value);
    if (!node.classList.contains('qol-season-background')) node.classList.add('qol-season-background');
    backgrounds.add(node);
  }
  function hidden(node, value) {
    if (value && !node.hasAttribute(HIDDEN)) node.setAttribute(HIDDEN, '');
    if (!value && node.hasAttribute(HIDDEN)) node.removeAttribute(HIDDEN);
  }
  function cleanup() {
    for (const [image, record] of overlays) release(image, record);
    document.querySelectorAll(`[${HIDDEN}]`).forEach(node => hidden(node, false));
    clearBackgrounds();
    document.documentElement.classList.remove('qol-season-no-snow');
  }
  function sync() {
    queued = false;
    const api = window.APES_TRIBE_SKINS;
    if (!api || window.isQolEnabled?.('visualTribeSkins') === false) { cleanup(); return; }
    const artwork = api.getEffectiveArtwork();
    const explicit = api.getArtwork() !== 'server';
    document.documentElement.classList.toggle('qol-season-no-snow', explicit && artwork !== 'winter');
    // Drop stale views and overlays after village changes, upgrades or layouts.
    for (const [image, record] of overlays) if (!image.isConnected || record.source !== image.src || artwork !== 'winter') release(image, record);
    if (!explicit) clearBackgrounds();
    document.querySelectorAll('.ingameContentContainer .villageBackground,.ingameContentContainer .resourcesBackground').forEach(scene => {
      const sample = scene.querySelector('img.location[src*="/building/thumb/"]');
      const match = sample?.src.match(/^(https:\/\/static\.kingdoms\.com\/game\/[^/]+\/layout\/images\/)/);
      if (!match) return;
      const root = match[1];
      const view = scene.querySelector(':scope > .viewBackground');
      if (explicit && view) {
        const folder = artwork === 'winter' ? 'themes/winter/' : artwork === 'halloween' ? 'halloween/' : '';
        const name = scene.classList.contains('resourcesBackground') ? 'resources_view' : view.classList.contains('village-water') ? 'village_view_water' : 'village_view';
        // Halloween Night Truce worlds use a separate day illustration beneath
        // the native night layers. Leave those layers and their schedule intact.
        const suffix = artwork === 'halloween' && document.body.classList.contains('nightPeaceWorld') ? '_d' : '';
        background(view, `${root}${folder}illustration/villageView/${name}${suffix}.jpg`);
        const winter = artwork === 'winter' ? 'themes/winter/' : '';
        background(view.querySelector('.waterOverlay'), `${root}${winter}illustration/villageView/resources_waterlayer.png`);
        for (const distribution of view.querySelectorAll('.resDistribution')) {
          const type = distribution.className.match(/\bresources(\d+)\b/)?.[1];
          if (type) background(distribution, `${root}${winter}illustration/resources/resources${type}.png`);
        }
        for (const premium of view.querySelectorAll('.premiumLocationBackground')) {
          const state = premium.className.match(/\bstate([012])\b/)?.[1];
          if (state) background(premium, `${root}${winter}illustration/villageView/premiumLocation_${state}.png`);
        }
      }
      const native = [...scene.querySelectorAll(`img.buildingThemeOverlay:not([${OWNED}])`)];
      // Other art choices must not retain the native server's snow layer.
      native.forEach(node => hidden(node, explicit && artwork !== 'winter'));
      if (artwork !== 'winter') return;
      for (const image of scene.querySelectorAll('img.location[src*="/building/thumb/"]')) {
        const file = image.src.match(/\/building\/thumb\/(g[^/]+\.png)(?:[?#].*)?$/)?.[1];
        if (!file) continue;
        const filename = file.replace(/^g/, 'w').replace(/_(?:hf|e)(?=\.png$)/, '');
        const target = `${root}themes/winter/building/${filename}`;
        const sameGeometry = node => ['top','left','zIndex'].every(key => node.style[key] === image.style[key]);
        const siblings = native.filter(node => node.parentElement === image.parentElement);
        const matching = siblings.length === 1 ? siblings : siblings.filter(sameGeometry);
        const existing = matching.find(node => node.src === target && sameGeometry(node));
        if (existing) {
          matching.forEach(node => hidden(node, node !== existing));
          const old = overlays.get(image);
          if (old) release(image, old);
          continue;
        }
        matching.forEach(node => hidden(node, true));
        let record = overlays.get(image);
        if (record?.target === target) {
          if (!record.failed && record.overlay.getAttribute('style') !== image.getAttribute('style')) record.overlay.setAttribute('style', image.getAttribute('style') || '');
          continue;
        }
        if (record) release(image, record);
        const overlay = document.createElement('img');
        overlay.className = 'buildingThemeOverlay nightModeBrightness';
        overlay.alt = '';
        overlay.setAttribute('aria-hidden', 'true');
        overlay.setAttribute(OWNED, 'winter');
        overlay.setAttribute('style', image.getAttribute('style') || '');
        record = { source: image.src, target, overlay, failed: false };
        overlays.set(image, record);
        overlay.onload = () => {
          if (overlays.get(image) === record) overlay.setAttribute('data-qol-season-loaded', '');
        };
        overlay.onerror = () => {
          if (overlays.get(image) !== record) return;
          record.failed = true;
          overlay.remove(); // Keep ordinary tribe art when a snow variant is absent.
        };
        overlay.src = target;
        const anchor = [...image.parentElement.children].filter(node => node.tagName === 'IMG' && sameGeometry(node)).at(-1) || image;
        anchor.after(overlay);
      }
    });
    for (const node of backgrounds) if (!node.isConnected) backgrounds.delete(node);
  }
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(sync);
  }
  new MutationObserver(mutations => {
    if (mutations.some(m => m.target === document.body ||
      m.type === 'attributes' && !m.target.hasAttribute?.(OWNED) && ['src','style'].includes(m.attributeName) ||
      m.type === 'childList' && [...m.addedNodes,...m.removedNodes].some(n => n.nodeType === 1 && !n.hasAttribute(OWNED)))) schedule();
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class','src','style'] });
  window.addEventListener('qol_setting_changed', schedule);
  document.addEventListener('click', event => { if (event.target.closest?.('[data-artwork],[data-skin]')) schedule(); }, true);
  // API changes without a DOM click (or a server-default choice) also sync.
  window.setInterval(schedule, 1000);
  sync();
})();
