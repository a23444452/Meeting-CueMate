export interface SegmenterOptions {
  sampleRate: number
  /** Frame length used for the energy check. */
  frameMs?: number
  /** RMS level above which a frame counts as speech. */
  threshold?: number
  /** Silence that ends a segment. */
  silenceMs?: number
  /** Hard cap so long monologues still produce text regularly. */
  maxSegmentMs?: number
  /** Segments with less speech than this are dropped (coughs, clicks). */
  minSpeechMs?: number
  /** Audio kept from before speech starts, so the first syllable is not cut. */
  preRollMs?: number
}

export interface Segment {
  samples: Float32Array
  /** Offset of the first sample, in ms since the segmenter started. */
  startMs: number
}

/**
 * Splits a continuous audio stream into utterances using a simple energy-based
 * voice activity check. Feed it samples with push(); completed segments are returned.
 */
export class Segmenter {
  private readonly frameLen: number
  private readonly o: Required<SegmenterOptions>
  private pending = new Float32Array(0)
  private preRoll: Float32Array[] = []
  private current: Float32Array[] = []
  private inSpeech = false
  private speechFrames = 0
  private silenceFrames = 0
  private framesSeen = 0
  private segmentStartFrame = 0

  constructor(opts: SegmenterOptions) {
    this.o = {
      frameMs: 30,
      threshold: 0.01,
      silenceMs: 700,
      maxSegmentMs: 12000,
      minSpeechMs: 300,
      preRollMs: 300,
      ...opts
    }
    this.frameLen = Math.round((this.o.sampleRate * this.o.frameMs) / 1000)
  }

  push(input: Float32Array): Segment[] {
    const merged = new Float32Array(this.pending.length + input.length)
    merged.set(this.pending)
    merged.set(input, this.pending.length)
    const out: Segment[] = []
    let offset = 0
    while (offset + this.frameLen <= merged.length) {
      const seg = this.processFrame(merged.slice(offset, offset + this.frameLen))
      if (seg) out.push(seg)
      offset += this.frameLen
    }
    this.pending = merged.slice(offset)
    return out
  }

  /** Ends any open segment, e.g. when recording stops. */
  flush(): Segment[] {
    const seg = this.inSpeech ? this.finish() : null
    return seg ? [seg] : []
  }

  private processFrame(frame: Float32Array): Segment | null {
    const frameIndex = this.framesSeen++
    const speech = rms(frame) >= this.o.threshold
    const preRollFrames = Math.ceil(this.o.preRollMs / this.o.frameMs)

    if (!this.inSpeech) {
      if (!speech) {
        this.preRoll.push(frame)
        if (this.preRoll.length > preRollFrames) this.preRoll.shift()
        return null
      }
      this.inSpeech = true
      this.current = [...this.preRoll]
      this.segmentStartFrame = frameIndex - this.preRoll.length
      this.preRoll = []
      this.speechFrames = 0
      this.silenceFrames = 0
    }

    this.current.push(frame)
    if (speech) {
      this.speechFrames++
      this.silenceFrames = 0
    } else {
      this.silenceFrames++
    }

    const lengthMs = this.current.length * this.o.frameMs
    if (this.silenceFrames * this.o.frameMs >= this.o.silenceMs || lengthMs >= this.o.maxSegmentMs) {
      return this.finish()
    }
    return null
  }

  private finish(): Segment | null {
    const frames = this.current
    const speechMs = this.speechFrames * this.o.frameMs
    const startMs = this.segmentStartFrame * this.o.frameMs
    this.inSpeech = false
    this.current = []
    this.preRoll = []
    this.speechFrames = 0
    this.silenceFrames = 0
    if (speechMs < this.o.minSpeechMs) return null
    const samples = new Float32Array(frames.length * this.frameLen)
    frames.forEach((f, i) => samples.set(f, i * this.frameLen))
    return { samples, startMs }
  }
}

export function rms(frame: Float32Array): number {
  let sum = 0
  for (let i = 0; i < frame.length; i++) sum += (frame[i] ?? 0) ** 2
  return Math.sqrt(sum / Math.max(1, frame.length))
}
