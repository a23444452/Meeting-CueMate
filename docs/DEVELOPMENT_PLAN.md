# Meeting CueMate 開發計畫

> 版本：v0.1（草案）· 日期：2026-11-28

Meeting CueMate 是一個桌面端的即時 AI 會議助理：在線上會議中即時轉錄、依據上下文提供建議與參考答案、會後產出摘要與待辦事項，並提供面試練習／教練模式。

## 0. 定位與使用原則

- **公開、經同意的使用情境**：CueMate 定位為生產力與學習工具，適用於團隊會議、客戶會議、課程、以及面試「練習」。錄音與轉錄前應取得其他與會者同意，並遵守當地法規（例如台灣《通訊保障及監察法》、GDPR、美國各州雙方同意錄音法）及各平台／考試／面試方的規則。
- **不做隱匿功能**：本專案不規劃「對螢幕分享隱形」、「偽裝行程名稱」、「規避監考或偵測」等功能。視窗為一般視窗，並提供清楚的「錄音中」狀態指示。
- **隱私優先**：預設資料存於本機；雲端 API 僅送出必要的文字片段；使用者可隨時刪除會議紀錄。

## 1. 參考專案分析（natively-cluely-ai-assistant）

僅參考其**架構思路**，不複製程式碼（該專案為 Personal Use Source 授權，與本 repo 的 Apache-2.0 不相容）。

| 面向 | 參考專案做法 | CueMate 取用方式 |
|---|---|---|
| 桌面框架 | Electron + React + Vite + TypeScript + Tailwind | 採用相同技術組合，生態成熟、跨 macOS/Windows |
| 音訊擷取 | Rust 原生模組（napi）擷取系統音訊與麥克風，零拷貝傳給 JS | MVP 先用現成方案，Phase 3 再評估 Rust 原生模組 |
| 雙聲道 | 系統音訊（對方）與麥克風（自己）分開處理 | 採用，用來做簡易說話者區分（我／對方） |
| STT | 本機 Whisper/Parakeet（ONNX）＋雲端 STT 可選 | 雲端串流 STT 先行，本機 Whisper 為第二階段 |
| LLM | 多供應商（OpenAI、Claude、Gemini、Ollama…） | 抽象 Provider 介面，MVP 支援 1～2 家＋Ollama |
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
| 音訊擷取 | macOS：ScreenCaptureKit 系統音訊（macOS 13+）；Windows：WASAPI loopback；麥克風用 Web Audio / getUserMedia | 先評估 `electron` desktopCapturer 音訊與現成 npm 原生套件 |
| STT | 雲端串流：Deepgram 或 OpenAI Realtime 轉錄；本機：whisper.cpp / faster-whisper | 中文需實測準確率，Phase 1 做 PoC 比較 |
| LLM | Provider 抽象層；預設 Claude（claude-sonnet 系列）、OpenAI；本機 Ollama | 串流輸出、可設定模型 |
| Embedding | 雲端（OpenAI / Voyage）或本機（bge-m3，多語） | |
| 儲存 | better-sqlite3 + sqlite-vec | 會議、逐字稿、文件、向量同庫 |
| 文件解析 | pdf.js / pdf-parse、mammoth（DOCX） | |
| 金鑰 | keytar / Electron safeStorage | 不明文寫入設定檔 |
| 測試 | Vitest（單元）、Playwright（E2E） | |
| CI | GitHub Actions：lint、typecheck、test、打包 | |

## 5. 專案結構（規劃）

```
meeting-cuemate/
├─ electron/            # main process
│  ├─ audio/  stt/  llm/  rag/  context/  summary/  db/
│  └─ ipc/              # typed IPC handlers
├─ src/                 # renderer (React)
│  ├─ features/assistant  features/history  features/practice  features/settings
│  └─ components/
├─ prompts/             # 各模式 system prompt 與筆記範本
├─ docs/
└─ tests/
```

## 6. 開發階段與里程碑

預估以 1 位全職開發者計算，可依實際投入調整。

### Phase 0：基礎建設（第 1 週）
- 建立 Electron + React + TS 專案骨架、ESLint/Prettier、Vitest、GitHub Actions
- 設定頁與 API 金鑰安全儲存
- **里程碑 M0**：空殼 App 可在 macOS / Windows 開啟，CI 綠燈

### Phase 1：MVP — 即時轉錄＋手動建議（第 2～5 週）
- 麥克風＋系統音訊擷取（先 macOS，再 Windows）
- STT PoC：比較 2 家雲端 STT 的中英文準確率與延遲，選定一家
- 即時字幕面板（我／對方標記）
- ContextEngine 滾動視窗＋快捷鍵觸發「建議回答」「我該問什麼」「重點整理」
- LLM Provider 抽象層，支援 Claude + OpenAI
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
- 程式碼簽章、公證（macOS notarization）、自動更新
- 匯出整合（Notion、Slack、Email 草稿）
- 使用文件、隱私說明
- **里程碑 M5**：v1.0 公開發佈

## 7. MVP 範圍界定

**包含**：macOS 優先、雙聲道擷取、單一雲端 STT、Claude/OpenAI、即時字幕、快捷鍵觸發建議、基本設定、同意提示與錄音指示。

**不包含（延後）**：Windows 正式支援（Phase 1 後段）、本機模型、RAG、摘要、練習模式、自動回答、手機同步、第三方整合。

## 8. 風險與對策

| 風險 | 影響 | 對策 |
|---|---|---|
| 系統音訊擷取跨平台差異大 | 高 | Phase 1 先做 PoC；macOS 用 ScreenCaptureKit、Windows 用 WASAPI loopback |
| 中文／中英混合 STT 準確率 | 高 | 早期實測多家；支援自訂詞彙（人名、術語） |
| LLM 延遲與成本 | 中 | 串流輸出、限制上下文長度、可選較小模型 |
| 隱私與錄音法規 | 中 | 預設本機儲存、同意提示、可一鍵刪除 |
| 參考專案授權 | 中 | 只參考架構概念，不複製程式碼 |

## 9. 下一步

1. 確認 MVP 範圍與優先平台（macOS 或 Windows）
2. 選定預設 LLM 與 STT 供應商
3. 開始 Phase 0 專案骨架
