// Playback engine: builds a timeline of events for the whole performance and
// schedules it with a look-ahead scheduler on the Web Audio clock.
import { buildMeasures, parseMusic, playOrder, resolvedChords, type Measure } from '../lib/chart'
import { transposeChord, useSharps, transposeKey, type Chord } from '../lib/chords'
import type { Song } from '../lib/ireal'
import { playDrum, type ClickSound, type Drum } from './drums'
import { generate, resetGenerators, styleFor, STYLES, type StyleDef, type Track } from './styles'

export const INSTRUMENTS: Record<string, { name: string; lo: number; hi: number; release: number; tracks: Track[] }> = {
  piano: { name: 'Piano', lo: 36, hi: 84, release: 0.25, tracks: ['chords', 'pad'] },
  epiano: { name: 'Electric Piano', lo: 36, hi: 84, release: 0.3, tracks: ['chords', 'pad'] },
  guitar: { name: 'Nylon Guitar', lo: 40, hi: 76, release: 0.2, tracks: ['chords'] },
  vibes: { name: 'Vibraphone', lo: 48, hi: 84, release: 0.4, tracks: ['chords', 'pad'] },
  organ: { name: 'Organ', lo: 36, hi: 84, release: 0.08, tracks: ['chords', 'pad'] },
  strings: { name: 'Strings', lo: 36, hi: 84, release: 0.5, tracks: ['pad', 'chords'] },
  bass: { name: 'Acoustic Bass', lo: 24, hi: 60, release: 0.08, tracks: ['bass'] },
  ebass: { name: 'Electric Bass', lo: 24, hi: 60, release: 0.08, tracks: ['bass'] },
}

export interface PlaySettings {
  tempo: number // 0 = style default
  repeats: number
  transpose: number // semitones applied to the written key
  style: string // style id ('' = from song)
  barLength: 0.5 | 1 | 2
  rich: boolean
  practiceTempo: number // bpm added each chorus
  practiceTranspose: number // semitones added each chorus (0 = off)
  countIn: 'auto' | 'off' | '1' | '2'
  countInVolume: number
  click1: ClickSound
  click2: ClickSound
  metronome: boolean
  instruments: Record<Track, string> // '' = style default, 'off' = muted
  volumes: Record<Track, number>
  master: number
  reverb: number
}

export const DEFAULT_SETTINGS: PlaySettings = {
  tempo: 0,
  repeats: 3,
  transpose: 0,
  style: '',
  barLength: 1,
  rich: false,
  practiceTempo: 0,
  practiceTranspose: 0,
  countIn: 'auto',
  countInVolume: 0.8,
  click1: 'cowbell',
  click2: 'rim',
  metronome: false,
  instruments: { chords: '', pad: '', bass: '', drums: '' },
  volumes: { chords: 0.75, pad: 0.6, bass: 0.85, drums: 0.7 },
  master: 0.8,
  reverb: 0.2,
}

type Ev =
  | { time: number; kind: 'note'; track: Track; inst: string; midi: number; dur: number; vel: number }
  | { time: number; kind: 'drum'; drum: Drum; vel: number; click?: boolean }

export interface Visual {
  time: number
  order: number // index in play order (-1 = count-in)
  measure: number
  cell: number | null
  chorus: number
  transpose: number
  tempo: number
  beat: number
}

export interface Performance {
  events: Ev[]
  visuals: Visual[]
  duration: number
  measures: Measure[]
  style: StyleDef
}

export function resolveStyle(song: Song, s: PlaySettings): StyleDef {
  if (s.style) return STYLES.find((x) => x.id === s.style) ?? styleFor(song.groove, song.style)
  return styleFor(song.groove, song.style)
}

export function effectiveTempo(song: Song, s: PlaySettings): number {
  return s.tempo || song.bpm || resolveStyle(song, s).tempo
}

