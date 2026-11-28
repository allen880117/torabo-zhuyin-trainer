/**
 * Deterministic Taiwan Zhuyin -> Traditional Hanyu Pinyin converter,
 * IME keystroke generator (handling ü -> v and contractions), trap-rule tips,
 * and Zhuyin-speaker-oriented Pinyin curriculum modules.
 */

import { splitZhuyinStrokes } from './bopomofo.js';

// Initial (聲母) mapping from Zhuyin to Hanyu Pinyin.
const INITIAL_MAP = {
  'ㄅ': 'b',  'ㄆ': 'p',  'ㄇ': 'm',  'ㄈ': 'f',
  'ㄉ': 'd',  'ㄊ': 't',  'ㄋ': 'n',  'ㄌ': 'l',
  'ㄍ': 'g',  'ㄎ': 'k',  'ㄏ': 'h',
  'ㄐ': 'j',  'ㄑ': 'q',  'ㄒ': 'x',
  'ㄓ': 'zh', 'ㄔ': 'ch', 'ㄕ': 'sh', 'ㄖ': 'r',
  'ㄗ': 'z',  'ㄘ': 'c',  'ㄙ': 's',
};

// Standalone initials (空韻) that add a silent 'i' in Hanyu Pinyin.
const EMPTY_RIME_INITIALS = new Set(['ㄓ', 'ㄔ', 'ㄕ', 'ㄖ', 'ㄗ', 'ㄘ', 'ㄙ']);

// Finals (韻母) mapping when preceded by an initial and no medial.
const PLAIN_FINAL_MAP = {
  'ㄚ': 'a',   'ㄛ': 'o',  'ㄜ': 'e',   'ㄝ': 'e',
  'ㄞ': 'ai',  'ㄟ': 'ei', 'ㄠ': 'ao',  'ㄡ': 'ou',
  'ㄢ': 'an',  'ㄣ': 'en', 'ㄤ': 'ang', 'ㄥ': 'eng',
  'ㄦ': 'er',
};

// Zero-initial (零聲母) medial+final forms.
const ZERO_INITIAL_MAP = {
  'ㄧ': 'yi',   'ㄧㄚ': 'ya',  'ㄧㄛ': 'yo',   'ㄧㄝ': 'ye',  'ㄧㄞ': 'yai',
  'ㄧㄠ': 'yao', 'ㄧㄡ': 'you', 'ㄧㄢ': 'yan',  'ㄧㄣ': 'yin', 'ㄧㄤ': 'yang', 'ㄧㄥ': 'ying',
  'ㄨ': 'wu',   'ㄨㄚ': 'wa',  'ㄨㄛ': 'wo',   'ㄨㄞ': 'wai', 'ㄨㄟ': 'wei',
  'ㄨㄢ': 'wan', 'ㄨㄣ': 'wen', 'ㄨㄤ': 'wang', 'ㄨㄥ': 'weng',
  'ㄩ': 'yu',   'ㄩㄝ': 'yue', 'ㄩㄢ': 'yuan', 'ㄩㄣ': 'yun', 'ㄩㄥ': 'yong',
};

// Medial+final forms when preceded by an initial (includes contractions iu/ui/un/ong).
const MEDIAL_FINAL_MAP = {
  'ㄧ': 'i',    'ㄧㄚ': 'ia',  'ㄧㄝ': 'ie',  'ㄧㄠ': 'iao', 'ㄧㄡ': 'iu',
  'ㄧㄢ': 'ian', 'ㄧㄣ': 'in',  'ㄧㄤ': 'iang', 'ㄧㄥ': 'ing',
  'ㄨ': 'u',    'ㄨㄚ': 'ua',  'ㄨㄛ': 'uo',  'ㄨㄞ': 'uai', 'ㄨㄟ': 'ui',
  'ㄨㄢ': 'uan', 'ㄨㄣ': 'un',  'ㄨㄤ': 'uang', 'ㄨㄥ': 'ong',
  'ㄩ': 'ü',    'ㄩㄝ': 'üe',  'ㄩㄢ': 'üan', 'ㄩㄣ': 'ün',  'ㄩㄥ': 'iong',
};

