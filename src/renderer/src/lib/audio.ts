import type { Speaker } from '../../../shared/types'
import { Segmenter, type Segment } from './segmenter'

export const SAMPLE_RATE = 16000

/** Captures one audio source, resamples to 16 kHz mono and emits utterance segments. */
export class AudioSource {
  private ctx: AudioContext | null = null
  private node: AudioWorkletNode | null = null
  private segmenter = new Segmenter({ sampleRate: SAMPLE_RATE })
  private startedAt = 0

  constructor(
    readonly speaker: Speaker,
    private readonly stream: MediaStream,
    private readonly onSegment: (speaker: Speaker, seg: Segment, startedAt: number) => void,
    private readonly onLevel?: (level: number) => void
  ) {}

  async start(): Promise<void> {
    // Chromium resamples the source to the context rate for us.
    this.ctx = new AudioContext({ sampleRate: SAMPLE_RATE })
    await this.ctx.audioWorklet.addModule(new URL('./pcm-worklet.js', document.baseURI).href)
    const src = this.ctx.createMediaStreamSource(this.stream)
    this.node = new AudioWorkletNode(this.ctx, 'pcm-capture', { channelCount: 1, channelCountMode: 'explicit' })
    this.startedAt = Date.now()
    this.node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      if (this.onLevel) {
        let peak = 0
        for (const s of e.data) peak = Math.max(peak, Math.abs(s))
        this.onLevel(peak)
      }
      for (const seg of this.segmenter.push(e.data)) this.onSegment(this.speaker, seg, this.startedAt)
    }
    src.connect(this.node)
    // The graph is only pulled when it reaches the destination, so route it through a muted gain.
    const mute = this.ctx.createGain()
    mute.gain.value = 0
    this.node.connect(mute).connect(this.ctx.destination)
  }

  async stop(): Promise<void> {
    for (const seg of this.segmenter.flush()) this.onSegment(this.speaker, seg, this.startedAt)
    this.node?.port.close()
    this.node?.disconnect()
    this.stream.getTracks().forEach((t) => t.stop())
    await this.ctx?.close()
    this.ctx = null
    this.node = null
  }
}

export async function getMicrophoneStream(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
    video: false
  })
}

/** System audio (what the other participants say) via Windows WASAPI loopback. */
export async function getSystemAudioStream(): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true })
  // We only need the audio; drop the screen video right away.
  stream.getVideoTracks().forEach((t) => {
    t.stop()
    stream.removeTrack(t)
  })
  if (stream.getAudioTracks().length === 0) throw new Error('系統音訊不可用')
  return stream
}
