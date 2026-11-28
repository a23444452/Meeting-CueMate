import type { ConnectionResult, ProviderConfig, ProviderId } from '../../shared/types'
import { buildChatRequest, parseChatResponse } from './request'

export async function testConnection(
  id: ProviderId,
  cfg: ProviderConfig,
  apiKey: string | undefined,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 15000
): Promise<ConnectionResult> {
  if (!cfg.baseUrl) return { ok: false, message: '尚未設定 Base URL' }
  if (!cfg.model) return { ok: false, message: '尚未設定模型名稱' }
  if (!apiKey) return { ok: false, message: '尚未設定 API 金鑰' }

  const req = buildChatRequest(id, cfg, apiKey, [{ role: 'user', content: 'Reply with: ok' }], {
    maxTokens: 16
  })
  const started = Date.now()
  try {
    const res = await fetchImpl(req.url, {
      method: 'POST',
      headers: req.headers,
      body: req.body,
      signal: AbortSignal.timeout(timeoutMs)
    })
    const latencyMs = Date.now() - started
    const text = await res.text()
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        latencyMs,
        message: `Gateway 回應 HTTP ${res.status}：${text.slice(0, 200)}`
      }
    }
    let reply = ''
    try {
      reply = parseChatResponse(id, JSON.parse(text))
    } catch {
      return { ok: false, status: res.status, latencyMs, message: '回應不是有效的 JSON' }
    }
    return { ok: true, status: res.status, latencyMs, message: `連線成功（${latencyMs} ms）：${reply.trim()}` }
  } catch (err) {
    return { ok: false, message: `無法連線：${(err as Error).message}` }
  }
}
