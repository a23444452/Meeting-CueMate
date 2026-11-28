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

describe('normalizeBaseUrl', () => {
  it('rejects non-http schemes', () => {
    expect(() => normalizeBaseUrl('file:///etc')).toThrow()
  })
  it('trims trailing slashes', () => {
    expect(normalizeBaseUrl(' https://a.b/v1// ')).toBe('https://a.b/v1')
  })
})
