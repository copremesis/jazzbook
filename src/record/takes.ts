// Recording takes: metadata and the pure math behind recording and playback
// (format choice, latency compensation, sync offset, band/you balance).

export interface TakeMeta {
  id: string
  songId: string
  songTitle: string
  createdAt: number // ms since epoch
  duration: number // seconds
  tempo: number // bpm at the start of the take
  key: string // key the band played in, e.g. 'Bb' or 'G-'
  video: boolean
  /** the file you download: band mixed with you (and the camera), latency baked in */
  mime: string
  /** two channels for playback here: left is the band, right is you, both raw */
  stemsMime: string
  size: number // bytes, both files
  latency: number // seconds the band was delayed by at record time (automatic sync)
  offset: number // ms, your fine-tune: positive moves you earlier against the band
  balance: number // 0 = only the band, 0.5 = both full, 1 = only you
  width?: number
  height?: number
  /** seconds the recorded file runs ahead of the stems (its recorder starts a little later); measured on first play */
  mainLag?: number
}

export const MAX_OFFSET_MS = 400
export const MIN_OFFSET_MS = -200
/** a recording stops by itself after this long (memory on phones) */
export const MAX_TAKE_SECONDS = 20 * 60
/** above this the takes panel asks you to clear some out */
export const WARN_BYTES = 300 * 1024 * 1024

/** First format this browser can record. Safari (and every iPhone browser) gets mp4, others webm. */
export function pickMime(video: boolean, isSupported: (t: string) => boolean, preferMp4: boolean): string {
  // H.264 with AAC only: Chromium without AAC would pair H.264 with Opus, which iPhones and many sites reject
  const mp4Aac = video ? ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.4D401F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2'] : ['audio/mp4;codecs=mp4a.40.2']
  // a bare mp4 is H.264 and AAC on Safari, but can be VP9 and Opus elsewhere, which phones won't play
  const mp4 = video ? ['video/mp4'] : ['audio/mp4']
  const webm = video ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
  const order = preferMp4 ? [...mp4Aac, ...mp4, ...webm] : [...mp4Aac, ...webm, ...mp4]
  for (const t of order) {
    try {
      if (isSupported(t)) return t
    } catch {
      // some browsers throw on codec strings they don't know
    }
  }
  return '' // let the browser choose
}

/** Safari on a Mac, or any browser on an iPhone or iPad (all WebKit). */
export function isAppleWebKit(ua: string, maxTouchPoints = 0): boolean {
  if (/iPhone|iPad|iPod/.test(ua)) return true
  if (/Macintosh/.test(ua) && maxTouchPoints > 1) return true // iPadOS asks for desktop sites
  return /Safari\//.test(ua) && !/Chrome\/|Chromium\/|CriOS|FxiOS|Edg\/|Android/.test(ua)
}

export function extensionFor(mime: string): string {
  const base = mime.split(';')[0].trim()
  if (base === 'video/mp4') return 'mp4'
  if (base === 'audio/mp4') return 'm4a'
  if (base === 'audio/ogg') return 'ogg'
  if (base === 'audio/wav') return 'wav'
  return base.startsWith('video/') ? 'webm' : base === 'audio/webm' ? 'webm' : 'bin'
}

/**
 * How late your sound reaches the recording compared to the band's signal, in seconds:
 * the band leaves the audio graph, takes baseLatency + outputLatency to reach your ears,
 * you play along, and the mic takes inputLatency to bring it back. Browsers that report
 * nothing (Safari has no outputLatency) fall back to a small default for the output.
 */
export function roundTripLatency(l: { baseLatency?: number; outputLatency?: number; inputLatency?: number }): number {
  const ok = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1
  const base = ok(l.baseLatency) ? l.baseLatency : 0
  const out = ok(l.outputLatency) && l.outputLatency > 0 ? l.outputLatency : DEFAULT_OUTPUT_LATENCY
  const input = ok(l.inputLatency) ? l.inputLatency : DEFAULT_INPUT_LATENCY
  return Math.min(0.8, base + out + input)
}
/** typical wired output and built-in mic buffers when the browser doesn't say */
export const DEFAULT_OUTPUT_LATENCY = 0.01
export const DEFAULT_INPUT_LATENCY = 0.01

