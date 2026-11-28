import { useState } from 'react'
import type { AppSettings, AuthStyle, SttConfig } from '../../../shared/types'

interface Props {
  config: SttConfig
  onSaved(settings: AppSettings): void
}

export function SttForm({ config, onSaved }: Props) {
  const [baseUrl, setBaseUrl] = useState(config.baseUrl)
  const [model, setModel] = useState(config.model)
  const [language, setLanguage] = useState(config.language)
  const [authStyle, setAuthStyle] = useState<AuthStyle>(config.authStyle)
  const [apiKey, setApiKey] = useState('')
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)

  async function save() {
    try {
      const next = await window.cuemate.updateStt({
        baseUrl,
        model,
        language,
        authStyle,
        ...(apiKey ? { apiKey } : {})
      })
      setApiKey('')
      onSaved(next)
      setStatus({ ok: true, text: '已儲存' })
    } catch (err) {
      setStatus({ ok: false, text: String((err as Error).message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') })
    }
  }

  return (
    <section className="card">
      <h2>語音轉文字（STT）</h2>
      <p className="hint">使用 OpenAI 相容的 <code>/audio/transcriptions</code> 介面，例如 whisper-1 或 gpt-4o-transcribe。</p>
      <label>
        Base URL
        <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://gateway.example.com/v1" />
      </label>
      <div className="row">
        <label>
          模型名稱
          <input value={model} onChange={(e) => setModel(e.target.value)} />
        </label>
        <label>
          語言代碼
          <input value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="zh" />
        </label>
      </div>
      <label>
        驗證方式
        <select value={authStyle} onChange={(e) => setAuthStyle(e.target.value as AuthStyle)}>
          <option value="x-api-key">x-api-key 標頭</option>
          <option value="bearer">Authorization: Bearer</option>
        </select>
      </label>
      <label>
        API 金鑰 {config.hasApiKey && <span className="badge">已設定</span>}
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={config.hasApiKey ? '留空表示不變更' : '輸入 API 金鑰'}
        />
      </label>
      <div className="actions">
        <button onClick={() => void save()}>儲存</button>
      </div>
      {status && <p className={status.ok ? 'ok' : 'err'}>{status.text}</p>}
    </section>
  )
}
