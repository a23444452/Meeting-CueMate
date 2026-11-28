# Meeting CueMate

即時 AI 會議助理：會議中即時轉錄、依上下文提供建議與參考答案、會後摘要與待辦事項，並提供面試練習／教練模式。

開發計畫見 [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md)。本工具設計給公開、經與會者同意的使用情境。

## 目前進度：Phase 1

- **即時轉錄**：同時擷取麥克風（我）與 Windows 系統音訊（對方，WASAPI loopback），依停頓切段後送到語音轉文字服務
- **AI 建議**：根據最近 10 分鐘的對話與「背景資料」，產生建議回答、可以提出的問題、重點整理，或直接提問；結果以串流方式即時顯示
- **快捷鍵**：`Ctrl+Shift+1` 建議回答、`Ctrl+Shift+2` 我該問什麼、`Ctrl+Shift+3` 重點整理、`Ctrl+Shift+M` 精簡模式
- **精簡模式**：小尺寸置頂面板，適合放在副螢幕或畫面角落
- **透明**：第一次錄音前提醒取得與會者同意；錄音時畫面與工作列標題都會顯示「● 錄音中」
- **設定**：Claude、OpenAI、語音轉文字各自的 Gateway Base URL、模型、驗證方式與 API 金鑰（DPAPI 加密）

> 螢幕分享時，在 Teams／Zoom 選擇「分享視窗」而非「分享整個螢幕」，或把 CueMate 放在不分享的螢幕上。
> 建議戴耳機，避免喇叭的聲音被麥克風重複收進來。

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

設定方式與 PPT_Generator 專案一致：

| 欄位 | Claude | OpenAI 相容 | 語音轉文字 |
|---|---|---|---|
| Base URL 範例 | `https://<gateway>` | `https://<gateway>/v1` | `https://<gateway>/v1` |
| 請求路徑 | `{Base URL}/v1/messages` | `{Base URL}/chat/completions` | `{Base URL}/audio/transcriptions` |
| 預設驗證 | `x-api-key` | `Authorization: Bearer` | `Authorization: Bearer` |

也可以沿用 PPT_Generator 的環境變數，第一次啟動時會自動帶入 OpenAI 與語音轉文字的設定（在設定頁儲存的值優先）：

```powershell
$env:LLM_BASE_URL = "https://<gateway>/v1"   # 不含 /chat/completions
$env:LLM_API_KEY  = "<key>"
$env:LLM_MODEL    = "<model>"
npm run dev
```

連線失敗時會自動重試最多 3 次（1 秒、2 秒退避）；金鑰錯誤（401/403）不重試。

## 專案結構

```
src/
├─ main/        # Electron main process：設定儲存、LLM 串流、語音轉文字、快捷鍵
├─ preload/     # contextBridge，提供 window.cuemate API
├─ renderer/    # React UI、音訊擷取與切段、提示詞組裝
└─ shared/      # 共用型別
```
