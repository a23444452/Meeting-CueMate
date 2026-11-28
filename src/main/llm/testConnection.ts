import type { ConnectionResult, ProviderConfig, ProviderId } from '../../shared/types'
import { describeFailure, ERROR_MESSAGES, fetchWithRetry, type RetryOptions } from './http'
import { buildChatRequest, parseChatResponse } from './request'

export async function testConnection(
  id: ProviderId,
  cfg: ProviderConfig,
  apiKey: string | undefined,
  fetchImpl: typeof fetch = fetch,
  retry: RetryOptions = {}
): Promise<ConnectionResult> {
  if (!cfg.baseUrl) return { ok: false, message: '尚未設定 Base URL' }
  if (!cfg.model) return { ok: false, message: '尚未設定模型名稱' }
  if (!apiKey) return { ok: false, message: '尚未設定 API 金鑰' }

  const req = buildChatRequest(id, cfg, apiKey, [{ role: 'user', content: 'Reply with: ok' }], {
    maxTokens: 16
  })
  const started = Date.now()
  try {
    const res = await fetchWithRetry(
      fetchImpl,
      req.url,
      { method: 'POST', headers: req.headers, body: req.body },
      { timeoutMs: 30_000, ...retry }
    )
    const latencyMs = Date.now() - started
    if (!res.ok) return { ok: false, status: res.status, latencyMs, message: await describeFailure(res) }
    let reply = ''
    try {
      reply = parseChatResponse(id, await res.json())
    } catch {
      return { ok: false, status: res.status, latencyMs, message: ERROR_MESSAGES.bad_response }
    }
    return { ok: true, status: res.status, latencyMs, message: `連線成功（${latencyMs} ms）：${reply.trim()}` }
  } catch (err) {
    return { ok: false, message: `${ERROR_MESSAGES.network}（${(err as Error).message}）` }
  }
}