/** Build every event of a performance starting at play-order position `startAt`. */
export function buildPerformance(song: Song, s: PlaySettings, startAt = 0): Performance {
  const style = resolveStyle(song, s)
  const measures = buildMeasures(parseMusic(song.music)).map((m) => ({ ...m, beats: m.beats * s.barLength }))
  // rescale chord positions for bar length
  for (const m of measures) m.chords = m.chords.map((c) => ({ ...c, beat: c.beat * s.barLength, beats: c.beats * s.barLength }))
  const order = playOrder(measures, Math.max(1, s.repeats))
  const baseTempo = effectiveTempo(song, s)
  const events: Ev[] = []
  const visuals: Visual[] = []
  const inst = (t: Track) => {
    const v = s.instruments[t]
    if (v === 'off') return ''
    if (v) return v
    if (t === 'chords') return style.chords
    if (t === 'bass') return style.bass
    if (t === 'pad') return style.pad
    return 'kit'
  }
  resetGenerators(song.title.length * 7919 + 13)
  let time = 0.05
  // count-in
  const firstM = measures[order[startAt]?.measure ?? 0]
  const beatsPerBar = firstM ? Math.max(2, Math.round(firstM.beats)) : 4
  const ciBars = s.countIn === 'off' ? 0 : s.countIn === '2' ? 2 : s.countIn === '1' ? 1 : baseTempo >= 180 ? 2 : 1
  const startTempo = baseTempo + s.practiceTempo * (order[startAt]?.chorus ?? 0)
  const spbStart = 60 / startTempo
  for (let b = 0; b < ciBars * beatsPerBar; b++) {
    const accent = b % beatsPerBar === 0
    events.push({ time, kind: 'drum', drum: accent ? s.click1 : s.click2, vel: s.countInVolume, click: true })
    visuals.push({ time, order: -1, measure: -1, cell: null, chorus: 0, transpose: s.transpose, tempo: startTempo, beat: b })
    time += spbStart
  }
  let prevChorus = -1
  for (let k = startAt; k < order.length; k++) {
    const { measure: mi, chorus } = order[k]
    const m = measures[mi]
    const tempo = baseTempo + s.practiceTempo * chorus
    const spb = 60 / tempo
    const transpose = s.transpose + s.practiceTranspose * chorus
    const sharps = useSharps(transposeKey(song.key || 'C', transpose))
    const tr = (c: Chord | null) => (c ? transposeChord(c, transpose, sharps) : null)
    const chords = resolvedChords(measures, mi).map((c) => ({ chord: tr(c.chord), beat: c.beat, beats: c.beats, cell: c.cell }))
    // empty measure or leading slashes: the previous chord keeps sounding
    let effective = chords
    const firstBeat = chords.length ? chords[0].beat : m.beats
    if (firstBeat > 0) {
      for (let j = k - 1; j >= 0; j--) {
        const pc = resolvedChords(measures, order[j].measure)
        if (pc.length) {
          effective = [{ chord: tr(pc[pc.length - 1].chord), beat: 0, beats: firstBeat, cell: -1 }, ...chords]
          break
        }
      }
    }
    const nextIdx = order[k + 1]
    let next: Chord | null = null
    if (nextIdx) {
      const nc = resolvedChords(measures, nextIdx.measure)
      if (nc.length) next = tr(nc[0].chord)
      else next = effective.length ? effective[effective.length - 1].chord : null
    }
    const gen = generate(
      style,
      {
        chords: effective,
        beats: m.beats,
        next,
        barInPhrase: k - (order.findIndex((o) => o.chorus === chorus) || 0),
        first: !!m.section || chorus !== prevChorus,
        lastOfChorus: !order[k + 1] || order[k + 1].chorus !== chorus,
        rich: s.rich,
        pad: !!inst('pad'),
      },
      tempo,
    )
    prevChorus = chorus
    for (const n of gen.notes) {
      const instrument = inst(n.track)
      if (!instrument) continue
      for (const midi of n.notes) events.push({ time: time + n.t * spb, kind: 'note', track: n.track, inst: instrument, midi, dur: Math.max(0.05, n.d * spb), vel: n.v })
    }
    if (inst('drums')) for (const d of gen.drums) events.push({ time: time + d.t * spb, kind: 'drum', drum: d.drum, vel: d.v })
    if (s.metronome) for (let b = 0; b < m.beats; b++) events.push({ time: time + b * spb, kind: 'drum', drum: b === 0 ? s.click1 : s.click2, vel: s.countInVolume * 0.8, click: true })
    // visuals: one per beat, with active chord cell (only chords written in this measure)
    for (let b = 0; b < Math.ceil(m.beats); b++) {
      let cell: number | null = null
      for (const c of m.chords) if (c.beat <= b + 1e-6) cell = c.cell
      visuals.push({ time: time + b * spb, order: k, measure: mi, cell, chorus, transpose, tempo, beat: b })
    }
    time += m.beats * spb
  }
  events.sort((a, b) => a.time - b.time)
  return { events, visuals, duration: time + 1.5, measures, style }
}

// ---------------- audio graph ----------------

const sampleCache = new Map<string, AudioBuffer>()
const loading = new Map<string, Promise<void>>()

function sampleNotes(inst: string): number[] {
  const d = INSTRUMENTS[inst]
  const out: number[] = []
  for (let m = d.lo; m <= d.hi; m += 3) out.push(m)
  return out
}

