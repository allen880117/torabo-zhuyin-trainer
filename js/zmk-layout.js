/**
 * Universal keyboard layout engine:
 * - Physical geometry normalization (supports variable w/h/rot, unibody & split)
 * - Auto half/finger inference for arbitrary custom layouts
 * - ZMK .keymap parser (kp, mo, lt, mt, Home-Row Mods, and zmk,combos)
 * - ZMK *_layouts.dtsi & QMK/ZMK info.json geometry parsers
 * - QMK Configurator / VIA / Vial JSON keymap parser
 */

// Finger identifiers used across gesture hints and 10-finger hand silhouette SVG.
export const FINGER_LABELS = {
  L_PINKY: '左小指',
  L_RING: '左無名指',
  L_MIDDLE: '左中指',
  L_INDEX: '左食指',
  L_THUMB: '左大拇指',
  R_THUMB: '右大拇指',
  R_INDEX: '右食指',
  R_MIDDLE: '右中指',
  R_RING: '右無名指',
  R_PINKY: '右小指',
};

// Normalize ZMK and QMK/VIA keycode aliases into canonical DOM KeyboardEvent.code + display label.
const KEYCODE_TABLE = {
  // Digits
  N1: { code: 'Digit1', label: '1' }, NUMBER_1: { code: 'Digit1', label: '1' }, '1': { code: 'Digit1', label: '1' },
  N2: { code: 'Digit2', label: '2' }, NUMBER_2: { code: 'Digit2', label: '2' }, '2': { code: 'Digit2', label: '2' },
  N3: { code: 'Digit3', label: '3' }, NUMBER_3: { code: 'Digit3', label: '3' }, '3': { code: 'Digit3', label: '3' },
  N4: { code: 'Digit4', label: '4' }, NUMBER_4: { code: 'Digit4', label: '4' }, '4': { code: 'Digit4', label: '4' },
  N5: { code: 'Digit5', label: '5' }, NUMBER_5: { code: 'Digit5', label: '5' }, '5': { code: 'Digit5', label: '5' },
  N6: { code: 'Digit6', label: '6' }, NUMBER_6: { code: 'Digit6', label: '6' }, '6': { code: 'Digit6', label: '6' },
  N7: { code: 'Digit7', label: '7' }, NUMBER_7: { code: 'Digit7', label: '7' }, '7': { code: 'Digit7', label: '7' },
  N8: { code: 'Digit8', label: '8' }, NUMBER_8: { code: 'Digit8', label: '8' }, '8': { code: 'Digit8', label: '8' },
  N9: { code: 'Digit9', label: '9' }, NUMBER_9: { code: 'Digit9', label: '9' }, '9': { code: 'Digit9', label: '9' },
  N0: { code: 'Digit0', label: '0' }, NUMBER_0: { code: 'Digit0', label: '0' }, '0': { code: 'Digit0', label: '0' },
  // Punctuation and symbols
  SEMI: { code: 'Semicolon', label: ';' }, SEMICOLON: { code: 'Semicolon', label: ';' }, SCLN: { code: 'Semicolon', label: ';' },
  SQT: { code: 'Quote', label: "'" }, SINGLE_QUOTE: { code: 'Quote', label: "'" }, APOS: { code: 'Quote', label: "'" }, QUOT: { code: 'Quote', label: "'" },
  COMMA: { code: 'Comma', label: ',' }, COMM: { code: 'Comma', label: ',' },
  DOT: { code: 'Period', label: '.' }, PERIOD: { code: 'Period', label: '.' },
  SLASH: { code: 'Slash', label: '/' }, FSLH: { code: 'Slash', label: '/' }, SLSH: { code: 'Slash', label: '/' },
  MINUS: { code: 'Minus', label: '-' }, MINS: { code: 'Minus', label: '-' },
  EQUAL: { code: 'Equal', label: '=' }, EQL: { code: 'Equal', label: '=' },
  GRAVE: { code: 'Backquote', label: '`' }, GRV: { code: 'Backquote', label: '`' },
  BACKSLASH: { code: 'Backslash', label: '\\' }, BSLH: { code: 'Backslash', label: '\\' },
  LEFT_BRACKET: { code: 'BracketLeft', label: '[' }, LBKT: { code: 'BracketLeft', label: '[' }, LBRC: { code: 'BracketLeft', label: '[' },
  RIGHT_BRACKET: { code: 'BracketRight', label: ']' }, RBKT: { code: 'BracketRight', label: ']' }, RBRC: { code: 'BracketRight', label: ']' },
  // Whitespace and control
  SPACE: { code: 'Space', label: 'SPACE' }, SPC: { code: 'Space', label: 'SPACE' },
  ENTER: { code: 'Enter', label: 'ENT' }, RET: { code: 'Enter', label: 'ENT' }, RETURN: { code: 'Enter', label: 'ENT' }, ENT: { code: 'Enter', label: 'ENT' },
  TAB: { code: 'Tab', label: 'TAB' },
  ESCAPE: { code: 'Escape', label: 'ESC' }, ESC: { code: 'Escape', label: 'ESC' }, GESC: { code: 'Escape', label: 'ESC' },
  BACKSPACE: { code: 'Backspace', label: 'BKSP' }, BSPC: { code: 'Backspace', label: 'BKSP' },
  DELETE: { code: 'Delete', label: 'DEL' }, DEL: { code: 'Delete', label: 'DEL' },
  CAPSLOCK: { code: 'CapsLock', label: 'CAPS' }, CAPS: { code: 'CapsLock', label: 'CAPS' }, CLCK: { code: 'CapsLock', label: 'CAPS' },
  // Modifiers
  LEFT_CONTROL: { code: 'ControlLeft', label: 'CTRL' }, LCTRL: { code: 'ControlLeft', label: 'CTRL' }, LCTL: { code: 'ControlLeft', label: 'CTRL' },
  RIGHT_CONTROL: { code: 'ControlRight', label: 'CTRL' }, RCTRL: { code: 'ControlRight', label: 'CTRL' }, RCTL: { code: 'ControlRight', label: 'CTRL' },
  LSHFT: { code: 'ShiftLeft', label: 'SHFT' }, LEFT_SHIFT: { code: 'ShiftLeft', label: 'SHFT' }, LSFT: { code: 'ShiftLeft', label: 'SHFT' },
  RSHFT: { code: 'ShiftRight', label: 'SHFT' }, RIGHT_SHIFT: { code: 'ShiftRight', label: 'SHFT' }, RSFT: { code: 'ShiftRight', label: 'SHFT' },
  LEFT_ALT: { code: 'AltLeft', label: 'ALT' }, LALT: { code: 'AltLeft', label: 'ALT' }, LOPT: { code: 'AltLeft', label: '⌥' },
  RIGHT_ALT: { code: 'AltRight', label: 'ALT' }, RALT: { code: 'AltRight', label: 'ALT' }, ROPT: { code: 'AltRight', label: '⌥' },
  LEFT_GUI: { code: 'MetaLeft', label: 'GUI' }, LGUI: { code: 'MetaLeft', label: 'GUI' }, LCMD: { code: 'MetaLeft', label: '⌘' }, LWIN: { code: 'MetaLeft', label: 'WIN' },
  RIGHT_GUI: { code: 'MetaRight', label: 'GUI' }, RGUI: { code: 'MetaRight', label: 'GUI' }, RCMD: { code: 'MetaRight', label: '⌘' }, RWIN: { code: 'MetaRight', label: 'WIN' },
  // Navigation & media
  UP_ARROW: { code: 'ArrowUp', label: '↑' }, UP: { code: 'ArrowUp', label: '↑' },
  DOWN_ARROW: { code: 'ArrowDown', label: '↓' }, DOWN: { code: 'ArrowDown', label: '↓' },
  LEFT_ARROW: { code: 'ArrowLeft', label: '←' }, LEFT: { code: 'ArrowLeft', label: '←' },
  RIGHT_ARROW: { code: 'ArrowRight', label: '→' }, RIGHT: { code: 'ArrowRight', label: '→' },
  PAGE_UP: { code: 'PageUp', label: 'PgUp' }, PG_UP: { code: 'PageUp', label: 'PgUp' }, PGUP: { code: 'PageUp', label: 'PgUp' },
  PAGE_DOWN: { code: 'PageDown', label: 'PgDn' }, PG_DN: { code: 'PageDown', label: 'PgDn' }, PGDN: { code: 'PageDown', label: 'PgDn' },
  HOME: { code: 'Home', label: 'HOME' }, END: { code: 'End', label: 'END' },
  APP: { code: 'ContextMenu', label: 'MENU' }, K_APP: { code: 'ContextMenu', label: 'MENU' },
  C_VOL_UP: { code: 'AudioVolumeUp', label: 'Vol+' }, VOLU: { code: 'AudioVolumeUp', label: 'Vol+' },
  C_VOLUME_DOWN: { code: 'AudioVolumeDown', label: 'Vol-' }, VOLD: { code: 'AudioVolumeDown', label: 'Vol-' },
  FN: { code: null, label: 'FN' }, GLOBE: { code: null, label: 'fn' },
};