/**
 * Where each part starts when playing from `pos` seconds: the band buffer from bandAt,
 * your buffer from voiceAt after waiting voiceDelay seconds. A positive offset (ms) means
 * you were still late, so your part starts that much further in.
 */
export function playbackSchedule(pos: number, offsetMs: number): { bandAt: number; voiceAt: number; voiceDelay: number } {
  const shift = offsetMs / 1000
  const at = pos + shift
  if (at >= 0) return { bandAt: pos, voiceAt: at, voiceDelay: 0 }
  return { bandAt: pos, voiceAt: 0, voiceDelay: -at }
}

/** Band and voice gains for a balance from 0 (only band) to 1 (only you); both full in the middle. */
export function balanceGains(balance: number): { band: number; voice: number } {
  const b = Math.max(0, Math.min(1, balance))
  return { band: Math.min(1, 2 * (1 - b)), voice: Math.min(1, 2 * b) }
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

export function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`
}

/** Readable key: 'G-' is G minor, written Gm. */
export function keyLabel(key: string): string {
  return key.replace('-', 'm')
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

/** File name people see when they download or share: "Autumn Leaves - Gm 120 bpm - 2026-12-05 1432.mp4" */
export function takeFileName(t: Pick<TakeMeta, 'songTitle' | 'key' | 'tempo' | 'createdAt' | 'mime'>, ext = extensionFor(t.mime)): string {
  const d = new Date(t.createdAt)
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}`
  const title = t.songTitle.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim() || 'Take'
  return `${title} - ${keyLabel(t.key)} ${Math.round(t.tempo)} bpm - ${stamp}.${ext}`
}

/** Takes whose song is gone from this device (deleted here, or on a synced device): sync never deletes them, the takes panel lists them apart. */
export const deletedSongTakes = (all: TakeMeta[], exists: (songId: string) => boolean) => all.filter((t) => !exists(t.songId))

/** Short label for the takes list: "Dec 5, 14:32" */
export function takeDate(createdAt: number, now = Date.now()): string {
  const d = new Date(createdAt)
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const today = new Date(now)
  if (d.toDateString() === today.toDateString()) return `Today, ${time}`
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const year = d.getFullYear() === today.getFullYear() ? '' : ` ${d.getFullYear()}`
  return `${months[d.getMonth()]} ${d.getDate()}${year}, ${time}`
}

export function newTakeId(now = Date.now()): string {
  return `t${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

export function makeTake(p: {
  songId: string
  songTitle: string
  createdAt: number
  duration: number
  tempo: number
  key: string
  video: boolean
  mime: string
  stemsMime: string
  size: number
  latency: number
  width?: number
  height?: number
}): TakeMeta {
  return {
    id: newTakeId(p.createdAt),
    ...p,
    duration: Math.round(p.duration * 100) / 100,
    tempo: Math.round(p.tempo),
    latency: Math.round(p.latency * 10000) / 10000,
    offset: 0,
    balance: 0.5,
  }
}

/** Storage warning for the takes panel, or '' when there's room. */
export function storageWarning(used: number, quota?: number): string {
  if (quota && quota > 0 && used > quota * 0.8) return 'Storage is almost full. Download the takes you want to keep and delete them here.'
  if (used > WARN_BYTES) return 'Takes are using a lot of space. Download the ones you want to keep and delete them here.'
  return ''
}

/** Mic and camera errors, in words. */
export function mediaErrorMessage(err: unknown, video: boolean): string {
  const name = (err as { name?: string })?.name ?? ''
  const what = video ? 'camera and microphone' : 'microphone'
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')
    return `No access to the ${what}. Allow it in the browser's site settings, then try again.`
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return video ? 'No camera or microphone found' : 'No microphone found'
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return `The ${what} is busy in another app`
  if (name === 'NotSupportedError' || name === 'TypeError') return 'Recording needs a secure (https) page and a browser that can record'
  return `Could not start the ${what}`
}