// Tone mark lookup for vowels [1st, 2nd, 3rd, 4th].
const TONE_VOWELS = {
  a: ['ā', 'á', 'ǎ', 'à'],
  o: ['ō', 'ó', 'ǒ', 'ò'],
  e: ['ē', 'é', 'ě', 'è'],
  i: ['ī', 'í', 'ǐ', 'ì'],
  u: ['ū', 'ú', 'ǔ', 'ù'],
  'ü': ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

const TONE_INDEX = { 'ˉ': 0, 'ˊ': 1, 'ˇ': 2, 'ˋ': 3, '˙': -1 };

// Apply standard Hanyu Pinyin tone diacritic placement (a > o/e > second of iu/ui > single vowel).
function applyToneMark(baseDisplay, toneSym) {
  const idx = TONE_INDEX[toneSym];
  if (idx === undefined || idx < 0) {
    return baseDisplay;
  }
  // Standard priority: 'a', then 'e', then 'o' in 'ou', else last vowel.
  let targetPos = baseDisplay.indexOf('a');
  if (targetPos < 0) targetPos = baseDisplay.indexOf('e');
  if (targetPos < 0) {
    const ouIdx = baseDisplay.indexOf('ou');
    if (ouIdx >= 0) targetPos = ouIdx;
  }
  if (targetPos < 0) {
    for (let i = baseDisplay.length - 1; i >= 0; i -= 1) {
      if (TONE_VOWELS[baseDisplay[i]]) {
        targetPos = i;
        break;
      }
    }
  }
  if (targetPos < 0) return baseDisplay;
  const v = baseDisplay[targetPos];
  const marked = TONE_VOWELS[v][idx];
  return baseDisplay.slice(0, targetPos) + marked + baseDisplay.slice(targetPos + 1);
}

// Identify Zhuyin -> Pinyin mental-model tips for the current syllable.
function detectPinyinTrapTip(initial, rime, input) {
  if (initial && (initial === 'ㄋ' || initial === 'ㄌ') && rime.startsWith('ㄩ')) {
    return `陷阱：${initial}${rime} 的 ㄩ 在拼音鍵盤輸入 v（${input}）`;
  }
  if (initial && ['ㄐ', 'ㄑ', 'ㄒ'].includes(initial) && rime.startsWith('ㄩ')) {
    return `規則：j/q/x 遇 ㄩ 省去兩點直接打 u（${input}）`;
  }
  if (initial && rime === 'ㄧㄡ') return `縮寫：ㄧㄡ 加聲母省 o → -iu（${input}）`;
  if (initial && rime === 'ㄨㄟ') return `縮寫：ㄨㄟ 加聲母省 e → -ui（${input}）`;
  if (initial && rime === 'ㄨㄣ') return `縮寫：ㄨㄣ 加聲母省 e → -un（${input}）`;
  if (initial && rime === 'ㄨㄥ') return `轉換：ㄨㄥ 加聲母寫成 -ong（${input}）`;
  if (initial && rime === 'ㄧㄣ') return `縮寫：ㄧㄣ 加聲母寫成 -in（${input}）`;
  if (initial && rime === 'ㄧㄥ') return `縮寫：ㄧㄥ 加聲母寫成 -ing（${input}）`;
  if (initial && EMPTY_RIME_INITIALS.has(initial) && !rime) {
    return `空韻：${initial} 單獨發音補 i → ${input}`;
  }
  if (!initial && rime.startsWith('ㄩ')) {
    return `零聲母：ㄩ 開頭改寫為 y-（${input}）`;
  }
  if (initial && ['ㄐ', 'ㄑ', 'ㄒ'].includes(initial)) {
    return `聲母對應：${initial} → ${INITIAL_MAP[initial]}`;
  }
  if (initial && ['ㄓ', 'ㄔ', 'ㄕ', 'ㄖ'].includes(initial)) {
    return `捲舌聲母：${initial} → ${INITIAL_MAP[initial]}`;
  }
  if (initial && ['ㄗ', 'ㄘ', 'ㄙ'].includes(initial)) {
    return `平舌聲母：${initial} → ${INITIAL_MAP[initial]}`;
  }
  return '';
}

/**
 * Convert a verified Taiwan Zhuyin reading (e.g. "ㄓㄜˋ", "ㄌㄩˋ", "ㄉㄨㄟˋ", "ㄧ")
 * into Hanyu Pinyin:
 *   - input: ASCII keyboard letters typed in standard Pinyin IME (e.g. "zhe", "lv", "dui", "yi")
 *   - display: Tone-marked Pinyin for readable ruby display (e.g. "zhè", "lǜ", "duì", "yī")
 *   - strokes: Ordered array of single lowercase letters (e.g. ['z', 'h', 'e'])
 *   - tip: Optional Zhuyin -> Pinyin rule mnemonic for learners
 */
export function zhuyinToPinyin(reading) {
  const strokes = splitZhuyinStrokes(reading);
  const tone = strokes[strokes.length - 1];
  const body = strokes.slice(0, -1);

  let initial = '';
  let rime = '';
  if (body.length > 0 && INITIAL_MAP[body[0]]) {
    initial = body[0];
    rime = body.slice(1).join('');
  } else {
    rime = body.join('');
  }

  let baseDisplay = '';
  let baseInput = '';

  if (initial) {
    const pyInit = INITIAL_MAP[initial];
    if (!rime) {
      // Standalone retroflex/dental initials (ㄓㄔㄕㄖㄗㄘㄙ -> zhi..si).
      const suffix = EMPTY_RIME_INITIALS.has(initial) ? 'i' : '';
      baseDisplay = pyInit + suffix;
      baseInput = baseDisplay;
    } else if (MEDIAL_FINAL_MAP[rime]) {
      let pyRime = MEDIAL_FINAL_MAP[rime];
      // After j/q/x, ü always drops dots in both display and keyboard input.
      if (['j', 'q', 'x'].includes(pyInit) && pyRime.startsWith('ü')) {
        pyRime = 'u' + pyRime.slice(1);
      }
      baseDisplay = pyInit + pyRime;
      // After n/l, ü stays 'ü' in display but is typed as 'v' on QWERTY IMEs.
      baseInput = (pyInit + pyRime).replace(/ü/g, 'v');
    } else if (PLAIN_FINAL_MAP[rime]) {
      baseDisplay = pyInit + PLAIN_FINAL_MAP[rime];
      baseInput = baseDisplay;
    } else {
      throw new Error(`Unsupported Zhuyin syllable: ${reading}`);
    }
  } else {
    // Zero-initial syllable.
    if (ZERO_INITIAL_MAP[rime]) {
      baseDisplay = ZERO_INITIAL_MAP[rime];
      baseInput = baseDisplay;
    } else if (PLAIN_FINAL_MAP[rime]) {
      baseDisplay = PLAIN_FINAL_MAP[rime];
      baseInput = baseDisplay;
    } else {
      throw new Error(`Unsupported zero-initial Zhuyin syllable: ${reading}`);
    }
  }

  return {
    input: baseInput,
    display: applyToneMark(baseDisplay, tone),
    strokes: Array.from(baseInput),
    tone,
    tip: detectPinyinTrapTip(initial, rime, baseInput),
  };
}

/**
 * Map a single Pinyin stroke ('a'..'z' or ' ') to its DOM KeyboardEvent.code.
 */
export function pinyinStrokeToCode(ch) {
  if (ch === ' ') return 'Space';
  if (/^[a-z]$/.test(ch)) return `Key${ch.toUpperCase()}`;
  return null;
}

// Parse compact "字(注音)" phrases (same verified format as curriculum.js).
function parsePinyinPhraseList(phrases) {
  const result = [];
  for (const raw of phrases) {
    const match = /^(.+?)\(([^)]+)\)$/.exec(raw.trim());
    if (!match) throw new Error(`Invalid phrase entry: ${raw}`);
    const chars = Array.from(match[1]);
    const readings = match[2].split('|');
    if (chars.length !== readings.length) {
      throw new Error(`Length mismatch for "${match[1]}"`);
    }
    chars.forEach((ch, idx) => {
      const variants = readings[idx].split('/').map((s) => s.trim());
      result.push({
        char: ch,
        zhuyin: variants[0],
        alts: variants.slice(1),
        wordEnd: idx === chars.length - 1,
      });
    });
  }
  return result;
}