// Convert a ZMK or QMK keycode identifier (with optional KC_ prefix) into DOM code + label.
export function resolveKeycodeToken(rawCode) {
  if (!rawCode) return { code: null, label: '' };
  const stripped = rawCode.trim().replace(/^KC_/, '');
  if (/^[A-Z]$/.test(stripped)) {
    return { code: `Key${stripped}`, label: stripped };
  }
  if (/^F([1-9]|1[0-2])$/.test(stripped)) {
    return { code: stripped, label: stripped };
  }
  if (KEYCODE_TABLE[stripped]) {
    return KEYCODE_TABLE[stripped];
  }
  return { code: null, label: stripped.slice(0, 5) };
}

// Parse a single ZMK binding token (supports &kp, &mo, &lt, &mt, and custom Home-Row Mods).
export function parseBindingToken(rawToken) {
  const cleaned = rawToken.trim().replace(/\s+/g, ' ');
  const parts = cleaned.split(' ');
  const behavior = parts[0];

  if (behavior === '&none') return { type: 'none', code: null, label: '', raw: cleaned };
  if (behavior === '&trans') return { type: 'trans', code: null, label: '▽', raw: cleaned };

  if (behavior === '&mo' && parts[1] !== undefined) {
    const layer = Number(parts[1]);
    return { type: 'mo', layer, code: null, label: `mo ${layer}`, raw: cleaned };
  }
  if (behavior === '&lt' && parts.length >= 3) {
    const layer = Number(parts[1]);
    const tapInfo = resolveKeycodeToken(parts[2]);
    return {
      type: 'lt',
      layer,
      code: tapInfo.code,
      label: tapInfo.label,
      holdLabel: `L${layer}`,
      raw: cleaned,
    };
  }
  if (behavior === '&mt' && parts.length >= 3) {
    const tapInfo = resolveKeycodeToken(parts[2]);
    return {
      type: 'mt',
      code: tapInfo.code,
      label: tapInfo.label,
      holdLabel: resolveKeycodeToken(parts[1]).label,
      raw: cleaned,
    };
  }
  if (behavior === '&kp' && parts[1]) {
    const info = resolveKeycodeToken(parts[1]);
    return { type: 'kp', code: info.code, label: info.label, raw: cleaned };
  }
  if (behavior === '&mkp' && parts[1]) {
    return { type: 'mouse', code: null, label: parts[1].slice(0, 4), raw: cleaned };
  }
  if (behavior === '&msc' && parts[1]) {
    const scrlMap = { SCRL_UP: 'Scr↑', SCRL_DOWN: 'Scr↓', SCRL_LEFT: 'Scr←', SCRL_RIGHT: 'Scr→' };
    return { type: 'mouse', code: null, label: scrlMap[parts[1]] || parts[1], raw: cleaned };
  }
  if (behavior === '&bt' && parts[1]) {
    if (parts[1] === 'BT_SEL' && parts[2] !== undefined) {
      return { type: 'sys', code: null, label: `BT${parts[2]}`, raw: cleaned };
    }
    const btLabels = { BT_CLR: 'BT×', BT_NXT: 'BT»', BT_PRV: 'BT«' };
    return {
      type: 'sys',
      code: null,
      label: btLabels[parts[1]] || parts.slice(1).join(' '),
      raw: cleaned,
    };
  }
  if (behavior === '&out' && parts[1]) {
    const outLabels = { OUT_USB: 'USB', OUT_BLE: 'BLE', OUT_TOG: 'OUT' };
    return {
      type: 'sys',
      code: null,
      label: outLabels[parts[1]] || parts[1],
      raw: cleaned,
    };
  }

  // Generic ZMK custom hold-tap / Home-Row Mods (e.g., &hm LGUI A, &hml LSHFT F, &ht 1 SPACE).
  if (parts.length === 3) {
    const tapInfo = resolveKeycodeToken(parts[2]);
    if (tapInfo.code) {
      if (/^\d+$/.test(parts[1])) {
        const layer = Number(parts[1]);
        return {
          type: 'lt',
          layer,
          code: tapInfo.code,
          label: tapInfo.label,
          holdLabel: `L${layer}`,
          raw: cleaned,
        };
      }
      return {
        type: 'mt',
        code: tapInfo.code,
        label: tapInfo.label,
        holdLabel: resolveKeycodeToken(parts[1]).label,
        raw: cleaned,
      };
    }
  }

  return { type: 'other', code: null, label: parts.slice(1).join(' ') || behavior, raw: cleaned };
}

