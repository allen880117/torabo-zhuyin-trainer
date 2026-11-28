/**
 * Main controller for Torabo Chinese Gesture Trainer.
 * Supports two input schemes (Standard Daqian Zhuyin & Traditional Hanyu Pinyin)
 * across dual detection modes (Direct Keystroke & OS IME Composition).
 */

import {
  parseZmkKeymap,
  parseViaOrQmkJson,
  parseCustomGeometry,
  normalizePhysicalGeometry,
} from './zmk-layout.js';
import {
  DEFAULT_ZMK_KEYMAP,
  KEYBOARD_PRESETS,
  loadPresetLayout,
  buildToraboMPreset,
} from './presets.js';
import {
  ZHUYIN_TO_CODE,
  TONE_NAMES,
  COLUMN_MNEMONICS,
  splitZhuyinStrokes,
  formatZhuyinRuby,
  resolveKeyGesture,
  resolveZhuyinGesture,
  normalizeEventCode,
} from './bopomofo.js';
import {
  CURRICULUM_MODULES,
  buildRoundItems,
  buildCustomTextItems,
} from './curriculum.js';
import {
  PINYIN_MODULES,
  PINYIN_CHEAT_ROWS,
  zhuyinToPinyin,
  pinyinStrokeToCode,
  buildPinyinRoundItems,
} from './pinyin.js';
import { SplitKeyboardView, FingerGuideView } from './keyboard-svg.js';
import {
  loadTelemetry,
  saveTelemetry,
  resetTelemetry,
  recordStrokeTelemetry,
  summarizeTelemetry,
} from './telemetry.js';

const PREFS_KEY = 'torabo_zhuyin_prefs_v2';
const CUSTOM_LAYOUT_KEY = 'torabo_custom_layout_v2';

// Characters whose standard Pinyin IME input differs from Taiwan colloquial primary Zhuyin.
const PINYIN_PREFERRED_INPUT = {
  '什': 'shen',
  '和': 'he',
};

// Load user UI preferences with defaults matching confirmed workflow.
function loadPrefs() {
  const defaults = {
    theme: 'light',
    presetId: 'torabo-m',
    scheme: 'zhuyin',
    inputMode: 'direct',
    layerRowPref: 'home',
    legendMode: 'dual',
    showRuby: true,
    showZhuyinBridge: true,
    hidePinyin: false,
    singleSubset: 'all',
    pinyinWordSpace: false,
    showHeatmap: false,
    zhuyinModuleId: 'tones',
    pinyinModuleId: 'py-single-zy',
  };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return { ...defaults, ...saved };
  } catch {
    return defaults;
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage restrictions.
  }
}

class TrainerApp {
  constructor() {
    this.prefs = loadPrefs();
    // Apply URL share parameters (?layout=<presetId>&scheme=zhuyin|pinyin) if present.
    this.applyUrlParams();
    this.telemetry = loadTelemetry(this.prefs.scheme);

    // Load active keyboard preset or custom imported ZMK/VIA layout.
    this.customLayoutRecord = this.loadSavedCustomLayout();
    this.keymapSource = DEFAULT_ZMK_KEYMAP;
    this.parsedLayout = this.resolveInitialLayout();

    // Active round state.
    this.currentModuleId = this.getActiveModuleId();
    this.items = [];
    this.roundSubtitle = '';
    this.sentenceCursor = 0;
    this.charIdx = 0;
    this.strokeIdx = 0;
    this.activeReadings = [];
    this.currentPinyinMeta = null;
    this.consecutiveMisses = 0;
    this.peekRevealed = false;
    this.roundFinished = false;
    this.roundStartTime = null;
    this.lastStrokeTime = null;
    this.roundHits = 0;
    this.roundErrors = 0;
    this.roundWeakMap = new Map();
    this.previewLayer = null;

    // OS IME composition state.
    this.imeComposing = false;
    this.imePreedit = '';

    this.cacheDom();
    this.renderPresetSelect();
    this.keyboardView = new SplitKeyboardView(this.dom.kbContainer, this.parsedLayout);
    this.fingerView = new FingerGuideView(this.dom.handContainer);

    this.applyTheme(this.prefs.theme);
    this.renderCheatSheetTable();
    this.renderPinyinCheatTable();
    this.applySchemeChrome();
    this.bindEvents();
    this.startModule(this.getActiveModuleId());
    this.renderTelemetry();
  }

