/**
 * Standard Daqian 41-key Zhuyin mapping and torabo-tsuki LP chord gesture resolver.
 */

import { FINGER_LABELS } from './zmk-layout.js';

// Standard Daqian (大千) Zhuyin table: Zhuyin symbol -> DOM KeyboardEvent.code.
export const ZHUYIN_TO_CODE = {
  // Initials (聲母, 21)
  'ㄅ': 'Digit1', 'ㄆ': 'KeyQ', 'ㄇ': 'KeyA', 'ㄈ': 'KeyZ',
  'ㄉ': 'Digit2', 'ㄊ': 'KeyW', 'ㄋ': 'KeyS', 'ㄌ': 'KeyX',
  'ㄍ': 'KeyE',   'ㄎ': 'KeyD', 'ㄏ': 'KeyC',
  'ㄐ': 'KeyR',   'ㄑ': 'KeyF', 'ㄒ': 'KeyV',
  'ㄓ': 'Digit5', 'ㄔ': 'KeyT', 'ㄕ': 'KeyG', 'ㄖ': 'KeyB',
  'ㄗ': 'KeyY',   'ㄘ': 'KeyH', 'ㄙ': 'KeyN',

  // Medials (介音, 3)
  'ㄧ': 'KeyU', 'ㄨ': 'KeyJ', 'ㄩ': 'KeyM',

  // Finals (韻母, 13)
  'ㄚ': 'Digit8', 'ㄛ': 'KeyI', 'ㄜ': 'KeyK', 'ㄝ': 'Comma',
  'ㄞ': 'Digit9', 'ㄟ': 'KeyO', 'ㄠ': 'KeyL', 'ㄡ': 'Period',
  'ㄢ': 'Digit0', 'ㄣ': 'KeyP', 'ㄤ': 'Semicolon', 'ㄥ': 'Slash',
  'ㄦ': 'Minus',

  // Tones (聲調, 5; 1st tone uses Space, represented internally as 'ˉ')
  'ˉ': 'Space',
  'ˊ': 'Digit6',
  'ˇ': 'Digit3',
  'ˋ': 'Digit4',
  '˙': 'Digit7',
};

// Reverse lookup: DOM KeyboardEvent.code -> Zhuyin symbol.
export const CODE_TO_ZHUYIN = Object.fromEntries(
  Object.entries(ZHUYIN_TO_CODE).map(([sym, code]) => [code, sym])
);

// Categorize each Zhuyin symbol for UI badges and mnemonic hints.
export const TONE_SYMBOLS = new Set(['ˉ', 'ˊ', 'ˇ', 'ˋ', '˙']);

// Human-friendly labels for Zhuyin tones.
export const TONE_NAMES = {
  'ˉ': '一聲 (Space)',
  'ˊ': '二聲',
  'ˇ': '三聲',
  'ˋ': '四聲',
  '˙': '輕聲',
};

// Mnemonic association connecting each Layer-1 Zhuyin symbol to its home-row neighbor.
export const COLUMN_MNEMONICS = {
  'ㄅ': '同欄 ㄇ(A) 唇音家族',
  'ㄉ': '同欄 ㄋ(S) 舌尖家族',
  'ˇ': '左手 D 中指三聲（V 形下凹）',
  'ˋ': '左手 F 食指基準點・四聲',
  'ㄓ': '同欄 ㄕ(G) 捲舌家族',
  'ˊ': '右手 H 食指二聲（上揚）',
  '˙': '右手 J 食指基準點・輕聲',
  'ㄚ': '同欄 ㄜ(K) 開口韻母',
  'ㄞ': '同欄 ㄠ(L) 複韻母',
  'ㄢ': '同欄 ㄤ(;) 鼻音韻母',
  'ㄦ': '同欄 ㄡ(.) 捲舌韻母',
};

