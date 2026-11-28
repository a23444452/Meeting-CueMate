import type { AssistCard } from '../hooks/useAssist'
import type { MeetingState } from '../hooks/useMeeting'
import { ACTION_LABELS, type AssistAction } from '../lib/context'
import { Card } from './AssistantView'

export function CompactView({
  meeting,
  cards,
  onRun
}: {
  meeting: MeetingState
  cards: AssistCard[]
  onRun(a: AssistAction): void
}) {
  const latest = cards[0]
  const lastLine = meeting.entries[meeting.entries.length - 1]
  return (
    <div className="compact">
      <div className="quick small">
        {(['answer', 'ask', 'recap'] as const).map((a) => (
          <button key={a} onClick={() => onRun(a)}>
            {ACTION_LABELS[a]}
          </button>
        ))}
      </div>
      {lastLine && (
        <p className="last-line">
          <b>{lastLine.speaker === 'me' ? '我' : '對方'}：</b>
          {lastLine.text}
        </p>
      )}
      {latest ? <Card card={latest} /> : <p className="hint">按 Ctrl+Shift+1 取得建議回答</p>}
    </div>
  )
}
