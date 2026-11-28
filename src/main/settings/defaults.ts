import type { AppSettings } from '../../shared/types'

export const DEFAULT_SETTINGS: AppSettings = {
  activeProvider: 'claude',
  providers: {
    claude: {
      baseUrl: 'https://api.anthropic.com',
      model: 'claude-sonnet-4-5',
      authStyle: 'x-api-key',
      hasApiKey: false
    },
    openai: {
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      authStyle: 'bearer',
      hasApiKey: false
    }
  }
}
