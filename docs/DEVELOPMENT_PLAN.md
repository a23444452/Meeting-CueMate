# Meeting CueMate 開發計畫

> 版本：v0.2 · 日期：2026-11-28
>
> v0.2 決策：MVP 以 **Windows** 為主（公司筆電）；LLM 透過**公司 Gateway** 使用 Claude 與 OpenAI 模型。
>
> v0.3：Gateway 設定對齊 PPT_Generator 專案：OpenAI 相容介面 `{base}/chat/completions`＋Bearer（base 填到 `/v1`），Claude 走 `{base}/v1/messages`＋x-api-key；沿用 `LLM_BASE_URL`／`LLM_API_KEY`／`LLM_MODEL` 環境變數；失敗時最多重試 3 次（1 秒、2 秒退避）。Phase 1 實作完成。

Meeting CueMate 是一個桌面端的即時 AI 會議助理：在線上會議中即時轉錄、依據上下文提供建議與參考答案、會後產出摘要與待辦事項，並提供面試練習／教練模式。

## 0. 定位與使用原則

- **公開、經同意的使用情境**：CueMate 定位為生產力與學習工具，適用於團隊會議、客戶會議、課程、以及面試「練習」。錄音與轉錄前應取得其他與會者同意，並遵守當地法規（例如台灣《通訊保障及監察法》、GDPR、美國各州雙方同意錄音法）及各平台／考試／面試方的規則。
- **不做隱匿功能**：本專案不規劃「對螢幕分享隱形」、「偽裝行程名稱」、「規避監考或偵測」等功能。視窗為一般視窗，並提供清楚的「錄音中」狀態指示。
- **螢幕分享時的實務做法**：想讓自己的提示不出現在分享畫面上，用一般的分享設定即可做到：
  1. 在 Teams / Zoom / Meet 中選擇「分享單一視窗」（例如簡報或瀏覽器），而不是「分享整個螢幕」，CueMate 視窗就不會被分享出去。
  2. 若有第二台螢幕，把 CueMate 放在不分享的那台螢幕上。
  3. CueMate 提供「精簡模式」：小尺寸置頂面板，只顯示最新幾則提示，方便放在畫面角落或副螢幕。
- **隱私優先**：預設資料存於本機；雲端 API 僅送出必要的文字片段；使用者可隨時刪除會議紀錄。

## 1. 參考專案分析（natively-cluely-ai-assistant）

僅參考其**架構思路**，不複製程式碼（該專案為 Personal Use Source 授權，與本 repo 的 Apache-2.0 不相容）。

| 面向 | 參考專案做法 | CueMate 取用方式 |
|---|---|---|
| 桌面框架 | Electron + React + Vite + TypeScript + Tailwind | 採用相同技術組合，生態成熟、跨 macOS/Windows |
| 音訊擷取 | Rust 原生模組（napi）擷取系統音訊與麥克風，零拷貝傳給 JS | MVP 先用現成方案，Phase 3 再評估 Rust 原生模組 |
| 雙聲道 | 系統音訊（對方）與麥克風（自己）分開處理 | 採用，用來做簡易說話者區分（我／對方） |
| STT | 本機 Whisper/Parakeet（ONNX）＋雲端 STT 可選 | 雲端串流 STT 先行，本機 Whisper 為第二階段 |
| LLM | 多供應商（OpenAI、Claude、Gemini、Ollama…） | 抽象 Provider 介面，MVP 透過公司 Gateway 支援 Claude 與 OpenAI |
| 上下文 | 滾動上下文視窗＋自訂筆記注入 prompt | 採用 |
| 記憶 / RAG | SQLite + sqlite-vec 本機向量檢索；PDF/DOCX/TXT 參考檔 | 採用 |
| 模式 | 多種 persona（技術面試、業務、講座…）各自 prompt 與筆記範本 | 採用「模式」設計，但面試定位為練習／教練 |

## 2. 核心功能

1. **即時轉錄**：系統音訊＋麥克風，雙聲道標記「我／對方」，中英混合。
2. **情境建議與答案**：依滾動上下文＋參考文件，偵測問題並提供重點提示、參考回答、追問建議；使用者按快捷鍵或按鈕觸發（MVP 不做自動回答）。
3. **會議摘要**：會後產出摘要、決議、待辦事項（負責人、期限），可匯出 Markdown。
4. **文件 / RAG 上下文**：上傳 PDF、DOCX、TXT、Markdown，切塊向量化後於回答時檢索引用，並標示來源。
5. **面試練習／教練模式**：AI 扮演面試官出題（可依職缺 JD、履歷客製），使用者口頭作答，系統即時轉錄並於每題後給予回饋（STAR 結構、清晰度、贅詞、時間控制），練習結束產出評分報告。
6. **會議歷史與搜尋**：本機儲存所有會議，支援全文與語意搜尋（例如「上週關於 API 的討論」）。