export function loadInstrument(ctx: BaseAudioContext, inst: string): Promise<void> {
  if (!INSTRUMENTS[inst]) return Promise.resolve()
  const key = inst
  if (loading.has(key)) return loading.get(key)!
  const p = Promise.all(
    sampleNotes(inst).map(async (m) => {
      const id = `${inst}/${m}`
      if (sampleCache.has(id)) return
      const r = await fetch(`/samples/${inst}/${m}.mp3`)
      const buf = await r.arrayBuffer()
      const audio = await ctx.decodeAudioData(buf)
      sampleCache.set(id, audio)
    }),
  ).then(() => undefined)
  loading.set(key, p)
  p.catch(() => loading.delete(key))
  return p
}

function playSample(ctx: BaseAudioContext, out: AudioNode, inst: string, midi: number, t: number, dur: number, vel: number) {
  const d = INSTRUMENTS[inst]
  if (!d) return
  let m = midi
  while (m < d.lo - 1) m += 12
  while (m > d.hi + 1) m -= 12
  const base = Math.max(d.lo, Math.min(d.hi, d.lo + Math.round((m - d.lo) / 3) * 3))
  const buf = sampleCache.get(`${inst}/${base}`)
  if (!buf) return
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = Math.pow(2, (m - base) / 12)
  const g = ctx.createGain()
  const peak = 0.15 + vel * vel * 0.85
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + 0.005)
  const end = t + dur
  g.gain.setValueAtTime(peak, end)
  g.gain.exponentialRampToValueAtTime(0.0001, end + d.release)
  src.connect(g).connect(out)
  src.start(t)
  src.stop(end + d.release + 0.05)
}

function makeImpulse(ctx: BaseAudioContext, seconds = 2.2): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds)
  const b = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
  }
  return b
}

interface Graph {
  master: GainNode
  tracks: Record<Track, GainNode>
  clickGain: GainNode
  reverbSend: GainNode
}

function buildGraph(ctx: BaseAudioContext, s: PlaySettings): Graph {
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -10
  comp.ratio.value = 3
  const master = ctx.createGain()
  master.gain.value = s.master
  master.connect(comp).connect(ctx.destination)
  const reverb = ctx.createConvolver()
  reverb.buffer = makeImpulse(ctx)
  const reverbSend = ctx.createGain()
  reverbSend.gain.value = s.reverb
  reverbSend.connect(reverb).connect(master)
  const mk = (v: number) => {
    const g = ctx.createGain()
    g.gain.value = v
    g.connect(master)
    g.connect(reverbSend)
    return g
  }
  const tracks = {
    chords: mk(s.volumes.chords),
    pad: mk(s.volumes.pad),
    bass: mk(s.volumes.bass * 1.3),
    drums: mk(s.volumes.drums),
  }
  const clickGain = ctx.createGain()
  clickGain.gain.value = 1
  clickGain.connect(master)
  return { master, tracks, clickGain, reverbSend }
}

function scheduleEvent(ctx: BaseAudioContext, g: Graph, e: Ev, offset: number) {
  const t = e.time + offset
  if (e.kind === 'note') playSample(ctx, g.tracks[e.track], e.inst, e.midi, t, e.dur, e.vel)
  else playDrum(ctx, e.click ? g.clickGain : g.tracks.drums, e.drum, t, e.vel)
}

function neededInstruments(p: Performance): string[] {
  const set = new Set<string>()
  for (const e of p.events) if (e.kind === 'note') set.add(e.inst)
  return [...set]
}

// ---------------- live player ----------------

export type PlayerListener = (v: Visual | null, playing: boolean, loading: boolean) => void

export class Player {
  ctx: AudioContext | null = null
  graph: Graph | null = null
  perf: Performance | null = null
  startTime = 0
  idx = 0
  timer: number | null = null
  raf: number | null = null
  vIdx = 0
  playing = false
  loading = false
  listeners = new Set<PlayerListener>()
  errorListeners = new Set<(msg: string) => void>()
  last: Visual | null = null
  song: Song | null = null
  settings: PlaySettings = DEFAULT_SETTINGS
  private token = 0

