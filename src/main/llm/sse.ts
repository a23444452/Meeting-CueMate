import type { ProviderId } from '../../shared/types'

/**
 * Incremental Server-Sent Events parser. Feed it raw text chunks as they
 * arrive; it returns the `data:` payloads of every complete event.
 */
export class SseParser {
  private buffer = ''

  push(chunk: string): string[] {
    this.buffer += chunk.replace(/\r\n/g, '\n')
    const out: string[] = []
    let idx: number
    while ((idx = this.buffer.indexOf('\n\n')) !== -1) {
      const block = this.buffer.slice(0, idx)
      this.buffer = this.buffer.slice(idx + 2)
      const data = block
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).replace(/^ /, ''))
        .join('\n')
      if (data !== '') out.push(data)
    }
    return out
  }
}

export type StreamEvent = { type: 'delta'; text: string } | { type: 'done' } | { type: 'error'; message: string }

/** Turns one SSE data payload into a stream event, or null when it carries nothing useful. */
export function parseStreamData(id: ProviderId, data: string): StreamEvent | null {
  if (data === '[DONE]') return { type: 'done' }
  let j: Record<string, unknown>
  try {
    j = JSON.parse(data) as Record<string, unknown>
  } catch {
    return null
  }
  if (id === 'claude') {
    switch (j.type) {
      case 'content_block_delta': {
        const delta = j.delta as { type?: string; text?: string } | undefined
        return delta?.type === 'text_delta' && delta.text ? { type: 'delta', text: delta.text } : null
      }
      case 'message_stop':
        return { type: 'done' }
      case 'error': {
        const err = j.error as { message?: string } | undefined
        return { type: 'error', message: err?.message ?? 'Unknown error' }
      }
      default:
        return null
    }
  }
  const choices = j.choices as Array<{ delta?: { content?: string } }> | undefined
  const text = choices?.[0]?.delta?.content
  return text ? { type: 'delta', text } : null
}
