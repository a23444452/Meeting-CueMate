import { useEffect, useState } from 'react'
import type { AppSettings, ProviderId } from '../../shared/types'
import { ProviderForm } from './ProviderForm'

const LABELS: Record<ProviderId, string> = { claude: 'Claude', openai: 'OpenAI' }

export function App() {
  const [settings, setSettings] = useState<AppSettings | null>(null)

  useEffect(() => {
    void window.cuemate.getSettings().then(setSettings)
  }, [])

  if (!settings) return <main className="page">載入中…</main>

  return (
    <main className="page">
      <h1>Meeting CueMate</h1>
      <p className="hint">設定公司 Gateway 的連線資訊。API 金鑰會以 Windows 系統加密（DPAPI）保存在本機。</p>

      <section className="card">
        <h2>預設模型供應商</h2>
        {(Object.keys(LABELS) as ProviderId[]).map((id) => (
          <label key={id} className="radio">
            <input
              type="radio"
              name="active"
              checked={settings.activeProvider === id}
              onChange={() => void window.cuemate.setActiveProvider(id).then(setSettings)}
            />
            {LABELS[id]}
          </label>
        ))}
      </section>

      {(Object.keys(LABELS) as ProviderId[]).map((id) => (
        <ProviderForm
          key={id}
          id={id}
          label={LABELS[id]}
          config={settings.providers[id]}
          onSaved={setSettings}
        />
      ))}
    </main>
  )
}
