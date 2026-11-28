/** Shared types between main, preload and renderer. */

export type ProviderId = 'claude' | 'openai'

/** How the API key is sent to the gateway. */
export type AuthStyle = 'x-api-key' | 'bearer'

export interface ProviderConfig {
  /** Gateway base URL, e.g. https://gateway.example.com/anthropic */
  baseUrl: string
  model: string
  authStyle: AuthStyle
  /** True when an API key has been saved (the key itself never leaves the main process). */
  hasApiKey: boolean
}

export interface AppSettings {
  activeProvider: ProviderId
  providers: Record<ProviderId, ProviderConfig>
}

export interface ProviderUpdate {
  baseUrl?: string
  model?: string
  authStyle?: AuthStyle
  /** New API key; empty string clears it; undefined leaves it unchanged. */
  apiKey?: string
}

export interface ConnectionResult {
  ok: boolean
  status?: number
  message: string
  latencyMs?: number
}

export interface CueMateApi {
  getSettings(): Promise<AppSettings>
  updateProvider(id: ProviderId, update: ProviderUpdate): Promise<AppSettings>
  setActiveProvider(id: ProviderId): Promise<AppSettings>
  testConnection(id: ProviderId): Promise<ConnectionResult>
}
