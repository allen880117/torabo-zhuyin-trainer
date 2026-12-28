/**
 * Shadow DOM translucent keyboard cheatsheet HUD.
 * Reuses shared presets, ZMK parser, and SplitKeyboardView directly with zero duplication.
 */

import { CODE_TO_ZHUYIN, formatZhuyinDisplay, normalizeEventCode } from '../js/bopomofo.js';
import { SplitKeyboardView } from '../js/keyboard-svg.js';
import { buildToraboMPreset, loadPresetLayout } from '../js/presets.js';
import {
  STORAGE_KEY,
  formatLayerChip,
  getDisplayModeConfig,
  loadExtensionState,
  nextDisplayMode,
  normalizeState,
  updateExtensionState,
} from './state.js';

const HOST_ID = 'torabo-keyboard-hud-host';

// Check whether focus is inside a password or one-time-code input (including open shadow DOM).
function isSensitiveInputFocused() {
  let el = document.activeElement;
  while (el && el.shadowRoot && el.shadowRoot.activeElement) {
    el = el.shadowRoot.activeElement;
  }
  if (!el) return false;
  if (el.tagName === 'INPUT' && String(el.type || '').toLowerCase() === 'password') {
    return true;
  }
  const ac = String(el.getAttribute?.('autocomplete') || '').toLowerCase();
  return ac.includes('password') || ac === 'one-time-code';
}

// Resolve a layout object from persisted preset ID and optional custom ZMK keymap text.
export function resolveLayoutFromState(state) {
  if (state.customKeymap && state.customKeymap.trim() && state.presetId === 'torabo-m') {
    try {
      return buildToraboMPreset(state.customKeymap);
    } catch {
      // Fall back cleanly to built-in preset if custom keymap text is invalid.
    }
  }
  return loadPresetLayout(state.presetId);
}

