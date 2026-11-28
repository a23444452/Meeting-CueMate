import { useState } from 'react'
import type { AppSettings, AuthStyle, ProviderConfig, ProviderId } from '../../../shared/types'

interface Props {
  id: ProviderId
  label: string
  config: ProviderConfig
  onSaved(settings: AppSettings): void
}

export function ProviderForm({ id, label, config, onSaved }: Props) {
  const [baseUrl, setBaseUrl] = useState(config.baseUrl)
  const [model, setModel] = useState(config.model)
  const [authStyle, setAuthStyle] = useState<AuthStyle>(config.authStyle)
  const [apiKey, setApiKey] = useState('')
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    try {
      const next = await window.cuemate.updateProvider(id, {
        baseUrl,
        model,
        authStyle,
        ...(apiKey ? { apiKey } : {})
      })
      setApiKey('')
      onSaved(next)
      setStatus({ ok: true, text: '已儲存' })
    } catch (err) {
      setStatus({ ok: false, text: cleanIpcError(err) })
    } finally {
      setBusy(false)
    }
  }

  async function clearKey() {
    onSaved(await window.cuemate.updateProvider(id, { apiKey: '' }))
    setStatus({ ok: true, text: '已清除 API 金鑰' })
  }

  async function test() {
    setBusy(true)
    setStatus({ ok: true, text: '測試中…' })
    const r = await window.cuemate.testConnection(id)
    setStatus({ ok: r.ok, text: r.message })
    setBusy(false)
  }

  return (
    <section className="card">
      <h2>{label}</h2>
      <label>
        Gateway Base URL
        <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder={id === 'openai' ? 'https://<gateway>/v1' : 'https://<gateway>'} />
      </label>
      <label>
        模型名稱
        <input value={model} onChange={(e) => setModel(e.target.value)} />
      </label>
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
        <button disabled={busy} onClick={() => void save()}>儲存</button>
        <button disabled={busy} onClick={() => void test()}>測試連線</button>
        {config.hasApiKey && (
          <button disabled={busy} className="secondary" onClick={() => void clearKey()}>清除金鑰</button>
        )}
      </div>
      {status && <p className={status.ok ? 'ok' : 'err'}>{status.text}</p>}
    </section>
  )
}

/** Electron prefixes IPC errors with "Error invoking remote method '…': Error: ". */
function cleanIpcError(err: unknown): string {
  return String((err as Error).message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}
