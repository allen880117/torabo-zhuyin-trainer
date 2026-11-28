/**
 * Progressive Taiwan Traditional Chinese Zhuyin curriculum tailored to torabo-tsuki LP
 * Layer-1 fluency bottlenecks, plus a built-in dictionary for custom text practice.
 *
 * Format of each entry:
 *   item: { char: '的', zhuyin: 'ㄉㄜ˙', alts?: ['...'], wordBreak?: boolean }
 * Every reading uses standard Taiwan Ministry of Education lexical base tones
 * (matching Taiwan Zhuyin IME input, e.g., 一 = 'ㄧ', 不 = 'ㄅㄨˋ').
 */

// Helper to parse compact "字(注音)" phrase strings into character items.
// Example: "我們(ㄨㄛˇ|ㄇㄣ˙)" or "設計(ㄕㄜˋ|ㄐㄧˋ)" -> [{char:'設', zhuyin:'ㄕㄜˋ'}, ...]
// Optional alternates use '/': "和(ㄏㄢˋ/ㄏㄜˊ)" accepts either reading in Direct Mode.
function parsePhraseList(phrases) {
  const result = [];
  for (const raw of phrases) {
    const match = /^(.+?)\(([^)]+)\)$/.exec(raw.trim());
    if (!match) {
      throw new Error(`Invalid phrase entry: ${raw}`);
    }
    const text = match[1];
    const readings = match[2].split('|');
    const chars = Array.from(text);
    if (chars.length !== readings.length) {
      throw new Error(`Length mismatch for "${text}": ${chars.length} vs ${readings.length}`);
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

// Module definitions: each module focuses on a specific torabo-tsuki LP motor skill.
export const CURRICULUM_MODULES = [
  {
    id: 'tones',
    title: '01 · 聲調反射',
    shortTitle: '聲調反射',
    badge: 'L1 核心',
    description: '專攻一聲(Space)與二/三/四/輕聲(mo1+H/D/F/J)的異手切換反射，先建立聲調節奏。',
    phrases: [
      '媽(ㄇㄚ)', '麻(ㄇㄚˊ)', '馬(ㄇㄚˇ)', '罵(ㄇㄚˋ)', '嗎(ㄇㄚ˙)',
      '他(ㄊㄚ)', '她(ㄊㄚ)', '它(ㄊㄚ)', '好(ㄏㄠˇ)', '了(ㄌㄜ˙)',
      '的(ㄉㄜ˙)', '是(ㄕˋ)', '我(ㄨㄛˇ)', '你(ㄋㄧˇ)', '們(ㄇㄣ˙)',
      '有(ㄧㄡˇ)', '沒(ㄇㄟˊ)', '可(ㄎㄜˇ)', '以(ㄧˇ)', '要(ㄧㄠˋ)',
      '會(ㄏㄨㄟˋ)', '去(ㄑㄩˋ)', '來(ㄌㄞˊ)', '說(ㄕㄨㄛ)', '做(ㄗㄨㄛˋ)',
      '這(ㄓㄜˋ)', '那(ㄋㄚˋ)', '就(ㄐㄧㄡˋ)', '也(ㄧㄝˇ)', '都(ㄉㄡ)',
      '很(ㄏㄣˇ)', '過(ㄍㄨㄛˋ)', '嗎(ㄇㄚ˙)', '呢(ㄋㄜ˙)', '吧(ㄅㄚ˙)',
      '起(ㄑㄧˇ)', '給(ㄍㄟˇ)', '想(ㄒㄧㄤˇ)', '請(ㄑㄧㄥˇ)', '謝(ㄒㄧㄝˋ)',
    ],
    defaultCount: 24,
  },
  {
    id: 'layer1-phonemes',
    title: '02 · L1 聲韻專攻',
    shortTitle: 'L1 聲韻',
    badge: 'ㄅㄉㄓㄚㄞㄢㄦ',
    description: '高密度覆蓋藏在 Layer 1 的 7 個高頻注音符號：ㄅㄉㄓ(左) 與 ㄚㄞㄢㄦ(右)。',
    phrases: [
      '爸爸(ㄅㄚˋ|ㄅㄚ˙/ㄅㄚˋ)', '大家(ㄉㄚˋ|ㄐㄧㄚ)', '知道(ㄓ|ㄉㄠˋ)', '安全(ㄢ|ㄑㄩㄢˊ)',
      '而且(ㄦˊ|ㄑㄧㄝˇ)', '幫忙(ㄅㄤ|ㄇㄤˊ)', '達到(ㄉㄚˊ|ㄉㄠˋ)', '正常(ㄓㄥˋ|ㄔㄤˊ)',
      '安排(ㄢ|ㄆㄞˊ)', '明白(ㄇㄧㄥˊ|ㄅㄞˊ)', '發現(ㄈㄚ|ㄒㄧㄢˋ)', '開發(ㄎㄞ|ㄈㄚ)',
      '發展(ㄈㄚ|ㄓㄢˇ)', '台灣(ㄊㄞˊ|ㄨㄢ)', '台北(ㄊㄞˊ|ㄅㄟˇ)', '方便(ㄈㄤ|ㄅㄧㄢˋ)',
      '打算(ㄉㄚˇ|ㄙㄨㄢˋ)', '打開(ㄉㄚˇ|ㄎㄞ)', '開始(ㄎㄞ|ㄕˇ)', '標準(ㄅㄧㄠ|ㄓㄨㄣˇ)',
      '當然(ㄉㄤ|ㄖㄢˊ)', '但是(ㄉㄢˋ|ㄕˋ)', '特別(ㄊㄜˋ|ㄅㄧㄝˊ)', '改變(ㄍㄞˇ|ㄅㄧㄢˋ)',
      '單純(ㄉㄢ|ㄔㄨㄣˊ)', '辦法(ㄅㄢˋ|ㄈㄚˇ)', '大概(ㄉㄚˋ|ㄍㄞˋ)', '準備(ㄓㄨㄣˇ|ㄅㄟˋ)',
      '應該(ㄧㄥ|ㄍㄞ)', '自然(ㄗˋ|ㄖㄢˊ)', '電腦(ㄉㄧㄢˋ|ㄋㄠˇ)', '翻譯(ㄈㄢ|ㄧˋ)',
      '兒童(ㄦˊ|ㄊㄨㄥˊ)', '第二(ㄉㄧˋ|ㄦˋ)', '重要(ㄓㄨㄥˋ|ㄧㄠˋ)', '比較(ㄅㄧˇ|ㄐㄧㄠˋ)',
      '狀態(ㄓㄨㄤˋ|ㄊㄞˋ)', '版本(ㄅㄢˇ|ㄅㄣˇ)', '按鈕(ㄢˋ|ㄋㄧㄡˇ)', '快速(ㄎㄨㄞˋ|ㄙㄨˋ)',
    ],
    defaultCount: 28,
  },
  {
    id: 'double-l1',
    title: '03 · 雙層連擊',
    shortTitle: '雙層連擊',
    badge: '跨手連切',
    description: '訓練同字內連續 2–3 次 Layer 1 組合鍵（如 半ㄅㄢˋ、但ㄉㄢˋ、白ㄅㄞˊ、看ㄎㄢˋ、而ㄦˊ）。',
    phrases: [
      '半(ㄅㄢˋ)', '辦(ㄅㄢˋ)', '板(ㄅㄢˇ)', '般(ㄅㄢ)', '但(ㄉㄢˋ)',
      '單(ㄉㄢ)', '蛋(ㄉㄢˋ)', '站(ㄓㄢˋ)', '展(ㄓㄢˇ)', '戰(ㄓㄢˋ)',
      '白(ㄅㄞˊ)', '百(ㄅㄞˇ)', '拜(ㄅㄞˋ)', '帶(ㄉㄞˋ)', '待(ㄉㄞˋ)',
      '代(ㄉㄞˋ)', '打(ㄉㄚˇ)', '大(ㄉㄚˋ)', '達(ㄉㄚˊ)', '答(ㄉㄚˊ)',
      '把(ㄅㄚˇ)', '吧(ㄅㄚ˙)', '拔(ㄅㄚˊ)', '爸(ㄅㄚˋ)', '找(ㄓㄠˇ)',
      '照(ㄓㄠˋ)', '看(ㄎㄢˋ)', '在(ㄗㄞˋ)', '再(ㄗㄞˋ)', '台(ㄊㄞˊ)',
      '太(ㄊㄞˋ)', '而(ㄦˊ)', '二(ㄦˋ)', '耳(ㄦˇ)', '點(ㄉㄧㄢˇ)',
      '電(ㄉㄧㄢˋ)', '變(ㄅㄧㄢˋ)', '便(ㄅㄧㄢˋ)', '買(ㄇㄞˇ)', '賣(ㄇㄞˋ)',
      '慢(ㄇㄢˋ)', '滿(ㄇㄢˇ)', '感(ㄍㄢˇ)', '敢(ㄍㄢˇ)', '改(ㄍㄞˇ)',
      '該(ㄍㄞ)', '才(ㄘㄞˊ)', '排(ㄆㄞˊ)', '快(ㄎㄨㄞˋ)', '外(ㄨㄞˋ)',
    ],
    defaultCount: 26,
  },
  {
    id: 'daily-words',
    title: '04 · 日常高頻詞',
    shortTitle: '日常高頻',
    badge: '實戰詞彙',
    description: '精選工作、溝通與技術討論最常出現的雙字與四字詞，建立流暢的詞組節拍。',
    phrases: [
      '我們(ㄨㄛˇ|ㄇㄣ˙)', '可以(ㄎㄜˇ|ㄧˇ)', '問題(ㄨㄣˋ|ㄊㄧˊ)', '系統(ㄒㄧˋ|ㄊㄨㄥˇ)',
      '設計(ㄕㄜˋ|ㄐㄧˋ)', '練習(ㄌㄧㄢˋ|ㄒㄧˊ)', '確認(ㄑㄩㄝˋ|ㄖㄣˋ)', '需要(ㄒㄩ|ㄧㄠˋ)',
      '時間(ㄕˊ|ㄐㄧㄢ)', '處理(ㄔㄨˇ|ㄌㄧˇ)', '功能(ㄍㄨㄥ|ㄋㄥˊ)', '測試(ㄘㄜˋ|ㄕˋ)',
      '結果(ㄐㄧㄝˊ|ㄍㄨㄛˇ)', '分析(ㄈㄣ|ㄒㄧ)', '效率(ㄒㄧㄠˋ|ㄌㄩˋ)', '架構(ㄐㄧㄚˋ|ㄍㄡˋ)',
      '鍵盤(ㄐㄧㄢˋ|ㄆㄢˊ)', '輸入(ㄕㄨ|ㄖㄨˋ)', '切換(ㄑㄧㄝ|ㄏㄨㄢˋ)', '流暢(ㄌㄧㄡˊ|ㄔㄤˋ)',
      '手勢(ㄕㄡˇ|ㄕˋ)', '提示(ㄊㄧˊ|ㄕˋ)', '設定(ㄕㄜˋ|ㄉㄧㄥˋ)', '調整(ㄊㄧㄠˊ|ㄓㄥˇ)',
      '更新(ㄍㄥ|ㄒㄧㄣ)', '資料(ㄗ|ㄌㄧㄠˋ)', '記錄(ㄐㄧˋ|ㄌㄨˋ)', '追蹤(ㄓㄨㄟ|ㄗㄨㄥ)',
      '目前(ㄇㄨˋ|ㄑㄧㄢˊ)', '應該(ㄧㄥ|ㄍㄞ)', '因為(ㄧㄣ|ㄨㄟˋ)', '所以(ㄙㄨㄛˇ|ㄧˇ)',
      '如果(ㄖㄨˊ|ㄍㄨㄛˇ)', '雖然(ㄙㄨㄟ|ㄖㄢˊ)', '但是(ㄉㄢˋ|ㄕˋ)', '已經(ㄧˇ|ㄐㄧㄥ)',
      '這個(ㄓㄜˋ|ㄍㄜ˙/ㄍㄜˋ)', '什麼(ㄕㄜˊ/ㄕㄣˊ|ㄇㄜ˙)', '怎麼(ㄗㄣˇ|ㄇㄜ˙)', '為什麼(ㄨㄟˋ|ㄕㄜˊ/ㄕㄣˊ|ㄇㄜ˙)',
      '沒關係(ㄇㄟˊ|ㄍㄨㄢ|ㄒㄧ/ㄒㄧ˙)', '差不多(ㄔㄚ/ㄔㄚˋ|ㄅㄨˋ|ㄉㄨㄛ)', '沒問題(ㄇㄟˊ|ㄨㄣˋ|ㄊㄧˊ)', '一起看(ㄧ|ㄑㄧˇ|ㄎㄢˋ)',
    ],
    defaultCount: 30,
  },
  {
    id: 'sentences',
    title: '05 · 中文短句實戰',
    shortTitle: '短句實戰',
    badge: 'OS 注音推薦',
    description: '自然繁體中文句子，適合直讀盲打流暢度驗收，或切換到真實 OS 注音輸入法練習選字。',
    sentences: [
      {
        label: '分體鍵盤心得',
        items: parsePhraseList([
          '這(ㄓㄜˋ)', '把(ㄅㄚˇ)', '分體(ㄈㄣ|ㄊㄧˇ)', '鍵盤(ㄐㄧㄢˋ|ㄆㄢˊ)', '沒有(ㄇㄟˊ|ㄧㄡˇ)',
          '數字列(ㄕㄨˋ|ㄗˋ|ㄌㄧㄝˋ)', '所以(ㄙㄨㄛˇ|ㄧˇ)', '打(ㄉㄚˇ)', '注音(ㄓㄨˋ|ㄧㄣ)',
          '需要(ㄒㄩ|ㄧㄠˋ)', '習慣(ㄒㄧˊ|ㄍㄨㄢˋ)', '切層(ㄑㄧㄝ|ㄘㄥˊ)', '手勢(ㄕㄡˇ|ㄕˋ)',
        ]),
      },
      {
        label: '工程溝通',
        items: parsePhraseList([
          '我(ㄨㄛˇ)', '剛剛(ㄍㄤ|ㄍㄤ)', '已經(ㄧˇ|ㄐㄧㄥ)', '把(ㄅㄚˇ)', '這個(ㄓㄜˋ|ㄍㄜ˙)',
          '版本(ㄅㄢˇ|ㄅㄣˇ)', '的(ㄉㄜ˙)', '測試(ㄘㄜˋ|ㄕˋ)', '結果(ㄐㄧㄝˊ|ㄍㄨㄛˇ)',
          '整理(ㄓㄥˇ|ㄌㄧˇ)', '好了(ㄏㄠˇ|ㄌㄜ˙)', '等一下(ㄉㄥˇ|ㄧ|ㄒㄧㄚˋ)', '一起(ㄧ|ㄑㄧˇ)', '確認(ㄑㄩㄝˋ|ㄖㄣˋ)',
        ]),
      },
      {
        label: '異手切換口訣',
        items: parsePhraseList([
          '按住(ㄢˋ|ㄓㄨˋ)', '右手(ㄧㄡˋ|ㄕㄡˇ)', '切層(ㄑㄧㄝ|ㄘㄥˊ)', '打(ㄉㄚˇ)',
          '左手(ㄗㄨㄛˇ|ㄕㄡˇ)', '聲母(ㄕㄥ|ㄇㄨˇ)', '和(ㄏㄢˋ/ㄏㄜˊ)', '三四聲(ㄙㄢ|ㄙˋ|ㄕㄥ)',
          '左手(ㄗㄨㄛˇ|ㄕㄡˇ)', '切層(ㄑㄧㄝ|ㄘㄥˊ)', '打(ㄉㄚˇ)', '右手(ㄧㄡˋ|ㄕㄡˇ)', '韻母(ㄩㄣˋ|ㄇㄨˇ)',
        ]),
      },
      {
        label: '日常對話',
        items: parsePhraseList([
          '今天(ㄐㄧㄣ|ㄊㄧㄢ)', '下午(ㄒㄧㄚˋ|ㄨˇ)', '開完會(ㄎㄞ|ㄨㄢˊ|ㄏㄨㄟˋ)', '之後(ㄓ|ㄏㄡˋ)',
          '我們(ㄨㄛˇ|ㄇㄣ˙)', '可以(ㄎㄜˇ|ㄧˇ)', '去(ㄑㄩˋ)', '喝杯(ㄏㄜ|ㄅㄟ)', '咖啡(ㄎㄚ|ㄈㄟ)',
          '順便(ㄕㄨㄣˋ|ㄅㄧㄢˋ)', '討論(ㄊㄠˇ|ㄌㄨㄣˋ)', '接下來(ㄐㄧㄝ|ㄒㄧㄚˋ|ㄌㄞˊ)', '的(ㄉㄜ˙)', '安排(ㄢ|ㄆㄞˊ)',
        ]),
      },
      {
        label: '系統除錯',
        items: parsePhraseList([
          '目前(ㄇㄨˋ|ㄑㄧㄢˊ)', '看起來(ㄎㄢˋ|ㄑㄧˇ|ㄌㄞˊ)', '主要(ㄓㄨˇ|ㄧㄠˋ)', '的(ㄉㄜ˙)',
          '問題(ㄨㄣˋ|ㄊㄧˊ)', '發生(ㄈㄚ|ㄕㄥ)', '在(ㄗㄞˋ)', '資料(ㄗ|ㄌㄧㄠˋ)', '轉換(ㄓㄨㄢˇ|ㄏㄨㄢˋ)',
          '的(ㄉㄜ˙)', '步驟(ㄅㄨˋ|ㄗㄡˋ)', '我們(ㄨㄛˇ|ㄇㄣ˙)', '先(ㄒㄧㄢ)', '寫(ㄒㄧㄝˇ)', '單元測試(ㄉㄢ|ㄩㄢˊ|ㄘㄜˋ|ㄕˋ)',
        ]),
      },
      {
        label: '手感養成',
        items: parsePhraseList([
          '每天(ㄇㄟˇ|ㄊㄧㄢ)', '花(ㄏㄨㄚ)', '十分鐘(ㄕˊ|ㄈㄣ|ㄓㄨㄥ)', '練習(ㄌㄧㄢˋ|ㄒㄧˊ)',
          '中排(ㄓㄨㄥ|ㄆㄞˊ)', '數字(ㄕㄨˋ|ㄗˋ)', '與(ㄩˇ)', '聲調(ㄕㄥ|ㄉㄧㄠˋ)',
          '肌肉記憶(ㄐㄧ|ㄖㄡˋ|ㄐㄧˋ|ㄧˋ)', '很快(ㄏㄣˇ|ㄎㄨㄞˋ)', '就會(ㄐㄧㄡˋ|ㄏㄨㄟˋ)', '自然(ㄗˋ|ㄖㄢˊ)', '流暢(ㄌㄧㄡˊ|ㄔㄤˋ)',
        ]),
      },
    ],
  },
  {
    id: 'weak-keys',
    title: '06 · 弱點特訓',
    shortTitle: '弱點特訓',
    badge: '動態生成',
    description: '依據你的即時延遲與錯誤率統計，自動挑選最慢或最容易按錯的注音符號加強訓練。',
    dynamic: true,
  },
];

// Build an index of every verified character & word from the curriculum plus common extras
// so Custom Text Mode can convert user-pasted Traditional Chinese passages accurately.
const EXTRA_COMMON_CHARS = {
  '一': 'ㄧ', '二': 'ㄦˋ', '三': 'ㄙㄢ', '四': 'ㄙˋ', '五': 'ㄨˇ', '六': 'ㄌㄧㄡˋ', '七': 'ㄑㄧ', '八': 'ㄅㄚ', '九': 'ㄐㄧㄡˇ', '十': 'ㄕˊ',
  '百': 'ㄅㄞˇ', '千': 'ㄑㄧㄢ', '萬': 'ㄨㄢˋ', '零': 'ㄌㄧㄥˊ', '個': 'ㄍㄜ˙', '位': 'ㄨㄟˋ', '次': 'ㄘˋ', '年': 'ㄋㄧㄢˊ', '月': 'ㄩㄝˋ', '日': 'ㄖˋ',
  '人': 'ㄖㄣˊ', '大': 'ㄉㄚˋ', '小': 'ㄒㄧㄠˇ', '中': 'ㄓㄨㄥ', '上': 'ㄕㄤˋ', '下': 'ㄒㄧㄚˋ', '左': 'ㄗㄨㄛˇ', '右': 'ㄧㄡˋ', '前': 'ㄑㄧㄢˊ', '後': 'ㄏㄡˋ',
  '裡': 'ㄌㄧˇ', '外': 'ㄨㄞˋ', '內': 'ㄋㄟˋ', '多': 'ㄉㄨㄛ', '少': 'ㄕㄠˇ', '高': 'ㄍㄠ', '低': 'ㄉㄧ', '長': 'ㄔㄤˊ', '短': 'ㄉㄨㄢˇ', '快': 'ㄎㄨㄞˋ',
  '慢': 'ㄇㄢˋ', '新': 'ㄒㄧㄣ', '舊': 'ㄐㄧㄡˋ', '好': 'ㄏㄠˇ', '壞': 'ㄏㄨㄞˋ', '對': 'ㄉㄨㄟˋ', '錯': 'ㄘㄨㄛˋ', '真': 'ㄓㄣ', '假': 'ㄐㄧㄚˇ', '正': 'ㄓㄥˋ',
  '不': 'ㄅㄨˋ', '無': 'ㄨˊ', '非': 'ㄈㄟ', '別': 'ㄅㄧㄝˊ', '只': 'ㄓˇ', '還': 'ㄏㄞˊ', '又': 'ㄧㄡˋ', '再': 'ㄗㄞˋ', '更': 'ㄍㄥˋ', '最': 'ㄗㄨㄟˋ',
  '太': 'ㄊㄞˋ', '很': 'ㄏㄣˇ', '超': 'ㄔㄠ', '蠻': 'ㄇㄢˊ', '跟': 'ㄍㄣ', '和': 'ㄏㄢˋ', '與': 'ㄩˇ', '或': 'ㄏㄨㄛˋ', '及': 'ㄐㄧˊ', '於': 'ㄩˊ',
  '從': 'ㄘㄨㄥˊ', '到': 'ㄉㄠˋ', '向': 'ㄒㄧㄤˋ', '往': 'ㄨㄤˇ', '把': 'ㄅㄚˇ', '被': 'ㄅㄟˋ', '讓': 'ㄖㄤˋ', '給': 'ㄍㄟˇ', '看': 'ㄎㄢˋ', '聽': 'ㄊㄧㄥ',
  '說': 'ㄕㄨㄛ', '讀': 'ㄉㄨˊ', '寫': 'ㄒㄧㄝˇ', '想': 'ㄒㄧㄤˇ', '找': 'ㄓㄠˇ', '用': 'ㄩㄥˋ', '做': 'ㄗㄨㄛˋ', '作': 'ㄗㄨㄛˋ', '吃': 'ㄔ', '喝': 'ㄏㄜ',
  '睡': 'ㄕㄨㄟˋ', '走': 'ㄗㄡˇ', '跑': 'ㄆㄠˇ', '坐': 'ㄗㄨㄛˋ', '站': 'ㄓㄢˋ', '拿': 'ㄋㄚˊ', '放': 'ㄈㄤˋ', '送': 'ㄙㄨㄥˋ', '買': 'ㄇㄞˇ', '賣': 'ㄇㄞˋ',
  '學': 'ㄒㄩㄝˊ', '教': 'ㄐㄧㄠ', '問': 'ㄨㄣˋ', '答': 'ㄉㄚˊ', '幫': 'ㄅㄤ', '等': 'ㄉㄥˇ', '選': 'ㄒㄩㄢˇ', '按': 'ㄢˋ', '打': 'ㄉㄚˇ', '開': 'ㄎㄞ',
  '關': 'ㄍㄨㄢ', '進': 'ㄐㄧㄣˋ', '出': 'ㄔㄨ', '回': 'ㄏㄨㄟˊ', '過': 'ㄍㄨㄛˋ', '起': 'ㄑㄧˇ', '來': 'ㄌㄞˊ', '去': 'ㄑㄩˋ', '能': 'ㄋㄥˊ', '會': 'ㄏㄨㄟˋ',
  '要': 'ㄧㄠˋ', '該': 'ㄍㄞ', '得': 'ㄉㄜ˙', '著': 'ㄓㄜ˙', '完': 'ㄨㄢˊ', '成': 'ㄔㄥˊ', '家': 'ㄐㄧㄚ', '國': 'ㄍㄨㄛˊ', '市': 'ㄕˋ', '地': 'ㄉㄧˋ',
  '方': 'ㄈㄤ', '天': 'ㄊㄧㄢ', '空': 'ㄎㄨㄥ', '風': 'ㄈㄥ', '雨': 'ㄩˇ', '水': 'ㄕㄨㄟˇ', '火': 'ㄏㄨㄛˇ', '山': 'ㄕㄢ', '海': 'ㄏㄞˇ', '路': 'ㄌㄨˋ',
  '車': 'ㄔㄜ', '機': 'ㄐㄧ', '書': 'ㄕㄨ', '字': 'ㄗˋ', '詞': 'ㄘˊ', '句': 'ㄐㄩˋ', '話': 'ㄏㄨㄚˋ', '事': 'ㄕˋ', '情': 'ㄑㄧㄥˊ', '意': 'ㄧˋ',
  '思': 'ㄙ', '心': 'ㄒㄧㄣ', '手': 'ㄕㄡˇ', '頭': 'ㄊㄡˊ', '眼': 'ㄧㄢˇ', '口': 'ㄎㄡˇ', '耳': 'ㄦˇ', '身': 'ㄕㄣ', '體': 'ㄊㄧˇ', '力': 'ㄌㄧˋ',
  '氣': 'ㄑㄧˋ', '點': 'ㄉㄧㄢˇ', '線': 'ㄒㄧㄢˋ', '面': 'ㄇㄧㄢˋ', '圖': 'ㄊㄨˊ', '表': 'ㄅㄧㄠˇ', '檔': 'ㄉㄤˇ', '案': 'ㄢˋ', '網': 'ㄨㄤˇ', '頁': 'ㄧㄝˋ',
  '碼': 'ㄇㄚˇ', '程': 'ㄔㄥˊ', '式': 'ㄕˋ', '軟': 'ㄖㄨㄢˇ', '硬': 'ㄧㄥˋ', '件': 'ㄐㄧㄢˋ', '版': 'ㄅㄢˇ', '本': 'ㄅㄣˇ', '層': 'ㄘㄥˊ', '鍵': 'ㄐㄧㄢˋ',
  '盤': 'ㄆㄢˊ', '指': 'ㄓˇ', '法': 'ㄈㄚˇ', '速': 'ㄙㄨˋ', '度': 'ㄉㄨˋ', '誤': 'ㄨˋ', '確': 'ㄑㄩㄝˋ', '功': 'ㄍㄨㄥ', '失': 'ㄕ', '敗': 'ㄅㄞˋ',
  '始': 'ㄕˇ', '結': 'ㄐㄧㄝˊ', '束': 'ㄕㄨˋ', '繼': 'ㄐㄧˋ', '續': 'ㄒㄩˋ', '停': 'ㄊㄧㄥˊ', '止': 'ㄓˇ', '重': 'ㄔㄨㄥˊ', '複': 'ㄈㄨˋ', '簡': 'ㄐㄧㄢˇ',
  '單': 'ㄉㄢ', '雜': 'ㄗㄚˊ', '清': 'ㄑㄧㄥ', '楚': 'ㄔㄨˇ', '明': 'ㄇㄧㄥˊ', '白': 'ㄅㄞˊ', '容': 'ㄖㄨㄥˊ', '易': 'ㄧˋ', '困': 'ㄎㄨㄣˋ', '難': 'ㄋㄢˊ',
  '早': 'ㄗㄠˇ', '晚': 'ㄨㄢˇ', '今': 'ㄐㄧㄣ', '昨': 'ㄗㄨㄛˊ', '每': 'ㄇㄟˇ', '各': 'ㄍㄜˋ', '全': 'ㄑㄩㄢˊ', '部': 'ㄅㄨˋ', '分': 'ㄈㄣ', '些': 'ㄒㄧㄝ',
  '種': 'ㄓㄨㄥˇ', '樣': 'ㄧㄤˋ', '步': 'ㄅㄨˋ', '段': 'ㄉㄨㄢˋ', '篇': 'ㄆㄧㄢ', '章': 'ㄓㄤ', '公': 'ㄍㄨㄥ', '司': 'ㄙ', '團': 'ㄊㄨㄢˊ', '隊': 'ㄉㄨㄟˋ',
  '工': 'ㄍㄨㄥ', '議': 'ㄧˋ', '報': 'ㄅㄠˋ', '告': 'ㄍㄠˋ', '計': 'ㄐㄧˋ', '畫': 'ㄏㄨㄚˋ', '目': 'ㄇㄨˋ', '標': 'ㄅㄧㄠ', '專': 'ㄓㄨㄢ', '需': 'ㄒㄩ',
  '求': 'ㄑㄧㄡˊ', '規': 'ㄍㄨㄟ', '格': 'ㄍㄜˊ', '品': 'ㄆㄧㄣˇ', '質': 'ㄓˊ', '效': 'ㄒㄧㄠˋ', '優': 'ㄧㄡ', '化': 'ㄏㄨㄚˋ', '修': 'ㄒㄧㄡ', '改': 'ㄍㄞˇ',
  '增': 'ㄗㄥ', '加': 'ㄐㄧㄚ', '刪': 'ㄕㄢ', '除': 'ㄔㄨˊ', '保': 'ㄅㄠˇ', '留': 'ㄌㄧㄡˊ', '存': 'ㄘㄨㄣˊ', '取': 'ㄑㄩˇ', '傳': 'ㄔㄨㄢˊ', '接': 'ㄐㄧㄝ',
  '收': 'ㄕㄡ', '連': 'ㄌㄧㄢˊ', '顯': 'ㄒㄧㄢˇ', '示': 'ㄕˋ', '隱': 'ㄧㄣˇ', '藏': 'ㄘㄤˊ', '搜': 'ㄙㄡ', '尋': 'ㄒㄩㄣˊ', '比': 'ㄅㄧˇ', '較': 'ㄐㄧㄠˋ',
  '排': 'ㄆㄞˊ', '序': 'ㄒㄩˋ', '濾': 'ㄌㄩˋ', '統': 'ㄊㄨㄥˇ', '監': 'ㄐㄧㄢ', '控': 'ㄎㄨㄥˋ', '警': 'ㄐㄧㄥˇ', '安': 'ㄢ', '裝': 'ㄓㄨㄤ', '執': 'ㄓˊ',
  '行': 'ㄒㄧㄥˊ', '編': 'ㄅㄧㄢ', '譯': 'ㄧˋ', '署': 'ㄕㄨˇ', '運': 'ㄩㄣˋ', '算': 'ㄙㄨㄢˋ', '記': 'ㄐㄧˋ', '憶': 'ㄧˋ', '晶': 'ㄐㄧㄥ', '片': 'ㄆㄧㄢˋ',
  '核': 'ㄏㄜˊ', '架': 'ㄐㄧㄚˋ', '構': 'ㄍㄡˋ', '模': 'ㄇㄛˊ', '擬': 'ㄋㄧˇ', '評': 'ㄆㄧㄥˊ', '估': 'ㄍㄨ', '驗': 'ㄧㄢˋ', '證': 'ㄓㄥˋ', '微': 'ㄨㄟˊ',
  '調': 'ㄊㄧㄠˊ', '參': 'ㄘㄢ', '數': 'ㄕㄨˋ', '流': 'ㄌㄧㄡˊ', '環': 'ㄏㄨㄢˊ', '境': 'ㄐㄧㄥˋ', '具': 'ㄐㄩˋ', '腳': 'ㄐㄧㄠˇ', '令': 'ㄌㄧㄥˋ', '終': 'ㄓㄨㄥ',
  '端': 'ㄉㄨㄢ', '視': 'ㄕˋ', '窗': 'ㄔㄨㄤ', '介': 'ㄐㄧㄝˋ', '顏': 'ㄧㄢˊ', '色': 'ㄙㄜˋ', '光': 'ㄍㄨㄤ', '亮': 'ㄌㄧㄤˋ', '暗': 'ㄢˋ', '黑': 'ㄏㄟ',
  '紅': 'ㄏㄨㄥˊ', '藍': 'ㄌㄢˊ', '綠': 'ㄌㄩˋ', '黃': 'ㄏㄨㄤˊ', '灰': 'ㄏㄨㄟ', '暖': 'ㄋㄨㄢˇ', '冷': 'ㄌㄥˇ', '感': 'ㄍㄢˇ', '覺': 'ㄐㄩㄝˊ', '喜': 'ㄒㄧˇ',
  '歡': 'ㄏㄨㄢ', '順': 'ㄕㄨㄣˋ', '暢': 'ㄔㄤˋ', '舒': 'ㄕㄨ', '服': 'ㄈㄨˊ', '習': 'ㄒㄧˊ', '慣': 'ㄍㄨㄢˋ', '熟': 'ㄕㄨˊ', '悉': 'ㄒㄧ', '掌': 'ㄓㄤˇ',
  '握': 'ㄨㄛˋ', '提': 'ㄊㄧˊ', '升': 'ㄕㄥ', '穩': 'ㄨㄣˇ', '定': 'ㄉㄧㄥˋ', '準': 'ㄓㄨㄣˇ', '自': 'ㄗˋ', '由': 'ㄧㄡˊ', '輕': 'ㄑㄧㄥ', '鬆': 'ㄙㄨㄥ',
  '這': 'ㄓㄜˋ', '那': 'ㄋㄚˋ', '哪': 'ㄋㄚˇ', '誰': 'ㄕㄟˊ', '怎': 'ㄗㄣˇ', '麼': 'ㄇㄜ˙', '什': 'ㄕㄜˊ', '為': 'ㄨㄟˋ', '因': 'ㄧㄣ', '所': 'ㄙㄨㄛˇ',
  '然': 'ㄖㄢˊ', '而': 'ㄦˊ', '且': 'ㄑㄧㄝˇ', '並': 'ㄅㄧㄥˋ', '但': 'ㄉㄢˋ', '卻': 'ㄑㄩㄝˋ', '雖': 'ㄙㄨㄟ', '若': 'ㄖㄨㄛˋ', '如': 'ㄖㄨˊ', '果': 'ㄍㄨㄛˇ',
  '即': 'ㄐㄧˊ', '使': 'ㄕˇ', '就': 'ㄐㄧㄡˋ', '才': 'ㄘㄞˊ', '都': 'ㄉㄡ', '也': 'ㄧㄝˇ', '已': 'ㄧˇ', '經': 'ㄐㄧㄥ', '剛': 'ㄍㄤ', '馬': 'ㄇㄚˇ',
  '立': 'ㄌㄧˋ', '刻': 'ㄎㄜˋ', '常': 'ㄔㄤˊ', '總': 'ㄗㄨㄥˇ', '是': 'ㄕˋ', '有': 'ㄧㄡˇ', '沒': 'ㄇㄟˊ', '在': 'ㄗㄞˋ', '了': 'ㄌㄜ˙', '嗎': 'ㄇㄚ˙',
  '呢': 'ㄋㄜ˙', '吧': 'ㄅㄚ˙', '啊': 'ㄚ˙', '喔': 'ㄛ˙', '呀': 'ㄧㄚ˙',
  '漢': 'ㄏㄢˋ', '語': 'ㄩˇ', '拼': 'ㄆㄧㄣ', '繁': 'ㄈㄢˊ', '查': 'ㄔㄚˊ', '詢': 'ㄒㄩㄣˊ', '織': 'ㄓ', '支': 'ㄓ', '持': 'ㄔˊ', '實': 'ㄕˊ',
  '際': 'ㄐㄧˋ', '操': 'ㄘㄠ', '訊': 'ㄒㄩㄣˋ', '器': 'ㄑㄧˋ', '解': 'ㄐㄧㄝˇ', '釋': 'ㄕˋ', '嘗': 'ㄔㄤˊ', '隨': 'ㄙㄨㄟˊ', '考': 'ㄎㄠˇ', '檢': 'ㄐㄧㄢˇ',
  '決': 'ㄐㄩㄝˊ', '均': 'ㄐㄩㄣ', '共': 'ㄍㄨㄥˋ', '輪': 'ㄌㄨㄣˊ', '推': 'ㄊㄨㄟ', '旅': 'ㄌㄩˇ', '省': 'ㄕㄥˇ', '略': 'ㄌㄩㄝˋ', '策': 'ㄘㄜˋ', '域': 'ㄩˋ',
  '允': 'ㄩㄣˇ', '永': 'ㄩㄥˇ', '擇': 'ㄗㄜˊ', '樂': 'ㄩㄝˋ', '護': 'ㄏㄨˋ', '邏': 'ㄌㄨㄛˊ', '輯': 'ㄐㄧˊ', '女': 'ㄋㄩˇ', '率': 'ㄌㄩˋ', '區': 'ㄑㄩ',
};

// Build unified character lookup table by harvesting all verified curriculum items + extras.
const CHAR_DICT = { ...EXTRA_COMMON_CHARS };
const ALL_VERIFIED_POOL = [];

for (const mod of CURRICULUM_MODULES) {
  if (mod.phrases) {
    const parsed = parsePhraseList(mod.phrases);
    parsed.forEach((it) => {
      if (!CHAR_DICT[it.char]) CHAR_DICT[it.char] = it.zhuyin;
      ALL_VERIFIED_POOL.push(it);
    });
  }
  if (mod.sentences) {
    mod.sentences.forEach((s) => {
      s.items.forEach((it) => {
        if (!CHAR_DICT[it.char]) CHAR_DICT[it.char] = it.zhuyin;
        ALL_VERIFIED_POOL.push(it);
      });
    });
  }
}

// Shuffle array using Fisher-Yates without mutating input.
function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generate a practice queue of character items for a given curriculum module.
 */
export function buildRoundItems(moduleId, telemetrySummary = null, sentenceIndex = null) {
  const mod = CURRICULUM_MODULES.find((m) => m.id === moduleId) || CURRICULUM_MODULES[0];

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
    return buildWeakKeyDrill(mod, telemetrySummary);
  }

  // Pick randomized phrases up to defaultCount characters without breaking mid-word.
  const shuffledPhrases = shuffle(mod.phrases);
  const items = [];
  for (const phrase of shuffledPhrases) {
    const parsed = parsePhraseList([phrase]);
    if (items.length + parsed.length > mod.defaultCount && items.length >= 12) {
      break;
    }
    items.push(...parsed);
  }
  return {
    module: mod,
    subtitle: `${mod.title} · 共 ${items.length} 字`,
    items,
  };
}

/**
 * Build an adaptive drill targeting the user's slowest or most error-prone Zhuyin symbols.
 */
function buildWeakKeyDrill(mod, telemetrySummary) {
  const weakSymbols = (telemetrySummary?.weakSymbols || []).slice(0, 6).map((w) => w.symbol);
  // Fall back to core Layer-1 bottlenecks when no telemetry exists yet.
  const targets = weakSymbols.length > 0
    ? weakSymbols
    : ['ㄅ', 'ㄉ', 'ㄓ', 'ˇ', 'ˋ', 'ˊ', '˙', 'ㄚ', 'ㄞ', 'ㄢ', 'ㄦ'];

  // Deduplicate verified phrases from modules 01-04 and score them by weak-symbol density.
  const candidatePhrases = [];
  for (const m of CURRICULUM_MODULES) {
    if (m.phrases) candidatePhrases.push(...m.phrases);
  }
  const uniquePhrases = Array.from(new Set(candidatePhrases));

  const scored = uniquePhrases.map((raw) => {
    const items = parsePhraseList([raw]);
    let hits = 0;
    for (const it of items) {
      const z = it.zhuyin;
      for (const sym of targets) {
        if (sym === 'ˉ') {
          if (!/[ˊˇˋ˙]/.test(z)) hits += 1;
        } else if (z.includes(sym)) {
          hits += 1;
        }
      }
    }
    return { raw, items, score: hits / items.length + Math.random() * 0.15 };
  });

  scored.sort((a, b) => b.score - a.score);
  const items = [];
  for (const entry of scored) {
    if (items.length + entry.items.length > 26 && items.length >= 14) break;
    items.push(...entry.items);
  }

  const labelSyms = targets.slice(0, 6).map((s) => (s === 'ˉ' ? '一聲' : s)).join(' ');
  return {
    module: mod,
    subtitle: weakSymbols.length > 0
      ? `弱項鎖定：${labelSyms}`
      : `預設 Layer 1 重點：${labelSyms}`,
    items,
  };
}

/**
 * Convert user-pasted Traditional Chinese text into practice items using CHAR_DICT.
 * Returns { items, skippedChars } so UI can notify about any unrecognized characters.
 */
export function buildCustomTextItems(rawText) {
  const items = [];
  const skipped = [];
  for (const ch of Array.from(rawText.trim())) {
    if (/\s/.test(ch)) continue;
    // Skip common punctuation automatically in Direct Mode.
    if (/[，。、？！：；「」『』（）(),.!?;:'"\-—…]/.test(ch)) continue;
    if (CHAR_DICT[ch]) {
      items.push({ char: ch, zhuyin: CHAR_DICT[ch], alts: [], wordEnd: false });
    } else if (/[\u4E00-\u9FFF]/.test(ch)) {
      skipped.push(ch);
    }
  }
  return { items, skipped: Array.from(new Set(skipped)) };
}
