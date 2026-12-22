/**
 * Minimal Manifest V3 content script bootstrapper.
 * Loads the ES module HUD controller via chrome.runtime.getURL inside the isolated world.
 */

(() => {
  // Guard against double injection and stay strictly in the top-level frame.
  if (window.top !== window || window.__toraboHudBootstrapped) return;
  window.__toraboHudBootstrapped = true;

  const moduleUrl = chrome.runtime.getURL('extension/overlay.js');
  import(moduleUrl)
    .then((mod) => mod.bootstrapOverlay())
    .catch((err) => {
      console.warn('[Torabo HUD] Failed to load overlay module:', err);
    });
})();
