import type { AppSettings, ProviderId } from '../../../shared/types'
import { ProviderForm } from './ProviderForm'
import { SttForm } from './SttForm'

const LABELS: Record<ProviderId, string> = { claude: 'Claude', openai: 'OpenAI' }

export function SettingsView({ settings, onChange }: { settings: AppSettings; onChange(s: AppSettings): void }) {
  return (
    <div>
      <p className="hint">
        設定公司 Gateway 的連線資訊。API 金鑰會以 Windows 系統加密（DPAPI）保存在本機。
        <br />
        OpenAI 相容介面填到 <code>/v1</code> 為止（不含 <code>/chat/completions</code>），驗證用 Bearer；Claude 填 Gateway
        根網址，程式會呼叫 <code>/v1/messages</code>，驗證用 x-api-key。
        <br />
        也可沿用 PPT_Generator 的環境變數 <code>LLM_BASE_URL</code>、<code>LLM_API_KEY</code>、<code>LLM_MODEL</code>
        ，會自動帶入 OpenAI 與語音轉文字的設定。
      </p>
      <section className="card">
        <h2>預設模型供應商</h2>
        {(Object.keys(LABELS) as ProviderId[]).map((id) => (
          <label key={id} className="radio">
            <input
              type="radio"
              name="active"
              checked={settings.activeProvider === id}
              onChange={() => void window.cuemate.setActiveProvider(id).then(onChange)}
            />
            {LABELS[id]}
          </label>
        ))}
      </section>
      {(Object.keys(LABELS) as ProviderId[]).map((id) => (
        <ProviderForm key={id} id={id} label={LABELS[id]} config={settings.providers[id]} onSaved={onChange} />
      ))}
      <SttForm config={settings.stt} onSaved={onChange} />
    </div>
  )
}