// Atomic 37 Zhuyin symbols -> base Hanyu Pinyin training bank (21 initials + 3 medials + 13 finals).
export const SINGLE_ZHUYIN_BANK = [
  // 21 Initials (聲母)
  { sym: 'ㄅ', py: 'b',   disp: 'b',      group: 'initial', cat: '雙唇聲母', tip: '雙唇聲母：ㄅ → b（如 爸 ba、不 bu）' },
  { sym: 'ㄆ', py: 'p',   disp: 'p',      group: 'initial', cat: '雙唇聲母', tip: '雙唇聲母：ㄆ → p（如 排 pai、盤 pan）' },
  { sym: 'ㄇ', py: 'm',   disp: 'm',      group: 'initial', cat: '雙唇聲母', tip: '雙唇聲母：ㄇ → m（如 媽 ma、明 ming）' },
  { sym: 'ㄈ', py: 'f',   disp: 'f',      group: 'initial', cat: '唇齒聲母', tip: '唇齒聲母：ㄈ → f（如 發 fa、方 fang）' },
  { sym: 'ㄉ', py: 'd',   disp: 'd',      group: 'initial', cat: '舌尖聲母', tip: '舌尖聲母：ㄉ → d（如 大 da、的 de）' },
  { sym: 'ㄊ', py: 't',   disp: 't',      group: 'initial', cat: '舌尖聲母', tip: '舌尖聲母：ㄊ → t（如 他 ta、台 tai）' },
  { sym: 'ㄋ', py: 'n',   disp: 'n',      group: 'initial', cat: '舌尖聲母', tip: '舌尖聲母：ㄋ → n（如 你 ni、腦 nao）' },
  { sym: 'ㄌ', py: 'l',   disp: 'l',      group: 'initial', cat: '舌尖聲母', tip: '舌尖聲母：ㄌ → l（如 來 lai、流 liu）' },
  { sym: 'ㄍ', py: 'g',   disp: 'g',      group: 'initial', cat: '舌根聲母', tip: '舌根聲母：ㄍ → g（如 個 ge、工 gong）' },
  { sym: 'ㄎ', py: 'k',   disp: 'k',      group: 'initial', cat: '舌根聲母', tip: '舌根聲母：ㄎ → k（如 看 kan、可 ke）' },
  { sym: 'ㄏ', py: 'h',   disp: 'h',      group: 'initial', cat: '舌根聲母', tip: '舌根聲母：ㄏ → h（如 好 hao、和 he）' },
  { sym: 'ㄐ', py: 'j',   disp: 'j',      group: 'initial', cat: '舌面聲母', tip: '舌面聲母：ㄐ → j（如 家 jia、計 ji）' },
  { sym: 'ㄑ', py: 'q',   disp: 'q',      group: 'initial', cat: '舌面聲母', tip: '舌面聲母：ㄑ → q（如 去 qu、確 que）' },
  { sym: 'ㄒ', py: 'x',   disp: 'x',      group: 'initial', cat: '舌面聲母', tip: '舌面聲母：ㄒ → x（如 細 xi、學 xue）' },
  { sym: 'ㄓ', py: 'zh',  disp: 'zh',     group: 'initial', cat: '捲舌聲母', tip: '捲舌聲母：ㄓ → zh（如 知 zhi、這 zhe）' },
  { sym: 'ㄔ', py: 'ch',  disp: 'ch',     group: 'initial', cat: '捲舌聲母', tip: '捲舌聲母：ㄔ → ch（如 吃 chi、常 chang）' },
  { sym: 'ㄕ', py: 'sh',  disp: 'sh',     group: 'initial', cat: '捲舌聲母', tip: '捲舌聲母：ㄕ → sh（如 是 shi、設 she）' },
  { sym: 'ㄖ', py: 'r',   disp: 'r',      group: 'initial', cat: '捲舌聲母', tip: '捲舌聲母：ㄖ → r（如 人 ren、然 ran）' },
  { sym: 'ㄗ', py: 'z',   disp: 'z',      group: 'initial', cat: '平舌聲母', tip: '平舌聲母：ㄗ → z（如 字 zi、在 zai）' },
  { sym: 'ㄘ', py: 'c',   disp: 'c',      group: 'initial', cat: '平舌聲母', tip: '平舌聲母：ㄘ → c（如 次 ci、測 ce）' },
  { sym: 'ㄙ', py: 's',   disp: 's',      group: 'initial', cat: '平舌聲母', tip: '平舌聲母：ㄙ → s（如 四 si、算 suan）' },

  // 3 Medials (介音)
  { sym: 'ㄧ', py: 'i',   disp: 'i',      group: 'rime',    cat: '介音',     tip: '介音：ㄧ → i（零聲母改寫 yi / y-）' },
  { sym: 'ㄨ', py: 'u',   disp: 'u',      group: 'rime',    cat: '介音',     tip: '介音：ㄨ → u（零聲母改寫 wu / w-）' },
  { sym: 'ㄩ', py: 'v',   disp: 'ü (v)',  group: 'rime',    cat: '介音',     tip: '介音：ㄩ 鍵盤打 v（n/l 後打 v；j/q/x 後打 u；零聲母 yu）' },

  // 13 Finals (韻母)
  { sym: 'ㄚ', py: 'a',   disp: 'a',      group: 'rime',    cat: '單韻母',   tip: '單韻母：ㄚ → a（如 大 da、發 fa）' },
  { sym: 'ㄛ', py: 'o',   disp: 'o',      group: 'rime',    cat: '單韻母',   tip: '單韻母：ㄛ → o（如 波 bo、我 wo）' },
  { sym: 'ㄜ', py: 'e',   disp: 'e',      group: 'rime',    cat: '單韻母',   tip: '單韻母：ㄜ → e（如 的 de、這 zhe）' },
  { sym: 'ㄝ', py: 'e',   disp: 'e',      group: 'rime',    cat: '單韻母',   tip: '單韻母：ㄝ → e（常組 ie / ye / üe，如 頁 ye）' },
  { sym: 'ㄞ', py: 'ai',  disp: 'ai',     group: 'rime',    cat: '複韻母',   tip: '複韻母：ㄞ → ai（如 開 kai、來 lai）' },
  { sym: 'ㄟ', py: 'ei',  disp: 'ei',     group: 'rime',    cat: '複韻母',   tip: '複韻母：ㄟ → ei（如 沒 mei、給 gei）' },
  { sym: 'ㄠ', py: 'ao',  disp: 'ao',     group: 'rime',    cat: '複韻母',   tip: '複韻母：ㄠ → ao（如 好 hao、到 dao）' },
  { sym: 'ㄡ', py: 'ou',  disp: 'ou',     group: 'rime',    cat: '複韻母',   tip: '複韻母：ㄡ → ou（加聲母+ㄧㄡ縮寫為 -iu）' },
  { sym: 'ㄢ', py: 'an',  disp: 'an',     group: 'rime',    cat: '鼻韻母',   tip: '鼻韻母：ㄢ → an（如 安 an、看 kan）' },
  { sym: 'ㄣ', py: 'en',  disp: 'en',     group: 'rime',    cat: '鼻韻母',   tip: '鼻韻母：ㄣ → en（如 很 hen、本 ben）' },
  { sym: 'ㄤ', py: 'ang', disp: 'ang',    group: 'rime',    cat: '鼻韻母',   tip: '鼻韻母：ㄤ → ang（如 幫 bang、常 chang）' },
  { sym: 'ㄥ', py: 'eng', disp: 'eng',    group: 'rime',    cat: '鼻韻母',   tip: '鼻韻母：ㄥ → eng（如 成 cheng、等 deng）' },
  { sym: 'ㄦ', py: 'er',  disp: 'er',     group: 'rime',    cat: '捲舌韻母', tip: '捲舌韻母：ㄦ → er（如 而 er、二 er）' },
];

