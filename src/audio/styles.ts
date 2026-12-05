// Accompaniment styles: turn a measure of chords into note and drum events.
import { bassNote, chordTones, pitchClass, voiceChord, type Chord } from '../lib/chords'
import { voiceFor, type VoiceMode } from './voicing'
import type { Drum } from './drums'

export type Track = 'chords' | 'pad' | 'bass' | 'drums'

export interface NoteEvent {
  t: number // beats from measure start
  d: number // beats
  notes: number[]
  v: number
  track: Exclude<Track, 'drums'>
}
export interface DrumEvent {
  t: number
  v: number
  drum: Drum
}

export type Family =
  | 'swing'
  | 'twofeel'
  | 'ballad'
  | 'balladSwing'
  | 'waltz'
  | 'bossa'
  | 'samba'
  | 'latin'
  | 'bolero'
  | 'afro'
  | 'even8'
  | 'rock'
  | 'funk'
  | 'soul'
  | 'shuffle'
  | 'reggae'
  | 'country'
  | 'gypsy'
  | 'disco'
  | 'tango'
  | 'popBallad'

export interface StyleDef {
  id: string
  name: string
  group: string
  family: Family
  tempo: number
  chords: string // default instrument
  bass: string
  pad: string // '' = off
  brushes?: boolean
}

export const STYLES: StyleDef[] = [
  { id: 'Jazz-Medium Swing', name: 'Medium Swing', group: 'Jazz', family: 'swing', tempo: 120, chords: 'piano', bass: 'bass', pad: '' },
  { id: 'Jazz-Medium Up Swing', name: 'Medium Up Swing', group: 'Jazz', family: 'swing', tempo: 160, chords: 'piano', bass: 'bass', pad: '' },
  { id: 'Jazz-Up Tempo Swing', name: 'Up Tempo Swing', group: 'Jazz', family: 'swing', tempo: 240, chords: 'piano', bass: 'bass', pad: '' },
  { id: 'Jazz-Slow Swing', name: 'Slow Swing', group: 'Jazz', family: 'swing', tempo: 80, chords: 'piano', bass: 'bass', pad: '', brushes: true },
  { id: 'Jazz-Swing Two/Four', name: 'Swing Two-Feel', group: 'Jazz', family: 'twofeel', tempo: 120, chords: 'piano', bass: 'bass', pad: '' },
  { id: 'Jazz-Ballad Swing', name: 'Ballad Swing', group: 'Jazz', family: 'balladSwing', tempo: 60, chords: 'piano', bass: 'bass', pad: '', brushes: true },
  { id: 'Jazz-Ballad Even', name: 'Ballad Even', group: 'Jazz', family: 'ballad', tempo: 60, chords: 'piano', bass: 'bass', pad: 'strings', brushes: true },
  { id: 'Jazz-Waltz', name: 'Jazz Waltz', group: 'Jazz', family: 'waltz', tempo: 150, chords: 'piano', bass: 'bass', pad: '' },
  { id: 'Jazz-Bossa Nova', name: 'Bossa Nova', group: 'Jazz', family: 'bossa', tempo: 140, chords: 'guitar', bass: 'bass', pad: '' },
  { id: 'Jazz-Latin', name: 'Latin Jazz', group: 'Jazz', family: 'latin', tempo: 180, chords: 'piano', bass: 'bass', pad: '' },
  { id: 'Jazz-Afro 12/8', name: 'Afro 12/8', group: 'Jazz', family: 'afro', tempo: 110, chords: 'piano', bass: 'bass', pad: '' },
  { id: 'Jazz-Even 8ths', name: 'Even 8ths', group: 'Jazz', family: 'even8', tempo: 130, chords: 'piano', bass: 'bass', pad: '' },
  { id: 'Jazz-Funk', name: 'Jazz Funk', group: 'Jazz', family: 'funk', tempo: 100, chords: 'epiano', bass: 'ebass', pad: '' },
  { id: 'Jazz-Gypsy Jazz', name: 'Gypsy Jazz', group: 'Jazz', family: 'gypsy', tempo: 180, chords: 'guitar', bass: 'bass', pad: '' },
  { id: 'Jazz-Shuffle', name: 'Shuffle', group: 'Jazz', family: 'shuffle', tempo: 120, chords: 'piano', bass: 'bass', pad: '' },
  { id: 'Latin-Brazil: Samba', name: 'Samba', group: 'Latin', family: 'samba', tempo: 190, chords: 'guitar', bass: 'bass', pad: '' },
  { id: 'Latin-Brazil: Bossa Acoustic', name: 'Bossa Acoustic', group: 'Latin', family: 'bossa', tempo: 130, chords: 'guitar', bass: 'bass', pad: '' },
  { id: 'Latin-Brazil: Bossa Electric', name: 'Bossa Electric', group: 'Latin', family: 'bossa', tempo: 130, chords: 'epiano', bass: 'ebass', pad: '' },
  { id: 'Latin-Cuba: Son Montuno 2–3', name: 'Son Montuno', group: 'Latin', family: 'latin', tempo: 180, chords: 'piano', bass: 'bass', pad: '' },
  { id: 'Latin-Cuba: Bolero', name: 'Bolero', group: 'Latin', family: 'bolero', tempo: 90, chords: 'guitar', bass: 'bass', pad: 'strings' },
  { id: 'Latin-Cuba: Cha Cha Cha', name: 'Cha Cha', group: 'Latin', family: 'latin', tempo: 115, chords: 'piano', bass: 'bass', pad: '' },
  { id: 'Latin-Argentina: Tango', name: 'Tango', group: 'Latin', family: 'tango', tempo: 120, chords: 'piano', bass: 'bass', pad: 'strings' },
  { id: 'Pop-Rock', name: 'Rock', group: 'Pop', family: 'rock', tempo: 120, chords: 'piano', bass: 'ebass', pad: '' },
  { id: 'Pop-Slow Rock', name: 'Slow Rock', group: 'Pop', family: 'popBallad', tempo: 75, chords: 'piano', bass: 'ebass', pad: 'strings' },
  { id: 'Pop-Rock 12/8', name: 'Rock 12/8', group: 'Pop', family: 'afro', tempo: 70, chords: 'piano', bass: 'ebass', pad: 'organ' },
  { id: 'Pop-Shuffle', name: 'Pop Shuffle', group: 'Pop', family: 'shuffle', tempo: 110, chords: 'piano', bass: 'ebass', pad: '' },
  { id: 'Pop-Soul', name: 'Soul', group: 'Pop', family: 'soul', tempo: 96, chords: 'epiano', bass: 'ebass', pad: 'organ' },
  { id: 'Pop-RnB', name: 'R&B', group: 'Pop', family: 'soul', tempo: 85, chords: 'epiano', bass: 'ebass', pad: 'strings' },
  { id: 'Pop-Funk', name: 'Funk', group: 'Pop', family: 'funk', tempo: 104, chords: 'epiano', bass: 'ebass', pad: '' },
  { id: 'Pop-Smooth', name: 'Smooth', group: 'Pop', family: 'even8', tempo: 92, chords: 'epiano', bass: 'ebass', pad: 'strings' },
  { id: 'Pop-Disco', name: 'Disco', group: 'Pop', family: 'disco', tempo: 120, chords: 'epiano', bass: 'ebass', pad: 'strings' },
  { id: 'Pop-Reggae', name: 'Reggae', group: 'Pop', family: 'reggae', tempo: 80, chords: 'organ', bass: 'ebass', pad: '' },
  { id: 'Pop-Country', name: 'Country', group: 'Pop', family: 'country', tempo: 110, chords: 'guitar', bass: 'ebass', pad: '' },
  { id: 'Pop-Bluegrass', name: 'Bluegrass', group: 'Pop', family: 'country', tempo: 160, chords: 'guitar', bass: 'bass', pad: '' },
  { id: 'Pop-Ballad', name: 'Pop Ballad', group: 'Pop', family: 'popBallad', tempo: 70, chords: 'piano', bass: 'ebass', pad: 'strings' },
]

