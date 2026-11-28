import { useCallback, useRef, useState } from 'react'
import type { Speaker, TranscriptEntry } from '../../../shared/types'
import { AudioSource, getMicrophoneStream, getSystemAudioStream, SAMPLE_RATE } from '../lib/audio'
import type { Segment } from '../lib/segmenter'
import { encodeWav } from '../lib/wav'

export type SourceStatus = 'off' | 'on' | 'error'

export interface MeetingState {
  recording: boolean
  entries: TranscriptEntry[]
  mic: SourceStatus
  system: SourceStatus
  levels: Record<Speaker, number>
  errors: string[]
  pendingSegments: number
}

let nextId = 0

export function useMeeting() {
  const [recording, setRecording] = useState(false)
  const [entries, setEntries] = useState<TranscriptEntry[]>([])
  const [mic, setMic] = useState<SourceStatus>('off')
  const [system, setSystem] = useState<SourceStatus>('off')
  const [levels, setLevels] = useState<Record<Speaker, number>>({ me: 0, them: 0 })
  const [errors, setErrors] = useState<string[]>([])
  const [pendingSegments, setPending] = useState(0)
  const sources = useRef<AudioSource[]>([])
  const entriesRef = useRef<TranscriptEntry[]>([])

  const addError = useCallback((msg: string) => {
    setErrors((prev) => [...prev.slice(-4), msg])
  }, [])

  const handleSegment = useCallback(
    (speaker: Speaker, seg: Segment, startedAt: number) => {
      const at = startedAt + seg.startMs
      const wav = encodeWav(seg.samples, SAMPLE_RATE)
      const lastText = entriesRef.current.slice(-3).map((e) => e.text).join(' ')
      setPending((n) => n + 1)
      void window.cuemate
        .transcribe(wav, lastText)
        .then((r) => {
          if (!r.ok) {
            addError(r.error ?? '語音轉文字失敗')
            return
          }
          if (!r.text) return
          const entry: TranscriptEntry = { id: `t${nextId++}`, speaker, text: r.text, at }
          // Results can come back out of order; keep the list sorted by start time.
          const next = [...entriesRef.current, entry].sort((a, b) => a.at - b.at)
          entriesRef.current = next
          setEntries(next)
        })
        .finally(() => setPending((n) => n - 1))
    },
    [addError]
  )

  const throttledLevel = useRef<Record<Speaker, number>>({ me: 0, them: 0 })
  const onLevel = useCallback((speaker: Speaker, level: number) => {
    const last = throttledLevel.current[speaker]
    if (Math.abs(last - level) < 0.02) return
    throttledLevel.current[speaker] = level
    setLevels((prev) => ({ ...prev, [speaker]: level }))
  }, [])

  const start = useCallback(async () => {
    setErrors([])
    const started: AudioSource[] = []
    try {
      const s = new AudioSource('me', await getMicrophoneStream(), handleSegment, (l) => onLevel('me', l))
      await s.start()
      started.push(s)
      setMic('on')
    } catch (err) {
      setMic('error')
      addError(`麥克風無法啟用：${(err as Error).message}`)
    }
    try {
      const s = new AudioSource('them', await getSystemAudioStream(), handleSegment, (l) => onLevel('them', l))
      await s.start()
      started.push(s)
      setSystem('on')
    } catch (err) {
      setSystem('error')
      addError(`系統音訊無法啟用（對方的聲音不會被轉錄）：${(err as Error).message}`)
    }
    if (started.length === 0) return
    sources.current = started
    setRecording(true)
    void window.cuemate.setRecording(true)
  }, [addError, handleSegment, onLevel])

  const stop = useCallback(async () => {
    const current = sources.current
    sources.current = []
    await Promise.all(current.map((s) => s.stop()))
    setRecording(false)
    setMic('off')
    setSystem('off')
    setLevels({ me: 0, them: 0 })
    void window.cuemate.setRecording(false)
  }, [])

  const clear = useCallback(() => {
    entriesRef.current = []
    setEntries([])
  }, [])

  const state: MeetingState = { recording, entries, mic, system, levels, errors, pendingSegments }
  return { state, entriesRef, start, stop, clear }
}