// Parse a QMK / VIA / Vial keycode string (e.g. "KC_A", "MO(1)", "LT(2,KC_SPC)", "LGUI_T(KC_A)").
export function parseQmkKeycode(rawStr) {
  if (!rawStr || rawStr === 'KC_NO' || rawStr === 'NO') {
    return { type: 'none', code: null, label: '', raw: String(rawStr || '') };
  }
  if (rawStr === 'KC_TRNS' || rawStr === 'TRNS' || rawStr === '_______') {
    return { type: 'trans', code: null, label: '▽', raw: rawStr };
  }

  const s = String(rawStr).trim();
  const moMatch = /^(?:MO|TT|OSL|TG)\((\d+)\)$/.exec(s);
  if (moMatch) {
    const layer = Number(moMatch[1]);
    return { type: 'mo', layer, code: null, label: `mo ${layer}`, raw: s };
  }

  const ltMatch = /^LT\((\d+)\s*,\s*([A-Za-z0-9_]+)\)$/.exec(s);
  if (ltMatch) {
    const layer = Number(ltMatch[1]);
    const tap = resolveKeycodeToken(ltMatch[2]);
    return { type: 'lt', layer, code: tap.code, label: tap.label, holdLabel: `L${layer}`, raw: s };
  }

  const modTapMatch = /^(LCTL|RCTL|LSFT|RSFT|LALT|RALT|LGUI|RGUI|LCMD|RCMD|CTL|SFT|ALT|GUI)_T\(([A-Za-z0-9_]+)\)$/.exec(s);
  if (modTapMatch) {
    const tap = resolveKeycodeToken(modTapMatch[2]);
    return { type: 'mt', code: tap.code, label: tap.label, holdLabel: modTapMatch[1], raw: s };
  }

  const mtMatch = /^MT\([^,]+,\s*([A-Za-z0-9_]+)\)$/.exec(s);
  if (mtMatch) {
    const tap = resolveKeycodeToken(mtMatch[1]);
    return { type: 'mt', code: tap.code, label: tap.label, holdLabel: 'MT', raw: s };
  }

  const info = resolveKeycodeToken(s);
  return { type: info.code ? 'kp' : 'other', code: info.code, label: info.label, raw: s };
}