// Specialized Pinyin curriculum tailored to native Taiwan Zhuyin speakers.
export const PINYIN_MODULES = [
  {
    id: 'py-single-zy',
    title: '00 · 單符基礎',
    shortTitle: '單符基礎',
    badge: '37注音→拼音',
    description: '從單一注音符號直接建立對應拼音反射（涵蓋 21 聲母與 16 介韻母，可搭配「隱藏拼音 ■■」測驗記憶）。',
    isSingleSymbol: true,
  },
  {
    id: 'py-initials',
    title: '01 · 聲母',
    shortTitle: '聲母轉換',
    badge: 'jqx/zh',
    description: '專攻台灣注音轉拼音最常卡關的聲母：ㄐㄑㄒ(j/q/x)、ㄓㄔㄕㄖ(zh/ch/sh/r) 與 ㄗㄘㄙ(z/c/s)。',
    phrases: [
      '知道(ㄓ|ㄉㄠˋ)', '設計(ㄕㄜˋ|ㄐㄧˋ)', '確認(ㄑㄩㄝˋ|ㄖㄣˋ)', '處理(ㄔㄨˇ|ㄌㄧˇ)',
      '測試(ㄘㄜˋ|ㄕˋ)', '系統(ㄒㄧˋ|ㄊㄨㄥˇ)', '正常(ㄓㄥˋ|ㄔㄤˊ)', '自然(ㄗˋ|ㄖㄢˊ)',
      '切換(ㄑㄧㄝ|ㄏㄨㄢˋ)', '查詢(ㄔㄚˊ|ㄒㄩㄣˊ)', '組織(ㄗㄨˇ|ㄓ)', '支持(ㄓ|ㄔˊ)',
      '顯示(ㄒㄧㄢˇ|ㄕˋ)', '執行(ㄓˊ|ㄒㄧㄥˊ)', '程序(ㄔㄥˊ|ㄒㄩˋ)', '實際(ㄕˊ|ㄐㄧˋ)',
      '持續(ㄔˊ|ㄒㄩˋ)', '操作(ㄘㄠ|ㄗㄨㄛˋ)', '資訊(ㄗ|ㄒㄩㄣˋ)', '機器(ㄐㄧ|ㄑㄧˋ)',
      '清楚(ㄑㄧㄥ|ㄔㄨˇ)', '解釋(ㄐㄧㄝˇ|ㄕˋ)', '嘗試(ㄔㄤˊ|ㄕˋ)', '重視(ㄓㄨㄥˋ|ㄕˋ)',
      '隨時(ㄙㄨㄟˊ|ㄕˊ)', '思考(ㄙ|ㄎㄠˇ)', '數字(ㄕㄨˋ|ㄗˋ)', '直接(ㄓˊ|ㄐㄧㄝ)',
      '檢查(ㄐㄧㄢˇ|ㄔㄚˊ)', '學習(ㄒㄩㄝˊ|ㄒㄧˊ)', '時間(ㄕˊ|ㄐㄧㄢ)', '寫字(ㄒㄧㄝˇ|ㄗˋ)',
    ],
    defaultCount: 28,
  },
  {
    id: 'py-contractions',
    title: '02 · 縮寫韻',
    shortTitle: '縮寫韻母',
    badge: 'iu/ui/un',
    description: '訓練注音轉拼音的省字規則：ㄧㄡ→iu、ㄨㄟ→ui、ㄨㄣ→un、ㄨㄥ→ong、ㄧㄣ→in、ㄧㄥ→ing。',
    phrases: [
      '流暢(ㄌㄧㄡˊ|ㄔㄤˋ)', '對錯(ㄉㄨㄟˋ|ㄘㄨㄛˋ)', '準備(ㄓㄨㄣˇ|ㄅㄟˋ)', '重要(ㄓㄨㄥˋ|ㄧㄠˋ)',
      '系統(ㄒㄧˋ|ㄊㄨㄥˇ)', '追蹤(ㄓㄨㄟ|ㄗㄨㄥ)', '問題(ㄨㄣˋ|ㄊㄧˊ)', '應該(ㄧㄥ|ㄍㄞ)',
      '明白(ㄇㄧㄥˊ|ㄅㄞˊ)', '順利(ㄕㄨㄣˋ|ㄌㄧˋ)', '功能(ㄍㄨㄥ|ㄋㄥˊ)', '成功(ㄔㄥˊ|ㄍㄨㄥ)',
      '按鈕(ㄢˋ|ㄋㄧㄡˇ)', '保留(ㄅㄠˇ|ㄌㄧㄡˊ)', '重複(ㄔㄨㄥˊ|ㄈㄨˋ)', '討論(ㄊㄠˇ|ㄌㄨㄣˋ)',
      '會議(ㄏㄨㄟˋ|ㄧˋ)', '回報(ㄏㄨㄟˊ|ㄅㄠˋ)', '決定(ㄐㄩㄝˊ|ㄉㄧㄥˋ)', '平均(ㄆㄧㄥˊ|ㄐㄩㄣ)',
      '核心(ㄏㄜˊ|ㄒㄧㄣ)', '更新(ㄍㄥ|ㄒㄧㄣ)', '進行(ㄐㄧㄣˋ|ㄒㄧㄥˊ)', '共同(ㄍㄨㄥˋ|ㄊㄨㄥˊ)',
      '總結(ㄗㄨㄥˇ|ㄐㄧㄝˊ)', '水準(ㄕㄨㄟˇ|ㄓㄨㄣˇ)', '優秀(ㄧㄡ|ㄒㄧㄡˋ)', '通訊(ㄊㄨㄥ|ㄒㄩㄣˋ)',
      '輪流(ㄌㄨㄣˊ|ㄌㄧㄡˊ)', '推動(ㄊㄨㄟ|ㄉㄨㄥˋ)', '團隊(ㄊㄨㄢˊ|ㄉㄨㄟˋ)', '回應(ㄏㄨㄟˊ|ㄧㄥˋ)',
    ],
    defaultCount: 28,
  },
  {
    id: 'py-umlaut',
    title: '03 · ü/v零聲',
    shortTitle: 'ü/v 零聲母',
    badge: 'lv/yu/yi',
    description: '攻克 ㄩ 的三種拼法（n/l 打 v、j/q/x 打 u、零聲母打 yu）以及 ㄧ/ㄨ 零聲母（yi/wu/ye/wei）。',
    phrases: [
      '效率(ㄒㄧㄠˋ|ㄌㄩˋ)', '過濾(ㄍㄨㄛˋ|ㄌㄩˋ)', '綠色(ㄌㄩˋ|ㄙㄜˋ)', '旅行(ㄌㄩˇ|ㄒㄧㄥˊ)',
      '省略(ㄕㄥˇ|ㄌㄩㄝˋ)', '策略(ㄘㄜˋ|ㄌㄩㄝˋ)', '女兒(ㄋㄩˇ|ㄦˊ)', '需要(ㄒㄩ|ㄧㄠˋ)',
      '繼續(ㄐㄧˋ|ㄒㄩˋ)', '區域(ㄑㄩ|ㄩˋ)', '安全(ㄢ|ㄑㄩㄢˊ)', '完全(ㄨㄢˊ|ㄑㄩㄢˊ)',
      '語言(ㄩˇ|ㄧㄢˊ)', '運算(ㄩㄣˋ|ㄙㄨㄢˋ)', '允許(ㄩㄣˇ|ㄒㄩˇ)', '永遠(ㄩㄥˇ|ㄩㄢˇ)',
      '原因(ㄩㄢˊ|ㄧㄣ)', '單元(ㄉㄢ|ㄩㄢˊ)', '選擇(ㄒㄩㄢˇ|ㄗㄜˊ)', '解決(ㄐㄧㄝˇ|ㄐㄩㄝˊ)',
      '意見(ㄧˋ|ㄐㄧㄢˋ)', '已經(ㄧˇ|ㄐㄧㄥ)', '因為(ㄧㄣ|ㄨㄟˋ)', '以外(ㄧˇ|ㄨㄞˋ)',
      '沒有(ㄇㄟˊ|ㄧㄡˇ)', '音樂(ㄧㄣ|ㄩㄝˋ)', '網頁(ㄨㄤˇ|ㄧㄝˋ)', '穩定(ㄨㄣˇ|ㄉㄧㄥˋ)',
      '微調(ㄨㄟˊ|ㄊㄧㄠˊ)', '維護(ㄨㄟˊ|ㄏㄨˋ)', '運用(ㄩㄣˋ|ㄩㄥˋ)', '而且(ㄦˊ|ㄑㄧㄝˇ)',
    ],
    defaultCount: 28,
  },
  {
    id: 'py-daily',
    title: '04 · 高頻詞',
    shortTitle: '日常高頻',
    badge: '全主層',
    description: '全部按鍵都在 Layer 0（免按 mo 1），練習台灣日常工作與技術溝通高頻詞組。',
    phrases: [
      '我們(ㄨㄛˇ|ㄇㄣ˙)', '可以(ㄎㄜˇ|ㄧˇ)', '問題(ㄨㄣˋ|ㄊㄧˊ)', '系統(ㄒㄧˋ|ㄊㄨㄥˇ)',
      '設計(ㄕㄜˋ|ㄐㄧˋ)', '練習(ㄌㄧㄢˋ|ㄒㄧˊ)', '確認(ㄑㄩㄝˋ|ㄖㄣˋ)', '需要(ㄒㄩ|ㄧㄠˋ)',
      '時間(ㄕˊ|ㄐㄧㄢ)', '處理(ㄔㄨˇ|ㄌㄧˇ)', '功能(ㄍㄨㄥ|ㄋㄥˊ)', '測試(ㄘㄜˋ|ㄕˋ)',
      '結果(ㄐㄧㄝˊ|ㄍㄨㄛˇ)', '分析(ㄈㄣ|ㄒㄧ)', '效率(ㄒㄧㄠˋ|ㄌㄩˋ)', '架構(ㄐㄧㄚˋ|ㄍㄡˋ)',
      '鍵盤(ㄐㄧㄢˋ|ㄆㄢˊ)', '輸入(ㄕㄨ|ㄖㄨˋ)', '切換(ㄑㄧㄝ|ㄏㄨㄢˋ)', '流暢(ㄌㄧㄡˊ|ㄔㄤˋ)',
      '手勢(ㄕㄡˇ|ㄕˋ)', '提示(ㄊㄧˊ|ㄕˋ)', '設定(ㄕㄜˋ|ㄉㄧㄥˋ)', '調整(ㄊㄧㄠˊ|ㄓㄥˇ)',
      '更新(ㄍㄥ|ㄒㄧㄣ)', '資料(ㄗ|ㄌㄧㄠˋ)', '記錄(ㄐㄧˋ|ㄌㄨˋ)', '追蹤(ㄓㄨㄟ|ㄗㄨㄥ)',
      '目前(ㄇㄨˋ|ㄑㄧㄢˊ)', '因為(ㄧㄣ|ㄨㄟˋ)', '所以(ㄙㄨㄛˇ|ㄧˇ)', '如果(ㄖㄨˊ|ㄍㄨㄛˇ)',
      '雖然(ㄙㄨㄟ|ㄖㄢˊ)', '但是(ㄉㄢˋ|ㄕˋ)', '這個(ㄓㄜˋ|ㄍㄜ˙/ㄍㄜˋ)', '什麼(ㄕㄜˊ/ㄕㄣˊ|ㄇㄜ˙)',
      '怎麼(ㄗㄣˇ|ㄇㄜ˙)', '沒關係(ㄇㄟˊ|ㄍㄨㄢ|ㄒㄧ/ㄒㄧ˙)', '差不多(ㄔㄚ/ㄔㄚˋ|ㄅㄨˋ|ㄉㄨㄛ)', '沒問題(ㄇㄟˊ|ㄨㄣˋ|ㄊㄧˊ)',
    ],
    defaultCount: 30,
  },
  {
    id: 'py-sentences',
    title: '05 · 短句',
    shortTitle: '短句實戰',
    badge: 'OS拼音',
    description: '繁體中文完整句子，搭配注音→拼音橋接提示；可切換「OS 拼音模式」實測整句選字。',
    sentences: [
      {
        label: '分體鍵盤與拼音優勢',
        items: parsePinyinPhraseList([
          '用(ㄩㄥˋ)', '繁體(ㄈㄢˊ|ㄊㄧˇ)', '漢語(ㄏㄢˋ|ㄩˇ)', '拼音(ㄆㄧㄣ|ㄧㄣ)',
          '打字(ㄉㄚˇ|ㄗˋ)', '所有(ㄙㄨㄛˇ|ㄧㄡˇ)', '按鍵(ㄢˋ|ㄐㄧㄢˋ)', '都在(ㄉㄡ|ㄗㄞˋ)',
          '主層(ㄓㄨˇ|ㄘㄥˊ)', '完全(ㄨㄢˊ|ㄑㄩㄢˊ)', '不用(ㄅㄨˋ|ㄩㄥˋ)', '切層(ㄑㄧㄝ|ㄘㄥˊ)',
        ]),
      },
      {
        label: '工程進度同步',
        items: parsePinyinPhraseList([
          '我(ㄨㄛˇ)', '剛剛(ㄍㄤ|ㄍㄤ)', '已經(ㄧˇ|ㄐㄧㄥ)', '把(ㄅㄚˇ)', '這個(ㄓㄜˋ|ㄍㄜ˙/ㄍㄜˋ)',
          '版本(ㄅㄢˇ|ㄅㄣˇ)', '的(ㄉㄜ˙)', '測試(ㄘㄜˋ|ㄕˋ)', '結果(ㄐㄧㄝˊ|ㄍㄨㄛˇ)',
          '整理(ㄓㄥˇ|ㄌㄧˇ)', '好了(ㄏㄠˇ|ㄌㄜ˙)', '等一下(ㄉㄥˇ|ㄧ|ㄒㄧㄚˋ)', '一起(ㄧ|ㄑㄧˇ)', '確認(ㄑㄩㄝˋ|ㄖㄣˋ)',
        ]),
      },
      {
        label: '常見拼音陷阱句',
        items: parsePinyinPhraseList([
          '提升(ㄊㄧˊ|ㄕㄥ)', '系統(ㄒㄧˋ|ㄊㄨㄥˇ)', '效率(ㄒㄧㄠˋ|ㄌㄩˋ)', '之前(ㄓ|ㄑㄧㄢˊ)',
          '我們(ㄨㄛˇ|ㄇㄣ˙)', '需要(ㄒㄩ|ㄧㄠˋ)', '先(ㄒㄧㄢ)', '確認(ㄑㄩㄝˋ|ㄖㄣˋ)',
          '過濾(ㄍㄨㄛˋ|ㄌㄩˋ)', '邏輯(ㄌㄨㄛˊ|ㄐㄧˊ)', '與(ㄩˇ)', '執行(ㄓˊ|ㄒㄧㄥˊ)', '策略(ㄘㄜˋ|ㄌㄩㄝˋ)',
        ]),
      },
      {
        label: '日常對話',
        items: parsePinyinPhraseList([
          '今天(ㄐㄧㄣ|ㄊㄧㄢ)', '下午(ㄒㄧㄚˋ|ㄨˇ)', '開完會(ㄎㄞ|ㄨㄢˊ|ㄏㄨㄟˋ)', '之後(ㄓ|ㄏㄡˋ)',
          '我們(ㄨㄛˇ|ㄇㄣ˙)', '可以(ㄎㄜˇ|ㄧˇ)', '去(ㄑㄩˋ)', '喝杯(ㄏㄜ|ㄅㄟ)', '咖啡(ㄎㄚ|ㄈㄟ)',
          '順便(ㄕㄨㄣˋ|ㄅㄧㄢˋ)', '討論(ㄊㄠˇ|ㄌㄨㄣˋ)', '接下來(ㄐㄧㄝ|ㄒㄧㄚˋ|ㄌㄞˊ)', '的(ㄉㄜ˙)', '安排(ㄢ|ㄆㄞˊ)',
        ]),
      },
      {
        label: '系統除錯',
        items: parsePinyinPhraseList([
          '目前(ㄇㄨˋ|ㄑㄧㄢˊ)', '看起來(ㄎㄢˋ|ㄑㄧˇ|ㄌㄞˊ)', '主要(ㄓㄨˇ|ㄧㄠˋ)', '的(ㄉㄜ˙)',
          '問題(ㄨㄣˋ|ㄊㄧˊ)', '發生(ㄈㄚ|ㄕㄥ)', '在(ㄗㄞˋ)', '資料(ㄗ|ㄌㄧㄠˋ)', '轉換(ㄓㄨㄢˇ|ㄏㄨㄢˋ)',
          '的(ㄉㄜ˙)', '步驟(ㄅㄨˋ|ㄗㄡˋ)', '我們(ㄨㄛˇ|ㄇㄣ˙)', '先(ㄒㄧㄢ)', '寫(ㄒㄧㄝˇ)', '單元測試(ㄉㄢ|ㄩㄢˊ|ㄘㄜˋ|ㄕˋ)',
        ]),
      },
    ],
  },
  {
    id: 'py-weak-keys',
    title: '06 · 弱點',
    shortTitle: '弱點特訓',
    badge: '動態',
    description: '依據你在拼音模式的錯誤率與反應時間，自動挑出最容易猶豫的字母與拼法加強練習。',
    dynamic: true,
  },
];

