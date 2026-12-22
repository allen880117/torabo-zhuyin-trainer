/**
 * Chrome extension popup controller.
 * Synchronizes HUD settings via chrome.storage.local and validates custom ZMK keymaps.
 */

import { KEYBOARD_PRESETS, buildToraboMPreset } from '../js/presets.js';
import { resolveLayoutFromState } from './overlay.js';
import {
  DISPLAY_MODES,
  STORAGE_KEY,
  formatLayerChip,
  loadExtensionState,
  normalizeState,
  updateExtensionState,
} from './state.js';

const TRAINER_URL = 'https://allen880117.github.io/torabo-zhuyin-trainer/';

const els = {
  presetSummary: document.getElementById('preset-summary'),
  toggleVisible: document.getElementById('toggle-visible'),
  restrictedNotice: document.getElementById('restricted-notice'),
  layerHint: document.getElementById('layer-hint'),
  layerChips: document.getElementById('layer-chips'),
  modeChips: document.getElementById('mode-chips'),
  rowPrefBlock: document.getElementById('row-pref-block'),
  rowPrefChips: document.getElementById('row-pref-chips'),
  opacitySlider: document.getElementById('opacity-slider'),
  opacityVal: document.getElementById('opacity-val'),
  scaleSlider: document.getElementById('scale-slider'),
  scaleVal: document.getElementById('scale-val'),
  dockChips: document.getElementById('dock-chips'),
  themeChips: document.getElementById('theme-chips'),
  toggleLocked: document.getElementById('toggle-locked'),
  presetSelect: document.getElementById('preset-select'),
  keymapDetails: document.getElementById('keymap-details'),
  customKeymapInput: document.getElementById('custom-keymap-input'),
  applyKeymapBtn: document.getElementById('apply-keymap-btn'),
  resetKeymapBtn: document.getElementById('reset-keymap-btn'),
  keymapStatus: document.getElementById('keymap-status'),
  shortcutsList: document.getElementById('shortcuts-list'),
  openShortcutsBtn: document.getElementById('open-shortcuts-btn'),
  openTrainerBtn: document.getElementById('open-trainer-btn'),
};

let currentState = normalizeState();

// Check whether the active tab blocks content script injection (chrome://, Web Store, etc.).
async function checkActiveTabRestricted() {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) return;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tab?.url || '';
    const isRestricted = url.length > 0 && (
      !/^(https?:|file:)/i.test(url)
      || /^https:\/\/chromewebstore\.google\.com/i.test(url)
      || /^https:\/\/chrome\.google\.com\/webstore/i.test(url)
    );
    els.restrictedNotice.classList.toggle('is-hidden', !isRestricted);
  } catch {
    els.restrictedNotice.classList.add('is-hidden');
  }
}

// Populate keyboard preset dropdown and display mode buttons once on startup.
function populateStaticControls() {
  els.presetSelect.innerHTML = '';
  for (const preset of KEYBOARD_PRESETS) {
    const opt = document.createElement('option');
    opt.value = preset.id;
    opt.textContent = preset.label;
    els.presetSelect.appendChild(opt);
  }

  els.modeChips.innerHTML = '';
  for (const mode of DISPLAY_MODES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.dataset.mode = mode.id;
    btn.textContent = mode.label;
    btn.addEventListener('click', () => {
      void patchAndRender({ displayMode: mode.id });
    });
    els.modeChips.appendChild(btn);
  }
}

// Render live Chrome command bindings in the footer so users see their real shortcuts.
async function renderShortcutsFooter() {
  const shortNames = {
    'toggle-overlay': '開關',
    'cycle-layer': '切層',
    'cycle-mode': '模式',
    'toggle-lock': '穿透',
  };
  let items = [];
  if (typeof chrome !== 'undefined' && chrome.commands?.getAll) {
    const commands = await chrome.commands.getAll();
    items = commands
      .filter((c) => shortNames[c.name] && c.shortcut)
      .map((c) => ({ label: shortNames[c.name], key: c.shortcut }));
  }
  if (items.length === 0) {
    items = [
      { label: '開關', key: 'Alt+Shift+K' },
      { label: '切層', key: 'Alt+Shift+L' },
      { label: '模式', key: 'Alt+Shift+M' },
      { label: '穿透', key: 'Alt+Shift+P' },
    ];
  }
  els.shortcutsList.innerHTML = '';
  for (const item of items) {
    const span = document.createElement('span');
    span.className = 'shortcut-pill';
    span.innerHTML = `<kbd>${item.key}</kbd><span>${item.label}</span>`;
    els.shortcutsList.appendChild(span);
  }
}

