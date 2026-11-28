/**
 * Shared HTTP behaviour for gateway calls, aligned with the PPT_Generator
 * project's LLM adapter: up to 3 attempts with exponential backoff (1 s, 2 s)
 * on network errors, 429 and 5xx; 401/403 and other 4xx fail immediately.
 */

export type GatewayErrorKind = 'auth' | 'rate_limit' | 'network' | 'bad_response'

export const ERROR_MESSAGES: Record<GatewayErrorKind, string> = {
  auth: 'API 金鑰無效或無權限，請到「設定」頁檢查金鑰與驗證方式',
  rate_limit: '服務請求過於頻繁，請稍後再試',
  network: '呼叫服務失敗，請檢查網路或 Base URL 後再試',
  bad_response: '服務回應格式不符預期，請檢查 Base URL 與模型名稱'
}

export function classifyStatus(status: number): GatewayErrorKind {
  if (status === 401 || status === 403) return 'auth'
  if (status === 429) return 'rate_limit'
  if (status >= 500) return 'network'
  return 'bad_response'
}

function isRetryable(status: number): boolean {
  return status === 429 || status >= 500
}

export interface RetryOptions {
  attempts?: number
  /** Per-attempt timeout. */
  timeoutMs?: number
  /** Cancels all attempts, e.g. when the user starts a new request. */
  signal?: AbortSignal
  sleep?: (ms: number) => Promise<void>
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/**
 * Returns the final Response (which may be a non-OK status the caller should
 * report), or throws when every attempt failed at the network level.
 */
export async function fetchWithRetry(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  opts: RetryOptions = {}
): Promise<Response> {
  const attempts = opts.attempts ?? 3
  const sleep = opts.sleep ?? defaultSleep
  let lastError: unknown
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const signals = [opts.signal, opts.timeoutMs ? AbortSignal.timeout(opts.timeoutMs) : undefined].filter(
      (s): s is AbortSignal => Boolean(s)
    )
    try {
      const res = await fetchImpl(url, { ...init, signal: signals.length ? AbortSignal.any(signals) : undefined })
      if (!isRetryable(res.status) || attempt === attempts) return res
      await res.body?.cancel().catch(() => undefined)
    } catch (err) {
      if (opts.signal?.aborted) throw err
      lastError = err
      if (attempt === attempts) break
    }
    await sleep(2 ** (attempt - 1) * 1000)
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

/** A user-facing message for a failed response, with the gateway's own detail appended. */
export async function describeFailure(res: Response): Promise<string> {
  const detail = (await res.text().catch(() => '')).slice(0, 200)
  return `${ERROR_MESSAGES[classifyStatus(res.status)]}（HTTP ${res.status}${detail ? `：${detail}` : ''}）`
}
