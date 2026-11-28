import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { AppSettings, ProviderId, ProviderUpdate } from '../../shared/types'
import { DEFAULT_SETTINGS } from './defaults'

/** Encrypts secrets at rest. In the app this wraps Electron safeStorage (DPAPI on Windows). */
export interface SecretCipher {
  isAvailable(): boolean
  encrypt(plain: string): Buffer
  decrypt(data: Buffer): string
}

interface StoredFile {
  settings: AppSettings
  /** Encrypted API keys, base64 encoded. */
  secrets: Partial<Record<ProviderId, string>>
}

export class SettingsStore {
  private data: StoredFile

  constructor(
    private readonly filePath: string,
    private readonly cipher: SecretCipher
  ) {
    this.data = this.load()
  }

  getSettings(): AppSettings {
    return structuredClone(this.data.settings)
  }

  getApiKey(id: ProviderId): string | undefined {
    const enc = this.data.secrets[id]
    if (!enc) return undefined
    return this.cipher.decrypt(Buffer.from(enc, 'base64'))
  }

  setActiveProvider(id: ProviderId): AppSettings {
    this.data.settings.activeProvider = id
    this.save()
    return this.getSettings()
  }

  updateProvider(id: ProviderId, update: ProviderUpdate): AppSettings {
    // Validate everything before mutating, so a failed update leaves the settings untouched.
    const baseUrl = update.baseUrl !== undefined ? normalizeBaseUrl(update.baseUrl) : undefined
    const key = update.apiKey?.trim()
    if (key && !this.cipher.isAvailable()) {
      throw new Error('系統加密儲存不可用，無法安全保存 API 金鑰')
    }

    const p = this.data.settings.providers[id]
    if (baseUrl !== undefined) p.baseUrl = baseUrl
    if (update.model !== undefined) p.model = update.model.trim()
    if (update.authStyle !== undefined) p.authStyle = update.authStyle
    if (key !== undefined) {
      if (key === '') delete this.data.secrets[id]
      else this.data.secrets[id] = this.cipher.encrypt(key).toString('base64')
      p.hasApiKey = key !== ''
    }
    this.save()
    return this.getSettings()
  }

  private load(): StoredFile {
    const fresh: StoredFile = { settings: structuredClone(DEFAULT_SETTINGS), secrets: {} }
    let raw: string
    try {
      raw = readFileSync(this.filePath, 'utf-8')
    } catch {
      return fresh
    }
    try {
      const parsed = JSON.parse(raw) as Partial<StoredFile>
      const s = parsed.settings
      return {
        settings: {
          activeProvider: s?.activeProvider ?? fresh.settings.activeProvider,
          providers: {
            claude: { ...fresh.settings.providers.claude, ...s?.providers?.claude },
            openai: { ...fresh.settings.providers.openai, ...s?.providers?.openai }
          }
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
