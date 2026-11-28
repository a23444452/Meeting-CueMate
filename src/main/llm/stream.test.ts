import { describe, expect, it } from 'vitest'
import type { ProviderConfig } from '../../shared/types'
import { parseStreamData, SseParser } from './sse'
import { streamChat } from './stream'
import type { StreamEvent } from './sse'

const cfg: ProviderConfig = { baseUrl: 'http://gw', model: 'm', authStyle: 'x-api-key', hasApiKey: true }

function sseResponse(chunks: string[], status = 200): Response {
  const enc = new TextEncoder()
  return new Response(
    new ReadableStream({
      start(c) {
        chunks.forEach((x) => c.enqueue(enc.encode(x)))
        c.close()
      }
    }),
    { status }
  )
}

describe('SseParser', () => {
  it('handles events split across chunks', () => {
    const p = new SseParser()
    expect(p.push('event: a\ndata: {"x"')).toEqual([])
    expect(p.push(':1}\n\ndata: [DONE]\n\n')).toEqual(['{"x":1}', '[DONE]'])
  })
  it('handles CRLF line endings', () => {
    expect(new SseParser().push('data: hi\r\n\r\n')).toEqual(['hi'])
  })
})

describe('parseStreamData', () => {
  it('reads Claude text deltas', () => {
    expect(
      parseStreamData('claude', '{"type":"content_block_delta","delta":{"type":"text_delta","text":"嗨"}}')
    ).toEqual({ type: 'delta', text: '嗨' })
    expect(parseStreamData('claude', '{"type":"message_stop"}')).toEqual({ type: 'done' })
  })
  it('reads OpenAI deltas', () => {
    expect(parseStreamData('openai', '{"choices":[{"delta":{"content":"hi"}}]}')).toEqual({ type: 'delta', text: 'hi' })
    expect(parseStreamData('openai', '[DONE]')).toEqual({ type: 'done' })
  })
})

describe('streamChat', () => {
  const prompt = { system: 's', messages: [{ role: 'user' as const, content: 'q' }] }

  it('streams Claude text and finishes once', async () => {
    const events: StreamEvent[] = []
    const fake = (async () =>
      sseResponse([
        'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"A"}}\n\n',
        'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"B"}}\n\ndata: {"type":"message_stop"}\n\n'
      ])) as typeof fetch
    await streamChat('claude', cfg, 'k', prompt, (e) => events.push(e), new AbortController().signal, fake)
    expect(events).toEqual([
      { type: 'delta', text: 'A' },
      { type: 'delta', text: 'B' },
      { type: 'done' }
    ])
  })

  it('reports HTTP failures as one error', async () => {
    const events: StreamEvent[] = []
    const fake = (async () => new Response('nope', { status: 403 })) as typeof fetch
    await streamChat('openai', cfg, 'k', prompt, (e) => events.push(e), new AbortController().signal, fake)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ type: 'error' })
  })

  it('asks for a key when none is set', async () => {
    const events: StreamEvent[] = []
    await streamChat('openai', cfg, undefined, prompt, (e) => events.push(e), new AbortController().signal)
    expect(events[0]).toMatchObject({ type: 'error' })
  })
})
