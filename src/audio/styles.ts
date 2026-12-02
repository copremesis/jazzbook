// Accompaniment styles: turn a measure of chords into note and drum events.
import { bassNote, chordTones, pitchClass, voiceChord, type Chord } from '../lib/chords'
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
  chords: { chord: Chord | null; beat: number; beats: number }[]
  beats: number
  next: Chord | null // first chord of next measure
  barInPhrase: number // 0-based index within the chorus (for 2-bar patterns)
  first: boolean // first measure of a section / chorus
  lastOfChorus: boolean
  rich: boolean // embellished chords
}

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
export function resetVoicing() {
  prevVoicing = null
}
function voicing(c: Chord): number[] {
  const v = voiceChord(c, prevVoicing)
  prevVoicing = v
  return v
}
function richVoicing(c: Chord, rich: boolean): number[] {
  if (!rich) return voicing(c)
  const v = voiceChord(c, prevVoicing, true)
  prevVoicing = v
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
function chordToneNear(c: Chord, target: number): number {
  const t = chordTones(c.quality)
  const r = pitchClass(c.root === 'W' ? c.bass ?? 'C' : c.root)
  const tones = [0, t.third ?? 5, t.fifth, t.seventh ?? 12].map((x) => (r + x) % 12)
  let best = target
  let bd = 99
  for (let n = 28; n <= 50; n++) {
    if (!tones.includes(n % 12)) continue
    const d = Math.abs(n - target)
    if (d > 0 && d < bd) {
      bd = d
      best = n
    }
  }
  return best
}

let lastBass = 36
function walkingBass(m: MeasureInput, tempo: number, out: NoteEvent[]) {
  const beats = Math.floor(m.beats)
  for (let b = 0; b < beats; b++) {
    const c = chordAt(m, b)
    if (!c) continue
    const changeHere = m.chords.some((ch) => Math.abs(ch.beat - b) < 0.01)
    const nextChange = m.chords.find((ch) => ch.beat > b + 0.01 && ch.beat < b + 1.01)
    const target = nextChange ? nextChange.chord : b === beats - 1 ? m.next : null
    let n: number
    if (changeHere || b === 0) {
      n = root(c)
      // keep the line smooth: choose octave closest to last
      n = inRange(n + 12 * Math.round((lastBass - n) / 12), 28, 48)
    } else if (target && target.root !== 'W') {
      const tr = inRange(root(target) + 12 * Math.round((lastBass - root(target)) / 12), 28, 48)
      const r = rand()
      n = r < 0.5 ? tr + (lastBass > tr ? 1 : -1) : r < 0.8 ? tr + (lastBass > tr ? 2 : -1) : inRange(fifthOf(target))
      if (n === lastBass) n = tr - 1
    } else {
      n = chordToneNear(c, lastBass + (rand() < 0.5 ? 3 : -3))
      if (rand() < 0.25) n = lastBass + (lastBass < 40 ? 2 : -2)
    }
    n = inRange(n, 28, 50)
    lastBass = n
    out.push({ t: b, d: 0.9, notes: [n], v: hum(b % 2 === 0 ? 0.78 : 0.7), track: 'bass' })
    // occasional skip-note triplet at faster tempos? keep it clean
    void tempo
  }
}

function rootFifthBass(m: MeasureInput, out: NoteEvent[], pattern: [number, 'r' | '5' | 'o', number][]) {
  for (const [t, which, d] of pattern) {
    if (t >= m.beats) continue
    const c = chordFor(m, t)
    if (!c) continue
    const chordStarts = m.chords.some((ch) => Math.abs(ch.beat - t) < 0.01)
    let n = which === '5' && !chordStarts ? fifthOf(c) : root(c)
    if (which === 'o') n = root(c) + 12
    n = inRange(n)
    lastBass = n
    out.push({ t, d, notes: [n], v: hum(0.8), track: 'bass' })
  }
}

function comp(m: MeasureInput, out: NoteEvent[], hits: [number, number, number?][], track: 'chords' | 'pad' = 'chords', transpose = 0) {
  for (const [t, d, vv] of hits) {
    if (t >= m.beats) continue
    const c = chordFor(m, t)
    if (!c) continue
    const notes = richVoicing(c, m.rich).map((n) => n + transpose)
    out.push({ t, d, notes, v: hum(vv ?? 0.6), track })
  }
}

function padTrack(m: MeasureInput, out: NoteEvent[]) {
  for (const ch of m.chords) {
    if (!ch.chord) continue
    const v = voiceChord(ch.chord, null).map((n) => n + 12)
    out.push({ t: ch.beat, d: ch.beats, notes: v, v: 0.35, track: 'pad' })
  }
  if (!m.chords.length) return
}

/** chords that change in this measure, for "on the change" comping */
function changes(m: MeasureInput): number[] {
  return m.chords.map((c) => c.beat)
}

export function generate(style: StyleDef, m: MeasureInput, tempo: number): { notes: NoteEvent[]; drums: DrumEvent[] } {
  const notes: NoteEvent[] = []
  const drums: DrumEvent[] = []
  const B = m.beats
  const nc = m.chords.length && m.chords.every((c) => !c.chord)
  const D = (t: number, drum: Drum, v: number) => {
    if (t < B - 1e-6) drums.push({ t, drum, v: hum(v) })
  }
  const s8 = (b: number) => swing8(b, tempo)
  const brushes = !!style.brushes

  switch (style.family) {
    case 'swing':
    case 'twofeel':
    case 'balladSwing': {
      if (style.family === 'twofeel') rootFifthBass(m, notes, [[0, 'r', 1.9], [2, '5', 1.9]])
      else if (style.family === 'balladSwing') {
        if (B >= 4 && rand() < 0.5) walkingBass(m, tempo, notes)
        else rootFifthBass(m, notes, [[0, 'r', 1.9], [2, '5', 1.9]])
      } else walkingBass(m, tempo, notes)
      // comping
      const ch = changes(m)
      const multi = ch.length > 1
      const options: [number, number, number?][][] = multi
        ? [ch.map((b) => [b, 0.8] as [number, number]), ch.map((b) => [Math.max(0, b - (b > 0 ? 0.34 : 0)), 0.5] as [number, number])]
        : tempo > 200
          ? [[[0, 1.5]], [[s8(1), 1]], [[1, 0.5], [s8(2), 1]], [[s8(-1 + B), 0.5]], [[0, 0.6], [2, 0.6]]]
          : [
              [[0, 1.2], [s8(1), 0.4]], // charleston
              [[s8(0), 0.4], [2, 0.8]],
              [[1, 0.4], [3, 0.4]],
              [[s8(1), 0.4], [s8(3), 0.4]],
              [[0, 2.5]],
              [[s8(2), 0.6]],
              [[1, 0.6], [s8(2), 0.4], [s8(3), 0.4]],
            ]
      if (style.family === 'balladSwing') comp(m, notes, multi ? ch.map((b) => [b, 1.8] as [number, number]) : [[0, B - 0.1, 0.5], [s8(2), 1.2, 0.35]])
      else comp(m, notes, pick(options).map(([t, d, v]) => [t, d, v ?? 0.55]))
      if (style.pad) padTrack(m, notes)
      // drums
      if (brushes) {
        for (let b = 0; b < B; b++) {
          D(b, 'brush', 0.8)
          if (b % 2 === 1) D(b, 'brushTap', 0.6)
          D(b, 'kick', 0.12)
        }
        for (let b = 1; b < B; b += 2) D(s8(b), 'brushTap', 0.35)
      } else {
        for (let b = 0; b < B; b++) {
          D(b, 'ride', b % 2 === 1 ? 0.85 : 0.7)
          if (b % 2 === 1) {
            D(s8(b), 'ride', 0.5)
            D(b, 'hatFoot', 0.7)
          }
          D(b, 'kick', 0.12)
        }
        if (rand() < 0.35) D(s8(Math.floor(rand() * B)), 'ghost', 0.5)
        if (m.lastOfChorus && rand() < 0.6) D(s8(B - 1), 'snare', 0.6)
        if (m.first && m.barInPhrase === 0) D(0, 'crash', 0.4)
      }
      break
    }
    case 'waltz': {
      // jazz waltz: bass on 1 (and sometimes 3), comp on 2/3
      const bp: [number, 'r' | '5', number][] = rand() < 0.5 ? [[0, 'r', 2.8]] : [[0, 'r', 1.8], [2, '5', 0.9]]
      if (B >= 3) rootFifthBass(m, notes, bp)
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
      if (style.pad) padTrack(m, notes)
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
      rootFifthBass(m, notes, [[0, 'r', 1.4], [1.5, 'r', 0.45], [2, '5', 1.4], [3.5, '5', 0.45]])
      const odd = m.barInPhrase % 2 === 1
      comp(m, notes, odd ? [[1, 0.45], [2.5, 0.9]] : [[0, 0.9], [1.5, 0.45], [3, 0.45]], 'chords')
      if (style.pad) padTrack(m, notes)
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
      const bt: [number, 'r' | '5', number][] = [[1.5, '5', 1.4], [3, 'r', 0.9]]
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
      if (style.pad) padTrack(m, notes)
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
      if (style.pad) padTrack(m, notes)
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
      if (style.pad) padTrack(m, notes)
      for (let k = 0; k < B * 2; k++) D(k / 2, 'hat', k % 2 ? 0.4 : 0.65)
      D(0, 'kick', 0.8)
      D(2, 'kick', 0.8)
      D(2.5, 'kick', 0.4)
      D(1, 'snare', 0.7)
      D(3, 'snare', 0.7)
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
      if (style.pad) padTrack(m, notes)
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
      if (style.pad) padTrack(m, notes)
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
      if (style.pad) padTrack(m, notes)
      break
    }
  }
  if (nc) return { notes: [], drums }
  return { notes, drums }
}

function out(notes: NoteEvent[], t: number, d: number, v: number[], vel: number) {
  notes.push({ t, d, notes: v, v: hum(vel), track: 'chords' })
}

export function resetGenerators(n = 1) {
  reseed(n)
  resetVoicing()
  lastBass = 36
}