// Reference rows for the Zhuyin <-> Pinyin Cheat Sheet modal.
export const PINYIN_CHEAT_ROWS = [
  { group: '聲母（舌面音）', zhuyin: 'ㄐ / ㄑ / ㄒ', pinyin: 'j / q / x', example: '機器 jī qì · 系統 xì tǒng' },
  { group: '聲母（捲舌音）', zhuyin: 'ㄓ / ㄔ / ㄕ / ㄖ', pinyin: 'zh / ch / sh / r', example: '知道 zhī dào · 處理 chǔ lǐ' },
  { group: '聲母（平舌音）', zhuyin: 'ㄗ / ㄘ / ㄙ', pinyin: 'z / c / s', example: '自然 zì rán · 測試 cè shì' },
  { group: '空韻補 i', zhuyin: 'ㄓㄔㄕㄖㄗㄘㄙ', pinyin: 'zhi chi shi ri zi ci si', example: '是 shì · 字 zì · 資 zī' },
  { group: '韻母縮寫 -iu', zhuyin: '聲母 + ㄧㄡ', pinyin: '-iu（省 o）', example: '流暢 liú chàng · 舊 jiù' },
  { group: '韻母縮寫 -ui', zhuyin: '聲母 + ㄨㄟ', pinyin: '-ui（省 e）', example: '對 duì · 會 huì · 水 shuǐ' },
  { group: '韻母縮寫 -un', zhuyin: '聲母 + ㄨㄣ', pinyin: '-un（省 e）', example: '準備 zhǔn bèi · 順 shùn' },
  { group: '韻母轉換 -ong', zhuyin: '聲母 + ㄨㄥ', pinyin: '-ong', example: '系統 xì tǒng · 重要 zhòng yào' },
  { group: '韻母縮寫 -in / -ing', zhuyin: '聲母 + ㄧㄣ / ㄧㄥ', pinyin: '-in / -ing', example: '更新 gēng xīn · 明白 míng bái' },
  { group: 'ü 鍵盤打 v', zhuyin: 'ㄋㄩ / ㄌㄩ / ㄌㄩㄝ', pinyin: 'nv / lv / lve（顯示 ü）', example: '效率 xiào lǜ · 過濾 guò lǜ · 策略 cè lüè' },
  { group: 'j/q/x 遇 ㄩ 省點', zhuyin: 'ㄐㄩ / ㄑㄩ / ㄒㄩ', pinyin: 'ju / qu / xu / jue / que / xue', example: '需要 xū yào · 確認 què rèn' },
  { group: '零聲母 y / w', zhuyin: 'ㄧ / ㄨ / ㄩ 開頭', pinyin: 'yi·ya·you / wu·wo·wei / yu·yue·yuan', example: '因為 yīn wèi · 語言 yǔ yán' },
];

