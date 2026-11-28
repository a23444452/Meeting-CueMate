import type { SttConfig, TranscribeResult } from '../../shared/types'
import { describeFailure, ERROR_MESSAGES, fetchWithRetry, type RetryOptions } from '../llm/http'
import { authHeaders } from '../llm/request'

/**
 * Sends one WAV segment to an OpenAI-compatible transcription endpoint:
 * POST {baseUrl}/audio/transcriptions (multipart form).
 */
export async function transcribe(
  cfg: SttConfig,
  apiKey: string | undefined,
  wav: ArrayBuffer,
  prompt: string,
  fetchImpl: typeof fetch = fetch,
  retry: RetryOptions = {}
): Promise<TranscribeResult> {
  if (!apiKey) return { ok: false, text: '', error: '尚未設定語音轉文字的 API 金鑰' }
  if (!cfg.baseUrl) return { ok: false, text: '', error: '尚未設定語音轉文字的 Base URL' }

  const form = new FormData()
  form.append('file', new Blob([wav], { type: 'audio/wav' }), 'segment.wav')
  form.append('model', cfg.model)
  form.append('response_format', 'json')
  if (cfg.language) form.append('language', cfg.language)
  // The tail of the previous text helps the model keep names and terms consistent.
  if (prompt) form.append('prompt', prompt.slice(-200))

  try {
    const res = await fetchWithRetry(
      fetchImpl,
      `${cfg.baseUrl.replace(/\/+$/, '')}/audio/transcriptions`,
      { method: 'POST', headers: authHeaders(cfg.authStyle, apiKey), body: form },
      { timeoutMs: 30_000, ...retry }
    )
    if (!res.ok) return { ok: false, text: '', error: `語音轉文字：${await describeFailure(res)}` }
    let json: { text?: string }
    try {
      json = (await res.json()) as { text?: string }
    } catch {
      return { ok: false, text: '', error: `語音轉文字：${ERROR_MESSAGES.bad_response}` }
    }
    return { ok: true, text: (json.text ?? '').trim() }
  } catch (err) {
    return { ok: false, text: '', error: `語音轉文字：${ERROR_MESSAGES.network}（${(err as Error).message}）` }
  }
}