/**
 * Infer split vs unibody geometry, row index, hand ('L'/'R'), and ergonomic finger
 * for any arbitrary physical key list (used by imported info.json / layouts.dtsi).
 */
export function normalizePhysicalGeometry(rawKeys) {
  const keys = rawKeys.map((k, idx) => ({
    physIdx: idx,
    kmIdx: k.kmIdx !== undefined ? k.kmIdx : idx,
    x: k.x,
    y: k.y,
    w: k.w || 100,
    h: k.h || 100,
    rot: k.rot || 0,
    rx: k.rx || 0,
    ry: k.ry || 0,
    row: k.row,
    col: k.col,
    half: k.half,
    finger: k.finger,
    isHomeBump: Boolean(k.isHomeBump),
    isInnerMod: Boolean(k.isInnerMod),
    labelOverride: k.labelOverride || null,
  }));

  // Detect horizontal split gap by looking for an internal x-gap >= 110 centi-units.
  const xs = keys.map((k) => k.x + k.w / 2).sort((a, b) => a - b);
  let maxGap = 0;
  let splitMidX = (xs[0] + xs[xs.length - 1]) / 2;
  for (let i = 1; i < xs.length; i += 1) {
    const gap = xs[i] - xs[i - 1];
    if (gap > maxGap) {
      maxGap = gap;
      splitMidX = (xs[i - 1] + xs[i]) / 2;
    }
  }
  const isSplit = maxGap >= 110;

  // Estimate y-bounds to distinguish thumb/bottom rows cleanly.
  const minY = Math.min(...keys.map((k) => k.y));
  const maxY = Math.max(...keys.map((k) => k.y));
  const minX = Math.min(...keys.map((k) => k.x));
  const maxX = Math.max(...keys.map((k) => k.x + k.w));

  for (const k of keys) {
    const cx = k.x + k.w / 2;
    if (k.row === undefined) {
      k.row = Math.round((k.y - minY) / 100);
    }
    if (!k.half) {
      k.half = cx < splitMidX ? 'L' : 'R';
    }
    if (!k.finger) {
      const nearBottom = (maxY - k.y) <= 45;
      if (nearBottom && (k.w >= 300 || (isSplit && Math.abs(cx - splitMidX) <= 320))) {
        k.finger = k.half === 'L' ? 'L_THUMB' : 'R_THUMB';
      } else {
        // Assign fingers proportionally across the left and right halves.
        const norm = (cx - minX) / Math.max(maxX - minX, 1);
        if (k.half === 'L') {
          if (norm < 0.14) k.finger = 'L_PINKY';
          else if (norm < 0.22) k.finger = 'L_RING';
          else if (norm < 0.29) k.finger = 'L_MIDDLE';
          else k.finger = 'L_INDEX';
        } else if (norm > 0.84) {
          k.finger = 'R_PINKY';
        } else if (norm > 0.76) {
          k.finger = 'R_RING';
        } else if (norm > 0.69) {
          k.finger = 'R_MIDDLE';
        } else {
          k.finger = 'R_INDEX';
        }
      }
    }
  }

  return { keys, isSplit, splitMidX };
}

