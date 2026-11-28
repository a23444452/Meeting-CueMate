# Meeting CueMate

即時 AI 會議助理：會議中即時轉錄、依上下文提供建議與參考答案、會後摘要與待辦事項，並提供面試練習／教練模式。

開發計畫見 [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md)。本工具設計給公開、經與會者同意的使用情境。

## 目前進度：Phase 0

- Electron + React + TypeScript 專案骨架（electron-vite）
- 設定頁：Claude 與 OpenAI 各自的 Gateway Base URL、模型名稱、驗證方式、API 金鑰
- API 金鑰以 Electron `safeStorage` 加密（Windows 上使用 DPAPI），只存在 main process，不會傳到畫面端
- 「測試連線」：對 Gateway 送一次簡短請求，確認設定正確

## 開發

需求：Node.js 22+、Windows 10/11（主要目標平台）

```bash
npm install
npm run dev        # 開發模式啟動
npm test           # 單元測試
npm run lint       # ESLint
npm run typecheck  # TypeScript 型別檢查
npm run dist:win   # 打包 Windows 安裝檔與免安裝版
```

## 公司 Gateway 設定

| 欄位 | Claude | OpenAI |
|---|---|---|
| 請求路徑 | `{Base URL}/v1/messages`（Anthropic Messages API） | `{Base URL}/chat/completions`（Chat Completions） |
| 預設驗證 | `x-api-key` 標頭 | `Authorization: Bearer` |

若公司 Gateway 的驗證方式不同，可在設定頁切換「驗證方式」。

## 專案結構

```
src/
├─ main/        # Electron main process：設定儲存、LLM 請求
├─ preload/     # contextBridge，提供 window.cuemate API
├─ renderer/    # React UI
└─ shared/      # 共用型別
```