## 3. 系統架構

```
┌──────────────────────── Electron App ────────────────────────┐
│  Renderer (React)                                             │
│   ├─ 助理面板：即時字幕 / 建議卡片 / 快捷操作                  │
│   ├─ Dashboard：會議歷史、搜尋、文件庫、設定                  │
│   └─ 練習模式 UI：題目、作答計時、回饋                         │
│                    ▲ IPC (typed, contextBridge)               │
│  Main Process (Node/TS)                                       │
│   ├─ AudioService   ─ 麥克風 + 系統音訊 → PCM 16k chunks       │
│   ├─ STTService     ─ Provider: Deepgram / OpenAI / Whisper   │
│   ├─ ContextEngine  ─ 滾動逐字稿視窗、問題偵測、prompt 組裝     │
│   ├─ LLMService     ─ Provider: Claude / OpenAI / Gemini / Ollama│
│   ├─ RAGService     ─ 文件解析、切塊、embedding、檢索          │
│   ├─ SummaryService ─ 會後摘要 / 待辦抽取                       │
│   └─ Storage        ─ SQLite + sqlite-vec；金鑰存 OS Keychain  │
└───────────────────────────────────────────────────────────────┘
```

**資料流（即時建議）**：音訊 chunk → STT 串流（partial/final）→ ContextEngine 累積最近 N 分鐘逐字稿 → 使用者觸發 → RAG 檢索 top-k 片段 → 組裝 prompt（模式 system prompt＋自訂筆記＋逐字稿＋文件片段）→ LLM 串流 → 建議卡片逐字顯示。

**延遲目標**：STT final 結果 < 1 秒；觸發到首字 < 1.5 秒。

## 4. 技術選型

| 類別 | 選擇 | 備註 |
|---|---|---|
| 語言 | TypeScript（strict） | Phase 3 可能加入 Rust 原生音訊模組 |
| 桌面 | Electron + electron-vite | electron-builder 打包、自動更新 |
| UI | React + Tailwind + shadcn/ui；狀態用 Zustand | |
| 音訊擷取 | **Windows（MVP）**：WASAPI loopback 擷取系統音訊（Electron `desktopCapturer` + `getDisplayMedia` loopback 音訊）；麥克風用 getUserMedia。macOS：ScreenCaptureKit（延後） | Phase 1 先驗證 Electron 內建 loopback，不足再評估原生模組 |
| STT | 雲端串流：Deepgram 或 OpenAI Realtime 轉錄；本機：whisper.cpp / faster-whisper | 中文需實測準確率，Phase 1 做 PoC 比較 |
| LLM | Provider 抽象層；Claude（Anthropic Messages API 格式）與 OpenAI（Chat Completions 格式），皆走公司 Gateway | Base URL、API 金鑰、模型名稱皆可在設定頁調整；串流輸出；Ollama 延後 |
| Embedding | 雲端（OpenAI / Voyage）或本機（bge-m3，多語） | |
| 儲存 | better-sqlite3 + sqlite-vec | 會議、逐字稿、文件、向量同庫 |
| 文件解析 | pdf.js / pdf-parse、mammoth（DOCX） | |
| 金鑰 | keytar / Electron safeStorage | 不明文寫入設定檔 |
| 測試 | Vitest（單元）、Playwright（E2E） | |
| CI | GitHub Actions：lint、typecheck、test、打包 | |

## 5. 專案結構

採用 electron-vite 的慣例目錄：

```
meeting-cuemate/
├─ src/
│  ├─ main/             # Electron main process
│  │  ├─ settings/      # 設定與加密金鑰儲存
│  │  ├─ llm/           # Gateway 請求（Claude / OpenAI）
│  │  └─ audio/ stt/ rag/ context/ summary/ db/   # 後續階段加入
│  ├─ preload/          # contextBridge，型別化 IPC
│  ├─ renderer/         # React UI（助理面板、歷史、練習、設定）
│  └─ shared/           # 共用型別
├─ prompts/             # 各模式 system prompt 與筆記範本（Phase 2）
└─ docs/
```

## 6. 開發階段與里程碑

預估以 1 位全職開發者計算，可依實際投入調整。

### Phase 0：基礎建設（第 1 週）
- 建立 Electron + React + TS 專案骨架、ESLint/Prettier、Vitest、GitHub Actions（含 Windows runner）
- 設定頁：Claude / OpenAI 各自的 Gateway Base URL、API 金鑰、模型名稱；金鑰以 Electron `safeStorage`（Windows DPAPI）加密存放
- 「測試連線」按鈕：對 Gateway 發送一次簡短請求確認設定正確
- **里程碑 M0**：空殼 App 可在 Windows 開啟並成功連到公司 Gateway，CI 綠燈