// Parse QMK / ZMK info.json physical geometry (units in 1u -> converted to centi-units).
export function parseInfoJsonGeometry(jsonText) {
  const obj = JSON.parse(jsonText);
  const layouts = obj.layouts || {};
  const firstLayout = Object.values(layouts).find((l) => Array.isArray(l?.layout));
  if (!firstLayout) {
    throw new Error('info.json 中找不到 layouts.<name>.layout 陣列');
  }
  const rawKeys = firstLayout.layout.map((entry, idx) => ({
    kmIdx: idx,
    x: Math.round((entry.x || 0) * 100),
    y: Math.round((entry.y || 0) * 100),
    w: Math.round((entry.w || 1) * 100),
    h: Math.round((entry.h || 1) * 100),
    rot: entry.r || 0,
    rx: Math.round((entry.rx || 0) * 100),
    ry: Math.round((entry.ry || 0) * 100),
    row: entry.row,
    col: entry.col,
  }));
  return normalizePhysicalGeometry(rawKeys);
}

// Parse ZMK *_layouts.dtsi `<key_physical_attrs w h x y rot rx ry>` entries.
export function parseZmkDtsiGeometry(dtsiText) {
  const noComments = dtsiText
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  const regex = /&key_physical_attrs\s+(-?\d+|\(-?\d+\))\s+(-?\d+|\(-?\d+\))\s+(-?\d+|\(-?\d+\))\s+(-?\d+|\(-?\d+\))\s+(-?\d+|\(-?\d+\))\s+(-?\d+|\(-?\d+\))\s+(-?\d+|\(-?\d+\))/g;
  const parseNum = (s) => Number(s.replace(/[()]/g, ''));
  const rawKeys = [];
  let m;
  while ((m = regex.exec(noComments)) !== null) {
    rawKeys.push({
      kmIdx: rawKeys.length,
      w: parseNum(m[1]),
      h: parseNum(m[2]),
      x: parseNum(m[3]),
      y: parseNum(m[4]),
      rot: parseNum(m[5]) / 100,
      rx: parseNum(m[6]),
      ry: parseNum(m[7]),
    });
  }
  if (rawKeys.length === 0) {
    throw new Error('layouts.dtsi 中找不到 &key_physical_attrs 定義');
  }
  return normalizePhysicalGeometry(rawKeys);
}

