/**
 * Manifest V3 background service worker:
 * - Handles global keyboard shortcuts (chrome.commands)
 * - Keeps toolbar badge synchronized with overlay visibility and active layer
 */

import {
  STORAGE_KEY,
  loadExtensionState,
  nextDisplayMode,
  normalizeState,
  updateExtensionState,
} from './state.js';

// Render a compact status badge on the extension toolbar icon.
async function syncActionBadge(state) {
  if (!chrome.action) return;
  if (!state.visible) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  const text = state.locked ? `L${state.activeLayer}*` : `L${state.activeLayer}`;
  const color = state.activeLayer === 0 ? '#0c7489' : '#d95d39';
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color });
}

// Seed default state on first install and refresh badge on browser startup.
chrome.runtime.onInstalled.addListener(async () => {
  const state = await loadExtensionState();
  await updateExtensionState(state);
  await syncActionBadge(state);
});

chrome.runtime.onStartup.addListener(async () => {
  const state = await loadExtensionState();
  await syncActionBadge(state);
});

// Keep toolbar badge in sync whenever popup or overlay updates storage.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
  const next = normalizeState(changes[STORAGE_KEY].newValue);
  void syncActionBadge(next);
});

// Handle the 4 global Chrome command shortcuts across all tabs.
chrome.commands.onCommand.addListener(async (command) => {
  const state = await loadExtensionState();

  if (command === 'toggle-overlay') {
    await updateExtensionState({ visible: !state.visible });
    return;
  }

  if (command === 'cycle-layer') {
    const nextLayer = (state.activeLayer + 1) % state.layerCount;
    await updateExtensionState({ visible: true, activeLayer: nextLayer });
    return;
  }

  if (command === 'cycle-mode') {
    const modeId = nextDisplayMode(state.displayMode);
    await updateExtensionState({ visible: true, displayMode: modeId });
    return;
  }

  if (command === 'toggle-lock') {
    await updateExtensionState({ visible: true, locked: !state.locked });
  }
});
