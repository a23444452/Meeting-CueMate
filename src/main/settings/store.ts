import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type {
  AppSettings,
  EndpointConfig,
  EndpointUpdate,
  ProviderId,
  ProviderUpdate,
  SecretId,
  SttUpdate
} from '../../shared/types'
import { defaultsFromEnv, envKeyFor, type GatewayEnv } from './defaults'

/** Encrypts secrets at rest. In the app this wraps Electron safeStorage (DPAPI on Windows). */
export interface SecretCipher {
  isAvailable(): boolean
  encrypt(plain: string): Buffer
  decrypt(data: Buffer): string
}

interface StoredFile {
  settings: AppSettings
  /** Encrypted API keys, base64 encoded. */
  secrets: Partial<Record<SecretId, string>>
}

export class SettingsStore {
  private data: StoredFile

  constructor(
    private readonly filePath: string,
    private readonly cipher: SecretCipher,
    private readonly env: GatewayEnv = {}
  ) {
    this.data = this.load()
  }

  getSettings(): AppSettings {
    const s = structuredClone(this.data.settings)
    // A key is available when one was saved or LLM_API_KEY covers this endpoint.
    s.providers.claude.hasApiKey = this.hasKey('claude')
    s.providers.openai.hasApiKey = this.hasKey('openai')
    s.stt.hasApiKey = this.hasKey('stt')
    return s
  }

  /** The saved key, or LLM_API_KEY for the endpoints it covers. */
  getApiKey(id: SecretId): string | undefined {
    const enc = this.data.secrets[id]
    if (!enc) return envKeyFor(id, this.env)
    return this.cipher.decrypt(Buffer.from(enc, 'base64'))
  }

  private hasKey(id: SecretId): boolean {
    return Boolean(this.data.secrets[id]) || Boolean(envKeyFor(id, this.env))
  }

  setActiveProvider(id: ProviderId): AppSettings {
    this.data.settings.activeProvider = id
    this.save()
    return this.getSettings()
  }

  acknowledgeConsent(): AppSettings {
    this.data.settings.consentAcknowledged = true
    this.save()
    return this.getSettings()
  }

  updateProvider(id: ProviderId, update: ProviderUpdate): AppSettings {
    this.updateEndpoint(id, this.data.settings.providers[id], update)
    return this.getSettings()
  }

  updateStt(update: SttUpdate): AppSettings {
    const stt = this.data.settings.stt
    // Validate before any mutation, same as updateEndpoint.
    const language = update.language?.trim()
    if (language !== undefined && language !== '' && !/^[a-z]{2,3}$/i.test(language)) {
      throw new Error('語言代碼格式不正確，例如 zh、en')
    }
    this.updateEndpoint('stt', stt, update, () => {
      if (language !== undefined) stt.language = language.toLowerCase()
    })
    return this.getSettings()
  }

  /** Validates everything before mutating, so a failed update leaves the settings untouched. */
  private updateEndpoint(
    id: SecretId,
    target: EndpointConfig,
    update: EndpointUpdate,
    extra?: () => void
  ): void {
    const baseUrl = update.baseUrl !== undefined ? normalizeBaseUrl(update.baseUrl) : undefined
    const key = update.apiKey?.trim()
    if (key && !this.cipher.isAvailable()) {
      throw new Error('系統加密儲存不可用，無法安全保存 API 金鑰')
    }

    if (baseUrl !== undefined) target.baseUrl = baseUrl
    if (update.model !== undefined) target.model = update.model.trim()
    if (update.authStyle !== undefined) target.authStyle = update.authStyle
    if (key !== undefined) {
      if (key === '') delete this.data.secrets[id]
      else this.data.secrets[id] = this.cipher.encrypt(key).toString('base64')
    }
    extra?.()
    this.save()
  }

  private load(): StoredFile {
    const fresh: StoredFile = { settings: defaultsFromEnv(this.env), secrets: {} }
    let raw: string
    try {
      raw = readFileSync(this.filePath, 'utf-8')
    } catch {
      return fresh
    }
    try {
      const parsed = JSON.parse(raw) as Partial<StoredFile>
      const s = parsed.settings
      const d = fresh.settings
      return {
        settings: {
          activeProvider: s?.activeProvider ?? d.activeProvider,
          providers: {
            claude: { ...d.providers.claude, ...s?.providers?.claude },
            openai: { ...d.providers.openai, ...s?.providers?.openai }
          },
          stt: { ...d.stt, ...s?.stt },
          consentAcknowledged: s?.consentAcknowledged ?? false
        },
        secrets: parsed.secrets ?? {}
      }
    } catch {
      return fresh
    }
  }

  private save(): void {
    mkdirSync(dirname(this.filePath), { recursive: true })
    writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8')
  }
}

export function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '')
  if (trimmed === '') return trimmed
  const parsed = new URL(trimmed)
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Base URL 必須以 http:// 或 https:// 開頭')
  }
  return trimmed
}
