/** Shared types between main, preload and renderer. */

export type ProviderId = 'claude' | 'openai'
/** Every endpoint that has its own API key. */
export type SecretId = ProviderId | 'stt'

/** How the API key is sent to the gateway. */
export type AuthStyle = 'x-api-key' | 'bearer'

export interface EndpointConfig {
  /** Gateway base URL, e.g. https://gateway.example.com */
  baseUrl: string
  model: string
  authStyle: AuthStyle
  /** True when an API key has been saved (the key itself never leaves the main process). */
  hasApiKey: boolean
}

export type ProviderConfig = EndpointConfig

export interface SttConfig extends EndpointConfig {
  /** ISO-639-1 language hint, e.g. "zh". Empty lets the service detect it. */
  language: string
}

export interface AppSettings {
  activeProvider: ProviderId
  providers: Record<ProviderId, ProviderConfig>
  stt: SttConfig
  /** The user confirmed they will tell participants and get consent before recording. */
  consentAcknowledged: boolean
}

export interface EndpointUpdate {
  baseUrl?: string
  model?: string
  authStyle?: AuthStyle
  /** New API key; empty string clears it; undefined leaves it unchanged. */
  apiKey?: string
}
export type ProviderUpdate = EndpointUpdate
export interface SttUpdate extends EndpointUpdate {
  language?: string
}

export interface ConnectionResult {
  ok: boolean
  status?: number
  message: string
  latencyMs?: number
}

export type Speaker = 'me' | 'them'

export interface TranscriptEntry {
  id: string
  speaker: Speaker
  text: string
  /** Epoch ms when the audio segment started. */
  at: number
}

export interface TranscribeResult {
  ok: boolean
  text: string
  error?: string
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface LlmPrompt {
  system: string
  messages: ChatMessage[]
  maxTokens?: number
}

export type LlmEvent =
  | { requestId: string; type: 'delta'; text: string }
  | { requestId: string; type: 'done' }
  | { requestId: string; type: 'error'; message: string }

export type ShortcutAction = 'answer' | 'ask' | 'recap' | 'compact'

export interface CueMateApi {
  getSettings(): Promise<AppSettings>
  updateProvider(id: ProviderId, update: ProviderUpdate): Promise<AppSettings>
  setActiveProvider(id: ProviderId): Promise<AppSettings>
  updateStt(update: SttUpdate): Promise<AppSettings>
  acknowledgeConsent(): Promise<AppSettings>
  testConnection(id: ProviderId): Promise<ConnectionResult>

  /** Sends a 16 kHz mono WAV segment to the STT service. */
  transcribe(wav: ArrayBuffer, prompt: string): Promise<TranscribeResult>

  /** Starts a streaming completion; events arrive through onLlmEvent. */
  runLlm(requestId: string, prompt: LlmPrompt): Promise<void>
  cancelLlm(requestId: string): Promise<void>
  onLlmEvent(cb: (e: LlmEvent) => void): () => void

  onShortcut(cb: (action: ShortcutAction) => void): () => void
  setCompact(compact: boolean): Promise<void>
  setRecording(recording: boolean): Promise<void>
}