const BY_ID = new Map(STYLES.map((s) => [s.id, s]))

/** Pick an accompaniment style from the song's groove or style text. */
export function styleFor(groove: string, styleText: string): StyleDef {
  if (groove && BY_ID.has(groove)) return BY_ID.get(groove)!
  const s = (groove || styleText).toLowerCase()
  const id = (() => {
    if (/waltz/.test(s)) return 'Jazz-Waltz'
    if (/bossa/.test(s)) return 'Jazz-Bossa Nova'
    if (/samba|choro|baião|baiao|forro|xote|marchinha|afoxe|mpb|partido/.test(s)) return 'Latin-Brazil: Samba'
    if (/bolero/.test(s)) return 'Latin-Cuba: Bolero'
    if (/cha ?cha/.test(s)) return 'Latin-Cuba: Cha Cha Cha'
    if (/tango/.test(s)) return 'Latin-Argentina: Tango'
    if (/son|salsa|mambo|merengue|calypso/.test(s)) return 'Latin-Cuba: Son Montuno 2–3'
    if (/afro|12\/8/.test(s)) return 'Jazz-Afro 12/8'
    if (/latin/.test(s)) return 'Jazz-Latin'
    if (/gypsy/.test(s)) return 'Jazz-Gypsy Jazz'
    if (/reggae/.test(s)) return 'Pop-Reggae'
    if (/disco/.test(s)) return 'Pop-Disco'
    if (/funk/.test(s)) return /jazz/.test(s) ? 'Jazz-Funk' : 'Pop-Funk'
    if (/soul|r.?n.?b/.test(s)) return 'Pop-Soul'
    if (/shuffle|blues/.test(s)) {
      if (/slow/.test(s)) return 'Jazz-Slow Swing'
      if (/medium blues|fast blues|^blues$/.test(s)) return 'Jazz-Medium Swing'
      return 'Jazz-Shuffle'
    }
    if (/country|bluegrass|folk/.test(s)) return /bluegrass/.test(s) ? 'Pop-Bluegrass' : 'Pop-Country'
    if (/pop ballad|rock ballad|soul ballad|country ballad|slow rock|slow ballad|folk ballad/.test(s)) return 'Pop-Ballad'
    if (/rock|pop|electro/.test(s)) return 'Pop-Rock'
    if (/even 16|smooth/.test(s)) return 'Pop-Smooth'
    if (/even 8/.test(s)) return 'Jazz-Even 8ths'
    if (/ballad/.test(s)) return 'Jazz-Ballad Swing'
    if (/two|2.?feel/.test(s)) return 'Jazz-Swing Two/Four'
    if (/up tempo|fast|bebop/.test(s)) return 'Jazz-Up Tempo Swing'
    if (/medium up/.test(s)) return 'Jazz-Medium Up Swing'
    if (/slow|medium slow/.test(s)) return 'Jazz-Slow Swing'
    return 'Jazz-Medium Swing'
  })()
  return BY_ID.get(id)!
}

// ---- generation ----

export interface MeasureInput {
  chords: { chord: Chord | null; beat: number; beats: number; cell?: number }[] // cell -1: held over from the bar before
  beats: number
  next: Chord | null // first chord of next measure
  barInPhrase: number // 0-based index within the chorus (for 2-bar patterns)
  first: boolean // first measure of a section / chorus
  lastOfChorus: boolean
  rich: boolean // embellished chords
  pad: boolean // pad track enabled
  blockEnd?: boolean // last bar of a loop block: the next block starts fresh, so nothing is pushed over the bar line
  role?: Role // where the band is in the tune
  energy?: number // 0 quiet .. 1 burning; the band builds through the solos and drops back for the heads
  section?: string // section letter in force for this bar
  sectionEnd?: boolean // the next bar starts a new section or chorus: the drummer sets it up
  drumSolo?: boolean // trading fours: the drums play alone
  final?: boolean // last bar before the ending
}

/** intro: the band plays the last bars in; head: the tune (lighter, a two-feel in medium swing); solo: choruses that build; out: the last head */
export type Role = 'intro' | 'head' | 'solo' | 'out'

let seed = 1
function rand() {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}
export function reseed(n: number) {
  seed = Math.max(1, Math.floor(n) % 2147483647)
}
const pick = <T,>(a: T[]): T => a[Math.floor(rand() * a.length)]
const hum = (v: number) => Math.max(0.05, Math.min(1, v + (rand() - 0.5) * 0.12))

function chordAt(m: MeasureInput, t: number): Chord | null {
  let c: Chord | null = null
  for (const ch of m.chords) if (ch.beat <= t + 1e-6) c = ch.chord
  return c
}
/** chord for a hit at t; anticipations (within half a beat of a change) take the next chord */
function chordFor(m: MeasureInput, t: number): Chord | null {
  for (const ch of m.chords) if (ch.beat > t && ch.beat - t <= 0.51) return ch.chord
  if (m.beats - t <= 0.51 && m.next) return m.next
  return chordAt(m, t)
}

let prevVoicing: number[] | null = null
let prevVoiced = ''
let voiceMode: VoiceMode = 'jazz'
export function resetVoicing() {
  prevVoicing = null
  prevVoiced = ''
}
const keyOf = (c: Chord) => `${c.root}${c.quality}/${c.bass ?? ''}`
/** voice a chord for the chords track; a chord hit again keeps its voicing, now and then moving to the other form */
function richVoicing(c: Chord, rich: boolean, revoice = false): number[] {
  const k = keyOf(c)
  if (k === prevVoiced && prevVoicing && (!revoice || rand() < 0.75)) return prevVoicing
  const v = voiceFor(c, prevVoicing, voiceMode, rich, k === prevVoiced)
  prevVoicing = v
  prevVoiced = k
  return v
}

function swing8(beat: number, tempo: number): number {
  // position of the swung "and" of a beat
  const ratio = tempo > 220 ? 0.58 : tempo > 160 ? 0.62 : 0.66
  return beat + ratio
}

// ---- bass helpers ----
function root(c: Chord): number {
  return bassNote(c)
}
function fifthOf(c: Chord): number {
  const t = chordTones(c.quality)
  return bassNote({ ...c, bass: undefined }) + t.fifth
}
function inRange(n: number, lo = 28, hi = 50): number {
  while (n < lo) n += 12
  while (n > hi) n -= 12
  return n
}
let lastBass = 36
let bassPlan: number | null = null // the note the last line was heading for