// Shuffle helper without mutating input.
function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generate a practice queue for a Pinyin curriculum module.
 * `singleSubset`: 'all' | 'initial' | 'rime' (only used by py-single-zy).
 */
export function buildPinyinRoundItems(
  moduleId,
  telemetrySummary = null,
  sentenceIndex = null,
  singleSubset = 'all'
) {
  const mod = PINYIN_MODULES.find((m) => m.id === moduleId) || PINYIN_MODULES[0];

  if (mod.isSingleSymbol) {
    const filtered = singleSubset === 'all'
      ? SINGLE_ZHUYIN_BANK
      : SINGLE_ZHUYIN_BANK.filter((entry) => entry.group === singleSubset);
    const subsetLabel = singleSubset === 'initial'
      ? '21 聲母'
      : singleSubset === 'rime'
        ? '16 介韻母'
        : '全部 37 符號';
    const items = shuffle(filtered).map((entry) => ({
      char: entry.sym,
      zhuyin: entry.sym,
      alts: [],
      wordEnd: true,
      isSingleSymbol: true,
      directPinyin: {
        input: entry.py,
        display: entry.disp,
        strokes: Array.from(entry.py),
        tip: entry.tip,
        category: entry.cat,
      },
    }));
    return {
      module: mod,
      subtitle: `00 · 單注音→拼音（${subsetLabel} · 共 ${items.length} 符）`,
      items,
    };
  }

  if (mod.sentences) {
    const idx = sentenceIndex !== null
      ? sentenceIndex % mod.sentences.length
      : Math.floor(Math.random() * mod.sentences.length);
    const chosen = mod.sentences[idx];
    return {
      module: mod,
      subtitle: `句子 ${idx + 1}/${mod.sentences.length} · ${chosen.label}`,
      sentenceIndex: idx,
      items: chosen.items.map((it) => ({ ...it })),
    };
  }

  if (mod.dynamic) {
    return buildPinyinWeakDrill(mod, telemetrySummary);
  }

  const shuffled = shuffle(mod.phrases);
  const items = [];
  for (const phrase of shuffled) {
    const parsed = parsePinyinPhraseList([phrase]);
    if (items.length + parsed.length > mod.defaultCount && items.length >= 12) break;
    items.push(...parsed);
  }
  return {
    module: mod,
    subtitle: `${mod.title} · 共 ${items.length} 字`,
    items,
  };
}

