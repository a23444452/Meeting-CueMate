import type { LlmPrompt, TranscriptEntry } from '../../../shared/types'

export type AssistAction = 'answer' | 'ask' | 'recap' | 'custom'

export const ACTION_LABELS: Record<AssistAction, string> = {
  answer: '建議回答',
  ask: '我該問什麼',
  recap: '重點整理',
  custom: '提問'
}

const BASE_SYSTEM = `你是 Meeting CueMate，一位在線上會議中協助使用者溝通的助理。
使用者是逐字稿中的「我」，其他與會者標記為「對方」。逐字稿來自語音辨識，可能有錯字，請依上下文理解。
回覆一律使用繁體中文，簡潔、可以直接開口說，使用條列重點，不要長篇大論。
不確定或逐字稿沒有提到的事情，請直接說明，不要編造數字或事實。`

const ACTION_INSTRUCTIONS: Record<Exclude<AssistAction, 'custom'>, string> = {
  answer: `找出「對方」最近提出的問題或需要我回應的地方，給我：
1. 一句話的核心回答
2. 2～4 個支持重點
3. 如果資訊不足，建議我可以反問或澄清的一句話`,
  ask: '根據目前的討論，建議我可以提出的 3 個好問題，每題附一句為什麼值得問。',
  recap: '整理到目前為止的討論：主要議題、已做出的決定、待辦事項（誰、什麼、期限），以及尚未解決的問題。'
}

export interface BuildPromptOptions {
  /** Only the most recent part of the meeting is sent. */
  windowMinutes?: number
  maxTranscriptChars?: number
  /** Free-form background the user typed (agenda, project facts, their own notes). */
  notes?: string
  /** For the custom action: the user's own question. */
  question?: string
  now?: number
}

export function formatTranscript(entries: TranscriptEntry[], maxChars: number): string {
  const lines = entries.map((e) => `${e.speaker === 'me' ? '我' : '對方'}：${e.text}`)
  // Keep the newest lines that fit.
  const kept: string[] = []
  let total = 0
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i] ?? ''
    if (total + line.length + 1 > maxChars) break
    kept.unshift(line)
    total += line.length + 1
  }
  return kept.join('\n')
}

export function buildPrompt(
  action: AssistAction,
  entries: TranscriptEntry[],
  opts: BuildPromptOptions = {}
): LlmPrompt {
  const windowMs = (opts.windowMinutes ?? 10) * 60_000
  const now = opts.now ?? Date.now()
  // The recap covers the whole meeting; the others focus on what was just said.
  const recent = action === 'recap' ? entries : entries.filter((e) => now - e.at <= windowMs)
  const transcript = formatTranscript(recent, opts.maxTranscriptChars ?? 8000)

  const parts: string[] = []
  if (opts.notes?.trim()) parts.push(`<背景資料>\n${opts.notes.trim()}\n</背景資料>`)
  parts.push(`<逐字稿>\n${transcript || '（目前還沒有逐字稿）'}\n</逐字稿>`)
  if (action === 'custom') {
    parts.push(`我的問題：${opts.question?.trim() || '請根據目前的討論給我建議。'}`)
  } else {
    parts.push(ACTION_INSTRUCTIONS[action])
  }

  return {
    system: BASE_SYSTEM,
    messages: [{ role: 'user', content: parts.join('\n\n') }],
    maxTokens: action === 'recap' ? 900 : 500
  }
}