/** chord tones and a walking scale (intervals above the root) for a chord */
function bassScale(c: Chord): { tones: number[]; scale: number[] } {
  const t = chordTones(c.quality)
  if (t.fifth === 6 && t.seventh !== 10 && t.third === 3) return { tones: [0, 3, 6, /^o\^/.test(c.quality) ? 11 : 9], scale: [0, 2, 3, 5, 6, 8, 9, 11] }
  const third = t.third ?? 5
  const seventh = t.seventh ?? (t.fifth === 8 || (t.third === 3 && !t.tensions.includes(9)) ? 10 : 9)
  const halfDim = t.fifth === 6 && t.seventh === 10 && t.third === 3
  const second = t.tensions.includes(1) || halfDim ? 1 : t.tensions.includes(3) && t.third === 4 ? 3 : 2
  const fourth = t.tensions.includes(6) || (t.fifth === 6 && t.third === 4) ? 6 : 5
  const sixth = t.fifth === 8 || t.tensions.includes(8) || halfDim ? 8 : 9
  return { tones: [0, third, t.fifth, seventh], scale: [...new Set([0, second, third, fourth, t.fifth, sixth, seventh])] }
}

function nearestPc(pc: number, ref: number, lo = 31, hi = 48): number {
  let best = lo
  let bd = 99
  for (let n = lo; n <= hi; n++) if (n % 12 === pc && Math.abs(n - ref) < bd) {
    bd = Math.abs(n - ref)
    best = n
  }
  return best
}

const STEP_COST = [5, 0.2, 0, 0.3, 0.4, 1, 2.5, 1.3, 2.5, 2.5, 4, 4, 2]
const range = (x: number) => (x < 31 ? (31 - x) * 0.7 : x > 48 ? (x - 48) * 0.7 : 0)

/**
 * A walking line over one chord: `n` notes, starting on the root (or, when the chord carries on
 * from the bar before, on a chord tone), with strong beats on chord tones and the last note
 * leading into the next chord by a half step, a scale step or its fifth.
 */
function walkLine(c: Chord, n: number, next: Chord | null, continues: boolean): number[] {
  const rootPc = pitchClass(c.root === 'W' ? c.bass ?? 'C' : c.root)
  const rel = (x: number) => (((x - rootPc) % 12) + 12) % 12
  const { tones, scale } = bassScale(c)
  const key = keyOf(c)
  const bassPc = bassNote(c) % 12
  let first: number
  if (!continues) first = bassPlan !== null && bassPlan % 12 === bassPc ? bassPlan : nearestPc(bassPc, lastBass)
  else if (bassPlan !== null && tones.includes(rel(bassPlan))) first = bassPlan
  else {
    const opts = tones.map((x) => nearestPc((rootPc + x) % 12, lastBass + (lastBass > 40 ? -4 : 4))).filter((x) => x !== lastBass)
    first = opts.length ? pick(opts) : lastBass
  }
  // where the line is heading: the next chord's bass note, or any chord tone if the chord carries on
  const target = next ?? c
  const same = keyOf(target) === key
  const tPc = bassNote(target) % 12
  const tTones = same ? tones.map((x) => (rootPc + x) % 12) : [tPc]
  const targets: number[] = []
  for (let x = 29; x <= 50; x++) if (tTones.includes(x % 12)) targets.push(x)
  if (n === 1) {
    lastBass = first
    bassPlan = null
    return [first]
  }
  const mid: number[] = []
  for (let x = 28; x <= 52; x++) if (scale.includes(rel(x))) mid.push(x)
  const lastSet = new Set(mid)
  for (const tg of targets) for (const d of [-1, 1, -5, 7]) if (tg + d >= 28 && tg + d <= 52) lastSet.add(tg + d)
  const last = [...lastSet]
  let best: number[] = []
  let bestTarget = targets[0]
  let bestScore = Infinity
  const seq = [first]
  const rec = (i: number, prev: number, dir: number, score: number) => {
    if (score >= bestScore) return
    if (i === n) {
      for (const tg of targets) {
        const d = tg - prev
        const a = Math.abs(d)
        const lead = a === 1 ? -1.4 : a === 2 ? -0.5 : d === -7 || d === 5 ? -0.8 : a === 0 ? 5 : a <= 4 ? 0.5 : 2.5
        const s = score + lead + range(tg) * 1.5
        if (s < bestScore) {
          bestScore = s
          best = [...seq]
          bestTarget = tg
        }
      }
      return
    }
    for (const x of i === n - 1 ? last : mid) {
      const d = x - prev
      const a = Math.abs(d)
      if (a > 9 && !(a === 12 && tones.includes(rel(x)))) continue
      let s = score + STEP_COST[a] + range(x) + rand() * 0.9
      if (dir && d && Math.sign(d) !== dir) s += 1.2
      // the third beat of a four-beat chord wants a chord tone
      if (n === 4 && i === 2) s += tones.includes(rel(x)) ? -0.6 : 0.4
      seq.push(x)
      rec(i + 1, x, Math.sign(d) || dir, s)
      seq.pop()
    }
  }
  rec(1, first, 0, 0)
  bassPlan = bestTarget
  lastBass = best[best.length - 1]
  return best
}

/** bass notes on every `step` beats, each chord walked towards the next */
function walkingBass(m: MeasureInput, out: NoteEvent[], step = 1, tempo = 120) {
  const beats = Math.floor(m.beats)
  // group the beats by chord; a break (N.C.) is a group with no chord
  const segs: { c: Chord | null; at: number[] }[] = []
  for (let b = 0; b < beats; b++) {
    const c = chordAt(m, b)
    const changes = m.chords.some((ch) => Math.abs(ch.beat - b) < 0.01)
    const cur = segs[segs.length - 1]
    if (cur && (cur.c && c ? keyOf(cur.c) === keyOf(c) : cur.c === c) && !changes) {
      if ((b - cur.at[0]) % step === 0) cur.at.push(b)
    } else segs.push({ c, at: [b] })
  }
  for (let i = 0; i < segs.length; i++) {
    const { c, at } = segs[i]
    if (!c) {
      // after a break the bass comes back in on the root
      bassPlan = null
      continue
    }
    const next = segs[i + 1] ? segs[i + 1].c : m.next
    // a chord held over from the bar before carries on; a written chord starts on its bass note
    const held = at[0] === 0 && m.chords[0]?.cell === -1
    const line: number[] = []
    for (let left = at.length; left > 0; ) {
      const n = left > 4 ? (left - 4 >= 2 ? 4 : left - 2) : left
      line.push(...walkLine(c, n, left > n ? c : next, held || left < at.length))
      left -= n
    }
    for (let k = 0; k < at.length; k++) {
      const t = at[k]
      const end = at[k + 1] ?? segs[i + 1]?.at[0] ?? beats
      const v = hum(t === 0 ? 0.8 : t % 2 === 0 ? 0.76 : 0.72)
      // now and then a swung "skip" note on the last beat, a ghosted repeat that kicks into the next chord
      const skip = k === at.length - 1 && end - t <= 1 && at.length > 1 && tempo < 210 && rand() < 0.09
      out.push({ t, d: skip ? 0.55 : Math.max(0.3, end - t - 0.08), notes: [line[k]], v, track: 'bass' })
      if (skip) out.push({ t: swing8(t, tempo), d: 0.3, notes: [line[k]], v: v * 0.55, track: 'bass' })
      // a two-feel bass picks up into the next note on the swung "and" now and then
      if (step === 2 && end - t >= 2 && k === at.length - 1 && rand() < 0.22) {
        out[out.length - 1].d = 1.5
        const nc = segs[i + 1] ? segs[i + 1].c : m.next
        const tgt = bassPlan ?? (nc ? nearestPc(bassNote(nc) % 12, line[k]) : line[k] + 2)
        out.push({ t: swing8(t + 1, tempo), d: 0.3, notes: [tgt + (tgt > line[k] ? -1 : 1)], v: v * 0.8, track: 'bass' })
      }
    }
  }
}