  ensureCtx(): AudioContext {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AC({ latencyHint: 'interactive' })
      const nav = navigator as Navigator & { audioSession?: { type: string } }
      if (nav.audioSession) nav.audioSession.type = 'playback'
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  subscribe(fn: PlayerListener) {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  onError(fn: (msg: string) => void) {
    this.errorListeners.add(fn)
    return () => {
      this.errorListeners.delete(fn)
    }
  }
  private emit() {
    for (const l of this.listeners) l(this.last, this.playing, this.loading)
  }

  async play(song: Song, s: PlaySettings, startAt = 0) {
    this.stop(false)
    const token = ++this.token
    const ctx = this.ensureCtx()
    // unlock iOS audio by playing a silent buffer synchronously within the gesture
    const silent = ctx.createBufferSource()
    silent.buffer = ctx.createBuffer(1, 1, 22050)
    silent.connect(ctx.destination)
    silent.start()
    this.song = song
    this.settings = s
    const perf = buildPerformance(song, s, startAt)
    this.loading = true
    this.playing = true
    this.emit()
    try {
      await Promise.all(neededInstruments(perf).map((i) => loadInstrument(ctx, i)))
    } catch {
      if (token !== this.token) return
      this.stop()
      for (const l of this.errorListeners) l(navigator.onLine ? 'Could not load the instrument sounds' : 'Instrument sounds need a connection the first time')
      return
    }
    if (token !== this.token) return
    this.loading = false
    this.graph = buildGraph(ctx, s)
    this.perf = perf
    this.startTime = ctx.currentTime + 0.1
    this.idx = 0
    this.vIdx = 0
    this.tick()
    this.timer = window.setInterval(() => this.tick(), 25)
    const frame = () => {
      this.updateVisual()
      if (this.playing) this.raf = requestAnimationFrame(frame)
    }
    this.raf = requestAnimationFrame(frame)
    this.emit()
  }

  private tick() {
    if (!this.ctx || !this.perf || !this.graph) return
    const now = this.ctx.currentTime - this.startTime
    const horizon = now + 0.2
    const ev = this.perf.events
    while (this.idx < ev.length && ev[this.idx].time < horizon) {
      if (ev[this.idx].time >= now - 0.05) scheduleEvent(this.ctx, this.graph, ev[this.idx], this.startTime)
      this.idx++
    }
    if (now > this.perf.duration) this.stop()
  }

  private updateVisual() {
    if (!this.ctx || !this.perf) return
    const now = this.ctx.currentTime - this.startTime
    const vs = this.perf.visuals
    let changed = false
    while (this.vIdx < vs.length && vs[this.vIdx].time <= now) {
      this.last = vs[this.vIdx]
      this.vIdx++
      changed = true
    }
    if (changed) this.emit()
  }

  /** live mixer changes (no rebuild needed) */
  applyMix(s: PlaySettings) {
    this.settings = s
    if (!this.graph || !this.ctx) return
    const t = this.ctx.currentTime
    this.graph.master.gain.setTargetAtTime(s.master, t, 0.02)
    this.graph.reverbSend.gain.setTargetAtTime(s.reverb, t, 0.02)
    for (const k of ['chords', 'pad', 'drums'] as Track[]) this.graph.tracks[k].gain.setTargetAtTime(s.volumes[k], t, 0.02)
    this.graph.tracks.bass.gain.setTargetAtTime(s.volumes.bass * 1.3, t, 0.02)
  }

  /** restart from the current position with new settings */
  restart(song: Song, s: PlaySettings) {
    if (!this.playing) return
    const pos = this.last && this.last.order >= 0 ? this.last.order + 1 : 0
    void this.play(song, { ...s, countIn: 'off' }, pos)
  }

  stop(emit = true) {
    this.token++
    if (this.timer) clearInterval(this.timer)
    if (this.raf) cancelAnimationFrame(this.raf)
    this.timer = null
    this.raf = null
    if (this.graph && this.ctx) {
      const g = this.graph
      g.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03)
      setTimeout(() => g.master.disconnect(), 300)
    }
    this.graph = null
    this.perf = null
    this.playing = false
    this.loading = false
    this.last = null
    if (emit) this.emit()
  }

  /** play a single chord (chord diagrams / editor preview) */
  async preview(notes: number[], inst = 'piano') {
    const ctx = this.ensureCtx()
    await loadInstrument(ctx, inst)
    const out = ctx.createGain()
    out.gain.value = 0.7
    out.connect(ctx.destination)
    const t = ctx.currentTime + 0.02
    notes.forEach((n, i) => playSample(ctx, out, inst, n, t + i * 0.01, 1.2, 0.6))
  }
}

export const player = new Player()

// ---------------- export ----------------

export async function renderWav(song: Song, s: PlaySettings, onProgress?: (p: number) => void): Promise<Blob> {
  const perf = buildPerformance(song, { ...s, countIn: 'off' })
  const rate = 44100
  const ctx = new OfflineAudioContext(2, Math.ceil(perf.duration * rate), rate)
  await Promise.all(neededInstruments(perf).map((i) => loadInstrument(ctx, i)))
  const g = buildGraph(ctx, s)
  for (const e of perf.events) scheduleEvent(ctx, g, e, 0)
  onProgress?.(0.5)
  const buf = await ctx.startRendering()
  onProgress?.(1)
  return wavBlob(buf)
}

function wavBlob(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels
  const len = buf.length * ch * 2 + 44
  const view = new DataView(new ArrayBuffer(len))
  let p = 0
  const w32 = (v: number) => {
    view.setUint32(p, v, true)
    p += 4
  }
  const w16 = (v: number) => {
    view.setUint16(p, v, true)
    p += 2
  }
  const str = (s: string) => {
    for (const c of s) view.setUint8(p++, c.charCodeAt(0))
  }
  str('RIFF')
  w32(len - 8)
  str('WAVE')
  str('fmt ')
  w32(16)
  w16(1)
  w16(ch)
  w32(buf.sampleRate)
  w32(buf.sampleRate * ch * 2)
  w16(ch * 2)
  w16(16)
  str('data')
  w32(buf.length * ch * 2)
  const data = Array.from({ length: ch }, (_, i) => buf.getChannelData(i))
  for (let i = 0; i < buf.length; i++)
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, data[c][i]))
      view.setInt16(p, v < 0 ? v * 0x8000 : v * 0x7fff, true)
      p += 2
    }
  return new Blob([view], { type: 'audio/wav' })
}

