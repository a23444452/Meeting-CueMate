import { useEffect, useRef, useState } from 'react'
import type { TranscriptEntry } from '../../../shared/types'
import type { AssistCard } from '../hooks/useAssist'
import type { MeetingState } from '../hooks/useMeeting'
import { ACTION_LABELS, type AssistAction } from '../lib/context'

interface Props {
  meeting: MeetingState
  cards: AssistCard[]
  notes: string
  onNotesChange(v: string): void
  onRun(action: AssistAction, question?: string): void
  onClear(): void
}

const QUICK: Array<{ action: Exclude<AssistAction, 'custom'>; key: string }> = [
  { action: 'answer', key: 'Ctrl+Shift+1' },
  { action: 'ask', key: 'Ctrl+Shift+2' },
  { action: 'recap', key: 'Ctrl+Shift+3' }
]

export function AssistantView({ meeting, cards, notes, onNotesChange, onRun, onClear }: Props) {
  const [question, setQuestion] = useState('')
  return (
    <div className="assistant">
      <div className="col">
        <Transcript entries={meeting.entries} pending={meeting.pendingSegments} />
        <details className="card notes">
          <summary>背景資料（議程、專案重點、自己的筆記）</summary>
          <textarea
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            placeholder="這裡的內容會一起提供給 AI 參考"
            rows={5}
          />
        </details>
      </div>
      <div className="col">
        <div className="quick">
          {QUICK.map((q) => (
            <button key={q.action} onClick={() => onRun(q.action)} title={q.key}>
              {ACTION_LABELS[q.action]}
              <span className="kbd">{q.key}</span>
            </button>
          ))}
        </div>
        <form
          className="ask"
          onSubmit={(e) => {
            e.preventDefault()
            onRun('custom', question)
            setQuestion('')
          }}
        >
          <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="直接問 AI，例如：怎麼回應時程延誤的問題？" />
          <button type="submit">送出</button>
        </form>
        <div className="cards">
          {cards.length === 0 && <p className="hint">按上方按鈕或快捷鍵，AI 會根據最近的對話給你建議。</p>}
          {cards.map((c) => (
            <Card key={c.id} card={c} />
          ))}
          {cards.length > 0 && (
            <button className="link" onClick={onClear}>
              清除建議
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function Card({ card }: { card: AssistCard }) {
  return (
    <article className={`suggestion ${card.status}`}>
      <header>{card.title}</header>
      {card.status === 'error' ? <p className="err">{card.error}</p> : <div className="body">{card.text || '思考中…'}</div>}
    </article>
  )
}

function Transcript({ entries, pending }: { entries: TranscriptEntry[]; pending: number }) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [entries.length])
  return (
    <section className="card transcript">
      <h2>
        即時逐字稿 {pending > 0 && <span className="hint">（辨識中 {pending}）</span>}
      </h2>
      <div className="lines">
        {entries.length === 0 && <p className="hint">開始錄音後，對話會顯示在這裡。</p>}
        {entries.map((e) => (
          <p key={e.id} className={`line ${e.speaker}`}>
            <span className="who">{e.speaker === 'me' ? '我' : '對方'}</span>
            <span className="time">{new Date(e.at).toLocaleTimeString('zh-TW', { hour12: false })}</span>
            {e.text}
          </p>
        ))}
        <div ref={end} />
      </div>
    </section>
  )
}
