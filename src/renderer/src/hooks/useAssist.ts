import { useCallback, useEffect, useRef, useState } from 'react'
import type { TranscriptEntry } from '../../../shared/types'
import { ACTION_LABELS, buildPrompt, type AssistAction } from '../lib/context'

export interface AssistCard {
  id: string
  action: AssistAction
  title: string
  text: string
  status: 'streaming' | 'done' | 'error'
  error?: string
  createdAt: number
}

let nextId = 0

export function useAssist(getEntries: () => TranscriptEntry[], getNotes: () => string) {
  const [cards, setCards] = useState<AssistCard[]>([])
  const active = useRef<string | null>(null)

  useEffect(
    () =>
      window.cuemate.onLlmEvent((e) => {
        setCards((prev) =>
          prev.map((c) => {
            if (c.id !== e.requestId) return c
            if (e.type === 'delta') return { ...c, text: c.text + e.text }
            if (e.type === 'done') return { ...c, status: 'done' }
            return { ...c, status: 'error', error: e.message }
          })
        )
        if (e.type !== 'delta' && active.current === e.requestId) active.current = null
      }),
    []
  )

  const run = useCallback(
    (action: AssistAction, question?: string) => {
      // Only one answer streams at a time; a new request replaces the old one.
      const previous = active.current
      if (previous) void window.cuemate.cancelLlm(previous)
      const id = `a${nextId++}-${Date.now()}`
      active.current = id
      const prompt = buildPrompt(action, getEntries(), { notes: getNotes(), question })
      const title = action === 'custom' && question ? question : ACTION_LABELS[action]
      setCards((prev) =>
        [
          { id, action, title, text: '', status: 'streaming' as const, createdAt: Date.now() },
          ...prev.map((c) => (c.id === previous ? { ...c, status: 'done' as const } : c))
        ].slice(0, 20)
      )
      void window.cuemate.runLlm(id, prompt)
    },
    [getEntries, getNotes]
  )

  return { cards, run, clear: () => setCards([]) }
}
