import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { normalizeBaseUrl, SettingsStore, type SecretCipher } from './store'

const fakeCipher: SecretCipher = {
  isAvailable: () => true,
  encrypt: (s) => Buffer.from(s.split('').reverse().join('')),
  decrypt: (b) => b.toString().split('').reverse().join('')
}

function tmpFile() {
  return join(mkdtempSync(join(tmpdir(), 'cuemate-')), 'settings.json')
}

describe('SettingsStore', () => {
  it('returns defaults when no file exists', () => {
    const s = new SettingsStore(tmpFile(), fakeCipher).getSettings()
    expect(s.activeProvider).toBe('claude')
    expect(s.providers.openai.authStyle).toBe('bearer')
  })

  it('persists provider config and encrypts the API key', () => {
    const file = tmpFile()
    const store = new SettingsStore(file, fakeCipher)
    const s = store.updateProvider('claude', {
      baseUrl: 'https://gw.corp.local/anthropic/',
      model: 'claude-x',
      apiKey: 'secret-123'
    })
    expect(s.providers.claude.baseUrl).toBe('https://gw.corp.local/anthropic')
    expect(s.providers.claude.hasApiKey).toBe(true)
    expect(readFileSync(file, 'utf-8')).not.toContain('secret-123')

    const reloaded = new SettingsStore(file, fakeCipher)
    expect(reloaded.getApiKey('claude')).toBe('secret-123')
    expect(reloaded.getSettings().providers.claude.model).toBe('claude-x')
  })

  it('clears the key with an empty string', () => {
    const store = new SettingsStore(tmpFile(), fakeCipher)
    store.updateProvider('openai', { apiKey: 'k' })
    const s = store.updateProvider('openai', { apiKey: '' })
    expect(s.providers.openai.hasApiKey).toBe(false)
    expect(store.getApiKey('openai')).toBeUndefined()
  })

  it('refuses to store a key when encryption is unavailable', () => {
    const store = new SettingsStore(tmpFile(), { ...fakeCipher, isAvailable: () => false })
    expect(() =>
      store.updateProvider('claude', { baseUrl: 'https://changed.example', apiKey: 'k' })
    ).toThrow()
    expect(store.getSettings().providers.claude.baseUrl).toBe('https://api.anthropic.com')
  })

  it('switches the active provider', () => {
    const store = new SettingsStore(tmpFile(), fakeCipher)
    expect(store.setActiveProvider('openai').activeProvider).toBe('openai')
  })
})

describe('gateway env (PPT_Generator variables)', () => {
  const env = { LLM_BASE_URL: 'https://gw.corp/v1/', LLM_API_KEY: 'env-key', LLM_MODEL: 'gpt-corp' }

  it('prefills the OpenAI-compatible provider and STT on first run', () => {
    const s = new SettingsStore(tmpFile(), fakeCipher, env).getSettings()
    expect(s.providers.openai).toMatchObject({ baseUrl: 'https://gw.corp/v1', model: 'gpt-corp', hasApiKey: true })
    expect(s.stt).toMatchObject({ baseUrl: 'https://gw.corp/v1', hasApiKey: true })
    expect(s.providers.claude.hasApiKey).toBe(false)
  })

  it('uses LLM_API_KEY only when no key was saved', () => {
    const store = new SettingsStore(tmpFile(), fakeCipher, env)
    expect(store.getApiKey('openai')).toBe('env-key')
    store.updateProvider('openai', { apiKey: 'saved' })
    expect(store.getApiKey('openai')).toBe('saved')
    expect(store.getApiKey('claude')).toBeUndefined()
  })

  it('lets saved settings win over the env', () => {
    const file = tmpFile()
    new SettingsStore(file, fakeCipher, env).updateProvider('openai', { baseUrl: 'https://other/v1' })
    expect(new SettingsStore(file, fakeCipher, env).getSettings().providers.openai.baseUrl).toBe('https://other/v1')
  })
})

describe('STT settings', () => {
  it('saves STT config and validates the language code', () => {
    const store = new SettingsStore(tmpFile(), fakeCipher)
    expect(store.updateStt({ model: 'gpt-4o-transcribe', language: 'EN' }).stt).toMatchObject({
      model: 'gpt-4o-transcribe',
      language: 'en'
    })
    expect(() => store.updateStt({ language: 'chinese!' })).toThrow()
  })

  it('remembers the consent acknowledgement', () => {
    const file = tmpFile()
    new SettingsStore(file, fakeCipher).acknowledgeConsent()
    expect(new SettingsStore(file, fakeCipher).getSettings().consentAcknowledged).toBe(true)
  })
})

describe('normalizeBaseUrl', () => {
  it('rejects non-http schemes', () => {
    expect(() => normalizeBaseUrl('file:///etc')).toThrow()
  })
  it('trims trailing slashes', () => {
    expect(normalizeBaseUrl(' https://a.b/v1// ')).toBe('https://a.b/v1')
  })
})
