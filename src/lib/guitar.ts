// Jazz guitar voicings: the closed, movable shapes jazz players comp with (shells, drop 2 and
// drop 3), the root (or a slash chord's bass) on the 6th or 5th string, no open strings.
import { chordNotes } from '../audio/voicing'
import { chordIntervals, chordTones, pitchClass, type Chord } from './chords'

export const GUITAR = [40, 45, 50, 55, 59, 64] // E A D G B E

/** guitar diagrams: closed jazz shapes or open-position chords */
export type GuitarVoicings = 'jazz' | 'open'

/** The strings a shape sounds, low E = 0; the strings left out are muted (×). */
const SHAPES: { strings: number[]; bonus: number }[] = [
  { strings: [0, 2, 3], bonus: 0 }, // shell: R 7 3
  { strings: [0, 2, 3, 4], bonus: 1 }, // drop 3: R 7 3 5
  { strings: [0, 2, 3, 4, 5], bonus: 0.5 }, // drop 3 with a tension on top
  { strings: [0, 1, 2, 3], bonus: -1.5 }, // drop 2 on the low strings
  { strings: [0, 1, 2], bonus: -1.5 }, // low shell, power chord
  { strings: [1, 2, 3], bonus: 0 }, // shell: R 3 7
  { strings: [1, 2, 3, 4], bonus: 1 }, // drop 2: R 5 7 3
  { strings: [1, 3, 4, 5], bonus: 1 }, // drop 3: R 7 3 5
  { strings: [1, 2, 3, 4, 5], bonus: 0.5 }, // drop 2 with a tension on top
]

export interface JazzTones {
  /** pitch classes above the root the shape may hold */
  allowed: Set<number>
  /** each must sound: the 3rd (or the sus 4th), the 7th or 6th, an altered 5th */
  must: number[]
  /** written notes worth sounding (tensions, a triad's 5th) and how much */
  want: Map<number, number>
  /** at least one of these must sound ("alt" chords) */
  anyOf: number[]
}

export function jazzTones(quality: string): JazzTones {
  const t = chordTones(quality)
  const written = chordIntervals(quality)
  const { required, anyOf } = chordNotes(quality)
  const must: number[] = []
  if (t.third !== null) must.push(t.third)
  else if (t.sus) must.push(5)
  if (t.seventh !== null) must.push(t.seventh)
  else if (written.includes(9)) must.push(9) // a 6th chord
  if (t.fifth !== 7 && !anyOf.length && written.includes(t.fifth)) must.push(t.fifth)
  if (t.third === null && !t.sus) must.push(7) // power chord
  const want = new Map<number, number>()
  for (const x of [...required, ...(t.seventh === null ? [t.fifth] : [])]) if (written.includes(x) && !must.includes(x)) want.set(x, 5)
  // the 9th a 13th or 11th chord implies gives way to the 13th, 11th or #11th it names
  if (want.has(2) && (written.includes(9) || written.includes(5)) && t.seventh !== null) want.set(2, 3)
  return { allowed: new Set(written), must, want, anyOf }
}

const cache = new Map<string, (number | null)[] | null>()

/** The best jazz shape for the chord: frets per string, low E first, null = muted. */
export function jazzFretting(chord: Chord): (number | null)[] | null {
  const key = `${chord.root}${chord.quality}/${chord.bass ?? ''}`
  if (cache.has(key)) return cache.get(key)!
  const r = search(chord)
  cache.set(key, r)
  return r
}

function search(chord: Chord): (number | null)[] | null {
  if (chord.root === 'W' && !chord.bass) return null
  const root = pitchClass(chord.root === 'W' ? chord.bass! : chord.root)
  const bass = chord.bass ? pitchClass(chord.bass) : root
  const tones = jazzTones(chord.quality)
  const rel = (midi: number) => (midi - root + 120) % 12
  // the bass may be a note outside the chord (C/D); every other note is a chord tone
  const ok = (midi: number) => tones.allowed.has(rel(midi)) || midi % 12 === bass
  let best: (number | null)[] | null = null
  let bestScore = -Infinity
  for (const { strings, bonus } of SHAPES) {
    const low = strings[0]
    for (let bf = 1; bf <= 12; bf++) {
      if ((GUITAR[low] + bf) % 12 !== bass) continue
      const opts = strings.slice(1).map((s) => {
        const o: number[] = []
        for (let f = Math.max(1, bf - 3); f <= bf + 3; f++) if (ok(GUITAR[s] + f)) o.push(f)
        return o
      })
      const frets: number[] = [bf]
      const walk = (k: number) => {
        if (k === opts.length) {
          const score = rate(strings, frets, tones, root, bass) + bonus
          if (score > bestScore) {
            bestScore = score
            best = GUITAR.map((_, s) => (strings.includes(s) ? frets[strings.indexOf(s)] : null))
          }
          return
        }
        for (const f of opts[k]) {
          frets.push(f)
          walk(k + 1)
          frets.pop()
        }
      }
      walk(0)
    }
  }
  return best
}

/** How good a jazz shape is, -Infinity when it is unplayable or leaves out a note it needs. */
function rate(strings: number[], frets: number[], t: JazzTones, root: number, bass: number): number {
  const notes = strings.map((s, k) => GUITAR[s] + frets[k])
  const rels = notes.map((n) => (n - root + 120) % 12)
  const have = new Set(rels)
  if (!t.must.every((x) => have.has(x))) return -Infinity
  if (t.anyOf.length && !t.anyOf.some((x) => have.has(x))) return -Infinity
  // ascending pitch, string by string, and a reach of four frets (what a diagram shows)
  for (let k = 1; k < notes.length; k++) if (notes[k] <= notes[k - 1]) return -Infinity
  const lo = Math.min(...frets)
  const hi = Math.max(...frets)
  if (hi - lo > 3) return -Infinity
  // four fingers: the lowest fret may be a barre
  const atLo = frets.filter((f) => f === lo).length
  if (frets.length - atLo + 1 > 4) return -Infinity
  // no reaching back from the bass over a barre: at most one finger two frets behind it
  if (frets[0] - lo > 2 || (frets[0] - lo === 2 && atLo > 1)) return -Infinity
  let score = 0
  for (const x of have) score += t.want.get(x) ?? 2.5
  // only the root and a plain 5th double
  const doubled = rels.length - have.size
  if (doubled) {
    const counts = new Map<number, number>()
    for (const x of rels) counts.set(x, (counts.get(x) ?? 0) + 1)
    for (const [x, n] of counts) if (n > 1) {
      if (x !== 0 && x !== 7 && (x + root) % 12 !== bass) return -Infinity
      score -= (n - 1) * 1.5
    }
  }
  // a slash chord keeps its root above the bass when it can
  if (bass !== root && have.has(0)) score += 2
  // a tension on top sings
  const top = rels[rels.length - 1]
  if (t.want.has(top) && top !== 7) score += 1.5
  // no muddy close intervals down low, no half steps between neighbouring voices
  if (notes[0] < 46 && notes[1] - notes[0] < 5) score -= 3
  for (let k = 1; k < notes.length; k++) if (notes[k] - notes[k - 1] === 1) score -= 2
  score -= (hi - lo) * 0.6
  // sensible position: frets 1 to 10, best around the 5th
  score -= Math.abs(frets[0] - 5) * 0.35 + Math.max(0, hi - 10) * 1.5
  return score
}

/** The notes a fretting sounds, low string first (MIDI). */
export function frettedNotes(frets: (number | null)[], tuning: number[]): number[] {
  return frets.flatMap((f, s) => (f === null ? [] : [tuning[s] + f]))
}
