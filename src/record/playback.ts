// Plays a take back in the app: the stems (band left, you right) decoded and played as two
// parts, so the balance and sync offset apply live. A video take shows its video muted and
// follows the audio clock, nudging the video's speed when it drifts.
import { player } from '../audio/engine'
import { takes } from './db'
import { balanceGains, encodeWav, findLag, mixStems, playbackSchedule, type TakeMeta } from './takes'

export interface PlaybackState {
  id: string | null
  playing: boolean
  loading: boolean
  pos: number
  duration: number
  error: string
}

/** decoding a long take holds it all in memory; past this the recorded mix plays as a file */
const MAX_DECODE_SECONDS = 12 * 60
/** measuring the video file's lag decodes its sound too; skip it for long takes */
const MAX_LAG_SECONDS = 6 * 60

export class TakePlayback {
  state: PlaybackState = { id: null, playing: false, loading: false, pos: 0, duration: 0, error: '' }
  private listeners = new Set<() => void>()
  private buf: AudioBuffer | null = null
  private bufId: string | null = null
  private meta: TakeMeta | null = null
  private sources: AudioBufferSourceNode[] = []
  private nodes: AudioNode[] = []
  private bandGain: GainNode | null = null
  private voiceGain: GainNode | null = null
  private t0 = 0 // ctx time when `from` was playing
  private from = 0
  private raf = 0
  private media: HTMLMediaElement | null = null
  private mediaOnly = false // play the recorded mix straight from the file
  private token = 0