// Automatically detect whether geometry text is JSON (info.json) or DTSI (*_layouts.dtsi).
export function parseCustomGeometry(text) {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    return parseInfoJsonGeometry(trimmed);
  }
  return parseZmkDtsiGeometry(trimmed);
}

// Finalize a parsed layout object (assign homing bars on F/J, collect layer triggers & metadata).
export function finalizeParsedLayout({
  id = 'custom',
  name = '自訂鍵盤',
  geometry,
  layerNames,
  rawLayers,
  combos = [],
  conditionalLayers = [],
}) {
  const keys = geometry.keys.map((phys, physIdx) => {
    const layers = rawLayers.map((layer) => {
      const idx = layer.length > geometry.keys.length ? phys.kmIdx : physIdx;
      const binding = layer[idx] || { type: 'none', code: null, label: '', raw: '' };
      if (phys.labelOverride && binding.type !== 'none') {
        return { ...binding, label: phys.labelOverride };
      }
      return binding;
    });

    // Mark F and J automatically for tactile homing bars if not explicitly set.
    const c0 = layers[0]?.code;
    const isHomeBump = phys.isHomeBump || c0 === 'KeyF' || c0 === 'KeyJ';

    return {
      ...phys,
      physIdx,
      isHomeBump,
      layers,
    };
  });

  // Collect all layer triggers (&mo N and &lt N) on Layer 0.
  const layerTriggers = {};
  keys.forEach((key) => {
    const b0 = key.layers[0];
    if (b0 && (b0.type === 'mo' || b0.type === 'lt')) {
      if (!layerTriggers[b0.layer]) layerTriggers[b0.layer] = [];
      layerTriggers[b0.layer].push(key);
    }
  });

  // Map combo key-positions into physical key objects.
  const physByKmIdx = new Map();
  keys.forEach((k) => {
    physByKmIdx.set(k.kmIdx, k);
    if (!physByKmIdx.has(k.physIdx)) physByKmIdx.set(k.physIdx, k);
  });
  const resolvedCombos = combos
    .map((c) => ({
      name: c.name,
      binding: c.binding,
      keys: c.positions.map((p) => physByKmIdx.get(p)).filter(Boolean),
    }))
    .filter((c) => c.keys.length >= 2 && c.binding?.code);

  // Detect whether Layer 1 has duplicate digits across multiple rows (like torabo-tsuki LP M).
  const digitRowsOnL1 = new Set();
  if (rawLayers.length > 1) {
    keys.forEach((k) => {
      if (/^Digit[0-9]$/.test(k.layers[1]?.code || '')) {
        digitRowsOnL1.add(k.row);
      }
    });
  }
  const hasDualRowNumbersL1 = digitRowsOnL1.size >= 2;

  // Check whether digits 1-0 live directly on Layer 0 (dedicated number row).
  const l0Digits = new Set(
    keys.map((k) => k.layers[0]?.code).filter((c) => /^Digit[0-9]$/.test(c || ''))
  );
  const hasNumberRowOnL0 = l0Digits.size >= 10;

  return {
    id,
    name,
    isSplit: geometry.isSplit,
    splitMidX: geometry.splitMidX,
    layerNames,
    layerCount: rawLayers.length,
    keys,
    layerTriggers,
    conditionalLayers,
    combos: resolvedCombos,
    hasDualRowNumbersL1,
    hasNumberRowOnL0,
  };
}

