import type { LlmPrompt, ProviderConfig, ProviderId } from '../../shared/types'
import { describeFailure, ERROR_MESSAGES, fetchWithRetry, type RetryOptions } from './http'
import { buildChatRequest } from './request'
import { parseStreamData, SseParser, type StreamEvent } from './sse'

/**
 * Runs a streaming chat completion and reports events through onEvent.
 * Always ends with exactly one 'done' or 'error' event (unless aborted).
 */
export async function streamChat(
  id: ProviderId,
  cfg: ProviderConfig,
  apiKey: string | undefined,
  prompt: LlmPrompt,
  onEvent: (e: StreamEvent) => void,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
  retry: RetryOptions = {}
): Promise<void> {
  if (!apiKey) {
    onEvent({ type: 'error', message: '尚未設定 API 金鑰，請到「設定」頁填寫' })
    return
  }
  const req = buildChatRequest(id, cfg, apiKey, prompt.messages, {
    system: prompt.system,
    maxTokens: prompt.maxTokens ?? 600,
    stream: true
  })
  let finished = false
  const emit = (e: StreamEvent) => {
    if (finished) return
    if (e.type !== 'delta') finished = true
    onEvent(e)
  }
  try {
    // Retries only cover getting the response started; a stream cut off midway is reported as is.
    const res = await fetchWithRetry(
      fetchImpl,
      req.url,
      { method: 'POST', headers: req.headers, body: req.body },
      { signal, ...retry }
    )
    if (!res.ok || !res.body) {
      emit({ type: 'error', message: await describeFailure(res) })
      return
    }
    const parser = new SseParser()
    const decoder = new TextDecoder()
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      for (const data of parser.push(decoder.decode(value, { stream: true }))) {
        const e = parseStreamData(id, data)
        if (e) emit(e)
      }
    }
    emit({ type: 'done' })
  } catch (err) {
    if (signal.aborted) return
    emit({ type: 'error', message: `${ERROR_MESSAGES.network}（${(err as Error).message}）` })
  }
}