  // Parse ?layout=<id> and ?scheme=<zhuyin|pinyin> so friends can open preset links directly.
  applyUrlParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const layoutParam = params.get('layout');
      if (layoutParam && KEYBOARD_PRESETS.some((p) => p.id === layoutParam)) {
        this.prefs.presetId = layoutParam;
      }
      const schemeParam = params.get('scheme');
      if (schemeParam === 'zhuyin' || schemeParam === 'pinyin') {
        this.prefs.scheme = schemeParam;
      }
    } catch {
      // Ignore malformed query strings.
    }
  }

  loadSavedCustomLayout() {
    try {
      const raw = localStorage.getItem(CUSTOM_LAYOUT_KEY);
      if (!raw) return null;
      const rec = JSON.parse(raw);
      return rec && rec.source ? rec : null;
    } catch {
      return null;
    }
  }

  // Build parsedLayout from either the selected preset or the saved custom ZMK/VIA record.
  resolveInitialLayout() {
    if (this.prefs.presetId === 'custom' && this.customLayoutRecord) {
      try {
        return this.buildCustomRecord(this.customLayoutRecord);
      } catch {
        this.prefs.presetId = 'torabo-m';
      }
    }
    return loadPresetLayout(this.prefs.presetId);
  }

  // Reconstruct a parsed layout from a persisted custom ZMK or VIA import record.
  buildCustomRecord(rec) {
    const geom = rec.geomSource
      ? parseCustomGeometry(rec.geomSource)
      : (rec.basePresetId ? this.extractGeometry(loadPresetLayout(rec.basePresetId)) : null);
    if (rec.type === 'via') {
      return parseViaOrQmkJson(rec.source, geom, { id: 'custom', name: rec.name || '自訂 VIA' });
    }
    this.keymapSource = rec.source;
    return parseZmkKeymap(rec.source, geom, { id: 'custom', name: rec.name || '自訂 ZMK' });
  }

  // Extract raw normalized physical geometry from an existing parsed layout.
  extractGeometry(layout) {
    return normalizePhysicalGeometry(
      layout.keys.map((k) => ({
        kmIdx: k.kmIdx,
        row: k.row,
        col: k.col,
        x: k.x,
        y: k.y,
        w: k.w,
        h: k.h,
        rot: k.rot,
        rx: k.rx,
        ry: k.ry,
        half: k.half,
        finger: k.finger,
        isHomeBump: k.isHomeBump,
        isInnerMod: k.isInnerMod,
      }))
    );
  }

  // Populate the topbar keyboard preset selector.
  renderPresetSelect() {
    const sel = this.dom.presetSelect;
    sel.innerHTML = '';
    for (const p of KEYBOARD_PRESETS) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.label;
      sel.appendChild(opt);
    }
    if (this.customLayoutRecord) {
      const opt = document.createElement('option');
      opt.value = 'custom';
      opt.textContent = `自訂：${this.customLayoutRecord.name || '匯入配置'}`;
      sel.appendChild(opt);
    }
    sel.value = this.prefs.presetId;
  }

  isPinyin() {
    return this.prefs.scheme === 'pinyin';
  }

  getActiveModuleId() {
    return this.isPinyin() ? this.prefs.pinyinModuleId : this.prefs.zhuyinModuleId;
  }

  setActiveModuleId(id) {
    if (this.isPinyin()) this.prefs.pinyinModuleId = id;
    else this.prefs.zhuyinModuleId = id;
  }

  // Cache all interactive DOM elements once at startup.
  cacheDom() {
    const byId = (id) => document.getElementById(id);
    this.dom = {
      presetSelect: byId('preset-select'),
      holdLegendDot: byId('hold-legend-dot'),
      rowPrefGroup: byId('row-pref-group'),
      curriculumStrip: byId('curriculum-strip'),
      imeAlert: byId('ime-alert'),
      switchToImeBtn: byId('switch-to-ime-btn'),
      dismissImeAlertBtn: byId('dismiss-ime-alert-btn'),
      stageTitle: byId('stage-title'),
      stageDesc: byId('stage-desc'),
      promptStream: byId('prompt-stream'),
      imeInputBar: byId('ime-input-bar'),
      imeInputField: byId('ime-input-field'),
      imeComposeStatus: byId('ime-compose-status'),
      strokePills: byId('stroke-pills'),
      gestureInstruction: byId('gesture-instruction'),
      summaryPanel: byId('summary-panel'),
      summaryTitle: byId('summary-title'),
      summarySubtitle: byId('summary-subtitle'),
      summaryWeakRow: byId('summary-weak-row'),
      summaryNextBtn: byId('summary-next-btn'),
      summaryWeakBtn: byId('summary-weak-btn'),
      kbContainer: byId('kb-container'),
      handContainer: byId('hand-container'),
      toggleRubyBtn: byId('toggle-ruby-btn'),
      toggleBridgeBtn: byId('toggle-bridge-btn'),
      singleSubsetGroup: byId('single-subset-group'),
      pinyinMaskGroup: byId('pinyin-mask-group'),
      togglePySpaceBtn: byId('toggle-py-space-btn'),
      legendDualBtn: byId('legend-dual-btn'),
      legendSingleBtn: byId('legend-single-btn'),
      nextRoundBtn: byId('next-round-btn'),
      previewL1Btn: byId('preview-l1-btn'),
      toggleHeatmapBtn: byId('toggle-heatmap-btn'),
      themeToggleBtn: byId('theme-toggle-btn'),
      resetStatsBtn: byId('reset-stats-btn'),
      metricCpm: byId('metric-cpm'),
      metricAcc: byId('metric-acc'),
      metricL0Label: byId('metric-l0-label'),
      metricL1Label: byId('metric-l1-label'),
      metricPenaltyLabel: byId('metric-penalty-label'),
      metricL0: byId('metric-l0'),
      metricL1: byId('metric-l1'),
      metricPenalty: byId('metric-penalty'),
      openCheatBtn: byId('open-cheat-btn'),
      openCustomBtn: byId('open-custom-btn'),
      openKeymapBtn: byId('open-keymap-btn'),
      cheatTableBody: byId('cheat-table-body'),
      pinyinCheatTableBody: byId('pinyin-cheat-table-body'),
      customTextInput: byId('custom-text-input'),
      customTextStatus: byId('custom-text-status'),
      applyCustomBtn: byId('apply-custom-btn'),
      keymapSourceInput: byId('keymap-source-input'),
      zmkGeomInput: byId('zmk-geom-input'),
      ghRepoInput: byId('gh-repo-input'),
      ghFetchBtn: byId('gh-fetch-btn'),
      keymapStatus: byId('keymap-status'),
      applyKeymapBtn: byId('apply-keymap-btn'),
      resetKeymapBtn: byId('reset-keymap-btn'),
      viaJsonInput: byId('via-json-input'),
      viaGeomInput: byId('via-geom-input'),
      viaStatus: byId('via-status'),
      applyViaBtn: byId('apply-via-btn'),
      shareUrlInput: byId('share-url-input'),
      copyShareBtn: byId('copy-share-btn'),
      shareStatus: byId('share-status'),
    };
  }

  // Render module selection chips matching the active scheme (Zhuyin or Pinyin).
  renderCurriculumStrip() {
    const modules = this.isPinyin() ? PINYIN_MODULES : CURRICULUM_MODULES;
    const activeId = this.getActiveModuleId();
    this.dom.curriculumStrip.innerHTML = '';

    for (const mod of modules) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mod-chip${mod.id === activeId ? ' is-active' : ''}`;
      btn.dataset.moduleId = mod.id;
      btn.innerHTML = `<span>${mod.title}</span><span class="mod-chip-badge">${mod.badge}</span>`;
      btn.addEventListener('click', () => {
        this.setActiveModuleId(mod.id);
        savePrefs(this.prefs);
        this.startModule(mod.id);
      });
      this.dom.curriculumStrip.appendChild(btn);
    }
  }

  // Populate Layer-1 Column Mnemonic Cheat Sheet modal dynamically from parsedLayout.
  renderCheatSheetTable() {
    const l1Symbols = ['ㄅ', 'ㄉ', 'ˇ', 'ˋ', 'ㄓ', 'ˊ', '˙', 'ㄚ', 'ㄞ', 'ㄢ', 'ㄦ'];
    this.dom.cheatTableBody.innerHTML = '';

    for (const sym of l1Symbols) {
      const gesture = resolveZhuyinGesture(this.parsedLayout, sym, 'home');
      const topGesture = resolveZhuyinGesture(this.parsedLayout, sym, 'top');
      const tr = document.createElement('tr');
      const label = TONE_NAMES[sym] ? `${sym} (${TONE_NAMES[sym]})` : sym;
      const codeName = ZHUYIN_TO_CODE[sym]?.replace('Digit', '').replace('Minus', '-') || '';
      const altHint = (topGesture && gesture && topGesture.primaryKey.physIdx !== gesture.primaryKey.physIdx)
        ? `（或上排 <code>${topGesture.baseCapLabel}</code>）`
        : '';

      tr.innerHTML = `
        <td><strong>${label}</strong></td>
        <td><code>${codeName}</code></td>
        <td>${gesture ? gesture.gestureSummary : '未綁定'}${altHint}</td>
        <td>${COLUMN_MNEMONICS[sym] || ''}</td>
      `;
      this.dom.cheatTableBody.appendChild(tr);
    }
  }

  // Populate Zhuyin <-> Hanyu Pinyin reference modal.
  renderPinyinCheatTable() {
    this.dom.pinyinCheatTableBody.innerHTML = '';
    for (const row of PINYIN_CHEAT_ROWS) {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${row.group}</strong></td>
        <td>${row.zhuyin}</td>
        <td><code>${row.pinyin}</code></td>
        <td>${row.example}</td>
      `;
      this.dom.pinyinCheatTableBody.appendChild(tr);
    }
  }

  // Adapt labels, visible controls, curriculum chips, and placeholders to active scheme.
  applySchemeChrome() {
    const py = this.isPinyin();
    document.querySelectorAll('[data-scheme]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.scheme === this.prefs.scheme);
    });
    document.querySelectorAll('[data-scheme-only="zhuyin"]').forEach((el) => {
      el.classList.toggle('is-hidden', py);
    });
    document.querySelectorAll('[data-scheme-only="pinyin"]').forEach((el) => {
      el.classList.toggle('is-hidden', !py);
    });

    this.dom.openCheatBtn.textContent = py
      ? '注音↔拼音表'
      : (this.parsedLayout.hasNumberRowOnL0 ? '注音鍵位表' : 'L1 記憶表');
    this.dom.legendSingleBtn.textContent = py ? '純英文' : '純注音';
    this.dom.imeInputField.placeholder = py
      ? '請開啟系統繁體漢語拼音輸入法，直接在此輸入上方中文（組字與選字都會即時同步提示）...'
      : '請開啟系統注音輸入法，直接在此輸入上方中文（組字與選字都會即時同步提示）...';

    // Update footer telemetry labels for scheme + keyboard capabilities.
    const singleLayerStats = py || this.parsedLayout.hasNumberRowOnL0;
    this.dom.metricL0Label.textContent = singleLayerStats ? '平均鍵速' : 'Layer 0 均速';
    this.dom.metricL1Label.textContent = singleLayerStats ? (py ? '最快字母' : '最快注音') : 'Layer 1 均速';
    this.dom.metricPenaltyLabel.textContent = singleLayerStats ? (py ? '最慢字母' : '最慢注音') : '切層落差 (mo1)';

    if (py || this.parsedLayout.layerCount <= 1) this.previewLayer = null;
    this.renderCurriculumStrip();
    this.syncToolbarControls();
  }

  // Synchronize segmented controls and toggle buttons with current prefs.
  syncToolbarControls() {
    document.querySelectorAll('[data-input-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.inputMode === this.prefs.inputMode);
    });
    document.querySelectorAll('[data-row-pref]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.rowPref === this.prefs.layerRowPref);
    });
    document.querySelectorAll('[data-legend-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.legendMode === this.prefs.legendMode);
    });

    // Show Layer-1 controls only on layouts that actually require Layer-1 chords for Zhuyin.
    const showL1RowToggle = !this.isPinyin() && this.parsedLayout.hasDualRowNumbersL1;
    const showL1Preview = !this.isPinyin()
      && this.parsedLayout.layerCount > 1
      && !this.parsedLayout.hasNumberRowOnL0;
    this.dom.rowPrefGroup.classList.toggle('is-hidden', !showL1RowToggle);
    this.dom.previewL1Btn.classList.toggle('is-hidden', !showL1Preview);
    this.dom.holdLegendDot.classList.toggle('is-hidden', !showL1Preview);

    const isSingleSym = this.isPinyin() && this.currentModuleId === 'py-single-zy';
    this.dom.singleSubsetGroup.classList.toggle('is-hidden', !isSingleSym);
    document.querySelectorAll('[data-single-subset]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.singleSubset === this.prefs.singleSubset);
    });
    document.querySelectorAll('[data-py-mask]').forEach((btn) => {
      const wantHide = btn.dataset.pyMask === 'hide';
      btn.classList.toggle('is-active', wantHide === this.prefs.hidePinyin);
    });
    // Hide Zhuyin bridge and word-end Space controls on single-symbol drill.
    if (this.isPinyin()) {
      this.dom.toggleBridgeBtn.classList.toggle('is-hidden', isSingleSym);
      this.dom.togglePySpaceBtn.classList.toggle('is-hidden', isSingleSym);
    }

    this.dom.toggleRubyBtn.classList.toggle('is-active', this.prefs.showRuby);
    this.dom.toggleBridgeBtn.classList.toggle('is-active', this.prefs.showZhuyinBridge);
    this.dom.togglePySpaceBtn.classList.toggle('is-active', this.prefs.pinyinWordSpace);
    this.dom.promptStream.classList.toggle('hide-ruby', !this.isPinyin() && !this.prefs.showRuby);
    this.dom.promptStream.classList.toggle('hide-bridge', !this.prefs.showZhuyinBridge);
    this.dom.toggleHeatmapBtn.classList.toggle('is-active', this.prefs.showHeatmap);
    this.dom.previewL1Btn.classList.toggle('is-active', this.previewLayer === 1);

    const isIme = this.prefs.inputMode === 'ime';
    this.dom.imeInputBar.classList.toggle('is-visible', isIme);
    if (isIme) {
      this.dom.imeAlert.classList.remove('is-visible');
      this.dom.imeInputField.value = '';
      this.dom.imeInputField.focus();
    }
  }

  applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    this.dom.themeToggleBtn.textContent = theme === 'dark' ? '淺色' : '深色';
  }

  // Wire all UI buttons, modals, Direct Mode keydown, and OS IME composition listeners.
  bindEvents() {
    // Keyboard preset selector (torabo M/L, Mac, HHKB, ANSI 60%, Corne, Sofle, custom).
    this.dom.presetSelect.addEventListener('change', () => {
      const nextId = this.dom.presetSelect.value;
      this.selectPreset(nextId);
    });

    // Scheme switcher (Daqian Zhuyin <-> Traditional Hanyu Pinyin).
    document.querySelectorAll('[data-scheme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextScheme = btn.dataset.scheme;
        if (nextScheme === this.prefs.scheme) return;
        this.prefs.scheme = nextScheme;
        savePrefs(this.prefs);
        this.telemetry = loadTelemetry(nextScheme);
        this.applySchemeChrome();
        this.startModule(this.getActiveModuleId());
        this.renderTelemetry();
      });
    });

    // Input mode segmented toggle.
    document.querySelectorAll('[data-input-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.prefs.inputMode = btn.dataset.inputMode;
        savePrefs(this.prefs);
        this.syncToolbarControls();
        this.resetCurrentRoundState();
      });
    });

    // Layer-1 row preference toggle (home A-; / top Q-P / both).
    document.querySelectorAll('[data-row-pref]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.prefs.layerRowPref = btn.dataset.rowPref;
        savePrefs(this.prefs);
        this.syncToolbarControls();
        this.renderActiveCue();
      });
    });

    // Keycap legend density toggle (dual / single / blind).
    document.querySelectorAll('[data-legend-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.prefs.legendMode = btn.dataset.legendMode;
        savePrefs(this.prefs);
        this.syncToolbarControls();
        this.renderActiveCue();
      });
    });

    this.dom.toggleRubyBtn.addEventListener('click', () => {
      this.prefs.showRuby = !this.prefs.showRuby;
      savePrefs(this.prefs);
      this.syncToolbarControls();
    });

    this.dom.toggleBridgeBtn.addEventListener('click', () => {
      this.prefs.showZhuyinBridge = !this.prefs.showZhuyinBridge;
      savePrefs(this.prefs);
      this.syncToolbarControls();
    });

    // Pinyin active-recall mask toggle (show Pinyin vs black squares).
    document.querySelectorAll('[data-py-mask]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.prefs.hidePinyin = btn.dataset.pyMask === 'hide';
        this.peekRevealed = false;
        this.consecutiveMisses = 0;
        savePrefs(this.prefs);
        this.syncToolbarControls();
        this.renderPromptStream();
        this.renderActiveCue();
      });
    });

    // Single-symbol Zhuyin -> Pinyin subset selector (all 37 / 21 initials / 16 rimes).
    document.querySelectorAll('[data-single-subset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.prefs.singleSubset = btn.dataset.singleSubset;
        savePrefs(this.prefs);
        this.syncToolbarControls();
        if (this.isPinyin() && this.getActiveModuleId() === 'py-single-zy') {
          this.startModule('py-single-zy');
        }
      });
    });

    this.dom.togglePySpaceBtn.addEventListener('click', () => {
      this.prefs.pinyinWordSpace = !this.prefs.pinyinWordSpace;
      savePrefs(this.prefs);
      this.syncToolbarControls();
      this.prepareCurrentCharReadings();
      this.renderActiveCue();
    });

    this.dom.previewL1Btn.addEventListener('click', () => {
      this.previewLayer = this.previewLayer === 1 ? null : 1;
      this.syncToolbarControls();
      this.renderActiveCue();
    });

    this.dom.toggleHeatmapBtn.addEventListener('click', () => {
      this.prefs.showHeatmap = !this.prefs.showHeatmap;
      savePrefs(this.prefs);
      this.syncToolbarControls();
      this.renderActiveCue();
    });

    this.dom.themeToggleBtn.addEventListener('click', () => {
      this.prefs.theme = this.prefs.theme === 'dark' ? 'light' : 'dark';
      savePrefs(this.prefs);
      this.applyTheme(this.prefs.theme);
    });

    this.dom.nextRoundBtn.addEventListener('click', () => this.advanceRound());
    this.dom.summaryNextBtn.addEventListener('click', () => this.advanceRound());
    this.dom.summaryWeakBtn.addEventListener('click', () => {
      const weakId = this.isPinyin() ? 'py-weak-keys' : 'weak-keys';
      this.setActiveModuleId(weakId);
      savePrefs(this.prefs);
      this.startModule(weakId);
    });

    this.dom.resetStatsBtn.addEventListener('click', () => {
      this.telemetry = resetTelemetry(this.prefs.scheme);
      this.renderTelemetry();
      this.renderActiveCue();
    });

    // IME conflict banner actions.
    this.dom.switchToImeBtn.addEventListener('click', () => {
      this.prefs.inputMode = 'ime';
      savePrefs(this.prefs);
      this.syncToolbarControls();
      this.resetCurrentRoundState();
    });
    this.dom.dismissImeAlertBtn.addEventListener('click', () => {
      this.dom.imeAlert.classList.remove('is-visible');
    });

    // Modal open & close wiring (cheat button opens scheme-appropriate modal).
    this.dom.openCheatBtn.addEventListener('click', () => {
      this.openModal(this.isPinyin() ? 'pinyin-cheat-modal' : 'cheat-modal');
    });
    this.dom.openCustomBtn.addEventListener('click', () => {
      this.dom.customTextStatus.textContent = '';
      this.openModal('custom-modal');
      this.dom.customTextInput.focus();
    });
    this.dom.openKeymapBtn.addEventListener('click', () => {
      this.dom.keymapSourceInput.value = this.keymapSource;
      this.dom.keymapStatus.textContent = '';
      this.dom.keymapStatus.classList.remove('is-err');
      this.dom.viaStatus.textContent = '';
      this.dom.viaStatus.classList.remove('is-err');
      this.updateShareUrlField();
      this.openModal('keymap-modal');
    });

    // Import modal tab switcher (ZMK / QMK-VIA / Share Link).
    document.querySelectorAll('[data-import-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.importTab;
        document.querySelectorAll('[data-import-tab]').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.importTab === tab);
        });
        ['zmk', 'via', 'share'].forEach((name) => {
          document.getElementById(`import-pane-${name}`)?.classList.toggle('is-hidden', name !== tab);
        });
        if (tab === 'share') this.updateShareUrlField();
      });
    });

    // GitHub public ZMK repo auto-fetcher.
    this.dom.ghFetchBtn.addEventListener('click', () => this.fetchGithubZmkRepo());

    // QMK / VIA / Vial JSON importer.
    this.dom.applyViaBtn.addEventListener('click', () => this.applyViaJson());

    // Share URL copy button.
    this.dom.copyShareBtn.addEventListener('click', () => this.copyShareUrl());

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) this.closeModal(backdrop.id);
      });
    });

    // Custom text modal submit.
    this.dom.applyCustomBtn.addEventListener('click', () => this.applyCustomText());

    // Keymap importer submit & reset.
    this.dom.applyKeymapBtn.addEventListener('click', () => this.applyCustomKeymap());
    this.dom.resetKeymapBtn.addEventListener('click', () => {
      this.keymapSource = DEFAULT_ZMK_KEYMAP;
      this.customLayoutRecord = null;
      this.prefs.presetId = 'torabo-m';
      savePrefs(this.prefs);
      try { localStorage.removeItem(CUSTOM_LAYOUT_KEY); } catch { /* noop */ }
      this.parsedLayout = buildToraboMPreset(DEFAULT_ZMK_KEYMAP);
      this.dom.keymapSourceInput.value = this.keymapSource;
      this.dom.zmkGeomInput.value = '';
      this.renderPresetSelect();
      this.keyboardView.setLayout(this.parsedLayout);
      this.renderCheatSheetTable();
      this.applySchemeChrome();
      this.renderActiveCue();
      this.renderTelemetry();
      this.dom.keymapStatus.textContent = '已還原預設 torabo-tsuki LP (M) 配置';
      this.dom.keymapStatus.classList.remove('is-err');
    });

    // Global keydown listener for Direct Keystroke Mode and quick restart shortcuts.
    window.addEventListener('keydown', (e) => this.handleGlobalKeydown(e));

    // OS IME composition listeners on the dedicated input field.
    const imeInput = this.dom.imeInputField;
    imeInput.addEventListener('compositionstart', () => {
      this.imeComposing = true;
      this.imePreedit = '';
      this.dom.imeComposeStatus.textContent = '組字中…';
    });
    imeInput.addEventListener('compositionupdate', (e) => {
      this.imePreedit = e.data || '';
      this.dom.imeComposeStatus.textContent = this.imePreedit ? `組字：${this.imePreedit}` : '組字中…';
      this.syncImePreeditGesture(this.imePreedit);
    });
    imeInput.addEventListener('compositionend', (e) => {
      this.imeComposing = false;
      this.imePreedit = '';
      this.dom.imeComposeStatus.textContent = '等待輸入';
      this.handleImeCommittedText(e.data || imeInput.value);
      imeInput.value = '';
    });
    imeInput.addEventListener('input', () => {
      if (this.imeComposing) return;
      const val = imeInput.value;
      if (val) {
        this.handleImeCommittedText(val);
        imeInput.value = '';
      }
    });
  }

  openModal(id) {
    document.getElementById(id)?.classList.add('is-open');
  }

  closeModal(id) {
    document.getElementById(id)?.classList.remove('is-open');
  }

  isAnyModalOpen() {
    return Boolean(document.querySelector('.modal-backdrop.is-open'));
  }

  // Load a curriculum module for the active scheme and initialize a fresh round.
  startModule(moduleId, sentenceIdx = null) {
    this.currentModuleId = moduleId;
    // Single-symbol atomic drill trains raw keystrokes, so ensure Direct Mode is active.
    if (this.isPinyin() && moduleId === 'py-single-zy' && this.prefs.inputMode !== 'direct') {
      this.prefs.inputMode = 'direct';
      savePrefs(this.prefs);
    }

    const summary = summarizeTelemetry(this.telemetry);
    const round = this.isPinyin()
      ? buildPinyinRoundItems(moduleId, summary, sentenceIdx, this.prefs.singleSubset)
      : buildRoundItems(moduleId, summary, sentenceIdx);

    this.items = round.items;
    this.roundSubtitle = round.subtitle;
    if (round.sentenceIndex !== undefined) {
      this.sentenceCursor = round.sentenceIndex;
    }

    this.dom.stageTitle.textContent = round.subtitle;
    this.dom.stageDesc.textContent = round.module.description;

    document.querySelectorAll('.mod-chip').forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.moduleId === moduleId);
    });

    this.syncToolbarControls();
    this.resetCurrentRoundState();
  }

  // Advance to a fresh randomized set (or next sentence in Sentences module).
  advanceRound() {
    const activeId = this.getActiveModuleId();
    if (activeId === 'sentences' || activeId === 'py-sentences') {
      const mods = this.isPinyin() ? PINYIN_MODULES : CURRICULUM_MODULES;
      const mod = mods.find((m) => m.id === activeId);
      this.sentenceCursor = (this.sentenceCursor + 1) % mod.sentences.length;
      this.startModule(activeId, this.sentenceCursor);
      return;
    }
    this.startModule(activeId);
  }

  // Reset character/stroke cursors and round counters without changing the prompt queue.
  resetCurrentRoundState() {
    this.charIdx = 0;
    this.strokeIdx = 0;
    this.consecutiveMisses = 0;
    this.peekRevealed = false;
    this.roundFinished = false;
    this.roundStartTime = null;
    this.lastStrokeTime = null;
    this.roundHits = 0;
    this.roundErrors = 0;
    this.roundWeakMap.clear();
    this.dom.summaryPanel.classList.remove('is-visible');
    this.dom.imeInputField.value = '';

    this.prepareCurrentCharReadings();
    this.renderPromptStream();
    this.renderActiveCue();
    this.renderTelemetry();

    if (this.prefs.inputMode === 'ime') {
      this.dom.imeInputField.focus();
    }
  }

  // Convert an item's Zhuyin readings into scheme-specific stroke arrays.
  getReadingsForItem(item) {
    // Atomic single-symbol Zhuyin -> Pinyin drill supplies exact base Pinyin directly.
    if (this.isPinyin() && item.directPinyin) {
      return {
        strokeArrays: [[...item.directPinyin.strokes]],
        pinyinMeta: item.directPinyin,
      };
    }

    const allZhuyin = [item.zhuyin, ...(item.alts || [])];
    if (!this.isPinyin()) {
      return {
        strokeArrays: allZhuyin.map((s) => splitZhuyinStrokes(s)),
        pinyinMeta: null,
      };
    }

    // Build deduplicated Pinyin variants, prioritizing standard Pinyin IME readings (e.g. shen/he).
    const converted = allZhuyin.map((z) => zhuyinToPinyin(z));
    const prefInput = PINYIN_PREFERRED_INPUT[item.char];
    if (prefInput) {
      converted.sort((a, b) => (a.input === prefInput ? -1 : b.input === prefInput ? 1 : 0));
    }
    const seen = new Set();
    const unique = [];
    for (const py of converted) {
      if (!seen.has(py.input)) {
        seen.add(py.input);
        unique.push(py);
      }
    }

    const addSpace = this.prefs.pinyinWordSpace && item.wordEnd;
    const strokeArrays = unique.map((py) => (addSpace ? [...py.strokes, ' '] : [...py.strokes]));
    return {
      strokeArrays,
      pinyinMeta: unique[0] || null,
    };
  }

  // Prepare accepted stroke arrays for the current character.
  prepareCurrentCharReadings() {
    const item = this.items[this.charIdx];
    if (!item) {
      this.activeReadings = [];
      this.currentPinyinMeta = null;
      return;
    }
    const { strokeArrays, pinyinMeta } = this.getReadingsForItem(item);
    this.activeReadings = strokeArrays;
    this.currentPinyinMeta = pinyinMeta;
  }

  // Convert a single stroke symbol (Zhuyin char or Pinyin letter) into DOM KeyboardEvent.code.
  strokeToCode(sym) {
    return this.isPinyin() ? pinyinStrokeToCode(sym) : ZHUYIN_TO_CODE[sym];
  }

  // Resolve a stroke symbol into its torabo-tsuki LP physical gesture descriptor.
  resolveStrokeGesture(sym) {
    if (!sym) return null;
    if (this.isPinyin()) {
      const code = pinyinStrokeToCode(sym);
      return code ? resolveKeyGesture(this.parsedLayout, code, 'home') : null;
    }
    return resolveZhuyinGesture(this.parsedLayout, sym, this.prefs.layerRowPref);
  }

  // Populate a single prompt cell's ruby element (supporting Pinyin black-square masking & reveal).
  renderCellRubyContent(rubyEl, item, idx) {
    if (!this.isPinyin()) {
      rubyEl.textContent = formatZhuyinRuby(item.zhuyin);
      return;
    }

    const { pinyinMeta } = this.getReadingsForItem(item);
    if (!pinyinMeta) {
      rubyEl.textContent = '';
      return;
    }

    // Completed characters or unmasked mode always show full Pinyin display.
    if (!this.prefs.hidePinyin || idx < this.charIdx || this.roundFinished) {
      rubyEl.textContent = pinyinMeta.display;
      return;
    }

    // Masked Pinyin mode: render exact letter count as solid black squares,
    // progressively flipping typed letters into green text on the active cell.
    const letters = pinyinMeta.strokes;
    const isCurrent = idx === this.charIdx;
    const revealedCount = isCurrent ? Math.min(this.strokeIdx, letters.length) : 0;
    const activeLetters = isCurrent && this.activeReadings[0] ? this.activeReadings[0] : letters;

    rubyEl.innerHTML = '';
    const row = document.createElement('span');
    row.className = 'mask-row';
    row.setAttribute('aria-label', `${letters.length} 個拼音字母`);

    for (let i = 0; i < letters.length; i += 1) {
      if (i < revealedCount) {
        const rev = document.createElement('span');
        rev.className = 'mask-revealed';
        rev.textContent = activeLetters[i] || letters[i];
        row.appendChild(rev);
      } else {
        const sq = document.createElement('span');
        sq.className = `mask-sq${isCurrent && i === revealedCount ? ' is-active-sq' : ''}`;
        row.appendChild(sq);
      }
    }
    rubyEl.appendChild(row);
  }

  // Render all characters of the current round as ruby-annotated tiles.
  renderPromptStream() {
    const py = this.isPinyin();
    this.dom.promptStream.innerHTML = '';

    this.items.forEach((item, idx) => {
      const cell = document.createElement('span');
      const extraCls = item.isSingleSymbol ? ' is-single-sym' : (item.wordEnd ? ' is-word-end' : '');
      cell.className = `char-cell${extraCls}`;
      cell.dataset.idx = String(idx);

      const hanzi = document.createElement('span');
      hanzi.className = 'char-hanzi';
      hanzi.textContent = item.char;

      const ruby = document.createElement('span');
      ruby.className = `char-ruby${py ? ' is-pinyin' : ''}`;
      this.renderCellRubyContent(ruby, item, idx);

      cell.appendChild(hanzi);
      cell.appendChild(ruby);

      // In Pinyin word/sentence mode, show a subtle Zhuyin bridge right below Pinyin/squares.
      if (py && !item.isSingleSymbol) {
        const bridge = document.createElement('span');
        bridge.className = 'char-ruby-bridge';
        bridge.textContent = formatZhuyinRuby(item.zhuyin);
        cell.appendChild(bridge);
      }

      this.dom.promptStream.appendChild(cell);
    });
    this.updatePromptHighlights();
  }

  updatePromptHighlights() {
    const cells = this.dom.promptStream.querySelectorAll('.char-cell');
    cells.forEach((cell, idx) => {
      cell.classList.remove('is-done', 'is-current', 'is-wrong');
      if (idx < this.charIdx) cell.classList.add('is-done');
      else if (idx === this.charIdx && !this.roundFinished) cell.classList.add('is-current');
      // Refresh masked squares or newly completed cell ruby text in place.
      if (this.isPinyin() && this.prefs.hidePinyin && this.items[idx]) {
        const rubyEl = cell.querySelector('.char-ruby');
        if (rubyEl) this.renderCellRubyContent(rubyEl, this.items[idx], idx);
      }
    });
  }

  // Determine the next stroke symbol for lookahead preview.
  getLookaheadSymbol() {
    const primary = this.activeReadings[0];
    if (!primary) return null;
    if (this.strokeIdx + 1 < primary.length) {
      return primary[this.strokeIdx + 1];
    }
    const nextItem = this.items[this.charIdx + 1];
    if (!nextItem) return null;
    const { strokeArrays } = this.getReadingsForItem(nextItem);
    return strokeArrays[0]?.[0] || null;
  }

  // Refresh the Gesture Strip, SVG Split Keyboard, and 10-Finger Diagram together.
  renderActiveCue() {
    const py = this.isPinyin();
    const item = this.items[this.charIdx];
    const primaryStrokes = this.activeReadings[0] || [];
    const currentSymbol = !this.roundFinished ? primaryStrokes[this.strokeIdx] : null;
    const isMaskedNow = py && this.prefs.hidePinyin && !this.peekRevealed && currentSymbol !== ' ';

    // 1. Render stroke pills for the active character.
    this.dom.strokePills.innerHTML = '';
    if (item && !this.roundFinished) {
      const charBadge = document.createElement('span');
      charBadge.className = 'stroke-char-badge';
      charBadge.textContent = item.char;
      this.dom.strokePills.appendChild(charBadge);

      if (py && this.currentPinyinMeta) {
        const bridgePill = document.createElement('span');
        bridgePill.className = 'bridge-pill';
        if (this.prefs.hidePinyin && !this.peekRevealed) {
          // Never reveal the Pinyin letters in the bridge pill while masked.
          bridgePill.textContent = item.isSingleSymbol
            ? (this.currentPinyinMeta.category || '單注音')
            : formatZhuyinRuby(item.zhuyin);
        } else {
          bridgePill.textContent = item.isSingleSymbol
            ? `${item.char} → ${this.currentPinyinMeta.display}`
            : `${formatZhuyinRuby(item.zhuyin)} → ${this.currentPinyinMeta.display}`;
        }
        this.dom.strokePills.appendChild(bridgePill);
      }

      primaryStrokes.forEach((sym, sIdx) => {
        const g = this.resolveStrokeGesture(sym);
        const isL1 = !py && g && g.layer >= 1;
        const pill = document.createElement('span');
        let cls = `stroke-pill${isL1 ? ' is-l1' : ''}`;
        if (sIdx < this.strokeIdx) cls += ' is-done';
        else if (sIdx === this.strokeIdx) cls += ' is-current';

        if (py) {
          // Hide unguessed letters behind solid black squares when 隱藏拼音 is active.
          const hideSlot = this.prefs.hidePinyin
            && sym !== ' '
            && sIdx >= this.strokeIdx
            && !(sIdx === this.strokeIdx && this.peekRevealed);
          if (hideSlot) {
            cls += ' is-masked-slot';
            pill.className = cls;
            pill.innerHTML = '<span class="mask-sq" aria-label="隱藏字母"></span>';
          } else {
            pill.className = cls;
            const disp = sym === ' ' ? '␣ 確認' : sym;
            pill.innerHTML = `<span style="font-family:var(--font-mono)">${disp}</span>`;
          }
        } else {
          pill.className = cls;
          const disp = sym === 'ˉ' ? '一聲 ␣' : sym;
          const layerBadge = isL1 ? `L${g.layer}` : 'L0';
          pill.innerHTML = `<span>${disp}</span><span class="stroke-pill-layer">${layerBadge}</span>`;
        }
        this.dom.strokePills.appendChild(pill);
      });
    } else if (this.roundFinished) {
      this.dom.strokePills.innerHTML = '<span class="stroke-pill is-done">本輪完成 ✓</span>';
    }

    // 2. Resolve current & lookahead gestures (suppressed on keyboard/fingers while masked).
    const gesture = currentSymbol ? this.resolveStrokeGesture(currentSymbol) : null;
    const nextSym = !this.roundFinished ? this.getLookaheadSymbol() : null;
    const nextGesture = nextSym ? this.resolveStrokeGesture(nextSym) : null;

    const visualGesture = isMaskedNow ? null : gesture;
    const visualNextGesture = (py && this.prefs.hidePinyin) ? null : nextGesture;

    // 3. Render plain-language gesture instruction pill right next to stroke pills.
    this.dom.gestureInstruction.innerHTML = '';
    if (gesture) {
      if (isMaskedNow) {
        const letterCount = this.currentPinyinMeta ? this.currentPinyinMeta.strokes.length : primaryStrokes.length;
        const recallHint = document.createElement('span');
        recallHint.className = 'cue-mnemonic';
        recallHint.textContent = `主動回想第 ${this.strokeIdx + 1}/${letterCount} 碼（共 ${letterCount} 個字母 · 連錯 2 次自動提示）`;

        const peekBtn = document.createElement('button');
        peekBtn.type = 'button';
        peekBtn.className = 'peek-btn';
        peekBtn.id = 'peek-hint-btn';
        peekBtn.textContent = '提示 (?)';
        peekBtn.addEventListener('click', () => {
          this.peekRevealed = true;
          this.renderActiveCue();
        });

        this.dom.gestureInstruction.appendChild(recallHint);
        this.dom.gestureInstruction.appendChild(peekBtn);
      } else if (!py && gesture.comboKeys && gesture.comboKeys.length >= 2) {
        const comboLabels = gesture.comboKeys.map((k) => k.layers[0]?.label || '').join(' + ');
        this.dom.gestureInstruction.innerHTML = `
          <span class="cue-hold">同時按 Combo</span>
          <span class="cue-tap">${comboLabels}（${gesture.fingerText}）</span>
        `;
      } else if (!py && gesture.layer >= 1 && gesture.holdKey) {
        const holdSide = gesture.holdKey.half === 'L' ? '左內側' : '右內側';
        const holdLabel = gesture.holdKey.layers[0].label;
        const mnemonicHtml = gesture.mnemonic
          ? `<span class="cue-mnemonic">${gesture.mnemonic}</span>`
          : '';
        this.dom.gestureInstruction.innerHTML = `
          <span class="cue-hold">按住 ${holdSide} ${holdLabel}</span>
          <span class="cue-plus">+</span>
          <span class="cue-tap">${gesture.fingerText.split('＋ ')[1] || ''}按 ${gesture.baseCapLabel}（${gesture.rowTag}）</span>
          ${mnemonicHtml}
        `;
      } else if (py) {
        const keyName = gesture.primaryKey.layers[0].label;
        const tipHtml = this.currentPinyinMeta?.tip
          ? `<span class="cue-tip-badge">${this.currentPinyinMeta.tip}</span>`
          : '<span class="cue-mnemonic">全主層 L0 直接按</span>';
        this.dom.gestureInstruction.innerHTML = `
          <span class="cue-tap">${gesture.fingerText} 點擊 ${keyName}</span>
          ${tipHtml}
        `;
      } else {
        const keyName = gesture.primaryKey.layers[0].label;
        const toneNote = currentSymbol === 'ˉ' ? ' · 一聲' : '';
        this.dom.gestureInstruction.innerHTML = `
          <span class="cue-tap">${gesture.fingerText} 點擊 ${keyName}${toneNote}</span>
          <span class="cue-mnemonic">Layer 0 直接按</span>
        `;
      }
    } else if (this.roundFinished) {
      this.dom.gestureInstruction.innerHTML = '<span class="cue-mnemonic">按 Enter 或 Tab 開始下一回合</span>';
    }

    // 4. Update SVG split keyboard and 10-finger guide (no spoilers during masked recall).
    this.keyboardView.update({
      scheme: this.prefs.scheme,
      gesture: visualGesture,
      nextGesture: visualNextGesture,
      activeLayerPreview: py ? 0 : this.previewLayer,
      legendMode: this.prefs.legendMode,
      layerRowPref: this.prefs.layerRowPref,
      showHeatmap: this.prefs.showHeatmap,
      telemetryBySymbol: this.telemetry.symbols,
    });
    this.fingerView.update(visualGesture);
  }

  // Handle global keydown events for Direct Keystroke Mode and restart shortcuts.
  handleGlobalKeydown(e) {
    if (this.isAnyModalOpen()) {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.is-open').forEach((m) => m.classList.remove('is-open'));
      }
      return;
    }

    // Never hijack browser shortcuts (Ctrl/Cmd/Alt combinations).
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Tab or Escape restarts the current round cleanly.
    if (e.key === 'Tab' || e.key === 'Escape') {
      e.preventDefault();
      this.resetCurrentRoundState();
      return;
    }

    // Enter advances to the next round once finished.
    if (this.roundFinished && e.key === 'Enter') {
      e.preventDefault();
      this.advanceRound();
      return;
    }

    // In OS IME Mode, let the dedicated input box handle all text & composition events.
    if (this.prefs.inputMode === 'ime') {
      if (document.activeElement !== this.dom.imeInputField) {
        this.dom.imeInputField.focus();
      }
      return;
    }

    if (this.roundFinished) return;

    // Detect active OS IME while in Direct Mode and alert the user helpfully.
    if (e.isComposing || e.key === 'Process' || e.keyCode === 229) {
      this.dom.imeAlert.classList.add('is-visible');
      return;
    }

    // Backspace steps back one stroke inside the active character.
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (this.strokeIdx > 0) {
        this.strokeIdx -= 1;
        this.consecutiveMisses = 0;
        this.peekRevealed = false;
        this.prepareCurrentCharReadings();
        this.updatePromptHighlights();
        this.renderActiveCue();
      }
      return;
    }

    // In masked Pinyin recall mode, '?' or '/' reveals a single-stroke rescue hint.
    if (this.isPinyin() && this.prefs.hidePinyin && (e.key === '?' || e.key === '/')) {
      e.preventDefault();
      this.peekRevealed = true;
      this.renderActiveCue();
      return;
    }

    // Ignore lone modifier presses (Shift, CapsLock, etc.).
    if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;

    const code = normalizeEventCode(e);
    // Prevent Space / Slash / Quote from triggering browser scroll or quick-find.
    if (['Space', 'Slash', 'Quote'].includes(code) || e.key === ' ' || e.key === '/') {
      e.preventDefault();
    }

    // Judge only keys belonging to the active scheme's alphabet.
    if (this.isPinyin()) {
      const isAlpha = /^Key[A-Z]$/.test(code);
      const isSpace = code === 'Space';
      const allowSpace = this.prefs.pinyinWordSpace && !this.items[this.charIdx]?.isSingleSymbol;
      if (!isAlpha && !(isSpace && allowSpace)) return;
    } else if (!Object.values(ZHUYIN_TO_CODE).includes(code)) {
      return;
    }

    this.processDirectStroke(code);
  }

  // Evaluate one keystroke in Direct Mode, record latency/errors, and advance cursor.
  processDirectStroke(code) {
    const now = performance.now();
    if (this.roundStartTime === null) {
      this.roundStartTime = now;
    }

    const expectedPrimary = this.activeReadings[0]?.[this.strokeIdx];
    const expectedGesture = expectedPrimary ? this.resolveStrokeGesture(expectedPrimary) : null;

    // Check whether the pressed key matches any accepted reading at the current stroke index.
    const matchedReadings = this.activeReadings.filter(
      (strokes) => strokes[this.strokeIdx] && this.strokeToCode(strokes[this.strokeIdx]) === code
    );

    if (matchedReadings.length > 0) {
      const matchedSym = matchedReadings[0][this.strokeIdx];
      const matchedGesture = this.resolveStrokeGesture(matchedSym);
      const deltaMs = this.lastStrokeTime !== null ? Math.round(now - this.lastStrokeTime) : 0;
      this.lastStrokeTime = now;
      this.roundHits += 1;
      this.consecutiveMisses = 0;
      this.peekRevealed = false;

      this.keyboardView.flashCode(code, 'press', this.prefs.layerRowPref);

      recordStrokeTelemetry(this.telemetry, {
        symbol: matchedSym,
        layer: matchedGesture?.layer ?? 0,
        latencyMs: deltaMs,
        hadError: false,
      });
      this.trackRoundSymbol(matchedSym, matchedGesture?.layer ?? 0, deltaMs, false);

      this.activeReadings = matchedReadings;
      this.strokeIdx += 1;

      // Advance to the next character if any matched reading is now complete.
      const completed = this.activeReadings.some((strokes) => this.strokeIdx >= strokes.length);
      if (completed) {
        this.charIdx += 1;
        this.strokeIdx = 0;
        if (this.charIdx >= this.items.length) {
          this.finishRound();
        } else {
          this.prepareCurrentCharReadings();
        }
      }
      this.updatePromptHighlights();
    } else {
      // Mistake: flash the actually pressed key in crimson and record an error on the expected symbol.
      this.roundErrors += 1;
      this.consecutiveMisses += 1;
      // After 2 consecutive misses in masked Pinyin mode, auto-reveal the single-stroke rescue hint.
      if (this.isPinyin() && this.prefs.hidePinyin && this.consecutiveMisses >= 2) {
        this.peekRevealed = true;
      }
      this.keyboardView.flashCode(code, 'error', this.prefs.layerRowPref);
      const currentCell = this.dom.promptStream.querySelector(`.char-cell[data-idx="${this.charIdx}"]`);
      if (currentCell) {
        currentCell.classList.remove('is-wrong');
        void currentCell.getBoundingClientRect();
        currentCell.classList.add('is-wrong');
      }

      if (expectedPrimary) {
        recordStrokeTelemetry(this.telemetry, {
          symbol: expectedPrimary,
          layer: expectedGesture?.layer ?? 0,
          latencyMs: 0,
          hadError: true,
        });
        this.trackRoundSymbol(expectedPrimary, expectedGesture?.layer ?? 0, 0, true);
      }
    }

    saveTelemetry(this.telemetry, this.prefs.scheme);
    this.renderActiveCue();
    this.renderTelemetry();
  }

  // Track per-round symbol performance so the end-of-round summary highlights session weak spots.
  trackRoundSymbol(symbol, layer, latencyMs, hadError) {
    if (!this.roundWeakMap.has(symbol)) {
      this.roundWeakMap.set(symbol, { symbol, layer, hits: 0, errors: 0, totalMs: 0, samples: 0 });
    }
    const stat = this.roundWeakMap.get(symbol);
    if (hadError) {
      stat.errors += 1;
    } else {
      stat.hits += 1;
      if (latencyMs > 0 && latencyMs <= 4000) {
        stat.totalMs += latencyMs;
        stat.samples += 1;
      }
    }
  }

  // Advance gesture preview dynamically while OS IME displays Bopomofo or Pinyin preedit text.
  syncImePreeditGesture(preeditText) {
    if (this.roundFinished) return;
    if (this.roundStartTime === null && preeditText.length > 0) {
      this.roundStartTime = performance.now();
    }
    const primary = this.activeReadings[0] || [];

    if (this.isPinyin()) {
      // Extract trailing lowercase ASCII letters from Pinyin preedit (e.g. "zhe'ba" -> "ba" or "zhe").
      const lower = preeditText.toLowerCase();
      const segments = lower.split(/[^a-z]+/).filter(Boolean);
      const activeSeg = segments[segments.length - 1] || '';
      if (activeSeg) {
        let matched = 0;
        while (matched < activeSeg.length && matched < primary.length) {
          if (activeSeg[matched] === primary[matched]) matched += 1;
          else break;
        }
        this.strokeIdx = Math.min(matched, Math.max(primary.length - 1, 0));
        this.renderActiveCue();
      }
      return;
    }

    // Zhuyin preedit matching.
    const bopomofoChars = Array.from(preeditText).filter((ch) => Boolean(ZHUYIN_TO_CODE[ch]));
    if (bopomofoChars.length > 0) {
      let matchedPrefix = 0;
      while (matchedPrefix < bopomofoChars.length && matchedPrefix < primary.length) {
        if (bopomofoChars[matchedPrefix] === primary[matchedPrefix]) {
          matchedPrefix += 1;
        } else {
          break;
        }
      }
      this.strokeIdx = Math.min(matchedPrefix, Math.max(primary.length - 1, 0));
      this.renderActiveCue();
    }
  }

  // Match committed Chinese text from OS IME against the prompt queue.
  handleImeCommittedText(text) {
    if (this.roundFinished) return;
    const cleaned = text.replace(/\s+/g, '');
    if (!cleaned) return;
    if (this.roundStartTime === null) {
      this.roundStartTime = performance.now();
    }

    for (const ch of Array.from(cleaned)) {
      if (this.charIdx >= this.items.length) break;
      const expected = this.items[this.charIdx].char;
      if (ch === expected) {
        this.roundHits += 1;
        this.charIdx += 1;
        this.strokeIdx = 0;
        if (this.charIdx >= this.items.length) {
          this.finishRound();
          break;
        }
        this.prepareCurrentCharReadings();
      } else {
        this.roundErrors += 1;
        const currentCell = this.dom.promptStream.querySelector(`.char-cell[data-idx="${this.charIdx}"]`);
        if (currentCell) {
          currentCell.classList.remove('is-wrong');
          void currentCell.getBoundingClientRect();
          currentCell.classList.add('is-wrong');
        }
      }
    }
    this.updatePromptHighlights();
    this.renderActiveCue();
    this.renderTelemetry();
  }

  // Finalize the round and reveal the concise weak-key summary card.
  finishRound() {
    this.roundFinished = true;
    this.updatePromptHighlights();
    this.renderActiveCue();

    const elapsedMin = this.roundStartTime
      ? Math.max((performance.now() - this.roundStartTime) / 60000, 0.01)
      : 0.01;
    const cpm = Math.round(this.items.length / elapsedMin);
    const total = this.roundHits + this.roundErrors;
    const acc = total > 0 ? Math.round((this.roundHits / total) * 100) : 100;

    this.dom.summaryTitle.textContent = `本輪完成 · ${cpm} 字/分 · 準確率 ${acc}%`;
    this.dom.summarySubtitle.textContent = `完成 ${this.items.length} 字（${this.roundSubtitle}）`;

    const ranked = Array.from(this.roundWeakMap.values())
      .map((s) => {
        const avg = s.samples > 0 ? Math.round(s.totalMs / s.samples) : 0;
        return { ...s, avg, score: s.errors * 800 + avg };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    this.dom.summaryWeakRow.innerHTML = '';
    if (ranked.length > 0) {
      const label = document.createElement('span');
      label.textContent = '本輪最需加強：';
      this.dom.summaryWeakRow.appendChild(label);

      for (const w of ranked) {
        const chip = document.createElement('span');
        chip.className = `weak-chip${w.layer >= 1 ? ' is-l1' : ''}`;
        const symDisp = this.isPinyin()
          ? (w.symbol === ' ' ? 'Space' : w.symbol.toUpperCase())
          : (w.symbol === 'ˉ' ? '一聲' : w.symbol);
        const layerPart = this.isPinyin() ? '' : ` (L${w.layer})`;
        const errPart = w.errors > 0 ? ` · 錯 ${w.errors}` : '';
        const msPart = w.avg > 0 ? ` ${w.avg}ms` : '';
        chip.textContent = `${symDisp}${layerPart}${msPart}${errPart}`;
        this.dom.summaryWeakRow.appendChild(chip);
      }
    } else {
      this.dom.summaryWeakRow.textContent = '全數流暢完成，建議進入下一個階段或切換 OS 輸入法實戰。';
    }

    this.dom.summaryPanel.classList.add('is-visible');
  }

  // Update footer live metrics adapted for Zhuyin (L0/L1 penalty) or Pinyin (avg/fastest/slowest).
  renderTelemetry() {
    const summary = summarizeTelemetry(this.telemetry);
    if (this.roundStartTime && this.charIdx > 0) {
      const elapsedMin = Math.max((performance.now() - this.roundStartTime) / 60000, 0.01);
      this.dom.metricCpm.textContent = `${Math.round(this.charIdx / elapsedMin)}`;
    } else {
      this.dom.metricCpm.textContent = '--';
    }

    const total = this.roundHits + this.roundErrors;
    this.dom.metricAcc.textContent = total > 0 ? `${Math.round((this.roundHits / total) * 100)}%` : '--';

    const singleLayerStats = this.isPinyin() || this.parsedLayout.hasNumberRowOnL0;
    if (singleLayerStats) {
      this.dom.metricL0.textContent = summary.l0AvgMs !== null ? `${summary.l0AvgMs} ms` : '--';
      this.dom.metricL1.classList.remove('is-l1');
      this.dom.metricL1.classList.add('is-ok');
      const fmtKey = (s) => {
        if (this.isPinyin()) return s === ' ' ? '␣' : s.toUpperCase();
        return s === 'ˉ' ? '一聲' : s;
      };
      this.dom.metricL1.textContent = summary.fastestSymbol
        ? `${fmtKey(summary.fastestSymbol.symbol)} (${summary.fastestSymbol.avgMs}ms)`
        : '--';
      this.dom.metricPenalty.textContent = summary.slowestSymbol
        ? `${fmtKey(summary.slowestSymbol.symbol)} (${summary.slowestSymbol.avgMs}ms)`
        : '--';
    } else {
      this.dom.metricL1.classList.remove('is-ok');
      this.dom.metricL1.classList.add('is-l1');
      this.dom.metricL0.textContent = summary.l0AvgMs !== null ? `${summary.l0AvgMs} ms` : '--';
      this.dom.metricL1.textContent = summary.l1AvgMs !== null ? `${summary.l1AvgMs} ms` : '--';
      if (summary.layerPenaltyMs !== null) {
        const sign = summary.layerPenaltyMs >= 0 ? '+' : '';
        this.dom.metricPenalty.textContent = `${sign}${summary.layerPenaltyMs} ms`;
      } else {
        this.dom.metricPenalty.textContent = '--';
      }
    }
  }

  // Switch active keyboard preset (or saved custom layout) and refresh the entire stage.
  selectPreset(presetId) {
    this.prefs.presetId = presetId;
    savePrefs(this.prefs);
    if (this.dom.presetSelect) this.dom.presetSelect.value = presetId;
    if (presetId === 'custom' && this.customLayoutRecord) {
      this.parsedLayout = this.buildCustomRecord(this.customLayoutRecord);
    } else {
      this.parsedLayout = loadPresetLayout(presetId);
    }
    this.previewLayer = null;
    this.keyboardView.setLayout(this.parsedLayout);
    this.renderCheatSheetTable();
    this.applySchemeChrome();
    this.renderActiveCue();
    this.renderTelemetry();
    this.updateShareUrlField();
  }

  // Update the shareable ?layout=<id>&scheme=<scheme> URL field.
  updateShareUrlField() {
    if (!this.dom.shareUrlInput) return;
    const base = `${window.location.origin}${window.location.pathname}`;
    const presetParam = this.prefs.presetId === 'custom' ? 'torabo-m' : this.prefs.presetId;
    this.dom.shareUrlInput.value = `${base}?layout=${encodeURIComponent(presetParam)}&scheme=${encodeURIComponent(this.prefs.scheme)}`;
    this.dom.shareStatus.textContent = '';
  }

  async copyShareUrl() {
    const url = this.dom.shareUrlInput.value;
    try {
      await navigator.clipboard.writeText(url);
      this.dom.shareStatus.textContent = '已複製分享連結！';
      this.dom.shareStatus.classList.remove('is-err');
    } catch {
      this.dom.shareUrlInput.select();
      this.dom.shareStatus.textContent = '請按 Ctrl/Cmd+C 複製上方連結';
    }
  }

  // Fetch config/*.keymap (and optional info.json) from a public GitHub ZMK repository.
  async fetchGithubZmkRepo() {
    const raw = this.dom.ghRepoInput.value.trim();
    const match = /(?:github\.com\/)?([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/.exec(raw);
    if (!match) {
      this.dom.keymapStatus.textContent = '請輸入有效格式，如 user/zmk-config';
      this.dom.keymapStatus.classList.add('is-err');
      return;
    }
    const repo = match[1].replace(/\.git$/, '');
    this.dom.keymapStatus.textContent = `正在讀取 github.com/${repo}/config ...`;
    this.dom.keymapStatus.classList.remove('is-err');

    try {
      const resp = await fetch(`https://api.github.com/repos/${repo}/contents/config`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}（請確認為公開 repo 且含 config/ 目錄）`);
      const files = await resp.json();
      const keymapFile = files.find((f) => f.name.endsWith('.keymap'));
      if (!keymapFile) throw new Error('config/ 內找不到 .keymap 檔');

      const kmResp = await fetch(keymapFile.download_url);
      this.dom.keymapSourceInput.value = await kmResp.text();

      const infoFile = files.find((f) => f.name === 'info.json');
      if (infoFile) {
        const infoResp = await fetch(infoFile.download_url);
        this.dom.zmkGeomInput.value = await infoResp.text();
      }
      this.dom.keymapStatus.textContent = `已抓回 ${keymapFile.name}${infoFile ? ' + info.json' : ''}，請點「套用 ZMK」`;
    } catch (err) {
      this.dom.keymapStatus.textContent = `抓取失敗：${err.message}（可直接手動貼上內容）`;
      this.dom.keymapStatus.classList.add('is-err');
    }
  }

  // Apply user-pasted Traditional Chinese custom passage (works in both Zhuyin & Pinyin!).
  applyCustomText() {
    const raw = this.dom.customTextInput.value.trim();
    if (!raw) {
      this.dom.customTextStatus.textContent = '請先輸入繁體中文內容';
      this.dom.customTextStatus.classList.add('is-err');
      return;
    }
    const { items, skipped } = buildCustomTextItems(raw);
    if (items.length === 0) {
      this.dom.customTextStatus.textContent = '找不到可辨識的繁體中文字，請換一段文字試試';
      this.dom.customTextStatus.classList.add('is-err');
      return;
    }

    this.items = items;
    this.roundSubtitle = `自訂文章 · 共 ${items.length} 字`;
    this.dom.stageTitle.textContent = this.roundSubtitle;
    this.dom.stageDesc.textContent = skipped.length > 0
      ? `已自動略過字典外生難字：${skipped.join('、')}`
      : '使用自訂繁體中文文本進行手勢練習。';
    document.querySelectorAll('.mod-chip').forEach((c) => c.classList.remove('is-active'));

    this.closeModal('custom-modal');
    this.resetCurrentRoundState();
  }

  // Parse and apply an updated ZMK keymap (with optional info.json / layouts.dtsi geometry).
  applyCustomKeymap() {
    const src = this.dom.keymapSourceInput.value.trim();
    const geomSrc = this.dom.zmkGeomInput.value.trim();
    try {
      const basePresetId = this.prefs.presetId === 'custom' ? 'torabo-m' : this.prefs.presetId;
      const geom = geomSrc
        ? parseCustomGeometry(geomSrc)
        : this.extractGeometry(loadPresetLayout(basePresetId));
      const parsed = parseZmkKeymap(src, geom, { id: 'custom', name: 'ZMK 自訂' });

      this.keymapSource = src;
      this.parsedLayout = parsed;
      this.customLayoutRecord = {
        type: 'zmk',
        name: `ZMK (${parsed.keys.length} 鍵)`,
        source: src,
        geomSource: geomSrc || null,
        basePresetId: geomSrc ? null : basePresetId,
      };
      this.prefs.presetId = 'custom';
      savePrefs(this.prefs);
      try { localStorage.setItem(CUSTOM_LAYOUT_KEY, JSON.stringify(this.customLayoutRecord)); } catch { /* noop */ }

      this.renderPresetSelect();
      this.keyboardView.setLayout(parsed);
      this.renderCheatSheetTable();
      this.applySchemeChrome();
      this.renderActiveCue();
      this.renderTelemetry();
      const comboNote = parsed.combos.length > 0 ? ` · ${parsed.combos.length} 組 Combo` : '';
      this.dom.keymapStatus.textContent = `解析成功（${parsed.layerCount} 層${comboNote}）`;
      this.dom.keymapStatus.classList.remove('is-err');
      window.setTimeout(() => this.closeModal('keymap-modal'), 450);
    } catch (err) {
      this.dom.keymapStatus.textContent = `解析失敗：${err.message}`;
      this.dom.keymapStatus.classList.add('is-err');
    }
  }

  // Parse and apply QMK Configurator / VIA / Vial JSON keymap (with optional info.json geometry).
  applyViaJson() {
    const src = this.dom.viaJsonInput.value.trim();
    const geomSrc = this.dom.viaGeomInput.value.trim();
    try {
      const basePresetId = this.prefs.presetId === 'custom' ? 'ansi-60' : this.prefs.presetId;
      const geom = geomSrc
        ? parseCustomGeometry(geomSrc)
        : this.extractGeometry(loadPresetLayout(basePresetId));
      const parsed = parseViaOrQmkJson(src, geom, { id: 'custom', name: 'QMK/VIA 自訂' });

      this.parsedLayout = parsed;
      this.customLayoutRecord = {
        type: 'via',
        name: `VIA (${parsed.keys.length} 鍵)`,
        source: src,
        geomSource: geomSrc || null,
        basePresetId: geomSrc ? null : basePresetId,
      };
      this.prefs.presetId = 'custom';
      savePrefs(this.prefs);
      try { localStorage.setItem(CUSTOM_LAYOUT_KEY, JSON.stringify(this.customLayoutRecord)); } catch { /* noop */ }

      this.renderPresetSelect();
      this.keyboardView.setLayout(parsed);
      this.renderCheatSheetTable();
      this.applySchemeChrome();
      this.renderActiveCue();
      this.renderTelemetry();
      this.dom.viaStatus.textContent = `解析成功（${parsed.layerCount} 層 · ${parsed.keys.length} 鍵）`;
      this.dom.viaStatus.classList.remove('is-err');
      window.setTimeout(() => this.closeModal('keymap-modal'), 450);
    } catch (err) {
      this.dom.viaStatus.textContent = `解析失敗：${err.message}`;
      this.dom.viaStatus.classList.add('is-err');
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__toraboApp = new TrainerApp();
});
