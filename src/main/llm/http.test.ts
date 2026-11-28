import { describe, expect, it } from 'vitest'
import { classifyStatus, describeFailure, fetchWithRetry } from './http'

const noSleep = async () => undefined

function sequence(...steps: Array<number | Error>): { fetch: typeof fetch; calls: () => number } {
  let i = 0
  const fn = (async () => {
    const step = steps[Math.min(i++, steps.length - 1)]
    if (step instanceof Error) throw step
    return new Response(`status ${step}`, { status: step })
  }) as typeof fetch
  return { fetch: fn, calls: () => i }
}

describe('fetchWithRetry', () => {
  it('retries 5xx and 429, then succeeds', async () => {
    const s = sequence(503, 429, 200)
    const res = await fetchWithRetry(s.fetch, 'http://x', {}, { sleep: noSleep })
    expect(res.status).toBe(200)
    expect(s.calls()).toBe(3)
  })

  it('does not retry auth errors', async () => {
    const s = sequence(401, 200)
    const res = await fetchWithRetry(s.fetch, 'http://x', {}, { sleep: noSleep })
    expect(res.status).toBe(401)
    expect(s.calls()).toBe(1)
  })

  it('retries network errors and throws after the last attempt', async () => {
    const s = sequence(new Error('ECONNRESET'))
    await expect(fetchWithRetry(s.fetch, 'http://x', {}, { sleep: noSleep })).rejects.toThrow('ECONNRESET')
    expect(s.calls()).toBe(3)
  })

  it('returns the last retryable response when attempts run out', async () => {
    const s = sequence(500)
    const res = await fetchWithRetry(s.fetch, 'http://x', {}, { sleep: noSleep })
    expect(res.status).toBe(500)
    expect(s.calls()).toBe(3)
  })

  it('backs off 1 s then 2 s', async () => {
    const waits: number[] = []
    await fetchWithRetry(sequence(500).fetch, 'http://x', {}, { sleep: async (ms) => void waits.push(ms) })
    expect(waits).toEqual([1000, 2000])
  })
})

describe('error classification', () => {
  it('maps statuses to kinds', () => {
    expect(classifyStatus(403)).toBe('auth')
    expect(classifyStatus(429)).toBe('rate_limit')
    expect(classifyStatus(502)).toBe('network')
    expect(classifyStatus(400)).toBe('bad_response')
  })
  it('builds a friendly message with the gateway detail', async () => {
    const msg = await describeFailure(new Response('bad key', { status: 401 }))
    expect(msg).toContain('API 金鑰無效')
    expect(msg).toContain('bad key')
  })
})