// Collect physical trigger keys (&mo / &lt) required to activate a given layer index.
export function getLayerTriggerKeys(parsedLayout, layerIdx) {
  if (!parsedLayout || layerIdx <= 0) return [];
  const direct = parsedLayout.layerTriggers?.[layerIdx] || [];
  if (direct.length > 0) return direct;

  // Fall back to conditional layers (such as Tri-layer: L1 + L2 -> L4).
  const cond = (parsedLayout.conditionalLayers || []).find(
    (entry) => entry.thenLayer === layerIdx
  );
  if (!cond) return [];

  const seen = new Set();
  const merged = [];
  for (const reqLayer of cond.ifLayers) {
    for (const key of parsedLayout.layerTriggers?.[reqLayer] || []) {
      if (!seen.has(key.physIdx)) {
        seen.add(key.physIdx);
        merged.push(key);
      }
    }
  }
  return merged;
}

// Resolve a DOM KeyboardEvent.code to its physical key and required hold triggers across L0..Ln.
export function findPhysicalKeyForCode(
  parsedLayout,
  domCode,
  layerRowPref = 'home',
  preferredLayer = 0
) {
  if (!parsedLayout || !domCode) return null;

  // Build search order: check preferred active layer first when peeking >0, then L0..Ln.
  const order = [];
  if (preferredLayer > 0 && preferredLayer < parsedLayout.layerCount) {
    order.push(preferredLayer);
  }
  for (let i = 0; i < parsedLayout.layerCount; i += 1) {
    if (!order.includes(i)) order.push(i);
  }

  for (const layerIdx of order) {
    const matches = parsedLayout.keys.filter((key) => {
      const binding = key.layers[layerIdx];
      return binding && binding.type !== 'trans' && binding.type !== 'none' && binding.code === domCode;
    });
    if (matches.length === 0) continue;

    // Sort multi-row duplicates (such as L1 digits on Q-P and A-;) by row preference.
    matches.sort((a, b) => {
      if (layerRowPref === 'top') return a.row - b.row;
      const scoreA = a.row === 2 ? 0 : a.row === 1 ? 1 : 2;
      const scoreB = b.row === 2 ? 0 : b.row === 1 ? 1 : 2;
      return scoreA - scoreB;
    });

    const primary = matches[0];
    const holdKeys = [];

    // Collect opposite-hand hold trigger(s) when the matched key lives on a higher layer.
    if (layerIdx > 0) {
      const directTriggers = parsedLayout.layerTriggers?.[layerIdx] || [];
      if (directTriggers.length > 0) {
        const opp = directTriggers.find((t) => t.half !== primary.half);
        holdKeys.push(opp || directTriggers[0]);
      } else {
        const cond = (parsedLayout.conditionalLayers || []).find(
          (entry) => entry.thenLayer === layerIdx
        );
        if (cond) {
          for (const reqLayer of cond.ifLayers) {
            const reqTriggers = parsedLayout.layerTriggers?.[reqLayer] || [];
            if (reqTriggers.length > 0) {
              const opp = reqTriggers.find((t) => t.half !== primary.half);
              holdKeys.push(opp || reqTriggers[0]);
            }
          }
        }
      }
    }

    return {
      key: primary,
      layer: layerIdx,
      binding: primary.layers[layerIdx],
      holdKeys,
    };
  }

  return null;
}

