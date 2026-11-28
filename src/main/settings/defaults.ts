import type { AppSettings, SecretId } from '../../shared/types'

/**
 * Gateway conventions (aligned with the PPT_Generator project):
 * - OpenAI-compatible: base URL like https://<gateway>/v1, calls {base}/chat/completions
 *   with Authorization: Bearer. Speech-to-text uses {base}/audio/transcriptions.
 * - Claude: base URL like https://<gateway>, calls {base}/v1/messages with x-api-key.
 * Every value can be changed on the settings page.
 */
export const DEFAULT_SETTINGS: AppSettings = {
  activeProvider: 'claude',
  providers: {
    claude: {
      baseUrl: 'https://api.anthropic.com',
      model: 'claude-sonnet-4-5',
      authStyle: 'x-api-key',
      hasApiKey: false
    },
    openai: {
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      authStyle: 'bearer',
      hasApiKey: false
    }
  },
  stt: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'whisper-1',
    language: 'zh',
    authStyle: 'bearer',
    hasApiKey: false
  },
  consentAcknowledged: false
}

/** Environment variables shared with PPT_Generator (LLM_BASE_URL, LLM_API_KEY, LLM_MODEL). */
export interface GatewayEnv {
  LLM_BASE_URL?: string
  LLM_API_KEY?: string
  LLM_MODEL?: string
}

/**
 * Builds first-run defaults. When the PPT_Generator variables are set, the
 * OpenAI-compatible provider and speech-to-text point at the same gateway.
 * Values the user saved on the settings page always win over these.
 */
export function defaultsFromEnv(env: GatewayEnv): AppSettings {
  const s = structuredClone(DEFAULT_SETTINGS)
  const base = env.LLM_BASE_URL?.trim().replace(/\/+$/, '')
  if (base) {
    s.providers.openai.baseUrl = base
    s.stt.baseUrl = base
  }
  if (env.LLM_MODEL?.trim()) s.providers.openai.model = env.LLM_MODEL.trim()
  return s
}

/** Which endpoints may fall back to LLM_API_KEY when no key was saved. */
export function envKeyFor(id: SecretId, env: GatewayEnv): string | undefined {
  const key = env.LLM_API_KEY?.trim()
  return key && (id === 'openai' || id === 'stt') ? key : undefined
}
