import { describe, expect, it } from 'vitest'
import { Segmenter } from './segmenter'
import { encodeWav } from './wav'

const SR = 16000
const tone = (ms: number, amp = 0.2) =>
  Float32Array.from({ length: (SR * ms) / 1000 }, (_, i) => amp * Math.sin((2 * Math.PI * 440 * i) / SR))
const silence = (ms: number) => new Float32Array((SR * ms) / 1000)

describe('encodeWav', () => {
  it('writes a valid 16-bit mono header', () => {
    const buf = encodeWav(Float32Array.from([0, 1, -1]), SR)
    const v = new DataView(buf)
    expect(buf.byteLength).toBe(44 + 6)
    expect(String.fromCharCode(...new Uint8Array(buf, 0, 4))).toBe('RIFF')
    expect(v.getUint32(24, true)).toBe(SR)
    expect(v.getUint16(34, true)).toBe(16)
    expect(v.getInt16(46, true)).toBe(0x7fff)
    expect(v.getInt16(48, true)).toBe(-0x8000)
  })
})

describe('Segmenter', () => {
  it('emits one segment per utterance, ended by silence', () => {
    const seg = new Segmenter({ sampleRate: SR })
    const out = [...seg.push(silence(500)), ...seg.push(tone(1000)), ...seg.push(silence(1000))]
    expect(out).toHaveLength(1)
    // pre-roll (300 ms) + speech (1000 ms) + trailing silence (700 ms)
    expect(out[0]!.samples.length / SR).toBeCloseTo(2.0, 1)
    expect(out[0]!.startMs).toBeCloseTo(200, -2)
  })

  it('drops very short noises', () => {
    const seg = new Segmenter({ sampleRate: SR })
    expect([...seg.push(tone(90)), ...seg.push(silence(1000))]).toHaveLength(0)
  })

  it('splits long speech at the max length', () => {
    const seg = new Segmenter({ sampleRate: SR, maxSegmentMs: 3000 })
    expect(seg.push(tone(7000)).length).toBe(2)
    expect(seg.flush()).toHaveLength(1)
  })

  it('handles input in small, uneven chunks', () => {
    const seg = new Segmenter({ sampleRate: SR })
    const audio = Float32Array.from([...tone(800), ...silence(1000)])
    const out = []
    for (let i = 0; i < audio.length; i += 129) out.push(...seg.push(audio.slice(i, i + 129)))
    expect(out).toHaveLength(1)
  })
})