// Parse an entire ZMK .keymap file (layers + combos) onto a given normalized physical geometry.
export function parseZmkKeymap(sourceText, geometry, meta = {}) {
  const noComments = sourceText
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

  // Extract each layer block containing `bindings = < ... >;`.
  const layerRegex = /([A-Za-z0-9_-]+)\s*\{\s*(?:display-name\s*=\s*"[^"]*";\s*)?bindings\s*=\s*<([\s\S]*?)>\s*;/g;
  const layerNames = [];
  const rawLayers = [];
  let match;
  while ((match = layerRegex.exec(noComments)) !== null) {
    const name = match[1];
    const body = match[2];
    const tokens = [];
    const tokenRegex = /&[a-zA-Z0-9_]+(?:\s+(?!&)[A-Za-z0-9_()]+)*/g;
    let tok;
    while ((tok = tokenRegex.exec(body)) !== null) {
      tokens.push(parseBindingToken(tok[0]));
    }
    // Skip single-token combo nodes mistakenly captured as layers.
    if (tokens.length < 10) continue;
    layerNames.push(name);
    rawLayers.push(tokens);
  }

  if (rawLayers.length === 0) {
    throw new Error('找不到任何 ZMK layer bindings = <...>; 區塊');
  }

  // Extract optional zmk,combos nodes (`key-positions = <A B>; bindings = <&kp X>;`).
  const combos = [];
  const comboRegex = /([A-Za-z0-9_-]+)\s*\{[^}]*key-positions\s*=\s*<([^>]+)>[^}]*bindings\s*=\s*<([^>]+)>[^}]*\}/g;
  let cm;
  while ((cm = comboRegex.exec(noComments)) !== null) {
    const positions = cm[2].trim().split(/\s+/).map(Number).filter((n) => !Number.isNaN(n));
    const binding = parseBindingToken(cm[3].trim());
    if (positions.length >= 2 && binding.code) {
      combos.push({ name: cm[1], positions, binding });
    }
  }

  // Extract optional zmk,conditional-layers nodes (`if-layers = <1 2>; then-layer = <4>;`).
  const conditionalLayers = [];
  const condRegex = /([A-Za-z0-9_-]+)\s*\{[^}]*if-layers\s*=\s*<([^>]+)>[^}]*then-layer\s*=\s*<(\d+)>[^}]*\}/g;
  let clm;
  while ((clm = condRegex.exec(noComments)) !== null) {
    const ifLayers = clm[2].trim().split(/\s+/).map(Number).filter((n) => !Number.isNaN(n));
    const thenLayer = Number(clm[3]);
    if (ifLayers.length >= 2 && !Number.isNaN(thenLayer)) {
      conditionalLayers.push({ name: clm[1], ifLayers, thenLayer });
    }
  }

  // If no explicit geometry was passed or key count mismatches severely, auto-generate a clean grid.
  let targetGeometry = geometry;
  if (!targetGeometry) {
    targetGeometry = buildFallbackGridGeometry(rawLayers[0].length);
  }

  return finalizeParsedLayout({
    id: meta.id || 'custom-zmk',
    name: meta.name || 'ZMK Keymap',
    geometry: targetGeometry,
    layerNames,
    rawLayers,
    combos,
    conditionalLayers,
  });
}

// Parse QMK Configurator (`layers`) or VIA/Vial (`layout` matrix) JSON keymap onto a geometry.
export function parseViaOrQmkJson(jsonText, geometry, meta = {}) {
  const obj = JSON.parse(jsonText);
  let rawLayers = [];

  if (Array.isArray(obj.layers)) {
    // QMK Configurator JSON: layers = [ ["KC_ESC", "KC_1", ...], ... ]
    rawLayers = obj.layers.map((layer) => layer.map((kc) => parseQmkKeycode(kc)));
  } else if (Array.isArray(obj.layout)) {
    // Vial .vil format: layout = [ [ [row0...], [row1...] ], ... ]
    rawLayers = obj.layout.map((layerMatrix) => {
      const flat = [];
      for (const row of layerMatrix) {
        if (Array.isArray(row)) {
          for (const cell of row) {
            if (cell !== -1 && cell !== null) flat.push(parseQmkKeycode(cell));
          }
        }
      }
      return flat;
    });
  } else {
    throw new Error('JSON 中找不到 QMK layers 或 Vial layout 陣列');
  }

  if (rawLayers.length === 0 || rawLayers[0].length === 0) {
    throw new Error('匯入的 JSON 沒有任何按鍵定義');
  }

  const targetGeometry = geometry || buildFallbackGridGeometry(rawLayers[0].length);
  return finalizeParsedLayout({
    id: meta.id || 'custom-via',
    name: meta.name || obj.keyboard || 'QMK / VIA Keymap',
    geometry: targetGeometry,
    layerNames: rawLayers.map((_, i) => `layer_${i}`),
    rawLayers,
    combos: [],
  });
}

// Build a clean fallback orthogonal split/unibody grid when importing a raw keymap without geometry.
function buildFallbackGridGeometry(keyCount) {
  const cols = keyCount >= 55 ? 14 : keyCount >= 40 ? 12 : 10;
  const halfCols = Math.floor(cols / 2);
  const rawKeys = [];
  for (let i = 0; i < keyCount; i += 1) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = c < halfCols ? c * 100 : (c * 100 + 200);
    rawKeys.push({ kmIdx: i, x, y: r * 100, w: 100, h: 100 });
  }
  return normalizePhysicalGeometry(rawKeys);
}