// Synchronize all popup controls to the latest state snapshot.
function renderState(state) {
  currentState = normalizeState(state);
  const layout = resolveLayoutFromState(currentState);

  els.presetSummary.textContent = currentState.customKeymap && currentState.presetId === 'torabo-m'
    ? `${layout.name}（自訂 Keymap）`
    : layout.name;
  els.toggleVisible.checked = currentState.visible;
  els.toggleLocked.checked = currentState.locked;
  els.presetSelect.value = currentState.presetId;

  // Rebuild layer buttons to match the selected keyboard's real layer count.
  els.layerChips.innerHTML = '';
  for (let idx = 0; idx < layout.layerCount; idx += 1) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip${idx === currentState.activeLayer ? ' is-active' : ''}`;
    btn.textContent = `L${idx}`;
    btn.title = formatLayerChip(idx, layout.layerNames?.[idx]);
    btn.addEventListener('click', () => {
      void patchAndRender({ visible: true, activeLayer: idx });
    });
    els.layerChips.appendChild(btn);
  }
  els.layerHint.textContent = formatLayerChip(
    currentState.activeLayer,
    layout.layerNames?.[currentState.activeLayer]
  );

  // Highlight active mode, row preference, dock, and theme chips.
  for (const btn of els.modeChips.querySelectorAll('.chip')) {
    btn.classList.toggle('is-active', btn.dataset.mode === currentState.displayMode);
  }
  els.rowPrefBlock.classList.toggle('is-hidden', !layout.hasDualRowNumbersL1);
  for (const btn of els.rowPrefChips.querySelectorAll('.chip')) {
    btn.classList.toggle('is-active', btn.dataset.rowPref === currentState.layerRowPref);
  }
  for (const btn of els.dockChips.querySelectorAll('.chip')) {
    btn.classList.toggle('is-active', btn.dataset.dock === currentState.dock);
  }
  for (const btn of els.themeChips.querySelectorAll('.chip')) {
    btn.classList.toggle('is-active', btn.dataset.theme === currentState.theme);
  }

  const opacityPct = Math.round(currentState.opacity * 100);
  els.opacitySlider.value = String(opacityPct);
  els.opacityVal.textContent = `${opacityPct}%`;

  const scalePct = Math.round(currentState.scale * 100);
  els.scaleSlider.value = String(scalePct);
  els.scaleVal.textContent = `${scalePct}%`;

  // Show custom keymap drawer only for torabo-m where physical layout matches ZMK 52-key M.
  els.keymapDetails.classList.toggle('is-hidden', currentState.presetId !== 'torabo-m');
  if (document.activeElement !== els.customKeymapInput) {
    els.customKeymapInput.value = currentState.customKeymap || '';
  }
}

async function patchAndRender(patch) {
  const next = await updateExtensionState(patch);
  renderState(next);
}

// Bind all interactive popup controls to storage updates.
function bindEvents() {
  els.toggleVisible.addEventListener('change', () => {
    void patchAndRender({ visible: els.toggleVisible.checked });
  });

  els.toggleLocked.addEventListener('change', () => {
    void patchAndRender({ locked: els.toggleLocked.checked });
  });

  els.opacitySlider.addEventListener('input', () => {
    const pct = Number(els.opacitySlider.value);
    els.opacityVal.textContent = `${pct}%`;
    void patchAndRender({ opacity: pct / 100 });
  });

  els.scaleSlider.addEventListener('input', () => {
    const pct = Number(els.scaleSlider.value);
    els.scaleVal.textContent = `${pct}%`;
    void patchAndRender({ scale: pct / 100 });
  });

  for (const btn of els.rowPrefChips.querySelectorAll('.chip')) {
    btn.addEventListener('click', () => {
      void patchAndRender({ layerRowPref: btn.dataset.rowPref });
    });
  }

  for (const btn of els.dockChips.querySelectorAll('.chip')) {
    btn.addEventListener('click', () => {
      void patchAndRender({ dock: btn.dataset.dock, posX: null, posY: null });
    });
  }

  for (const btn of els.themeChips.querySelectorAll('.chip')) {
    btn.addEventListener('click', () => {
      void patchAndRender({ theme: btn.dataset.theme });
    });
  }

  els.presetSelect.addEventListener('change', () => {
    const presetId = els.presetSelect.value;
    const layout = resolveLayoutFromState({ ...currentState, presetId, customKeymap: '' });
    els.keymapStatus.textContent = '';
    void patchAndRender({
      presetId,
      layerCount: layout.layerCount,
      activeLayer: 0,
    });
  });

  els.applyKeymapBtn.addEventListener('click', () => {
    const rawText = els.customKeymapInput.value.trim();
    if (!rawText) {
      els.keymapStatus.classList.add('is-error');
      els.keymapStatus.textContent = '請先貼上 ZMK keymap 內容。';
      return;
    }
    try {
      const parsed = buildToraboMPreset(rawText);
      els.keymapStatus.classList.remove('is-error');
      els.keymapStatus.textContent = `已套用（共 ${parsed.layerCount} 層）`;
      void patchAndRender({
        presetId: 'torabo-m',
        customKeymap: rawText,
        layerCount: parsed.layerCount,
        activeLayer: 0,
      });
    } catch (err) {
      els.keymapStatus.classList.add('is-error');
      els.keymapStatus.textContent = `解析失敗：${err.message}`;
    }
  });

  els.resetKeymapBtn.addEventListener('click', () => {
    els.customKeymapInput.value = '';
    els.keymapStatus.classList.remove('is-error');
    els.keymapStatus.textContent = '已恢復內建預設 Keymap';
    void patchAndRender({ customKeymap: '', layerCount: 5, activeLayer: 0 });
  });

  els.openShortcutsBtn.addEventListener('click', () => {
    chrome.tabs?.create({ url: 'chrome://extensions/shortcuts' });
  });

  els.openTrainerBtn.addEventListener('click', () => {
    chrome.tabs?.create({ url: TRAINER_URL });
  });

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
      renderState(changes[STORAGE_KEY].newValue);
    });
  }
}

async function init() {
  populateStaticControls();
  bindEvents();
  const [state] = await Promise.all([
    loadExtensionState(),
    checkActiveTabRestricted(),
    renderShortcutsFooter(),
  ]);
  renderState(state);
}

void init();
