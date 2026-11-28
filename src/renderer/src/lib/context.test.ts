import { describe, expect, it } from 'vitest'
import type { TranscriptEntry } from '../../../shared/types'
import { buildPrompt, formatTranscript } from './context'

const now = 1_000_000_000
const entries: TranscriptEntry[] = [
  { id: '1', speaker: 'them', text: '很早以前的話', at: now - 30 * 60_000 },
  { id: '2', speaker: 'me', text: '我們這週完成了登入功能', at: now - 60_000 },
  { id: '3', speaker: 'them', text: '那上線時間會延後嗎？', at: now - 10_000 }
]

describe('formatTranscript', () => {
  it('labels speakers and keeps the newest lines within the limit', () => {
    const t = formatTranscript(entries, 20)
    expect(t).toBe('對方：那上線時間會延後嗎？')
  })
})

describe('buildPrompt', () => {
  it('uses only the recent window for an answer', () => {
    const p = buildPrompt('answer', entries, { now, notes: '專案代號 Apollo' })
    const content = p.messages[0]!.content
    expect(content).toContain('那上線時間會延後嗎？')
    expect(content).not.toContain('很早以前的話')
    expect(content).toContain('專案代號 Apollo')
    expect(p.system).toContain('繁體中文')
  })

  it('covers the whole meeting for a recap', () => {
    expect(buildPrompt('recap', entries, { now }).messages[0]!.content).toContain('很早以前的話')
  })

  it('includes the custom question', () => {
    expect(buildPrompt('custom', entries, { now, question: '怎麼回應？' }).messages[0]!.content).toContain(
      '我的問題：怎麼回應？'
    )
  })

  it('works before anything was said', () => {
    expect(buildPrompt('ask', [], { now }).messages[0]!.content).toContain('目前還沒有逐字稿')
  })
})