// Build adaptive Pinyin drill targeting slowest/most error-prone letters.
function buildPinyinWeakDrill(mod, telemetrySummary) {
  const weakLetters = (telemetrySummary?.weakSymbols || []).slice(0, 6).map((w) => w.symbol);
  // Default focus on letters that trip Zhuyin speakers most often (q, x, v, z, c, j).
  const targets = weakLetters.length > 0 ? weakLetters : ['q', 'x', 'v', 'z', 'c', 'j'];

  const pool = [];
  for (const m of PINYIN_MODULES) {
    if (m.phrases) pool.push(...m.phrases);
  }
  const unique = Array.from(new Set(pool));

  const scored = unique.map((raw) => {
    const items = parsePinyinPhraseList([raw]);
    let hits = 0;
    for (const it of items) {
      const py = zhuyinToPinyin(it.zhuyin).input;
      for (const ch of targets) {
        if (py.includes(ch)) hits += 1;
      }
    }
    return { items, score: hits / items.length + Math.random() * 0.15 };
  });

  scored.sort((a, b) => b.score - a.score);
  const items = [];
  for (const entry of scored) {
    if (items.length + entry.items.length > 26 && items.length >= 14) break;
    items.push(...entry.items);
  }

  const labelStr = targets.map((t) => (t === ' ' ? 'Space' : t.toUpperCase())).join(' ');
  return {
    module: mod,
    subtitle: weakLetters.length > 0 ? `弱項字母：${labelStr}` : `預設易混字母：${labelStr}`,
    items,
  };
}
