/**
 * Shared Chrome extension state schema, defaults, display modes, and storage helpers.
 */

export const STORAGE_KEY = 'toraboOverlayState';

// Display modes cycled by the toolbar pill, popup, and global hotkey.
export const DISPLAY_MODES = [
  { id: 'zhuyin-l1', label: '注音+L1', legendMode: 'dual', secondaryLayer: 1, showSecondaryZhuyin: true },
  { id: 'english-l1', label: '英+L1', legendMode: 'english', secondaryLayer: 1, showSecondaryZhuyin: false },
  { id: 'zhuyin-only', label: '純注音', legendMode: 'zhuyin', secondaryLayer: 1, showSecondaryZhuyin: true },
  { id: 'english-only', label: '純英文', legendMode: 'english', secondaryLayer: null, showSecondaryZhuyin: false },
];

// Default persisted overlay settings (optimized for torabo-tsuki LP M + Daqian Zhuyin).
export const DEFAULT_STATE = {
  visible: true,
  activeLayer: 0,
  layerCount: 5,
  displayMode: 'zhuyin-l1',
  layerRowPref: 'home',
  opacity: 0.62,
  scale: 0.72,
  locked: false,
  theme: 'auto',
  dock: 'bottom-center',
  posX: null,
  posY: null,
  presetId: 'torabo-m',
  customKeymap: '',
};

// Merge partial stored object onto DEFAULT_STATE with safe numeric bounds.
export function normalizeState(raw = {}) {
  const merged = { ...DEFAULT_STATE, ...(raw || {}) };
  merged.visible = Boolean(merged.visible);
  merged.locked = Boolean(merged.locked);
  merged.layerCount = Math.max(1, Math.min(12, Number(merged.layerCount) || 5));
  merged.activeLayer = Math.max(0, Math.min(merged.layerCount - 1, Number(merged.activeLayer) || 0));
  merged.opacity = Math.max(0.15, Math.min(0.96, Number(merged.opacity) || DEFAULT_STATE.opacity));
  merged.scale = Math.max(0.45, Math.min(1.15, Number(merged.scale) || DEFAULT_STATE.scale));
  if (!DISPLAY_MODES.some((m) => m.id === merged.displayMode)) {
    merged.displayMode = DEFAULT_STATE.displayMode;
  }
  if (!['home', 'top', 'both'].includes(merged.layerRowPref)) {
    merged.layerRowPref = DEFAULT_STATE.layerRowPref;
  }
  if (!['auto', 'dark', 'light'].includes(merged.theme)) {
    merged.theme = DEFAULT_STATE.theme;
  }
  if (!['bottom-center', 'bottom-right', 'bottom-left', 'top-center', 'custom'].includes(merged.dock)) {
    merged.dock = DEFAULT_STATE.dock;
  }
  return merged;
}

// Look up the rendering descriptor for a displayMode ID.
export function getDisplayModeConfig(modeId) {
  return DISPLAY_MODES.find((m) => m.id === modeId) || DISPLAY_MODES[0];
}

// Return the next display mode ID in cycle order.
export function nextDisplayMode(currentId) {
  const idx = DISPLAY_MODES.findIndex((m) => m.id === currentId);
  return DISPLAY_MODES[(idx + 1) % DISPLAY_MODES.length].id;
}

// Produce a short human-readable label for a ZMK layer index and name.
export function formatLayerChip(layerIdx, layerName = '') {
  const lower = String(layerName || '').toLowerCase();
  if (layerIdx === 0) return 'L0 基本';
  if (lower.includes('mouse')) return `L${layerIdx} 滑鼠`;
  if (lower.includes('config')) return `L${layerIdx} 設定`;
  if (layerIdx === 1) return 'L1 數符';
  if (layerIdx === 2) return 'L2 方向';
  return `L${layerIdx}`;
}

// Read normalized state from chrome.storage.local (falls back cleanly outside extension runtime).
export async function loadExtensionState() {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return normalizeState();
  }
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return normalizeState(result[STORAGE_KEY]);
}

// Merge and persist partial state updates into chrome.storage.local.
export async function updateExtensionState(patch) {
  const current = await loadExtensionState();
  const next = normalizeState({ ...current, ...patch });
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
  }
  return next;
}
