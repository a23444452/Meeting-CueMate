import type { AuthStyle, ChatMessage, ProviderConfig, ProviderId } from '../../shared/types'

export type { ChatMessage }

export interface HttpRequest {
  url: string
  headers: Record<string, string>
  body: string
}

export function authHeaders(style: AuthStyle, apiKey: string): Record<string, string> {
  return style === 'bearer' ? { Authorization: `Bearer ${apiKey}` } : { 'x-api-key': apiKey }
}

/**
 * Builds a chat request in the provider's native format.
 * Claude uses the Anthropic Messages API; OpenAI uses Chat Completions.
 */
export function buildChatRequest(
  id: ProviderId,
  cfg: ProviderConfig,
  apiKey: string,
  messages: ChatMessage[],
  opts: { system?: string; maxTokens?: number; stream?: boolean } = {}
): HttpRequest {
  const maxTokens = opts.maxTokens ?? 512
  const base = cfg.baseUrl.replace(/\/+$/, '')
  if (id === 'claude') {
    return {
      url: `${base}/v1/messages`,
      headers: {
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
        ...authHeaders(cfg.authStyle, apiKey)
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: maxTokens,
        ...(opts.system ? { system: opts.system } : {}),
        ...(opts.stream ? { stream: true } : {}),
        messages
      })
    }
  }
  return {
    url: `${base}/chat/completions`,
    headers: { 'content-type': 'application/json', ...authHeaders(cfg.authStyle, apiKey) },
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: maxTokens,
      ...(opts.stream ? { stream: true } : {}),
      messages: opts.system ? [{ role: 'system', content: opts.system }, ...messages] : messages
    })
  }
}

/** Extracts the reply text from a provider response body. */
export function parseChatResponse(id: ProviderId, json: unknown): string {
  const j = json as Record<string, unknown>
  if (id === 'claude') {
    const content = j.content as Array<{ type: string; text?: string }> | undefined
    return (content ?? [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('')
  }
  const choices = j.choices as Array<{ message?: { content?: string } }> | undefined
  return choices?.[0]?.message?.content ?? ''
}