// Resolve effective light/dark theme from state preference and OS media query.
function resolveEffectiveTheme(themePref) {
  if (themePref === 'dark' || themePref === 'light') return themePref;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// Build a short status string for the live pressed-key chip (e.g. "L1 · 4 ˋ" or "L2 · ↑").
function formatLiveBadgeText(resolved) {
  if (!resolved) return '';
  const sym = resolved.binding?.code ? CODE_TO_ZHUYIN[resolved.binding.code] : null;
  const label = resolved.binding?.label || '';
  const zh = sym ? ` ${formatZhuyinDisplay(sym)}` : '';
  return `L${resolved.layer} · ${label}${zh}`.trim();
}

/**
 * Self-contained HUD controller mounted inside a ShadowRoot.
 */
export class ToraboOverlayHud {
  constructor({ cssText, initialState, onStatePatch, nativeHost = false }) {
    this.cssText = cssText;
    this.state = normalizeState(initialState);
    this.onStatePatch = onStatePatch;
    this.nativeHost = Boolean(nativeHost);

    this.host = null;
    this.shadow = null;
    this.stageEl = null;
    this.pillEl = null;
    this.layerTabsEl = null;
    this.modeBtnEl = null;
    this.liveChipEl = null;
    this.lockBtnEl = null;
    this.boardEl = null;
    this.kbView = null;
    this.layout = null;
    this.layoutSig = '';

    this.pressedCodes = new Set();
    this.liveTimer = null;
    this.listenersAttached = false;
    this.dragState = null;

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleBlur = this.handleBlur.bind(this);
    this.handleResize = this.handleResize.bind(this);
    this.handleThemeChange = this.handleThemeChange.bind(this);

    this.mediaQuery = window.matchMedia?.('(prefers-color-scheme: dark)') || null;
  }

  // Apply a fresh state snapshot: mount lazily when shown, detach listeners when hidden.
  applyState(nextState) {
    this.state = normalizeState(nextState);
    if (!this.state.visible) {
      this.unmount();
      return;
    }
    if (!this.host) {
      this.mount();
    }
    this.syncLayout();
    this.renderControls();
    this.renderBoard();
    this.applyAppearance();
    this.applyPosition();
  }

  // Create the fixed Shadow DOM host and attach passive keyboard listeners.
  mount() {
    if (this.host) return;

    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();

    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = [
      'position: fixed',
      'inset: 0',
      'pointer-events: none',
      'z-index: 2147483647',
      'contain: layout style',
    ].join(';');

    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = this.cssText;
    shadow.appendChild(styleEl);

    // Build HUD container, slim auto-fade control pill, and click-through keyboard deck.
    const stage = document.createElement('div');
    stage.className = this.nativeHost ? 'hud-stage is-native-host' : 'hud-stage';
    stage.innerHTML = `
      <div class="hud-pill" role="toolbar" aria-label="Torabo 鍵盤浮窗控制條">
        <button type="button" class="pill-drag" title="拖曳移動浮窗位置" aria-label="拖曳移動">⋮⋮</button>
        <div class="pill-layers" role="group" aria-label="切換鍵盤層數"></div>
        <button type="button" class="pill-btn pill-mode" title="切換注音／英文標示模式"></button>
        <span class="pill-live" aria-live="off"></span>
        <button type="button" class="pill-btn pill-lock" title="鎖定完全滑鼠穿透（解鎖請用快捷鍵或工具列）">🔒</button>
        <button type="button" class="pill-btn pill-close" title="隱藏浮窗">×</button>
      </div>
      <div class="hud-board" aria-hidden="true"></div>
    `;
    shadow.appendChild(stage);

    (document.documentElement || document.body).appendChild(host);

    this.host = host;
    this.shadow = shadow;
    this.stageEl = stage;
    this.pillEl = stage.querySelector('.hud-pill');
    this.layerTabsEl = stage.querySelector('.pill-layers');
    this.modeBtnEl = stage.querySelector('.pill-mode');
    this.liveChipEl = stage.querySelector('.pill-live');
    this.lockBtnEl = stage.querySelector('.pill-lock');
    this.boardEl = stage.querySelector('.hud-board');

    this.bindPillEvents();
    this.attachListeners();
  }

  // Remove the Shadow DOM host and detach all global listeners when hidden.
  unmount() {
    this.detachListeners();
    this.pressedCodes.clear();
    if (this.liveTimer) {
      window.clearTimeout(this.liveTimer);
      this.liveTimer = null;
    }
    if (this.host) {
      this.host.remove();
      this.host = null;
      this.shadow = null;
      this.stageEl = null;
      this.kbView = null;
      this.layoutSig = '';
    }
  }

  // Wire click and drag handlers on the slim top control pill.
  bindPillEvents() {
    const dragBtn = this.stageEl.querySelector('.pill-drag');
    const closeBtn = this.stageEl.querySelector('.pill-close');

    // Drag the HUD smoothly with pointer capture and persist viewport percentages.
    dragBtn.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const rect = this.stageEl.getBoundingClientRect();
      this.dragState = {
        pointerId: event.pointerId,
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top,
        width: rect.width,
        height: rect.height,
      };
      dragBtn.setPointerCapture(event.pointerId);
      this.stageEl.classList.add('is-dragging');
    });

    dragBtn.addEventListener('pointermove', (event) => {
      if (!this.dragState || event.pointerId !== this.dragState.pointerId) return;
      const maxX = Math.max(8, window.innerWidth - this.dragState.width - 8);
      const maxY = Math.max(8, window.innerHeight - this.dragState.height - 8);
      const left = Math.max(8, Math.min(maxX, event.clientX - this.dragState.offsetX));
      const top = Math.max(8, Math.min(maxY, event.clientY - this.dragState.offsetY));
      this.stageEl.style.left = `${left}px`;
      this.stageEl.style.top = `${top}px`;
      this.stageEl.style.right = 'auto';
      this.stageEl.style.bottom = 'auto';
      this.stageEl.style.transform = 'none';
    });

    const finishDrag = (event) => {
      if (!this.dragState || event.pointerId !== this.dragState.pointerId) return;
      const rect = this.stageEl.getBoundingClientRect();
      this.dragState = null;
      this.stageEl.classList.remove('is-dragging');
      const posX = Math.max(0, Math.min(1, rect.left / Math.max(1, window.innerWidth)));
      const posY = Math.max(0, Math.min(1, rect.top / Math.max(1, window.innerHeight)));
      this.emitPatch({ dock: 'custom', posX, posY });
    };

    dragBtn.addEventListener('pointerup', finishDrag);
    dragBtn.addEventListener('pointercancel', finishDrag);

    this.modeBtnEl.addEventListener('click', () => {
      this.emitPatch({ displayMode: nextDisplayMode(this.state.displayMode) });
    });

    this.lockBtnEl.addEventListener('click', () => {
      this.emitPatch({ locked: true });
    });

    closeBtn.addEventListener('click', () => {
      this.emitPatch({ visible: false });
    });
  }

  // Attach passive window listeners only while the HUD is visible.
  attachListeners() {
    if (this.listenersAttached) return;
    this.listenersAttached = true;
    window.addEventListener('keydown', this.handleKeyDown, { capture: true, passive: true });
    window.addEventListener('keyup', this.handleKeyUp, { capture: true, passive: true });
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleBlur);
    window.addEventListener('resize', this.handleResize, { passive: true });
    this.mediaQuery?.addEventListener?.('change', this.handleThemeChange);
  }

  // Detach all window listeners when hiding the HUD.
  detachListeners() {
    if (!this.listenersAttached) return;
    this.listenersAttached = false;
    window.removeEventListener('keydown', this.handleKeyDown, { capture: true });
    window.removeEventListener('keyup', this.handleKeyUp, { capture: true });
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);
    this.mediaQuery?.removeEventListener?.('change', this.handleThemeChange);
  }

  // Rebuild SVG keyboard only when preset or custom keymap actually changes.
  syncLayout() {
    const sig = `${this.state.presetId}::${this.state.customKeymap || ''}`;
    if (this.kbView && sig === this.layoutSig) return;

    this.layout = resolveLayoutFromState(this.state);
    this.layoutSig = sig;
    this.kbView = new SplitKeyboardView(this.boardEl, this.layout, { compact: true });

    if (this.layout.layerCount !== this.state.layerCount) {
      this.emitPatch({
        layerCount: this.layout.layerCount,
        activeLayer: Math.min(this.state.activeLayer, this.layout.layerCount - 1),
      });
    }
  }

  // Refresh layer tabs and mode label on the slim control pill.
  renderControls() {
    if (!this.layerTabsEl || !this.layout) return;

    this.layerTabsEl.innerHTML = '';
    for (let idx = 0; idx < this.layout.layerCount; idx += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pill-layer${idx === this.state.activeLayer ? ' is-active' : ''}`;
      btn.textContent = `L${idx}`;
      btn.title = formatLayerChip(idx, this.layout.layerNames?.[idx]);
      btn.addEventListener('click', () => {
        this.emitPatch({ activeLayer: idx });
      });
      this.layerTabsEl.appendChild(btn);
    }

    const modeCfg = getDisplayModeConfig(this.state.displayMode);
    this.modeBtnEl.textContent = modeCfg.label;
    this.stageEl.classList.toggle('is-locked', this.state.locked);
    this.stageEl.classList.toggle('is-layer-zero', this.state.activeLayer === 0);
  }

  // Render keycap legends, inline L0/L1 slash legends, and active layer trigger highlights.
  renderBoard() {
    if (!this.kbView || !this.layout) return;
    const modeCfg = getDisplayModeConfig(this.state.displayMode);
    const hasSecondary = modeCfg.secondaryLayer !== null
      && modeCfg.secondaryLayer < this.layout.layerCount;

    this.kbView.update({
      scheme: 'zhuyin',
      gesture: null,
      activeLayerPreview: this.state.activeLayer,
      legendMode: modeCfg.legendMode,
      layerRowPref: this.state.layerRowPref,
      secondaryLayer: hasSecondary ? modeCfg.secondaryLayer : null,
      showSecondaryZhuyin: modeCfg.showSecondaryZhuyin,
      secondaryStyle: 'slash',
      highlightLayerTriggers: true,
    });
  }

  // Apply translucent opacity, width scale, and light/dark theme variables.
  applyAppearance() {
    if (!this.stageEl) return;
    const effectiveTheme = resolveEffectiveTheme(this.state.theme);
    this.stageEl.setAttribute('data-theme', effectiveTheme);
    this.stageEl.style.setProperty('--hud-opacity', String(this.state.opacity));
    this.stageEl.style.setProperty('--hud-scale', String(this.state.scale));
  }

  // Position the HUD via dock preset or clamped custom viewport percentages.
  applyPosition() {
    if (!this.stageEl || this.nativeHost) return;
    const s = this.stageEl.style;
    const pad = 16;

    if (this.state.dock === 'custom' && this.state.posX !== null && this.state.posY !== null) {
      const rect = this.stageEl.getBoundingClientRect();
      const maxX = Math.max(8, window.innerWidth - (rect.width || 560) - 8);
      const maxY = Math.max(8, window.innerHeight - (rect.height || 220) - 8);
      const left = Math.max(8, Math.min(maxX, Math.round(this.state.posX * window.innerWidth)));
      const top = Math.max(8, Math.min(maxY, Math.round(this.state.posY * window.innerHeight)));
      s.left = `${left}px`;
      s.top = `${top}px`;
      s.right = 'auto';
      s.bottom = 'auto';
      s.transform = 'none';
      return;
    }

    s.left = 'auto';
    s.right = 'auto';
    s.top = 'auto';
    s.bottom = 'auto';
    s.transform = 'none';

    if (this.state.dock === 'bottom-left') {
      s.left = `${pad}px`;
      s.bottom = `${pad}px`;
    } else if (this.state.dock === 'bottom-right') {
      s.right = `${pad}px`;
      s.bottom = `${pad}px`;
    } else if (this.state.dock === 'top-center') {
      s.left = '50%';
      s.top = `${pad}px`;
      s.transform = 'translateX(-50%)';
    } else {
      s.left = '50%';
      s.bottom = `${pad}px`;
      s.transform = 'translateX(-50%)';
    }
  }

  // Highlight pressed keys and inferred higher-layer triggers while respecting password inputs.
  handleKeyDown(event) {
    if (!this.kbView || isSensitiveInputFocused()) return;
    const code = event.code || normalizeEventCode(event);
    if (!code) return;

    this.pressedCodes.add(code);
    const resolved = this.kbView.setLivePressed(this.pressedCodes, {
      layerRowPref: this.state.layerRowPref,
      preferredLayer: this.state.activeLayer,
    });

    if (resolved && this.liveChipEl) {
      this.liveChipEl.textContent = formatLiveBadgeText(resolved);
      this.liveChipEl.classList.add('is-visible');
      this.liveChipEl.classList.toggle('is-higher-layer', resolved.layer > 0);
      if (this.liveTimer) window.clearTimeout(this.liveTimer);
      this.liveTimer = window.setTimeout(() => {
        this.liveChipEl?.classList.remove('is-visible');
      }, 950);
    }
  }

  // Release key highlight on keyup.
  handleKeyUp(event) {
    if (!this.kbView) return;
    const code = event.code || normalizeEventCode(event);
    if (!code) return;
    this.pressedCodes.delete(code);
    this.kbView.setLivePressed(this.pressedCodes, {
      layerRowPref: this.state.layerRowPref,
      preferredLayer: this.state.activeLayer,
    });
  }

  // Highlight a key press injected by a native desktop host (macOS Hammerspoon / Windows hook).
  setExternalKey(domCode, isDown) {
    if (!this.kbView || !domCode) return null;
    if (isDown) {
      this.pressedCodes.add(domCode);
    } else {
      this.pressedCodes.delete(domCode);
    }
    const resolved = this.kbView.setLivePressed(this.pressedCodes, {
      layerRowPref: this.state.layerRowPref,
      preferredLayer: this.state.activeLayer,
    });
    if (isDown && resolved && this.liveChipEl) {
      this.liveChipEl.textContent = formatLiveBadgeText(resolved);
      this.liveChipEl.classList.add('is-visible');
      this.liveChipEl.classList.toggle('is-higher-layer', resolved.layer > 0);
      if (this.liveTimer) window.clearTimeout(this.liveTimer);
      this.liveTimer = window.setTimeout(() => {
        this.liveChipEl?.classList.remove('is-visible');
      }, 950);
    }
    return resolved;
  }

  // Clear all held native keypress states cleanly.
  clearExternalKeys() {
    this.handleBlur();
  }

  // Clear stuck key highlights when tab loses focus or switches away.
  handleBlur() {
    if (this.pressedCodes.size === 0 || !this.kbView) return;
    this.pressedCodes.clear();
    this.kbView.setLivePressed(this.pressedCodes, {
      layerRowPref: this.state.layerRowPref,
      preferredLayer: this.state.activeLayer,
    });
  }

  handleResize() {
    this.applyPosition();
  }

  handleThemeChange() {
    if (this.state.theme === 'auto') {
      this.applyAppearance();
    }
  }

  emitPatch(patch) {
    this.applyState({ ...this.state, ...patch });
    this.onStatePatch?.(patch);
  }
}

// Entry point invoked by extension/content.js inside Chrome pages.
export async function bootstrapOverlay() {
  const cssUrl = chrome.runtime.getURL('extension/overlay.css');
  const [cssText, initialState] = await Promise.all([
    fetch(cssUrl).then((res) => res.text()),
    loadExtensionState(),
  ]);

  const hud = new ToraboOverlayHud({
    cssText,
    initialState,
    onStatePatch: (patch) => {
      void updateExtensionState(patch);
    },
  });

  hud.applyState(initialState);

  // Sync instantly across all open tabs whenever popup or shortcut mutates state.
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
    hud.applyState(changes[STORAGE_KEY].newValue);
  });

  return hud;
}