/** r = root, 5 = fifth, o = octave, n = the next bar's root (a pushed note); a note just before a chord change plays that chord's root */
function rootFifthBass(m: MeasureInput, out: NoteEvent[], pattern: [number, 'r' | '5' | 'o' | 'n', number][]) {
  bassPlan = null
  for (const [t, which, d] of pattern) {
    if (t >= m.beats) continue
    const push = which === 'n' && !!m.next && !!chordAt(m, t) && m.beats - t <= 1.01 && !m.chords.some((ch) => ch.beat > t - 0.01)
    const c = push ? m.next : chordFor(m, t)
    const change = m.chords.find((ch) => ch.beat > t + 0.52)?.beat ?? m.beats
    if (!c) continue
    const chordStarts = m.chords.some((ch) => ch.chord && ch.beat - t > -0.01 && ch.beat - t <= 0.51) || (m.beats - t <= 0.51 && !!m.next)
    let n = which === '5' && !chordStarts ? fifthOf(c) : root(c)
    if (which === 'o') n = root(c) + 12
    n = inRange(n)
    lastBass = n
    out.push({ t, d: push ? d : Math.min(d, change - t - 0.05), notes: [n], v: hum(0.8), track: 'bass' })
  }
}

type Hit = [number, number, number?] // beat, length in beats, velocity

let compTie = false // the last bar pushed its final hit into this bar
let lastCell = -1

/**
 * Swing comping the way a trio pianist plays it: short rhythmic cells (Charleston, pushes on the
 * "and" of 2 and 4, answers on 2 and the "and" of 3), never the same cell twice running, sparser
 * when it is fast. A hit on the "and" of 4 anticipates the next bar's chord and rings over the bar line.
 */
function swingComp(m: MeasureInput, out: NoteEvent[], tempo: number) {
  const B = m.beats
  const e = m.energy ?? 0.55
  const S = (b: number) => swing8(b, tempo)
  const written = m.chords.filter((c) => c.chord)
  let hits: Hit[]
  if (Math.round(B) !== 4) {
    hits = written.map((c) => [c.beat, Math.min(0.9, c.beats - 0.1), 0.58])
    if (written.length === 1 && B >= 3) hits.push([S(1), 0.4, 0.55])
    // a long bar (5/4 as 3+2, 7/4 as 4+3) also marks where its second group starts
    if (written.length === 1 && B >= 5) hits.push([Math.ceil(B / 2), 0.9, 0.55])
  } else {
    const fast = tempo >= 200
    const slow = tempo < 100
    const two = written.length === 2 && Math.abs(written[1].beat - 2) < 0.01 && written[0].beat === 0
    const cells: { h: Hit[]; w: number }[] = two
      ? [
          { h: [[0, 0.9, 0.56], [2, 0.9, 0.56]], w: 2 },
          { h: [[0, 0.4, 0.55], [S(1), 1.3, 0.64]], w: 3 },
          { h: [[S(0), 0.4, 0.56], [S(1), 1, 0.62]], w: 1.2 },
          { h: [[1, 0.35, 0.52], [S(1), 1, 0.62]], w: 1.5 },
          { h: [[0, 1.3, 0.56], [2, 0.4, 0.55], [S(3), 1.3, 0.62]], w: fast ? 0.4 : 1.2 },
          { h: [[0, 0.4, 0.55], [S(1), 0.4, 0.6], [3, 0.35, 0.5]], w: fast ? 0.3 : 1 },
        ]
      : [
          { h: [[0, 1.3, 0.58], [S(1), 0.4, 0.62]], w: 3 }, // Charleston
          { h: [[S(1), 1.2, 0.64]], w: 2.5 }, // push on the "and" of 2
          { h: [[S(0), 0.4, 0.56], [2, 0.9, 0.55]], w: 1.5 },
          { h: [[1, 0.35, 0.52], [S(2), 0.9, 0.6]], w: 2 },
          { h: [[S(2), 1, 0.6]], w: 1.5 },
          { h: [[0, 0.35, 0.56], [S(2), 0.5, 0.58]], w: 1.5 },
          { h: [[1, 0.3, 0.5], [3, 0.3, 0.5]], w: fast ? 0.3 : 1 },
          { h: [[0, 2.6, 0.55]], w: slow ? 2 : 0.8 },
          { h: [[S(1), 0.4, 0.6], [S(3), 1.4, 0.6]], w: 1.2 }, // "and" of 2, push into the next bar
          { h: [[1, 0.4, 0.5], [S(3), 1.4, 0.62]], w: 1.5 },
          { h: [[S(3), 1.4, 0.64]], w: compTie ? 0 : 1 },
          { h: [], w: compTie ? 1.2 : 0.3 }, // lay out
          { h: [[1, 0.35, 0.52], [S(1), 0.35, 0.5], [3, 0.4, 0.52]], w: fast ? 0 : slow ? 1.2 : 0.6 },
          { h: [[0, 1.8, 0.56], [S(2), 0.4, 0.5], [3, 0.9, 0.52]], w: slow ? 1.5 : 0.3 },
        ]
    // a quiet band holds chords and lays out; a burning one pushes and plays busier cells
    for (const c of cells) {
      if (!c.h.length) c.w *= 1.6 - e
      else if (c.h.length === 1 && c.h[0][1] >= 1.8) c.w *= 1.5 - e
      if (c.h.length >= 3) c.w *= 0.4 + e
      if (c.h.some((h) => h[0] > 3)) c.w *= 0.6 + 0.8 * e
    }
    const total = cells.reduce((a, c) => a + c.w, 0)
    let k = 0
    // when it builds, a pianist hammers a rhythm for a few bars instead of always changing it
    const riff = !two && e > 0.7 && lastCell >= 0 && cells[lastCell]?.w > 0 && rand() < 0.3
    for (let tries = 0; tries < 2 && !riff; tries++) {
      let r = rand() * total
      for (k = 0; k < cells.length - 1 && r >= cells[k].w; k++) r -= cells[k].w
      if (k !== lastCell) break
    }
    if (riff) k = lastCell
    lastCell = two ? -1 : k
    hits = cells[k].h.map((h) => [...h] as Hit)
  }
  // the chord pushed in from the last bar is still ringing
  if (compTie) hits = hits.filter((h) => h[0] > 0.5)
  // no push past the end of the tune
  if (!m.next || m.blockEnd) hits = hits.filter((h) => h[0] < B - 0.5)
  // every chord in the bar gets played, on its beat or pushed just before
  for (const c of written) {
    if (c.beat === 0 && compTie) continue
    const covered = hits.some((h) => h[0] >= c.beat - 0.52 && h[0] < c.beat + c.beats - 0.01 && chordFor(m, h[0]) === c.chord)
    if (covered) continue
    const t = c.beat > 0 && rand() < 0.4 ? S(c.beat - 1) : c.beat
    if (!hits.some((h) => Math.abs(h[0] - t) < 0.2)) hits.push([t, Math.min(0.9, c.beats - 0.1), 0.58])
  }
  hits.sort((a, b) => a[0] - b[0])
  // a held chord lets go when the harmony moves on
  for (const h of hits) {
    const change = m.chords.find((c) => c.beat > h[0] + 0.52)
    if (change) h[1] = Math.min(h[1], Math.max(0.25, change.beat - h[0] - 0.08))
  }
  compTie = hits.some((h) => h[0] > B - 0.5)
  for (const [t, d, v] of hits) {
    const c = chordFor(m, t)
    if (!c) continue
    // a pianist is never exactly on the grid
    const tt = Math.max(0, t + (rand() - 0.5) * 0.03)
    out.push({ t: tt, d, notes: richVoicing(c, m.rich, true), v: hum(v ?? 0.56), track: 'chords' })
  }
}