### Phase 1：MVP — 即時轉錄＋手動建議（第 2～5 週）
- 麥克風＋系統音訊擷取（Windows）
- STT PoC：比較 2 家雲端 STT 的中英文準確率與延遲，選定一家
- 即時字幕面板（我／對方標記）
- ContextEngine 滾動視窗＋快捷鍵觸發「建議回答」「我該問什麼」「重點整理」
- LLM Provider 抽象層，透過公司 Gateway 支援 Claude + OpenAI
- 精簡模式面板（小尺寸、置頂、可拖曳）
- 錄音狀態指示與首次使用同意提示
- **里程碑 M1（MVP）**：可在真實 Google Meet／Zoom 會議中即時轉錄，並於 2 秒內給出建議

### Phase 2：會後摘要、歷史與文件 RAG（第 6～8 週）
- 會議結束自動產生摘要／決議／待辦，匯出 Markdown
- SQLite 會議歷史、全文搜尋
- 文件上傳、切塊、embedding、sqlite-vec 檢索，建議中標示引用來源
- 「模式」系統：一般會議、業務、課程、技術討論；可自訂 prompt
- **里程碑 M2**：會議結束 30 秒內產出摘要；回答可引用上傳文件

### Phase 3：面試練習／教練模式（第 9～11 週）
- 輸入職缺 JD／履歷，產生題庫（行為題、技術題、系統設計）
- AI 面試官（文字，選配 TTS 語音）出題，使用者口頭作答並即時轉錄
- 每題回饋：STAR 結構、內容完整度、贅詞統計、作答時間
- 練習報告與歷次進步追蹤
- **里程碑 M3**：完成一場 5 題模擬面試並取得評分報告

### Phase 4：本機化與效能（第 12～14 週）
- 本機 STT（whisper.cpp）與本機 LLM（Ollama），支援完全離線
- 評估 Rust 原生音訊模組以降低延遲與 CPU
- 語意搜尋跨會議提問（「上週誰提到 API 延期？」）
- **里程碑 M4**：離線模式可用；長時間（2 小時）會議穩定不崩潰

### Phase 5：打磨與發佈（第 15～16 週）
- Windows 安裝檔（NSIS）、程式碼簽章、自動更新
- macOS 支援（ScreenCaptureKit 音訊、公證）
- 匯出整合（Notion、Slack、Email 草稿）
- 使用文件、隱私說明
- **里程碑 M5**：v1.0 公開發佈

## 7. MVP 範圍界定

**包含**：Windows 10/11、雙聲道擷取、單一雲端 STT、透過公司 Gateway 的 Claude/OpenAI、即時字幕、快捷鍵觸發建議、精簡模式、基本設定、同意提示與錄音指示。

**不包含（延後）**：macOS 支援、本機模型、RAG、摘要、練習模式、自動回答、手機同步、第三方整合。

## 8. 風險與對策

| 風險 | 影響 | 對策 |
|---|---|---|
| 系統音訊擷取跨平台差異大 | 高 | MVP 只做 Windows（WASAPI loopback）；macOS 延後 |
| 公司 Gateway 規格不明（路徑、驗證標頭、是否支援串流） | 中 | Base URL 與驗證標頭可設定；Phase 0 用「測試連線」及早驗證 |
| 公司筆電權限限制（無法安裝、防毒攔截、麥克風權限） | 中 | 提供免安裝版（portable）；及早在公司筆電試裝 |
| STT 的資料外送需符合公司政策 | 中 | 確認公司是否有核可的 STT 服務；保留本機 Whisper 路線 |
| 中文／中英混合 STT 準確率 | 高 | 早期實測多家；支援自訂詞彙（人名、術語） |
| LLM 延遲與成本 | 中 | 串流輸出、限制上下文長度、可選較小模型 |
| 隱私與錄音法規 | 中 | 預設本機儲存、同意提示、可一鍵刪除 |
| 參考專案授權 | 中 | 只參考架構概念，不複製程式碼 |

## 9. 下一步

1. ~~確認優先平台~~ → Windows
2. ~~選定 LLM~~ → 公司 Gateway（Claude / OpenAI）；STT 供應商待 Phase 1 PoC 決定
3. ~~確認公司 Gateway 的 Base URL 格式與驗證方式~~ → 見 v0.3 說明
4. ~~Phase 0 專案骨架~~ → 完成
5. ~~Phase 1 即時轉錄＋手動建議~~ → 完成，待在公司筆電上實測
6. 確認公司 Gateway 是否提供語音轉文字（`/audio/transcriptions`）；若沒有，改評估其他核可的 STT 服務或本機 Whisper
