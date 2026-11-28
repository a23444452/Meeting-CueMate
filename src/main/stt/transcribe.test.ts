import { describe, expect, it } from 'vitest'
import type { SttConfig } from '../../shared/types'
import { transcribe } from './transcribe'

const cfg: SttConfig = {
  baseUrl: 'https://gw/v1/',
  model: 'whisper-1',
  language: 'zh',
  authStyle: 'bearer',
  hasApiKey: true
}

describe('transcribe', () => {
  it('posts multipart audio to /audio/transcriptions', async () => {
    let url = ''
    let init: RequestInit | undefined
    const fake = (async (u: string, i: RequestInit) => {
      url = u
      init = i
      return new Response(JSON.stringify({ text: ' 你好 ' }), { status: 200 })
    }) as unknown as typeof fetch
    const r = await transcribe(cfg, 'k', new ArrayBuffer(10), '前文', fake)
    expect(r).toEqual({ ok: true, text: '你好' })
    expect(url).toBe('https://gw/v1/audio/transcriptions')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer k')
    const form = init?.body as FormData
    expect(form.get('model')).toBe('whisper-1')
    expect(form.get('language')).toBe('zh')
    expect(form.get('prompt')).toBe('前文')
  })

  it('returns an error without a key', async () => {
    expect((await transcribe(cfg, undefined, new ArrayBuffer(1), '')).ok).toBe(false)
  })

  it('surfaces auth failures', async () => {
    const fake = (async () => new Response('denied', { status: 401 })) as typeof fetch
    const r = await transcribe(cfg, 'k', new ArrayBuffer(1), '', fake)
    expect(r.ok).toBe(false)
    expect(r.error).toContain('API 金鑰無效')
  })
})