  constructor() {
    // the band starting stops a take playing
    player.subscribe((_v, playing) => {
      if (playing && this.state.playing) this.pause()
    })
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  getState = () => this.state
  private set(patch: Partial<PlaybackState>) {
    this.state = { ...this.state, ...patch }
    for (const l of this.listeners) l()
  }

  /** the panel's <video> (shown for video takes, hidden for sound-only ones) */
  attach(el: HTMLMediaElement | null) {
    if (this.media && this.media !== el) this.media.pause()
    this.media = el
  }

  position(): number {
    if (!this.state.playing) return this.state.pos
    if (this.mediaOnly) return this.media?.currentTime ?? this.state.pos
    const ctx = player.ctx
    if (!ctx) return this.state.pos
    return Math.min(this.state.duration, this.from + Math.max(0, ctx.currentTime - this.t0))
  }

  async play(take: TakeMeta, from?: number) {
    // keep a lag measured since the panel last loaded its list
    let meta = this.meta?.id === take.id && take.mainLag === undefined ? { ...take, mainLag: this.meta.mainLag } : take
    const token = ++this.token
    this.stopSources()
    if (player.playing) player.stop()
    const ctx = player.ensureCtx() // inside the tap, for iOS
    const same = this.state.id === meta.id
    const start = from ?? (same && this.state.pos < meta.duration - 0.05 ? this.state.pos : 0)
    this.meta = meta
    this.set({ id: meta.id, duration: meta.duration, pos: start, error: '' })
    this.mediaOnly = meta.duration > MAX_DECODE_SECONDS
    if (!this.mediaOnly && this.bufId !== meta.id) {
      this.set({ loading: true })
      try {
        const blob = await takes.file(meta.id, 'stems')
        if (!blob) throw new Error('missing')
        const buf = await ctx.decodeAudioData(await blob.arrayBuffer())
        if (token !== this.token) return
        this.buf = buf
        this.bufId = meta.id
        if (buf.duration > 0.5) this.set({ duration: Math.min(meta.duration, buf.duration) })
      } catch {
        if (token !== this.token) return
        // can't decode the stems here: fall back to the recorded mix
        this.mediaOnly = true
      }
      this.set({ loading: false })
    }
    if (token !== this.token) return
    if (meta.video && !this.mediaOnly && meta.mainLag === undefined) {
      const lag = meta.duration <= MAX_LAG_SECONDS ? await this.measureLag(meta, ctx) : 0
      if (token !== this.token) return
      meta = { ...meta, mainLag: lag }
      this.meta = meta
      void takes.update(meta.id, { mainLag: lag })
    }
    const media = this.media
    if (this.mediaOnly) {
      if (!media) return this.set({ error: 'Could not play this take' })
      media.muted = false
      media.playbackRate = 1
      if (Math.abs(media.currentTime - start) > 0.05) media.currentTime = start
      try {
        await media.play()
      } catch {
        return this.set({ error: 'Could not play this take' })
      }
      this.set({ playing: true })
      this.loop()
      return
    }
    const buf = this.buf
    if (!buf) return
    if (media) {
      media.muted = true
      const at = Math.max(0, start + (meta.mainLag ?? 0))
      if (Math.abs(media.currentTime - at) > 0.05) media.currentTime = at
      media.playbackRate = 1
      await media.play().catch(() => {})
      if (token !== this.token) return
    }
    this.startSources(ctx, buf, start)
    this.set({ playing: true })
    this.loop()
  }

  private startSources(ctx: AudioContext, buf: AudioBuffer, pos: number) {
    const meta = this.meta!
    const g = balanceGains(meta.balance)
    const split = ctx.createChannelSplitter(2)
    const bandGain = ctx.createGain()
    const voiceGain = ctx.createGain()
    bandGain.gain.value = g.band
    voiceGain.gain.value = g.voice
    const sch = playbackSchedule(pos, meta.offset)
    const band = ctx.createBufferSource()
    const voice = ctx.createBufferSource()
    band.buffer = buf
    voice.buffer = buf
    // one splitter per source so each part keeps its own start point
    const split2 = ctx.createChannelSplitter(2)
    band.connect(split)
    voice.connect(split2)
    split.connect(bandGain, 0)
    split2.connect(voiceGain, buf.numberOfChannels > 1 ? 1 : 0)
    bandGain.connect(ctx.destination)
    voiceGain.connect(ctx.destination)
    const t = ctx.currentTime + 0.03
    band.start(t, Math.min(sch.bandAt, buf.duration))
    if (sch.voiceAt < buf.duration) voice.start(t + sch.voiceDelay, sch.voiceAt)
    band.onended = () => {
      if (this.sources[0] === band) this.ended()
    }
    this.sources = [band, voice]
    this.nodes = [split, split2, bandGain, voiceGain]
    this.bandGain = bandGain
    this.voiceGain = voiceGain
    this.t0 = t
    this.from = pos
  }

  private loop() {
    cancelAnimationFrame(this.raf)
    let lastEmit = 0
    const frame = (now: number) => {
      if (!this.state.playing) return
      const pos = this.position()
      const media = this.media
      if (!this.mediaOnly && media && this.meta?.video && !media.paused) {
        // what you hear lags the audio clock by the output latency; keep the picture with the sound
        const ctx = player.ctx
        const heard = pos - (ctx ? (ctx.outputLatency || 0) + (ctx.baseLatency || 0) : 0) + (this.meta.mainLag ?? 0)
        const diff = media.currentTime - heard
        if (Math.abs(diff) > 0.3) media.currentTime = Math.max(0, heard)
        else if (Math.abs(diff) > 0.03) media.playbackRate = Math.max(0.9, Math.min(1.1, 1 - diff * 1.5))
        else media.playbackRate = 1
      }
      if (this.mediaOnly && media?.ended) return this.ended()
      if (now - lastEmit > 200) {
        lastEmit = now
        this.set({ pos })
      }
      this.raf = requestAnimationFrame(frame)
    }
    this.raf = requestAnimationFrame(frame)
  }

  private ended() {
    this.stopSources()
    this.media?.pause()
    this.set({ playing: false, pos: 0 })
    if (this.media) this.media.currentTime = 0
  }

  pause() {
    const pos = this.position()
    this.token++
    this.stopSources()
    this.media?.pause()
    this.set({ playing: false, loading: false, pos })
  }

  seek(meta: TakeMeta, pos: number) {
    if (this.state.playing && this.meta?.id === meta.id) void this.play(meta, pos)
    else {
      if (this.state.playing) this.pause()
      this.set({ id: meta.id, duration: meta.duration, pos })
      if (this.media) this.media.currentTime = Math.max(0, pos + (meta.mainLag ?? 0))
    }
  }

  /** forget the take (deleted, or the panel closed) */
  close() {
    this.pause()
    this.buf = null
    this.bufId = null
    this.meta = null
    this.set({ id: null, pos: 0, duration: 0 })
  }

  /**
   * The video file's recorder starts a beat after the stems' (Chromium waits for the first camera
   * frame), so find where your sound sits in each and keep that shift for the picture.
   */
  private async measureLag(meta: TakeMeta, ctx: AudioContext): Promise<number> {
    try {
      const blob = await takes.file(meta.id, 'main')
      const stems = this.buf
      if (!blob || !stems) return 0
      const main = await ctx.decodeAudioData(await blob.arrayBuffer())
      const mono = (b: AudioBuffer) => {
        const out = new Float32Array(b.length)
        for (let c = 0; c < b.numberOfChannels; c++) {
          const d = b.getChannelData(c)
          for (let i = 0; i < d.length; i++) out[i] += d[i]
        }
        return out
      }
      return findLag(mono(main), mono(stems), ctx.sampleRate) ?? 0
    } catch {
      return 0
    }
  }

  /** balance and offset changes while playing */
  update(meta: TakeMeta) {
    if (this.meta?.id !== meta.id) return
    const offsetChanged = this.meta.offset !== meta.offset
    this.meta = { ...meta, mainLag: meta.mainLag ?? this.meta.mainLag }
    const ctx = player.ctx
    if (!this.state.playing || !ctx) return
    if (offsetChanged && !this.mediaOnly) {
      void this.play(meta, this.position())
      return
    }
    const g = balanceGains(meta.balance)
    this.bandGain?.gain.setTargetAtTime(g.band, ctx.currentTime, 0.02)
    this.voiceGain?.gain.setTargetAtTime(g.voice, ctx.currentTime, 0.02)
  }

  private stopSources() {
    cancelAnimationFrame(this.raf)
    for (const s of this.sources) {
      s.onended = null
      try {
        s.stop()
      } catch {
        // never started
      }
      s.disconnect()
    }
    for (const n of this.nodes) n.disconnect()
    this.sources = []
    this.nodes = []
    this.bandGain = null
    this.voiceGain = null
  }
}

export const takePlayback = new TakePlayback()

/** The take as heard in the panel (offset and balance applied), as a WAV file. */
export async function renderTakeWav(meta: TakeMeta): Promise<Blob> {
  const blob = await takes.file(meta.id, 'stems')
  if (!blob) throw new Error('missing')
  const ctx = player.ensureCtx()
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer())
  const band = buf.getChannelData(0)
  const voice = buf.numberOfChannels > 1 ? buf.getChannelData(1) : new Float32Array(band.length)
  const mix = mixStems(band, voice, buf.sampleRate, meta.offset, meta.balance)
  return new Blob([encodeWav([mix], buf.sampleRate)], { type: 'audio/wav' })
}