function comp(m: MeasureInput, out: NoteEvent[], hits: [number, number, number?][], track: 'chords' | 'pad' = 'chords') {
  for (const [t, d, vv] of hits) {
    if (t >= m.beats) continue
    const c = chordFor(m, t)
    if (!c) continue
    const notes = richVoicing(c, m.rich)
    out.push({ t, d, notes, v: hum(vv ?? 0.6), track })
  }
}

function padTrack(m: MeasureInput, out: NoteEvent[]) {
  for (const ch of m.chords) {
    if (!ch.chord) continue
    const v = voiceChord(ch.chord, null).map((n) => n + 12)
    out.push({ t: ch.beat, d: ch.beats, notes: v, v: 0.35, track: 'pad' })
  }
}

/** chords that change in this measure, for "on the change" comping */
function changes(m: MeasureInput): number[] {
  return m.chords.map((c) => c.beat)
}

/** a slash chord with no named chord ("W/Bb") keeps the harmony sounding before it over the new bass note */
let lastReal: Chord | null = null
/** the harmony sounding before playback starts, for a first bar that only changes the bass */
export function primeHarmony(c: Chord | null) {
  lastReal = c && c.root !== 'W' ? c : null
}
function withoutW(m: MeasureInput): MeasureInput {
  const real = (c: Chord | null): Chord | null => {
    if (!c) return c
    if (c.root !== 'W') return (lastReal = c)
    return lastReal ? { root: lastReal.root, quality: lastReal.quality, bass: c.bass } : { root: c.bass ?? 'C', quality: c.quality }
  }
  const chords = m.chords.map((ch) => ({ ...ch, chord: real(ch.chord) }))
  const keep = lastReal
  const next = real(m.next)
  lastReal = keep
  return { ...m, chords, next }
}

