import { describe, expect, it } from 'vitest'
import type { ProviderConfig } from '../../shared/types'
import { buildChatRequest, parseChatResponse } from './request'
import { testConnection } from './testConnection'

const claudeCfg: ProviderConfig = {
  baseUrl: 'https://gw.corp/anthropic',
  model: 'claude-m',
  authStyle: 'x-api-key',
  hasApiKey: true
}
const openaiCfg: ProviderConfig = {
  baseUrl: 'https://gw.corp/openai/v1',
  model: 'gpt-m',
  authStyle: 'bearer',
  hasApiKey: true
}

describe('buildChatRequest', () => {
  it('builds an Anthropic Messages request', () => {
    const r = buildChatRequest('claude', claudeCfg, 'k', [{ role: 'user', content: 'hi' }], { system: 'sys' })
    expect(r.url).toBe('https://gw.corp/anthropic/v1/messages')
    expect(r.headers['x-api-key']).toBe('k')
    expect(r.headers['anthropic-version']).toBe('2023-06-01')
    expect(JSON.parse(r.body)).toMatchObject({ model: 'claude-m', system: 'sys' })
  })

  it('builds an OpenAI Chat Completions request with the system message first', () => {
    const r = buildChatRequest('openai', openaiCfg, 'k', [{ role: 'user', content: 'hi' }], { system: 'sys' })
    expect(r.url).toBe('https://gw.corp/openai/v1/chat/completions')
    expect(r.headers.Authorization).toBe('Bearer k')
    expect(JSON.parse(r.body).messages[0]).toEqual({ role: 'system', content: 'sys' })
  })

  it('honours a bearer auth style for Claude gateways', () => {
    const r = buildChatRequest('claude', { ...claudeCfg, authStyle: 'bearer' }, 'k', [])
    expect(r.headers.Authorization).toBe('Bearer k')
    expect(r.headers['x-api-key']).toBeUndefined()
  })
})

describe('parseChatResponse', () => {
  it('reads Claude text blocks', () => {
    expect(parseChatResponse('claude', { content: [{ type: 'text', text: 'ok' }] })).toBe('ok')
  })
  it('reads OpenAI choices', () => {
    expect(parseChatResponse('openai', { choices: [{ message: { content: 'ok' } }] })).toBe('ok')
  })
})

describe('testConnection', () => {
  it('reports missing key without calling the network', async () => {
    const r = await testConnection('claude', claudeCfg, undefined, () => {
      throw new Error('should not be called')
    })
    expect(r.ok).toBe(false)
  })

  it('succeeds on a 200 response', async () => {
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })) as typeof fetch
    const r = await testConnection('openai', openaiCfg, 'k', fakeFetch)
    expect(r.ok).toBe(true)
    expect(r.message).toContain('ok')
  })

  it('surfaces HTTP errors', async () => {
    const fakeFetch = (async () => new Response('unauthorized', { status: 401 })) as typeof fetch
    const r = await testConnection('openai', openaiCfg, 'k', fakeFetch)
    expect(r).toMatchObject({ ok: false, status: 401 })
  })
})