// Display label for a Zhuyin symbol inside stroke pills (shows '一聲' or '␣' for 1st tone).
export function formatZhuyinDisplay(sym) {
  return sym === 'ˉ' ? '␣' : sym;
}

/**
 * Split a canonical Taiwan Zhuyin reading string (e.g. "ㄓㄜˋ", "ㄊㄧㄢ", "ㄉㄜ˙", "˙ㄉㄜ")
 * into an ordered array of keystroke symbols ending with a tone symbol ('ˉ' if 1st tone).
 */
export function splitZhuyinStrokes(reading) {
  const cleaned = reading.trim();
  const chars = Array.from(cleaned);
  let tone = null;
  const phonemes = [];

  for (const ch of chars) {
    if (ch === 'ˊ' || ch === 'ˇ' || ch === 'ˋ' || ch === '˙') {
      tone = ch;
    } else if (ZHUYIN_TO_CODE[ch]) {
      phonemes.push(ch);
    }
  }

  // Always place the tone at the end (1st tone = 'ˉ' -> Space, matching standard IME order).
  phonemes.push(tone || 'ˉ');
  return phonemes;
}

/**
 * Format a Zhuyin reading for clean Taiwan ruby display (e.g. "ㄉㄜ˙" -> "˙ㄉㄜ" or "ㄓㄜˋ").
 */
export function formatZhuyinRuby(reading) {
  const strokes = splitZhuyinStrokes(reading);
  const tone = strokes[strokes.length - 1];
  const body = strokes.slice(0, -1).join('');
  if (tone === 'ˉ') return body;
  if (tone === '˙') return `˙${body}`;
  return `${body}${tone}`;
}

/**
 * Resolve how to physically type a DOM KeyboardEvent.code on the parsed torabo-tsuki LP layout.
 * Respects `layerRowPref`:
 *   - 'home' : prefer Row 2 (A–;) on Layer 1
 *   - 'top'  : prefer Row 1 (Q–P) on Layer 1
 *   - 'both' : prefer Row 2 as primary and highlight Row 1 as secondary alternative
 */