export function generate(style: StyleDef, input: MeasureInput, tempo: number): { notes: NoteEvent[]; drums: DrumEvent[] } {
  const m = withoutW(input)
  const notes: NoteEvent[] = []
  const drums: DrumEvent[] = []
  const B = m.beats
  const nc = m.chords.length && m.chords.every((c) => !c.chord)
  const D = (t: number, drum: Drum, v: number) => {
    if (t >= B - 1e-6) return
    // one stick on the snare at a time: a ghost note under a real hit goes, a real hit replaces a ghost
    if (drum === 'ghost' || drum === 'snare') {
      const i = drums.findIndex((d) => (d.drum === 'snare' || d.drum === 'ghost') && Math.abs(d.t - t) < 0.08)
      if (i >= 0) {
        if (drum === 'ghost' || drums[i].drum === 'snare') return
        drums.splice(i, 1)
      }
    }
    drums.push({ t, drum, v: hum(v) })
  }
  const s8 = (b: number) => swing8(b, tempo)
  const brushes = !!style.brushes
  const e = m.energy ?? 0.55
  voiceMode = style.group === 'Jazz' || ['bossa', 'samba', 'latin', 'bolero', 'soul', 'funk', 'even8'].includes(style.family) ? 'jazz' : 'pop'
  if (m.drumSolo) {
    drumSolo(D, B, m.barInPhrase % 4, SWUNG.has(style.family) ? 3 : 4, brushes)
    compTie = false
    bassPlan = null
    return { notes, drums }
  }

  switch (style.family) {
    case 'swing':
    case 'twofeel':
    case 'balladSwing': {
      // the head of a medium swing goes in two (half notes), walking the bridge and into the solos
      const inTwo = style.family === 'swing' && (m.role === 'head' || m.role === 'intro') && tempo < 200 && m.section !== 'B' && !m.lastOfChorus
      if (style.family === 'twofeel' || inTwo) walkingBass(m, notes, 2, tempo)
      else if (style.family === 'balladSwing') walkingBass(m, notes, B >= 4 && m.barInPhrase % 8 >= 6 ? 1 : 2, tempo)
      else walkingBass(m, notes, 1, tempo)
      // comping
      if (style.family === 'balladSwing') {
        const ch = changes(m)
        comp(m, notes, ch.length > 1 ? ch.map((b) => [b, 1.8] as [number, number]) : [[0, B - 0.1, 0.5], [s8(2), 1.2, 0.35]])
      } else swingComp(m, notes, tempo)
      // drums
      if (brushes) {
        for (let b = 0; b < B; b++) {
          D(b, 'brush', 0.8)
          if (b % 2 === 1) D(b, 'brushTap', 0.6)
          D(b, 'kick', 0.12)
        }
        for (let b = 1; b < B; b += 2) D(s8(b), 'brushTap', 0.35)
        if (m.final || (m.sectionEnd && rand() < 0.3 + 0.5 * e)) {
          D(B - 1, 'brushTap', 0.7)
          D(s8(B - 1), 'snare', 0.35)
        }
      } else {
        for (let b = 0; b < B; b++) {
          D(b, 'ride', b % 2 === 1 ? 0.85 : 0.7)
          if (b % 2 === 1) {
            // in two the ride drops some skip notes
            if (!inTwo || rand() < 0.5) D(s8(b), 'ride', 0.5)
            D(b, 'hatFoot', 0.7)
          }
          D(b, 'kick', 0.12)
        }
        // the left hand talks back: a few ghost notes when it is calm, more as the band heats up
        const chatter = e < 0.4 ? (rand() < 0.35 ? 1 : 0) : Math.floor(rand() * (1 + e * 3.2))
        for (let i = 0; i < chatter; i++) {
          const b = Math.floor(rand() * B)
          D(rand() < 0.7 ? s8(b) : b + 1 / 3, 'ghost', 0.35 + rand() * 0.25)
        }
        // and catches the piano's pushes with the snare (and a bass drum "bomb" when it burns)
        for (const n of notes) {
          if (n.track !== 'chords' || n.t < 1 || n.t % 1 < 0.3 || rand() > 0.15 + 0.6 * e) continue
          D(n.t, 'snare', 0.35 + 0.3 * e)
          if (e > 0.65 && rand() < 0.5) D(n.t, 'kick', 0.5)
        }
        if (e > 0.65 && rand() < e - 0.45) D(s8(Math.floor(rand() * B)), 'kick', 0.45)
        if (m.final || (m.sectionEnd && rand() < 0.3 + 0.6 * e)) swingFill(D, B, tempo, m.final ? 1 : e)
        if (m.first && (m.barInPhrase === 0 || rand() < 0.3 + 0.6 * e)) {
          D(0, 'crash', 0.35 + 0.3 * e)
          D(0, 'kick', 0.35 + 0.25 * e)
        }
      }
      break
    }
    case 'waltz': {
      // jazz waltz: bass on 1 (and sometimes 3), comp on 2/3
      if (B >= 3) walkingBass(m, notes, m.barInPhrase % 4 === 3 || rand() < 0.3 ? 1 : 2, tempo)
      comp(m, notes, pick([[[1, 0.6], [2, 0.6]], [[s8(1), 0.5]], [[0, 1.5], [2, 0.5]], [[1, 0.5], [s8(2), 0.4]]]))
      for (let b = 0; b < B; b++) D(b, 'ride', b === 0 ? 0.8 : 0.6)
      D(s8(1), 'ride', 0.45)
      D(2, 'hatFoot', 0.6)
      D(0, 'kick', 0.25)
      if (m.first && m.barInPhrase === 0) D(0, 'crash', 0.4)
      break
    }
    case 'ballad':
    case 'popBallad': {
      rootFifthBass(m, notes, [[0, 'r', 1.9], [2, '5', 1.9]])
      // arpeggiated / sustained
      for (const ch of m.chords) {
        if (!ch.chord) continue
        const v = richVoicing(ch.chord, m.rich)
        out(notes, ch.beat, ch.beats - 0.05, v, 0.45)
        if (ch.beats >= 2) for (let k = 0; k < Math.min(v.length, ch.beats * 2 - 1); k++) out(notes, ch.beat + 0.5 + k * 0.5, 0.45, [v[(k + 1) % v.length] + 12], 0.3)
      }
      if (style.family === 'ballad') {
        for (let b = 0; b < B; b++) {
          D(b, 'brush', 0.7)
          if (b % 2 === 1) D(b, 'brushTap', 0.4)
        }
      } else {
        for (let b = 0; b < B; b++) {
          D(b, 'hat', 0.5)
          D(b + 0.5, 'hat', 0.3)
        }
        D(0, 'kick', 0.7)
        D(2.5, 'kick', 0.5)
        D(1, 'rim', 0.5)
        D(3, 'rim', 0.5)
      }
      break
    }
    case 'bossa': {
      rootFifthBass(m, notes, [[0, 'r', 1.45], [1.5, '5', 0.45], [2, '5', 1.45], [3.5, 'r', 0.45]])
      const odd = m.barInPhrase % 2 === 1
      comp(m, notes, odd ? [[1, 0.45], [2.5, 0.9]] : [[0, 0.9], [1.5, 0.45], [3, 0.45]], 'chords')
      for (let k = 0; k < B * 2; k++) D(k / 2, 'shaker', k % 2 ? 0.4 : 0.7)
      for (const t of odd ? [1, 2.5] : [0, 1.5, 3]) D(t, 'rim', 0.7)
      D(0, 'kick', 0.6)
      D(1.5, 'kick', 0.35)
      D(2, 'kick', 0.6)
      D(3.5, 'kick', 0.35)
      break
    }
    case 'samba': {
      rootFifthBass(m, notes, [[0, 'r', 0.7], [1.5, '5', 0.4], [2, '5', 0.7], [3.5, 'r', 0.4]])
      comp(m, notes, m.barInPhrase % 2 ? [[0.5, 0.2], [1.25, 0.2], [2, 0.2], [2.75, 0.3]] : [[0, 0.2], [0.75, 0.2], [1.5, 0.2], [2.5, 0.2], [3.25, 0.3]])
      for (let k = 0; k < B * 4; k++) D(k / 4, 'shaker', k % 4 === 0 ? 0.7 : 0.4)
      D(0, 'kick', 0.5)
      D(1, 'kick', 0.8)
      D(2, 'kick', 0.5)
      D(3, 'kick', 0.8)
      for (const t of m.barInPhrase % 2 ? [0.5, 1.75, 3] : [0, 0.75, 1.5, 2.5, 3.25]) D(t, 'rim', 0.5)
      break
    }
    case 'latin': {
      // tumbao bass: and of 2, and 4
      const bt: [number, 'r' | '5' | 'n', number][] = [[1.5, '5', 1.45], [3, 'n', 1.4]]
      rootFifthBass(m, notes, bt)
      if (m.barInPhrase % 2 === 0) comp(m, notes, [[0, 0.3], [1, 0.3], [1.5, 0.3], [2.5, 0.3], [3.5, 0.3]])
      else comp(m, notes, [[0.5, 0.3], [1.5, 0.3], [2.5, 0.3], [3, 0.3], [3.5, 0.3]])
      const twoSide = m.barInPhrase % 2 === 0
      for (const t of twoSide ? [1, 2] : [0, 1.5, 3]) D(t, 'clave', 0.7)
      for (let b = 0; b < B; b++) D(b, 'cowbell', b % 2 === 0 ? 0.6 : 0.4)
      D(1, 'congaSlap', 0.6)
      D(3, 'congaSlap', 0.5)
      D(3.5, 'congaHigh', 0.6)
      D(2.5, 'congaLow', 0.6)
      D(1.5, 'kick', 0.4)
      D(3, 'kick', 0.4)
      for (let k = 0; k < B * 2; k++) D(k / 2, 'shaker', 0.35)
      break
    }
    case 'bolero': {
      rootFifthBass(m, notes, [[0, 'r', 1.4], [1.5, '5', 0.45], [2, '5', 1.9]])
      comp(m, notes, [[0, 0.45, 0.5], [0.5, 0.45, 0.4], [1.5, 0.45, 0.45], [2, 0.45, 0.4], [3, 0.45, 0.4]])
      for (let k = 0; k < B * 2; k++) D(k / 2, 'shaker', 0.35)
      for (const t of [0, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5]) D(t, 'bongo', t % 1 === 0 ? 0.5 : 0.3)
      D(0, 'kick', 0.4)
      D(2, 'kick', 0.4)
      break
    }
    case 'afro': {
      // 12/8 feel: measure has B quarter-beats; treat as B/1.5 dotted beats with triplets
      const dotted = B / 1.5
      const tri = 0.5 // eighth note in quarter units
      for (let k = 0; k < dotted; k++) {
        rootFifthBass(m, notes, [[k * 1.5, k % 2 ? '5' : 'r', 1.3]])
      }
      const bell = [0, 2, 4, 5, 7, 9, 11]
      for (const e of bell) D(e * tri, 'rideBell', 0.5)
      for (let e = 0; e < B / tri; e++) D(e * tri, 'shaker', e % 3 === 0 ? 0.5 : 0.25)
      for (let k = 0; k < dotted; k++) D(k * 1.5, 'kick', k % 2 ? 0.4 : 0.7)
      if (dotted >= 4) {
        D(1.5, 'rim', 0.5)
        D(4.5, 'rim', 0.5)
      }
      comp(m, notes, [[0, 1.4], [2.5, 0.4], [4, 1]])
      break
    }
    case 'even8':
    case 'rock': {
      if (style.family === 'rock') {
        for (let k = 0; k < B * 2; k++) {
          const t = k / 2
          const c = chordFor(m, t)
          if (c) notes.push({ t, d: 0.45, notes: [inRange(root(c))], v: hum(k % 2 ? 0.6 : 0.75), track: 'bass' })
        }
        comp(m, notes, [[0, 0.9], [1, 0.4], [1.5, 0.9], [2.5, 0.45], [3, 0.9]])
      } else {
        rootFifthBass(m, notes, [[0, 'r', 1.4], [1.5, 'r', 0.45], [2, '5', 1.4], [3.5, '5', 0.45]])
        comp(m, notes, pick([[[0, 1.4], [1.5, 0.9], [3, 0.9]], [[0, 0.9], [2.5, 1.2]], [[0.5, 1], [2, 1.5]]]))
      }
      // a hotter chorus opens the hi-hat on the "and" of 4, or moves to the ride
      const ride = e > 0.8 && m.section === 'B'
      for (let k = 0; k < B * 2; k++) D(k / 2, ride ? 'ride' : e > 0.7 && k === 7 && rand() < 0.5 ? 'hatOpen' : 'hat', k % 2 ? 0.4 : 0.65)
      // the bass drum changes its figure from bar to bar the way a player's foot does
      const kicks = m.barInPhrase % 2 ? pick([[0, 2, 2.5], [0, 1.5, 2, 2.5], [0, 2, 2.75], [0, 0.75, 2, 2.5]]) : pick([[0, 2, 2.5], [0, 2, 2.5], [0, 1.75, 2.5], [0, 2, 3.5]])
      for (const t of kicks) D(t, 'kick', t === 0 || t === 2 ? 0.8 : 0.45)
      D(1, 'snare', 0.7)
      D(3, 'snare', 0.7)
      if (e > 0.6 && rand() < 0.3) D(pick([1.75, 2.75, 3.75]), 'ghost', 0.35)
      if (m.first && m.barInPhrase === 0) D(0, 'crash', 0.5)
      break
    }
    case 'funk':
    case 'soul': {
      const funk = style.family === 'funk'
      const pat: [number, 'r' | 'o' | '5', number][] = funk
        ? [[0, 'r', 0.4], [0.75, 'r', 0.2], [1.5, 'o', 0.2], [2, 'r', 0.4], [2.75, '5', 0.2], [3.5, 'o', 0.2]]
        : [[0, 'r', 0.9], [1.5, 'r', 0.4], [2, '5', 0.9], [3.5, 'r', 0.4]]
      rootFifthBass(m, notes, pat)
      comp(m, notes, funk ? [[0.5, 0.2], [1.25, 0.2], [2.5, 0.2], [3.25, 0.2]] : [[0, 1.4], [1.5, 0.4], [2.5, 1.2]])
      for (let k = 0; k < B * (funk ? 4 : 2); k++) D(k / (funk ? 4 : 2), 'hat', k % 2 ? 0.3 : 0.55)
      D(0, 'kick', 0.85)
      D(funk ? 0.75 : 2.5, 'kick', 0.6)
      D(2, 'kick', funk ? 0.5 : 0.8)
      D(1, 'snare', 0.75)
      D(3, 'snare', 0.75)
      if (funk) {
        D(1.75, 'ghost', 0.4)
        D(3.25, 'ghost', 0.4)
      }
      break
    }
    case 'disco': {
      for (let k = 0; k < B * 2; k++) {
        const t = k / 2
        const c = chordFor(m, t)
        if (c) notes.push({ t, d: 0.4, notes: [inRange(root(c)) + (k % 2 ? 12 : 0)], v: hum(0.7), track: 'bass' })
      }
      comp(m, notes, [[0.5, 0.3], [1.5, 0.3], [2.5, 0.3], [3.5, 0.3]])
      for (let b = 0; b < B; b++) {
        D(b, 'kick', 0.85)
        D(b + 0.5, 'hatOpen', 0.5)
      }
      D(1, 'snare', 0.7)
      D(3, 'snare', 0.7)
      break
    }
    case 'shuffle': {
      for (let b = 0; b < B; b++) {
        const c = chordAt(m, b)
        if (!c) continue
        const r = inRange(root(c))
        const t = chordTones(c.quality)
        const line = [0, t.third ?? 4, 7, 9, 10, 9, 7, t.third ?? 4]
        notes.push({ t: b, d: 0.6, notes: [r + line[(b * 2) % 8]], v: hum(0.75), track: 'bass' })
        notes.push({ t: s8(b), d: 0.3, notes: [r + line[(b * 2 + 1) % 8]], v: hum(0.6), track: 'bass' })
      }
      comp(m, notes, [[s8(0), 0.3], [1, 0.3], [s8(2), 0.3], [3, 0.3]])
      for (let b = 0; b < B; b++) {
        D(b, 'hat', 0.6)
        D(s8(b), 'hat', 0.4)
      }
      D(0, 'kick', 0.8)
      D(2, 'kick', 0.8)
      D(1, 'snare', 0.7)
      D(3, 'snare', 0.7)
      break
    }
    case 'reggae': {
      rootFifthBass(m, notes, [[0, 'r', 0.9], [1.5, 'r', 0.4], [2.5, '5', 0.9]])
      comp(m, notes, [[1, 0.3], [3, 0.3]])
      for (let k = 0; k < B * 2; k++) D(k / 2, 'hat', 0.35)
      D(2, 'kick', 0.8)
      D(2, 'rim', 0.7)
      break
    }
    case 'country': {
      rootFifthBass(m, notes, [[0, 'r', 0.9], [2, '5', 0.9]])
      comp(m, notes, [[1, 0.4], [3, 0.4]])
      for (let k = 0; k < B * 2; k++) D(k / 2, k % 2 ? 'brushTap' : 'snare', k % 2 ? 0.4 : 0.25)
      D(0, 'kick', 0.7)
      D(2, 'kick', 0.7)
      D(1, 'snare', 0.6)
      D(3, 'snare', 0.6)
      break
    }
    case 'gypsy': {
      rootFifthBass(m, notes, [[0, 'r', 0.9], [2, '5', 0.9]])
      for (let b = 0; b < B; b++) comp(m, notes, [[b, b % 2 ? 0.15 : 0.35, b % 2 ? 0.7 : 0.5]])
      break
    }
    case 'tango': {
      for (let b = 0; b < B; b++) {
        const c = chordAt(m, b)
        if (c) notes.push({ t: b, d: 0.4, notes: [inRange(b % 2 ? fifthOf(c) : root(c))], v: hum(b === 0 ? 0.85 : 0.65), track: 'bass' })
      }
      comp(m, notes, [[0, 0.4, 0.7], [1, 0.3], [2, 0.3], [3, 0.3]])
      break
    }
  }
  if (m.pad) padTrack(m, notes)
  // backbeat styles set up a new section with a fill and land it with a crash
  if (BACKBEAT.has(style.family) && B >= 3) {
    if (m.final || (m.sectionEnd && rand() < 0.35 + 0.55 * e)) {
      const from = e > 0.6 || m.final ? B - 2 : B - 1
      for (let i = drums.length - 1; i >= 0; i--) if (drums[i].t >= from - 1e-6 && FILL_OVER.has(drums[i].drum)) drums.splice(i, 1)
      popFill(D, B, from, style.family === 'shuffle' ? tempo : 0)
    }
    if (m.first && m.barInPhrase > 0 && rand() < 0.35 + 0.55 * e && !drums.some((d) => d.drum === 'crash')) D(0, 'crash', 0.45 + 0.25 * e)
  }
  // dynamics: the whole band plays softer for a head, harder as the solos build
  for (const n of notes) n.v = Math.min(1, n.v * (n.track === 'bass' ? 0.93 + 0.14 * e : 0.84 + 0.32 * e))
  for (const d of drums) d.v = Math.min(1, d.v * (0.78 + 0.44 * e))
  if (nc) {
    compTie = false
    bassPlan = null
    return { notes: [], drums }
  }
  return { notes, drums }
}

