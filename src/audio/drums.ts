// Synthesized drum kit and percussion: the stand-in for any recorded piece (kit.ts) that is not
// loaded yet, and the only sound for brushes and the Beep click.

export type Drum =
  | 'kick'
  | 'snare'
  | 'ghost'
  | 'rim'
  | 'hat'
  | 'hatOpen'
  | 'hatFoot'
  | 'ride'
  | 'rideBell'
  | 'crash'
  | 'brush'
  | 'brushTap'
  | 'shaker'
  | 'clave'
  | 'cowbell'
  | 'congaLow'
  | 'congaHigh'
  | 'congaSlap'
  | 'bongo'
  | 'tom'
  | 'guiro'
  | 'click'
  | 'clickAccent'
  | 'tambourine'
  | 'sticks'

let noiseBuf: AudioBuffer | null = null
function noise(ctx: BaseAudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf
  const len = ctx.sampleRate * 2
  const b = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  noiseBuf = b
  return b
}

function env(ctx: BaseAudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  g.connect(out)
  return g
}

function noiseSrc(ctx: BaseAudioContext, t: number, dur: number): AudioBufferSourceNode {
  const s = ctx.createBufferSource()
  s.buffer = noise(ctx)
  s.start(t, Math.random() * 1.5)
  s.stop(t + dur)
  return s
}

function osc(ctx: BaseAudioContext, type: OscillatorType, f: number, t: number, dur: number): OscillatorNode {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  o.start(t)
  o.stop(t + dur)
  return o
}

// metallic cymbal source (808 style: 6 detuned squares)
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800]
function metal(ctx: BaseAudioContext, t: number, dur: number, out: AudioNode, scale = 1) {
  for (const f of METAL) osc(ctx, 'square', f * scale, t, dur).connect(out)
}

