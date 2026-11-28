import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppSettings } from '../../shared/types'
import { useAssist } from './hooks/useAssist'
import { useMeeting } from './hooks/useMeeting'
import { AssistantView } from './views/AssistantView'
import { CompactView } from './views/CompactView'
import { ConsentDialog } from './views/ConsentDialog'
import { SettingsView } from './views/SettingsView'

type Tab = 'assistant' | 'settings'

export function App() {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [tab, setTab] = useState<Tab>('assistant')
  const [compact, setCompact] = useState(false)
  const [showConsent, setShowConsent] = useState(false)
  const [notes, setNotes] = useState('')
  const notesRef = useRef(notes)
  notesRef.current = notes

  const meeting = useMeeting()
  const getEntries = useCallback(() => meeting.entriesRef.current, [meeting.entriesRef])
  const getNotes = useCallback(() => notesRef.current, [])
  const assist = useAssist(getEntries, getNotes)

  useEffect(() => {
    void window.cuemate.getSettings().then(setSettings)
  }, [])

  const toggleCompact = useCallback(() => {
    setCompact((c) => {
      void window.cuemate.setCompact(!c)
      return !c
    })
  }, [])

  const { run } = assist
  useEffect(
    () =>
      window.cuemate.onShortcut((action) => {
        if (action === 'compact') toggleCompact()
        else run(action)
      }),
    [run, toggleCompact]
  )

  if (!settings) return <main className="page">載入中…</main>

  const startRecording = () => {
    if (!settings.consentAcknowledged) setShowConsent(true)
    else void meeting.start()
  }

  const recordButton = meeting.state.recording ? (
    <button className="stop" onClick={() => void meeting.stop()}>
      停止
    </button>
  ) : (
    <button onClick={startRecording}>開始錄音</button>
  )

  const indicator = meeting.state.recording && (
    <span className="rec" title="正在擷取麥克風與系統音訊">
      ● 錄音中
    </span>
  )

  if (compact) {
    return (
      <main className="page compact-page">
        <header className="bar">
          {indicator}
          <span className="spacer" />
          {recordButton}
          <button className="secondary" onClick={toggleCompact} title="Ctrl+Shift+M">
            展開
          </button>
        </header>
        <CompactView meeting={meeting.state} cards={assist.cards} onRun={run} />
      </main>
    )
  }

  return (
    <main className="page">
      <header className="bar">
        <h1>Meeting CueMate</h1>
        {indicator}
        <nav className="tabs">
          <button className={tab === 'assistant' ? 'tab active' : 'tab'} onClick={() => setTab('assistant')}>
            助理
          </button>
          <button className={tab === 'settings' ? 'tab active' : 'tab'} onClick={() => setTab('settings')}>
            設定
          </button>
        </nav>
        <span className="spacer" />
        {tab === 'assistant' && (
          <>
            <SourceBadge label="麥克風" status={meeting.state.mic} level={meeting.state.levels.me} />
            <SourceBadge label="系統音訊" status={meeting.state.system} level={meeting.state.levels.them} />
            {recordButton}
            <button className="secondary" onClick={toggleCompact} title="Ctrl+Shift+M">
              精簡模式
            </button>
          </>
        )}
      </header>

      {meeting.state.errors.length > 0 && (
        <div className="errors">
          {meeting.state.errors.map((e, i) => (
            <p key={i} className="err">
              {e}
            </p>
          ))}
        </div>
      )}

      {tab === 'assistant' ? (
        <AssistantView
          meeting={meeting.state}
          cards={assist.cards}
          notes={notes}
          onNotesChange={setNotes}
          onRun={run}
          onClear={assist.clear}
        />
      ) : (
        <SettingsView settings={settings} onChange={setSettings} />
      )}

      {showConsent && (
        <ConsentDialog
          onCancel={() => setShowConsent(false)}
          onAccept={() => {
            setShowConsent(false)
            void window.cuemate.acknowledgeConsent().then(setSettings)
            void meeting.start()
          }}
        />
      )}
    </main>
  )
}

function SourceBadge({ label, status, level }: { label: string; status: string; level: number }) {
  return (
    <span className={`source ${status}`} title={status === 'error' ? '無法啟用' : undefined}>
      {label}
      <span className="meter">
        <span style={{ width: `${Math.min(100, level * 300)}%` }} />
      </span>
    </span>
  )
}