/** 16-bit PCM WAV from planar channels. */
export function encodeWav(channels: Float32Array[], rate: number): ArrayBuffer {
  const ch = channels.length
  const frames = channels[0]?.length ?? 0
  const len = frames * ch * 2 + 44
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
  w32(rate)
  w32(rate * ch * 2)
  w16(ch * 2)
  w16(16)
  str('data')
  w32(frames * ch * 2)
  for (let i = 0; i < frames; i++)
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, channels[c][i]))
      view.setInt16(p, v < 0 ? v * 0x8000 : v * 0x7fff, true)
      p += 2
    }
  return view.buffer
}

/**
 * The band and your part mixed down to one channel, with your part moved by the sync offset
 * and the balance applied: what the takes panel plays, as a file.
 */
export function mixStems(band: Float32Array, voice: Float32Array, rate: number, offsetMs: number, balance: number): Float32Array {
  const g = balanceGains(balance)
  const shift = Math.round((offsetMs / 1000) * rate) // voice sample i plays at i - shift
  const out = new Float32Array(band.length)
  for (let i = 0; i < out.length; i++) {
    const j = i + shift
    const v = j >= 0 && j < voice.length ? voice[j] : 0
    out[i] = band[i] * g.band + v * g.voice
  }
  return out
}

/**
 * mixStems written straight into a mono 16-bit WAV a chunk at a time, so a long take never
 * needs a second full-length copy in floats or one huge buffer: header and chunks as Blob parts.
 */
export function mixStemsWav(band: Float32Array, voice: Float32Array, rate: number, offsetMs: number, balance: number, chunk = 1 << 16): ArrayBuffer[] {
  const g = balanceGains(balance)
  const shift = Math.round((offsetMs / 1000) * rate)
  const frames = band.length
  const header = encodeWav([new Float32Array(0)], rate)
  const hv = new DataView(header)
  hv.setUint32(4, 36 + frames * 2, true)
  hv.setUint32(40, frames * 2, true)
  const parts: ArrayBuffer[] = [header]
  for (let start = 0; start < frames; start += chunk) {
    const n = Math.min(chunk, frames - start)
    const view = new DataView(new ArrayBuffer(n * 2))
    for (let k = 0; k < n; k++) {
      const i = start + k
      const j = i + shift
      const x = band[i] * g.band + (j >= 0 && j < voice.length ? voice[j] : 0) * g.voice
      const v = Math.max(-1, Math.min(1, Math.fround(x)))
      view.setInt16(k * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true)
    }
    parts.push(view.buffer)
  }
  return parts
}

/** the first `frames` samples of `channels` summed to one channel (findLag reads only the start) */
export function monoHead(channels: Float32Array[], frames: number): Float32Array {
  const n = Math.min(frames, channels[0]?.length ?? 0)
  const out = new Float32Array(n)
  for (const d of channels) for (let i = 0; i < n; i++) out[i] += d[i]
  return out
}

/** how much of the start findLag compares */
export const LAG_SECONDS = 20

/**
 * How far `main` is shifted against `ref` (seconds): main[t + lag] matches ref[t]. Correlates the
 * first `seconds` at about 2 kHz. Null when they don't match well enough to tell.
 */
export function findLag(main: Float32Array, ref: Float32Array, rate: number, maxLag = 0.5, seconds = LAG_SECONDS): number | null {
  const d = Math.max(1, Math.round(rate / 2000))
  const down = (x: Float32Array) => {
    const n = Math.floor(Math.min(x.length, seconds * rate) / d)
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      let s = 0
      for (let k = 0; k < d; k++) s += x[i * d + k]
      out[i] = s / d
    }
    return out
  }
  const a = down(main)
  const b = down(ref)
  const r = Math.round((maxLag * rate) / d)
  let best = -Infinity
  let bestK = 0
  for (let k = -r; k <= r; k++) {
    let s = 0
    const lo = Math.max(0, -k)
    const hi = Math.min(b.length, a.length - k)
    for (let i = lo; i < hi; i++) s += a[i + k] * b[i]
    if (s > best) {
      best = s
      bestK = k
    }
  }
  let ea = 0
  let eb = 0
  for (let i = Math.max(0, -bestK); i < Math.min(b.length, a.length - bestK); i++) {
    ea += a[i + bestK] ** 2
    eb += b[i] ** 2
  }
  if (!(best > 0) || best / Math.sqrt(ea * eb) < 0.3) return null
  return (bestK * d) / rate
}