type Hitter = (t: number, drum: Drum, v: number) => void
const SWUNG = new Set<Family>(['swing', 'twofeel', 'ballad', 'balladSwing', 'waltz', 'shuffle', 'afro', 'gypsy'])
const BACKBEAT = new Set<Family>(['rock', 'even8', 'funk', 'soul', 'disco', 'shuffle', 'country', 'popBallad'])
const FILL_OVER = new Set<Drum>(['hat', 'hatOpen', 'ride', 'snare', 'ghost', 'rim', 'brushTap'])

/** a jazz drummer's set-up into the next section: triplets on the snare and tom, or a kick-and-snare "and of 4" */
function swingFill(D: Hitter, B: number, tempo: number, e: number) {
  const last = B - 1
  const r = rand()
  if (e > 0.75 && tempo < 230 && B >= 3) {
    // two beats of triplets around the kit, ending on the kick
    const seq: Drum[] = r < 0.5 ? ['snare', 'snare', 'tom', 'snare', 'tom', 'kick'] : ['snare', 'tom', 'tom', 'snare', 'snare', 'kick']
    seq.forEach((d, i) => D(last - 1 + i / 3, d, 0.38 + i * 0.06))
  } else if (r < 0.4 && tempo < 260) [0, 1 / 3, 2 / 3].forEach((x, i) => D(last + x, i === 2 && rand() < 0.4 ? 'tom' : 'snare', 0.4 + i * 0.1))
  else if (r < 0.75) {
    D(swing8(last, tempo), 'snare', 0.62)
    D(swing8(last, tempo), 'kick', 0.5)
  } else {
    D(last, 'tom', 0.5)
    D(swing8(last, tempo), 'snare', 0.62)
  }
}

