# Torabo 中文手勢練習 (`torabo-zhuyin-trainer`)

專為 **torabo-tsuki LP（M 尺寸 52 鍵無數字列）** ZMK 分體鍵盤設計的繁體中文打字練習網頁應用，支援 **標準大千注音** 與 **繁體漢語拼音** 雙方案，提供即時異手切層（`mo 1`）手勢弧線、十指指法提示與延遲統計。

零建置相依（純 HTML / CSS / ES Modules），可直接使用本機靜態伺服器或部署到 GitHub Pages。

## 主要功能

- **多鍵盤支援（7 款內建預設 + 通用自訂匯入）**：
  - 內建 **torabo-tsuki LP (M 52 / L 66)**、**MacBook / Mac ANSI (64)**、**HHKB (60)**、**標準 ANSI 60% (61)**、**Corne (42 鍵分體)**、**Sofle / Lily58 (58 鍵分體)**，頂欄下拉即可切換。
  - 支援分享網址參數 `?layout=<id>&scheme=zhuyin|pinyin`（如 `?layout=hhkb`、`?layout=corne-42`）給朋友一鍵開啟。
  - 內建通用匯入器：支援 **ZMK `.keymap`**（含 Home-Row Mods 與 `zmk,combos`）、**QMK / VIA / Vial `.json` / `.vil`**、自訂實體外觀 **`info.json` / `*_layouts.dtsi`**，以及公開 **GitHub ZMK Repo 一鍵抓取**。
- **1:1 鍵盤 SVG 與手勢引導**：自動判斷單體或左右分體底板與不等寬鍵帽，動態呈現 `mo 1` 異手切層弧線、Combo 同時按提示、下一鍵預告、十指指法圖與按鍵熱區圖。
- **標準大千注音模式**：
  - 預設引導「異手按住 `mo 1` + 中排 `A–;`」，亦可即時切換上排 `Q–P` 或雙排同顯。
  - 6 階段痛點課綱：聲調反射、Layer 1 聲韻（`ㄅㄉㄓㄚㄞㄢㄦ`）、雙層連擊、日常高頻詞、中文短句、弱點特訓。
  - 追蹤 **Layer 0 vs Layer 1 切層落差（`mo 1` penalty）** 與同欄記憶速查表。
- **繁體漢語拼音模式（專為注音使用者設計）**：
  - 7 階段課綱：`00 · 單符基礎`（37 個單注音→拼音，可篩選 21 聲母 / 16 介韻母）、聲母轉換（`j/q/x`、`zh/ch/sh/r`）、縮寫韻母（`iu/ui/un/ong`）、`ü/v` 與零聲母、日常高頻詞、繁體短句、弱點特訓。
  - **`隱藏拼音 ■` 主動回想模式**：以精確數量的黑色方塊暗示拼音字母數、零劇透關閉鍵盤高亮、每答對一碼即時翻牌，按 `?` 或連錯 2 次自動給單碼提示。
  - 注音→拼音橋接旁註、陷阱規則提示、詞尾 `Space` 模擬與 12 條對照表。
- **雙偵測模式 & 自訂擴充**：
  - **直讀鍵位（切英文）** 精準量測每鍵延遲；**OS 輸入法（含選字）** 實測真實系統注音/拼音組字與選字。
  - 支援 **自訂繁體中文文章** 與 **直接貼上新版 ZMK `keymap.keymap` 即時重算手勢**。

## 本機啟動

```bash
python3 -m http.server 8765
```

接著在瀏覽器開啟 `http://127.0.0.1:8765/`。

## GitHub Pages 部署

在 GitHub Repository 的 **Settings → Pages** 將 Source 設為 `Deploy from a branch`，Branch 選 `main`（`/ (root)`）即可免伺服器直接使用。

## Chrome 半透明鍵盤浮窗擴充功能（Cheatsheet Overlay）

本專案根目錄直接包含 Chrome Manifest V3 擴充功能（零建置，與網頁共用同一套 ZMK 解析器、預設配置與鍵盤 SVG），可在任意網頁顯示半透明且滑鼠可穿透的鍵盤速查浮窗：

1. 在 Chrome 開啟 `chrome://extensions/`，打開右上角 **開發人員模式（Developer mode）**。
2. 點選 **載入未封裝項目（Load unpacked）**，直接選擇整個 `torabo-zhuyin-trainer` 資料夾。
3. 開啟任意一般網頁即可看到浮窗，並可使用以下預設快捷鍵（可於 `chrome://extensions/shortcuts` 自訂）：
   - `Alt+Shift+K`（macOS：`Ctrl+Shift+K`）：顯示 / 隱藏浮窗
   - `Alt+Shift+L`（macOS：`Ctrl+Shift+L`）：依序檢視 `L0`–`L4`（包含 `Tri-layer` 同時亮起 `mo 1 + mo 2`）
   - `Alt+Shift+M`（macOS：`Ctrl+Shift+M`）：切換 `注音+L1` / `英+L1` / `純注音` / `純英文`
   - `Alt+Shift+P`（macOS：`Ctrl+Shift+P`）：鎖定 / 解鎖完全滑鼠穿透（隱藏頂部細控制條）

## 資料驗證

```bash
python3 tests/verify_data.py
python3 tests/verify_extension.py
# 若要同時比對本地 ZMK keymap.keymap：
python3 tests/verify_data.py --keymap /path/to/config/keymap.keymap
```