export function resolveKeyGesture(parsedLayout, targetCode, layerRowPref = 'home') {
  // 1. Check Layer 0 first (direct single tap).
  const l0Matches = parsedLayout.keys.filter(
    (k) => k.layers[0] && k.layers[0].code === targetCode
  );
  if (l0Matches.length > 0) {
    const primary = l0Matches[0];
    return {
      code: targetCode,
      zhuyin: CODE_TO_ZHUYIN[targetCode] || '',
      layer: 0,
      holdKey: null,
      primaryKey: primary,
      altKeys: l0Matches.slice(1),
      fingerText: FINGER_LABELS[primary.finger],
      gestureSummary: `${FINGER_LABELS[primary.finger]} 點擊 ${primary.layers[0].label}`,
      crossHand: false,
    };
  }

  // 2. Search higher layers (Layer 1, then Layer 2) for matching bindings.
  for (let layerIdx = 1; layerIdx < parsedLayout.layerCount; layerIdx += 1) {
    const triggers = parsedLayout.layerTriggers[layerIdx] || [];
    if (triggers.length === 0) continue;

    const matches = parsedLayout.keys.filter(
      (k) => k.layers[layerIdx] && k.layers[layerIdx].code === targetCode
    );
    if (matches.length === 0) continue;

    // Sort candidate keys according to the user's preferred Layer-1 row (Row 2 A-; vs Row 1 Q-P).
    const sorted = [...matches].sort((a, b) => {
      if (layerRowPref === 'top') {
        return a.row - b.row;
      }
      // 'home' and 'both' prioritize Row 2 (home row) over Row 1 (top row).
      const scoreA = a.row === 2 ? 0 : a.row === 1 ? 1 : 2;
      const scoreB = b.row === 2 ? 0 : b.row === 1 ? 1 : 2;
      return scoreA - scoreB;
    });

    const primary = sorted[0];
    const altKeys = sorted.slice(1);

    // Pick the opposite-hand layer trigger when available to enforce ergonomic cross-hand chording.
    const oppositeTrigger = triggers.find((t) => t.half !== primary.half);
    const holdKey = oppositeTrigger || triggers[0];
    const crossHand = holdKey.half !== primary.half;

    const holdSideLabel = holdKey.half === 'L' ? '左內側' : '右內側';
    const holdName = holdKey.layers[0].label;
    const baseCapLabel = primary.layers[0]?.label || '';
    const rowTag = primary.row === 2 ? '中排' : primary.row === 1 ? '上排' : '下排';
    const tapFinger = FINGER_LABELS[primary.finger];
    const zhuyin = CODE_TO_ZHUYIN[targetCode] || '';

    return {
      code: targetCode,
      zhuyin,
      layer: layerIdx,
      holdKey,
      primaryKey: primary,
      altKeys,
      fingerText: `${holdSideLabel} ${holdName} ＋ ${tapFinger}`,
      gestureSummary: `按住 ${holdSideLabel} ${holdName} ＋ ${tapFinger}按 ${baseCapLabel}（${rowTag}）`,
      baseCapLabel,
      rowTag,
      crossHand,
      mnemonic: COLUMN_MNEMONICS[zhuyin] || '',
    };
  }

  // 3. Check ZMK combos (simultaneous multi-key chord) when not mapped on a direct layer.
  const comboMatch = (parsedLayout.combos || []).find((c) => c.binding?.code === targetCode);
  if (comboMatch && comboMatch.keys.length >= 2) {
    const [k1, k2] = comboMatch.keys;
    const labels = comboMatch.keys.map((k) => k.layers[0]?.label || `#${k.physIdx}`).join(' + ');
    const fingers = comboMatch.keys.map((k) => FINGER_LABELS[k.finger]).join(' ＋ ');
    const zhuyin = CODE_TO_ZHUYIN[targetCode] || '';
    return {
      code: targetCode,
      zhuyin,
      layer: 0,
      holdKey: null,
      primaryKey: k1,
      comboKeys: comboMatch.keys,
      altKeys: [],
      fingerText: fingers,
      gestureSummary: `同時按 Combo：${labels}（${fingers}）`,
      crossHand: k1.half !== k2.half,
      mnemonic: COLUMN_MNEMONICS[zhuyin] || '',
    };
  }

  return null;
}

/**
 * Resolve a Zhuyin symbol directly to its physical gesture descriptor.
 */
export function resolveZhuyinGesture(parsedLayout, zhuyinSymbol, layerRowPref = 'home') {
  const code = ZHUYIN_TO_CODE[zhuyinSymbol];
  if (!code) return null;
  return resolveKeyGesture(parsedLayout, code, layerRowPref);
}

/**
 * Normalize a browser KeyboardEvent into a canonical DOM code for Daqian matching.
 * Handles both physical code and shifted/numpad edge cases cleanly.
 */
export function normalizeEventCode(event) {
  if (ZHUYIN_TO_CODE[event.key]) {
    return ZHUYIN_TO_CODE[event.key];
  }
  if (CODE_TO_ZHUYIN[event.code]) {
    return event.code;
  }
  // Fallback for virtual keyboards or software remaps that set event.key without standard code.
  const keyToCode = {
    '1': 'Digit1', '2': 'Digit2', '3': 'Digit3', '4': 'Digit4', '5': 'Digit5',
    '6': 'Digit6', '7': 'Digit7', '8': 'Digit8', '9': 'Digit9', '0': 'Digit0',
    '-': 'Minus', ';': 'Semicolon', ',': 'Comma', '.': 'Period', '/': 'Slash',
    ' ': 'Space',
  };
  const lower = event.key?.toLowerCase();
  if (lower && /^[a-z]$/.test(lower)) {
    return `Key${lower.toUpperCase()}`;
  }
  return keyToCode[event.key] || event.code;
}