/** a rock/pop fill from beat `from`: sixteenths (or shuffled eighths) down the toms, the bass drum under the last one */
function popFill(D: Hitter, B: number, from: number, shuffleTempo: number) {
  const steps: number[] = []
  if (shuffleTempo) for (let b = from; b < B; b++) steps.push(b, swing8(b, shuffleTempo))
  else for (let t = from; t < B - 1e-6; t += 0.25) steps.push(t)
  const kit: Drum[][] = [['snare', 'snare', 'snare', 'snare', 'tom', 'tom', 'tom', 'kick'], ['snare', 'snare', 'tom', 'tom', 'snare', 'tom', 'tom', 'kick'], ['snare', 'ghost', 'snare', 'snare', 'tom', 'snare', 'tom', 'tom']]
  const seq = pick(kit).slice(-steps.length)
  steps.forEach((t, i) => D(t, seq[i], 0.45 + (0.35 * i) / steps.length))
}

const SOLO_CELLS: (Drum | null)[][] = [
  ['snare', null, 'snare'],
  ['snare', 'snare', 'tom'],
  ['kick', null, 'snare'],
  ['tom', null, 'tom'],
  ['snare', 'tom', 'kick'],
  [null, 'snare', 'snare'],
  ['snare', null, null],
  ['kick', 'snare', 'tom', 'snare'],
  ['snare', 'snare', null, 'snare'],
  ['tom', 'tom', 'snare', null],
]
/** trading fours: four bars of drums alone, built from a couple of motifs that grow towards the fourth bar */
let soloMotif: (Drum | null)[][] = []
function drumSolo(D: Hitter, B: number, bar: number, sub: 3 | 4, brushes: boolean) {
  const cells = SOLO_CELLS.filter((c) => c.length === sub)
  if (bar === 0 || soloMotif.length < 2) soloMotif = [pick(cells), pick(cells)]
  if (bar === 0) {
    D(0, 'crash', 0.7)
    D(0, 'kick', 0.65)
  }
  // the hi-hat keeps 2 and 4 under it all
  for (let b = 1; b < B; b += 2) D(b, 'hatFoot', 0.6)
  for (let b = bar === 0 ? 1 : 0; b < B; b++) {
    const busy = bar === 3 && b >= B - 2
    const cell = busy ? (sub === 3 ? (['snare', 'tom', 'tom'] as Drum[]) : (['snare', 'snare', 'tom', 'tom'] as Drum[])) : soloMotif[(b + bar) % 4 === 3 ? 1 : 0]
    if (!busy && rand() < 0.18) continue // space is part of a solo
    cell.forEach((d, i) => {
      if (!d) return
      D(b + i / cell.length, brushes && d === 'snare' ? 'brushTap' : d, (i === 0 ? 0.62 : 0.45) + bar * 0.05 + rand() * 0.1)
    })
  }
}

/** the final chord after the last bar: the band lands together and lets it ring */
export function ending(style: StyleDef, c: Chord, beats: number, pad: boolean): { notes: NoteEvent[]; drums: DrumEvent[] } {
  const notes: NoteEvent[] = []
  const drums: DrumEvent[] = []
  const hold = Math.max(3, beats)
  notes.push({ t: 0, d: hold, notes: voiceFor(c, prevVoicing, voiceMode), v: 0.64, track: 'chords' })
  notes.push({ t: 0, d: hold, notes: [inRange(root(c), 28, 40)], v: 0.85, track: 'bass' })
  if (pad) notes.push({ t: 0, d: hold, notes: voiceChord(c, null).map((n) => n + 12), v: 0.35, track: 'pad' })
  const soft = !!style.brushes || style.family === 'ballad' || style.family === 'popBallad' || style.family === 'bossa'
  drums.push({ t: 0, drum: 'crash', v: soft ? 0.45 : 0.8 }, { t: 0, drum: 'kick', v: soft ? 0.4 : 0.75 })
  return { notes, drums }
}

function out(notes: NoteEvent[], t: number, d: number, v: number[], vel: number) {
  notes.push({ t, d, notes: v, v: hum(vel), track: 'chords' })
}

export function resetGenerators(n = 1) {
  reseed(n)
  resetVoicing()
  lastBass = 36
  bassPlan = null
  compTie = false
  lastCell = -1
  lastReal = null
  soloMotif = []
}