const GM_PROGRAM: Record<string, number> = { piano: 0, epiano: 4, guitar: 24, vibes: 11, organ: 16, strings: 48, bass: 32, ebass: 33 }
const GM_DRUM: Partial<Record<Drum, number>> = {
  kick: 36, snare: 38, ghost: 38, rim: 37, hat: 42, hatOpen: 46, hatFoot: 44, ride: 51, rideBell: 53, crash: 49,
  brush: 40, brushTap: 38, shaker: 70, clave: 75, cowbell: 56, congaLow: 64, congaHigh: 63, congaSlap: 62, bongo: 60,
  tom: 45, guiro: 73, tambourine: 54, click: 33, clickAccent: 34,
}

export function renderMidi(song: Song, s: PlaySettings): Blob {
  const perf = buildPerformance(song, { ...s, countIn: 'off' })
  const tempo = effectiveTempo(song, s)
  const PPQ = 480
  const toTicks = (sec: number) => Math.round((sec * tempo * PPQ) / 60)
  const chanOf: Record<Track, number> = { chords: 0, pad: 1, bass: 2, drums: 9 }
  type Raw = { tick: number; data: number[] }
  const raws: Raw[] = []
  const progs = new Map<number, number>()
  for (const e of perf.events) {
    if (e.kind === 'note') {
      const ch = chanOf[e.track]
      progs.set(ch, GM_PROGRAM[e.inst] ?? 0)
      const v = Math.max(1, Math.min(127, Math.round(e.vel * 110)))
      raws.push({ tick: toTicks(e.time), data: [0x90 | ch, e.midi, v] })
      raws.push({ tick: toTicks(e.time + e.dur), data: [0x80 | ch, e.midi, 0] })
    } else {
      const n = GM_DRUM[e.drum] ?? 76
      raws.push({ tick: toTicks(e.time), data: [0x99, n, Math.max(1, Math.round(e.vel * 110))] })
      raws.push({ tick: toTicks(e.time) + 60, data: [0x89, n, 0] })
    }
  }
  raws.sort((a, b) => a.tick - b.tick || (a.data[0] & 0xf0) - (b.data[0] & 0xf0))
  const bytes: number[] = []
  const vlq = (n: number) => {
    const out = [n & 0x7f]
    while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80)
    bytes.push(...out)
  }
  const usPerQ = Math.round(60000000 / tempo)
  vlq(0)
  bytes.push(0xff, 0x51, 0x03, (usPerQ >> 16) & 0xff, (usPerQ >> 8) & 0xff, usPerQ & 0xff)
  for (const [ch, prog] of progs) {
    vlq(0)
    bytes.push(0xc0 | ch, prog)
  }
  let last = 0
  for (const r of raws) {
    vlq(Math.max(0, r.tick - last))
    last = Math.max(last, r.tick)
    bytes.push(...r.data)
  }
  vlq(0)
  bytes.push(0xff, 0x2f, 0x00)
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (PPQ >> 8) & 0xff, PPQ & 0xff]
  const trk = [0x4d, 0x54, 0x72, 0x6b, (bytes.length >>> 24) & 0xff, (bytes.length >> 16) & 0xff, (bytes.length >> 8) & 0xff, bytes.length & 0xff]
  return new Blob([new Uint8Array([...header, ...trk, ...bytes])], { type: 'audio/midi' })
}