export function playDrum(ctx: BaseAudioContext, out: AudioNode, drum: Drum, t: number, vel: number) {
  const v = Math.max(0.01, Math.min(1, vel))
  switch (drum) {
    case 'kick': {
      const o = osc(ctx, 'sine', 120, t, 0.5)
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12)
      o.connect(env(ctx, out, t, 0.9 * v, 0.003, 0.35))
      const c = osc(ctx, 'triangle', 300, t, 0.03)
      c.connect(env(ctx, out, t, 0.15 * v, 0.001, 0.02))
      break
    }
    case 'snare':
    case 'ghost': {
      const amp = drum === 'ghost' ? 0.25 : 0.7
      const n = noiseSrc(ctx, t, 0.3)
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 1200
      n.connect(hp).connect(env(ctx, out, t, amp * v, 0.002, 0.18))
      const o = osc(ctx, 'triangle', 190, t, 0.15)
      o.frequency.exponentialRampToValueAtTime(140, t + 0.1)
      o.connect(env(ctx, out, t, amp * 0.6 * v, 0.002, 0.08))
      break
    }
    case 'rim': {
      const o = osc(ctx, 'square', 1700, t, 0.05)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 1800
      bp.Q.value = 3
      o.connect(bp).connect(env(ctx, out, t, 0.5 * v, 0.001, 0.035))
      const o2 = osc(ctx, 'triangle', 420, t, 0.05)
      o2.connect(env(ctx, out, t, 0.3 * v, 0.001, 0.03))
      break
    }
    case 'hat':
    case 'hatOpen':
    case 'hatFoot': {
      const dur = drum === 'hatOpen' ? 0.35 : drum === 'hatFoot' ? 0.06 : 0.05
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = drum === 'hatFoot' ? 6000 : 7500
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 10000
      metal(ctx, t, dur + 0.05, bp)
      bp.connect(hp).connect(env(ctx, out, t, (drum === 'hatFoot' ? 0.18 : 0.22) * v, 0.001, dur))
      break
    }
    case 'ride':
    case 'rideBell': {
      const bell = drum === 'rideBell'
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = bell ? 3000 : 5000
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = bell ? 4000 : 9000
      bp.Q.value = 0.6
      metal(ctx, t, 1.2, bp, bell ? 1.6 : 1.27)
      bp.connect(hp).connect(env(ctx, out, t, (bell ? 0.16 : 0.12) * v, 0.002, bell ? 0.6 : 0.9))
      const n = noiseSrc(ctx, t, 0.9)
      const nh = ctx.createBiquadFilter()
      nh.type = 'highpass'
      nh.frequency.value = 8000
      n.connect(nh).connect(env(ctx, out, t, 0.05 * v, 0.001, 0.6))
      break
    }
    case 'crash': {
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 4000
      metal(ctx, t, 2, hp, 1.1)
      hp.connect(env(ctx, out, t, 0.12 * v, 0.003, 1.8))
      const n = noiseSrc(ctx, t, 2)
      const nh = ctx.createBiquadFilter()
      nh.type = 'highpass'
      nh.frequency.value = 5000
      n.connect(nh).connect(env(ctx, out, t, 0.18 * v, 0.003, 1.6))
      break
    }
    case 'brush': {
      // a swish
      const n = noiseSrc(ctx, t, 0.4)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(3000, t)
      bp.frequency.linearRampToValueAtTime(5000, t + 0.25)
      bp.Q.value = 0.7
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.09 * v, t + 0.12)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
      n.connect(bp).connect(g).connect(out)
      break
    }
    case 'brushTap': {
      const n = noiseSrc(ctx, t, 0.15)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 3500
      bp.Q.value = 0.8
      n.connect(bp).connect(env(ctx, out, t, 0.28 * v, 0.002, 0.1))
      break
    }
    case 'shaker': {
      const n = noiseSrc(ctx, t, 0.1)
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 6000
      n.connect(hp).connect(env(ctx, out, t, 0.12 * v, 0.01, 0.05))
      break
    }
    case 'tambourine': {
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 7000
      metal(ctx, t, 0.2, hp, 2)
      hp.connect(env(ctx, out, t, 0.12 * v, 0.002, 0.15))
      break
    }
    case 'clave': {
      osc(ctx, 'sine', 2500, t, 0.08).connect(env(ctx, out, t, 0.35 * v, 0.001, 0.06))
      break
    }
    case 'cowbell': {
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 800
      bp.Q.value = 1
      osc(ctx, 'square', 540, t, 0.3).connect(bp)
      osc(ctx, 'square', 800, t, 0.3).connect(bp)
      bp.connect(env(ctx, out, t, 0.25 * v, 0.001, 0.22))
      break
    }
    case 'congaLow':
    case 'congaHigh':
    case 'bongo': {
      const f = drum === 'congaLow' ? 190 : drum === 'congaHigh' ? 280 : 420
      const o = osc(ctx, 'sine', f * 1.15, t, 0.4)
      o.frequency.exponentialRampToValueAtTime(f, t + 0.04)
      o.connect(env(ctx, out, t, 0.5 * v, 0.002, drum === 'bongo' ? 0.12 : 0.22))
      break
    }
    case 'congaSlap': {
      const n = noiseSrc(ctx, t, 0.08)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 1500
      n.connect(bp).connect(env(ctx, out, t, 0.4 * v, 0.001, 0.05))
      osc(ctx, 'sine', 330, t, 0.1).connect(env(ctx, out, t, 0.25 * v, 0.001, 0.06))
      break
    }
    case 'tom': {
      const o = osc(ctx, 'sine', 160, t, 0.5)
      o.frequency.exponentialRampToValueAtTime(100, t + 0.2)
      o.connect(env(ctx, out, t, 0.6 * v, 0.002, 0.35))
      break
    }
    case 'guiro': {
      for (let k = 0; k < 6; k++) {
        const n = noiseSrc(ctx, t + k * 0.012, 0.012)
        const bp = ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.value = 4000
        n.connect(bp).connect(env(ctx, out, t + k * 0.012, 0.12 * v, 0.001, 0.01))
      }
      break
    }
    case 'sticks': {
      // two hickory sticks: a short woody knock with a couple of resonances
      const n = noiseSrc(ctx, t, 0.05)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 2600
      bp.Q.value = 1.5
      n.connect(bp).connect(env(ctx, out, t, 0.6 * v, 0.0005, 0.03))
      osc(ctx, 'sine', 1900, t, 0.06).connect(env(ctx, out, t, 0.2 * v, 0.0005, 0.04))
      osc(ctx, 'sine', 3300, t, 0.04).connect(env(ctx, out, t, 0.12 * v, 0.0005, 0.025))
      break
    }
    case 'click':
    case 'clickAccent': {
      const f = drum === 'clickAccent' ? 1600 : 1100
      osc(ctx, 'sine', f, t, 0.06).connect(env(ctx, out, t, 0.5 * v, 0.001, 0.04))
      break
    }
  }
}

export type ClickSound = 'sticks' | 'cowbell' | 'rim' | 'clave' | 'hat' | 'click' | 'kick' | 'brushTap'

/** count-in and metronome sounds; all but Beep and Brush are recorded (kit.ts) */
export const CLICK_SOUNDS: { id: ClickSound; name: string }[] = [
  { id: 'sticks', name: 'Sticks' },
  { id: 'rim', name: 'Rim' },
  { id: 'hat', name: 'Hi-hat' },
  { id: 'cowbell', name: 'Cowbell' },
  { id: 'clave', name: 'Clave' },
  { id: 'kick', name: 'Kick' },
  { id: 'brushTap', name: 'Brush' },
  { id: 'click', name: 'Beep' },
]

/** the drum a click sound plays: a hi-hat click is the foot chick, an accented beep is higher */
export function clickDrum(sound: ClickSound, accent: boolean): Drum {
  if (sound === 'hat') return 'hatFoot'
  if (sound === 'click') return accent ? 'clickAccent' : 'click'
  return sound
}
