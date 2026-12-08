// How the accompaniment voices a chord.
// Jazz: the two classic rootless left-hand forms (3-5-7-9 and 7-9-3-5 style, as in Bill Evans
// and Wynton Kelly comping), chosen per chord for the smoothest move from the last voicing,
// which gives the A/B/A alternation through a ii-V-I. Pop: close triads and sevenths with the root.
import { chordIntervals, chordTones, pitchClass, type Chord, type ChordTones } from '../lib/chords'
import {
  CORPUS_LOW_CLOSE, CORPUS_LOW_MOVE_NEW, CORPUS_LOW_MOVE_SAME, CORPUS_LOW_OPEN, CORPUS_SHAPES,
  CORPUS_SIZE_TRANS, CORPUS_TOP_MOVE_NEW, CORPUS_TOP_MOVE_SAME,
} from './compCorpus'

export type VoiceMode = 'jazz' | 'pop'

/** Rootless voicings as intervals above the root (each ascending). */
export function jazzForms(c: Chord): number[][] {
  const q = c.quality.replace(/\*[^*]*\*/g, '')
  const t = chordTones(q)
  const ten = t.tensions
  if (t.third === null && !t.sus) return [[0, 7, 12]]
  // an 11 chord is a dominant with the 4th in place of the 3rd
  if (t.sus || (t.third === 4 && t.seventh === 10 && ten.includes(5) && !ten.includes(6))) {
    const nine = ten.includes(1) ? 13 : 14
    const five = ten.includes(8) ? 8 : 7
    if (t.seventh !== null && ten.includes(9)) return [[5, 9, 10, nine], [10, nine, 17, 21]] // 13sus
    return t.seventh !== null ? [[5, five, 10, nine], [10, nine, 17, five + 12]] : [[5, 7, 12, 14], [7, 12, 14, 17]]
  }
  if (t.third === 4) {
    if (t.seventh === 10) {
      const alt = /alt/.test(q)
      if (!alt && ten.includes(1) && ten.includes(3)) return [[4, 10, 13, 15]]
      if (!alt && ten.includes(9) && ten.includes(6)) return [[4, 10, 14, 18], [10, 16, 18, 21]] // 13#11
      const sharp9 = ten.includes(3) && !ten.includes(1)
      const nine = alt || sharp9 ? 15 : ten.includes(1) ? 13 : 14
      const thirteen = alt || t.fifth === 8 || ten.includes(8) ? 8 : ten.includes(6) || t.fifth === 6 ? 6 : sharp9 && !ten.includes(9) ? 8 : 9
      return [[4, thirteen, 10, nine], [10, nine, 16, thirteen + 12]]
    }
    if (t.seventh === 11) {
      if (ten.includes(9)) return [[4, 9, 11, 14], [11, 14, 16, 21]] // maj13
      const five = t.fifth === 8 ? 8 : ten.includes(6) || t.fifth === 6 ? 6 : 7
      return [[4, five, 11, 14], [11, 14, 16, five + 12]]
    }
    if (t.fifth === 8) return [[4, 8, 12], [8, 12, 16]]
    // 6, 6/9 and a plain major chord: the jazz tonic sound
    return [[4, 7, 9, 14], [9, 14, 16, 19]]
  }
  // minor family
  const f = t.fifth
  if (f === 6) {
    if (q.startsWith('o^')) return [[3, 6, 11, 12], [11, 12, 15, 18]] // diminished major 7
    if (t.seventh === 10) return ten.includes(2) ? [[3, 6, 10, 14], [10, 14, 15, 18]] : [[3, 6, 10, 12], [10, 12, 15, 18]] // half-diminished
    return [[3, 6, 9, 12], [9, 12, 15, 18]] // diminished
  }
  const nine = ten.includes(1) ? 13 : 14
  if (t.seventh === 10) return ten.includes(5) ? [[3, 5, 10, 14], [10, 14, 15, 17]] : [[3, f, 10, nine], [10, nine, 15, f + 12]]
  if (t.seventh === 11) return [[3, f, 11, 14], [11, 14, 15, f + 12]]
  if (ten.includes(9)) return [[3, f, 9, 14], [9, 14, 15, f + 12]] // minor 6
  if (ten.includes(8)) return [[3, f, 8, 12], [8, 12, 15, f + 12]]
  return [[3, f, 12, 14], [f, 14, 15, f + 12]] // minor triad with the 9
}

/** Close-position chord tones with the root, every inversion. */
function popForms(c: Chord): number[][] {
  const t = chordTones(c.quality)
  if (t.third === null && !t.sus) return [[0, 7, 12]]
  const pcs = [0, t.third ?? 5, t.fifth]
  if (t.seventh !== null) pcs.push(t.seventh)
  else if (t.tensions.includes(9)) pcs.push(9)
  // an altered note is what the chord is about (7#9, 7b9, 7#11)
  const altered = t.tensions.find((x) => [1, 3, 6, 8].includes(x))
  if (altered !== undefined && t.seventh !== null) pcs.push(altered)
  const sorted = [...new Set(pcs)].sort((a, b) => a - b)
  return sorted.map((_, k) => sorted.map((_, i) => sorted[(k + i) % sorted.length] + (k + i >= sorted.length ? 12 : 0)))
}

function cost(prev: number[] | null, notes: number[], center: number): number {
  const avg = notes.reduce((a, b) => a + b, 0) / notes.length
  let s = Math.abs(avg - center) * 0.35
  if (!prev?.length) return s
  if (prev.length === notes.length) for (let i = 0; i < notes.length; i++) s += Math.abs(notes[i] - prev[i])
  else s += Math.abs(avg - prev.reduce((a, b) => a + b, 0) / prev.length) * notes.length
  return s
}

/**
 * Voice a chord near the previous voicing. Jazz voicings keep their lowest note between C3 and B3,
 * the register a pianist's left hand comps in; `rich` adds a fifth voice on top.
 */
export function voiceFor(c: Chord, prev: number[] | null, mode: VoiceMode, rich = false, other = false): number[] {
  if (c.root === 'W') return prev ?? []
  const root = pitchClass(c.root)
  const forms = mode === 'jazz' ? jazzForms(c) : popForms(c)
  const [lo, hi, center] = mode === 'jazz' ? [48, 59, 60] : [53, 65, 63]
  let best: number[] = []
  let bestScore = Infinity
  for (const f of forms) {
    for (let r = root - 24; r <= root + 72; r += 12) {
      const notes = f.map((i) => r + i)
      if (notes[0] < lo || notes[0] > hi) continue
      // re-voicing the same chord: anything but the voicing already sounding
      if (other && prev && notes.every((n, i) => n === prev[i])) continue
      const s = cost(prev, notes, center)
      if (s < bestScore) {
        bestScore = s
        best = notes
      }
    }
  }
  // a chord with a single voicing plays it again
  if (!best.length && other) return voiceFor(c, prev, mode, rich)
  if (rich && mode === 'jazz' && best.length >= 4) {
    // a fifth voice on top: a colour the chord allows that the voicing lacks, else the second voice doubled
    const t = chordTones(c.quality)
    const has = new Set(best.map((n) => (n - root + 120) % 12))
    const pcs = [...has]
    // never a half step from a note already in the voicing (a 13 against a #5, an 11 against a major 3rd)
    const colour = [...t.tensions, t.third === 3 && t.fifth === 7 ? 5 : t.seventh === 10 && t.third === 4 ? 9 : 2].find(
      (x) => !has.has(x) && pcs.every((p) => (x - p + 12) % 12 !== 1 && (p - x + 12) % 12 !== 1),
    )
    const top = best[best.length - 1]
    best = [...best, colour === undefined ? best[1] + 12 : top + ((((root + colour - top) % 12) + 12) % 12 || 12)]
  }
  else if (rich && mode === 'pop' && best.length >= 3) best = [...best, best[0] + 12]
  return best
}

/** A voice pair a comping pianist avoids: a minor ninth, or the root a half step from a voice. */
function harsh(shape: number[]): boolean {
  for (let a = 0; a < shape.length; a++)
    for (let b = a + 1; b < shape.length; b++) {
      const iv = Math.abs(shape[b] - shape[a])
      if (iv === 13) return true
      if (iv === 1 && (((shape[a] % 12) + 12) % 12 === 0 || ((shape[b] % 12) + 12) % 12 === 0)) return true
    }
  return false
}

// the shapes for a chord quality and voicing size, as intervals above the root; the same for every root
const shapeCache = new Map<string, number[][]>()

function swingShapes(c: Chord, size: number): number[][] {
  const key = `${c.quality}|${size}`
  const hit = shapeCache.get(key)
  if (hit) return hit
  const t = chordTones(c.quality)
  const guide = t.third ?? 5
  const seventh = t.seventh ?? (t.tensions.includes(9) ? 9 : null)
  const explicit = t.tensions.filter((n) => n !== 5 || !t.sus)
  const forms: number[][] = []
  for (const form of jazzForms(c)) {
    const pcs = form.map((n) => n % 12)
    const required = pcs.filter((n) => n === guide || n === seventh || explicit.includes(n))
    // Keep an altered fifth or altered ninth when stripping down a chord.
    const altered = pcs.filter((n) => n === t.fifth && t.fifth !== 7 || [1, 3, 6, 8].includes(n) && n !== guide)
    for (let mask = 1; mask < 1 << form.length; mask++) {
      const base = form.filter((_, i) => mask & (1 << i))
      if (base.length < 2 || base.length > size || size - base.length > 2) continue
      if (!required.every((n) => base.some((x) => x % 12 === n))) continue
      if (altered.length && !altered.some((n) => base.some((x) => x % 12 === n))) continue
      const add = size - base.length
      const hasRoot = base.some((n) => n % 12 === 0)
      const top = base[base.length - 1]
      if (add === 1 && !hasRoot) forms.push([top - top % 12, ...base].sort((a, b) => a - b))
      if (add === 2 && hasRoot) continue
      const shape = add === 2 ? [0, ...base, top + 12] : add === 1 ? [...base, top + 12] : base
      forms.push(shape)
      // Move one voice out of the cluster, preserving the pitch classes.
      if (add === 0 && shape.length >= 3) {
        forms.push([shape[0] - 12, ...shape.slice(1)])
        forms.push([...shape.slice(0, -1), top + 12])
      }
    }
    // A dense explicit voicing may have more guide and color tones than the requested size.
    forms.push(form)
  }
  const seen = new Set<string>()
  const shapes = forms.filter((f) => {
    const k = f.join()
    if (seen.has(k) || harsh(f)) return false
    seen.add(k)
    return true
  })
  shapeCache.set(key, shapes)
  return shapes
}

/** Revoice the chord around its guide tones. Choose the top note as a moving voice and
 * allow the lower voices to thin out, double, or open up across both hands. */
export function swingVoice(
  c: Chord, prev: number[] | null, size: number, anchor: number, spread: number, vary: boolean, random: () => number,
  range?: [number, number],
): number[] {
  const root = pitchClass(c.root)
  const t = chordTones(c.quality)
  if (t.third === null && !t.sus) return voiceFor(c, prev, 'jazz')
  const loMin = range ? Math.max(48, range[0]) : 48
  const hiMax = range ? Math.min(85, range[1]) : 85
  let best: number[] = []
  let bestCost = Infinity
  for (const f of swingShapes(c, size)) for (let octave = 3; octave <= 6; octave++) {
    const lo = root + octave * 12 + f[0]
    // the left hand stays above the walking bass's upper range (it reaches E3)
    if (lo < loMin || lo > 67) continue
    const notes = f.map((n) => root + octave * 12 + n)
    const top = notes[notes.length - 1]
    if (top > hiMax || (lo < 53 && notes[1] - lo <= 3)) continue
    let score = 1.8 * Math.abs(size - notes.length) + .30 * Math.abs(top - anchor) + .36 * Math.abs(top - lo - spread)
    if (prev?.length) {
      const topMove = Math.abs(top - prev[prev.length - 1])
      score += .21 * topMove + .10 * Math.abs(lo - prev[0])
      if (vary && topMove === 0) score += 1.55
      for (const n of notes) {
        let move = Infinity
        for (const p of prev) move = Math.min(move, Math.abs(n - p))
        score += .21 * move
      }
    }
    score += Math.log(-Math.log(Math.max(.000001, random()))) * .64
    if (score < bestCost) {
      bestCost = score
      best = notes
    }
  }
  return best.length ? best : voiceFor(c, prev, 'jazz')
}

// ---------------- corpus voicings ----------------
// Shapes a working pianist played on each chord type (src/audio/compCorpus.ts), placed for the
// smoothest move from the last voicing and the register he comps in.

/** the chord types the corpus is grouped by; mirrors chordclass.py in the corpus scripts */
export function compClass(t: ChordTones): string {
  if (t.sus) return 'sus'
  if (t.third === 4) {
    if (t.fifth === 8 && t.seventh === null) return 'aug'
    if (t.seventh === 11) return 'maj7'
    if (t.seventh === 10) return t.fifth === 8 || t.tensions.some((x) => x === 1 || x === 3 || x === 8) ? 'alt' : 'dom'
    return 'six'
  }
  if (t.third === 3) {
    if (t.fifth === 6) return t.seventh === 10 ? 'hdim' : 'dim'
    if (t.seventh === 11) return 'minmaj'
    return t.seventh === 10 ? 'min7' : 'min'
  }
  return 'other'
}

/**
 * What a voicing of this chord symbol may and must hold, as pitch classes above the root. Every note the symbol
 * writes sounds (bar the root and a plain fifth; "alt" needs any one alteration); the colours a pianist adds are
 * allowed only where they cannot contradict it (no 9 beside a b9 or #9, no 13 beside a b13 or #5, no b13 beside a 13,
 * no plain fifth beside an altered one), and a plain triad also takes the seventh a jazz pianist adds to it.
 */
/**
 * Strict notes for a chord symbol (used by chord diagrams and explicit-alteration checks): every written note
 * sounds (bar the root and a plain fifth; "alt" needs any one alteration), and added colours never contradict it.
 */
export function chordNotes(q: string, bass: number | null = null): { allowed: Set<number>; required: number[]; anyOf: number[] } {
  const t = chordTones(q)
  const written = chordIntervals(q)
  const alt = /alt/.test(q)
  const altered = [...t.tensions.filter((x) => x === 1 || x === 3 || x === 6 || x === 8), ...(t.fifth !== 7 ? [t.fifth] : [])]
  const plain = t.seventh === null && t.tensions.length === 0
  const colours = t.third === 3 && t.fifth === 6 ? [2, 5, 8, ...(t.seventh === 10 ? [] : [9, 11])] // half-diminished, diminished
    : alt ? [1, 3, 6, 8]
      : t.third === 4 && t.seventh === 10 ? [2, 9] // dominant: 9, 13
        : t.third === 4 ? [2, 9, ...(plain ? [11] : [])] // major: 9, 6, a triad's major 7th
          : t.third === 3 ? [2, 5, ...(plain ? [9, 10] : [])] // minor: 9, 11, a triad's 6th or 7th
            : []
  const allowed = new Set([0, ...written])
  for (const x of colours) {
    if (x === 2 && !alt && (t.tensions.includes(1) || t.tensions.includes(3))) continue
    if (x === 9 && (t.fifth === 8 || t.tensions.includes(8))) continue
    if (x === 8 && t.tensions.includes(9)) continue
    allowed.add(x)
  }
  if (t.fifth !== 7) allowed.delete(7)
  const required = written.filter((x) => x !== 0 && x !== 7 && !(alt && altered.includes(x)))
  // a slash chord's bass (as an interval above the root): no added note a half step from it
  if (bass !== null) for (const x of allowed) if (!written.includes(x) && ((x - bass + 12) % 12 === 1 || (bass - x + 12) % 12 === 1)) allowed.delete(x)
  return { allowed, required, anyOf: alt ? altered : [] }
}

/**
 * Comping notes for a chord symbol: like chordNotes(), except plain jazz symbols (^7, 7, -7, h7, 6) allow authentic
 * pianist substitutions (6/9 on ^7, Dorian 13 on -7, contextual tensions on plain 7, and 2-note shells) while
 * explicit extensions and alterations stay strictly required.
 */
export function compChordNotes(q: string, bass: number | null = null): { allowed: Set<number>; required: number[]; anyOf: number[] } {
  const base = chordNotes(q, bass)
  const t = chordTones(q)
  const alt = /alt/.test(q)
  const plainMaj7 = t.third === 4 && t.seventh === 11 && t.fifth === 7 && t.tensions.length === 0
  const plainDom7 = t.third === 4 && t.seventh === 10 && t.fifth === 7 && t.tensions.length === 0 && !alt
  const plainMin7 = t.third === 3 && t.seventh === 10 && t.fifth === 7 && t.tensions.length === 0
  const plainHdim = t.third === 3 && t.fifth === 6 && t.seventh === 10 && t.tensions.length === 0
  const plainSix = t.third === 4 && t.seventh === null && t.fifth === 7 && t.tensions.length === 1 && t.tensions[0] === 9
  const addAllowed = (xs: number[]) => {
    for (const x of xs) {
      if (bass !== null && ((x - bass + 12) % 12 === 1 || (bass - x + 12) % 12 === 1)) continue
      base.allowed.add(x)
    }
  }
  if (plainMaj7) return { allowed: base.allowed, required: [], anyOf: [4, 11] }
  if (plainDom7) {
    addAllowed([1, 3, 6, 8])
    return { allowed: base.allowed, required: [], anyOf: [4, 10] }
  }
  if (plainMin7) {
    addAllowed([9])
    return { allowed: base.allowed, required: [], anyOf: [3, 10] }
  }
  if (plainHdim) return { allowed: base.allowed, required: [], anyOf: [6, 10] }
  if (plainSix) return { allowed: base.allowed, required: [], anyOf: [4, 9] }
  // suspended chords (7sus, 9sus, 13sus, sus4) take natural 9th and 13th colours unless contradicted by b9/b13
  if (t.sus) {
    const susCol: number[] = []
    if (!t.tensions.includes(1) && !t.tensions.includes(3)) susCol.push(2)
    if (t.seventh !== null && t.fifth !== 8 && !t.tensions.includes(8) && !t.tensions.includes(1)) susCol.push(9)
    addAllowed(susCol)
    return base
  }
  return base
}

const toLogCost = (counts: number[], smooth = 0.5) => {
  const total = counts.reduce((a, b) => a + b, 0) + smooth * counts.length
  return counts.map((n) => -Math.log((n + smooth) / total))
}

const lowOpenCost = toLogCost(CORPUS_LOW_OPEN)
const lowCloseCost = toLogCost(CORPUS_LOW_CLOSE)
const topMoveNewCost = toLogCost(CORPUS_TOP_MOVE_NEW)
const topMoveSameCost = toLogCost(CORPUS_TOP_MOVE_SAME)
const lowMoveNewCost = toLogCost(CORPUS_LOW_MOVE_NEW)
const lowMoveSameCost = toLogCost(CORPUS_LOW_MOVE_SAME)
// expected cost of topMove so 2-note shells (which skip top-voice motion) stay neutral relative to 3+ note voicings
const meanCost = (counts: number[], costs: number[]) => {
  const tot = counts.reduce((a, b) => a + b, 0) || 1
  return counts.reduce((s, n, i) => s + (n / tot) * costs[i], 0)
}
const topMoveNewMean = meanCost(CORPUS_TOP_MOVE_NEW, topMoveNewCost)
const topMoveSameMean = meanCost(CORPUS_TOP_MOVE_SAME, topMoveSameCost)
// Pointwise mutual information -log(P(curSize | prevSize) / P(curSize)): preserves marginal size distribution while keeping texture continuity
const sizeMarginal = CORPUS_SIZE_TRANS[0].map((_, j) => CORPUS_SIZE_TRANS.reduce((s, r) => s + r[j], 0) + 6)
const sizeGrand = sizeMarginal.reduce((a, b) => a + b, 0)
const sizePmiCost = CORPUS_SIZE_TRANS.map((row) => {
  const rowSum = row.reduce((a, b) => a + b, 0) + 6
  return row.map((n, j) => -Math.log(((n + 1) / rowSum) / (sizeMarginal[j] / sizeGrand)))
})

type CorpusRow = { shape: number[]; prior: number; lo0: number; hi0: number; homeLo: number; open: boolean; minLo: number; sizeIdx: number }

const parsedCorpus = new Map<string, { shape: number[]; n: number; homeLo: number }[]>()
function corpusClass(cls: string) {
  let hit = parsedCorpus.get(cls)
  if (!hit) {
    hit = (CORPUS_SHAPES[cls] ?? '').split(' ').filter(Boolean).map((e) => {
      const [s, rest] = e.split('*')
      const [n, lo] = rest.split('@')
      return { shape: s.split('.').map(Number), n: Number(n), homeLo: lo ? Number(lo) : 54 }
    })
    parsedCorpus.set(cls, hit)
  }
  return hit
}

function domContext(c: Chord, next: Chord | null): string {
  if (!next || next.root === 'W') return 'dom_other'
  const iv = (pitchClass(next.root) - pitchClass(c.root) + 12) % 12
  const nc = compClass(chordTones(next.quality))
  if (iv === 5) {
    if (nc === 'min7' || nc === 'min' || nc === 'minmaj' || nc === 'hdim') return 'dom_min'
    if (nc === 'maj7' || nc === 'six') return 'dom_maj'
  }
  if (iv === 11) return 'dom_sub'
  return 'dom_other'
}

const corpusCache = new Map<string, CorpusRow[]>()
/** the corpus shapes that fit this chord symbol (chordNotes), with a cost for how rarely he played each */
function corpusShapes(c: Chord, next: Chord | null): CorpusRow[] {
  const q = c.quality
  const t = chordTones(q)
  const cls = compClass(t)
  // plain dominant 7 picks from resolution-specific shapes (V7->min, V7->maj, tritone sub, other)
  const bucket = cls === 'dom' && t.fifth === 7 && t.tensions.length === 0 ? domContext(c, next) : cls
  // ii-7 resolving up a 4th to V7 keeps its b7 so the b7 -> 3 guide-tone line resolves cleanly
  const iiv = cls === 'min7' && t.fifth === 7 && t.tensions.length === 0 && !!next && next.root !== 'W'
    && (pitchClass(next.root) - pitchClass(c.root) + 12) % 12 === 5
    && ['dom', 'alt'].includes(compClass(chordTones(next.quality)))
  const bass = c.bass ? (pitchClass(c.bass) - pitchClass(c.root) + 12) % 12 : null
  const key = `${q}|${bucket}|${iiv ? 1 : 0}/${bass ?? ''}`
  const hit = corpusCache.get(key)
  if (hit) return hit
  const { allowed, required, anyOf } = compChordNotes(q, bass)
  const plainDom = cls === 'dom' && t.fifth === 7 && t.tensions.length === 0
  const plainMin = cls === 'min7' && t.fifth === 7 && t.tensions.length === 0
  const plainHdim = cls === 'hdim' && t.tensions.length === 0
  const plainSix = cls === 'six' && t.fifth === 7 && t.tensions.length === 1 && t.tensions[0] === 9
  // chord-specific tones permitted as the bass note of an open low shell (< C3): never a tension (#11, 13, #9)
  const stablePcs = new Set<number>([0, t.fifth])
  if (t.third !== null) stablePcs.add(t.third)
  if (t.seventh !== null) stablePcs.add(t.seventh)
  const filterRows = (src: string) => corpusClass(src).filter(({ shape }) => {
    const pcs = new Set(shape.map((x) => x % 12))
    // at least two different notes, strictly ascending, no harsh clashes
    if (pcs.size < 2 || harsh(shape) || shape.some((x, i) => i > 0 && x <= shape[i - 1])) return false
    if (iiv && !pcs.has(10)) return false
    // preserve unmistakable chord identity on plain symbols while allowing authentic 2-note shells:
    // - plain dominant: 3+ notes require the tritone (3+b7); 2-note shells must be 3+b7 or root+guide (no bare D-F/B-D#)
    if (plainDom) {
      if (shape.length >= 3) {
        if (!pcs.has(4) || !pcs.has(10)) return false
      } else if (!((pcs.has(4) && pcs.has(10)) || (pcs.has(0) && (pcs.has(4) || pcs.has(10))))) return false
    }
    // - plain minor 7: 3+ notes require b3 (never reads as sus4/C5); forbid bare b3+13 tritone (even octave-doubled)
    if (plainMin) {
      if (shape.length >= 3 && !pcs.has(3)) return false
      if (pcs.size === 2 && pcs.has(3) && pcs.has(9)) return false
    }
    // - plain half-dim: 3+ notes require b5 (never reads as plain m7)
    if (plainHdim && shape.length >= 3 && !pcs.has(6)) return false
    // - plain major 6: 3+ notes require the major 3rd
    if (plainSix && shape.length >= 3 && !pcs.has(4)) return false
    // no natural+altered rub on the same degree on dominant chords (9+b9/#9, 13+b13, 5+b13)
    if (cls === 'dom' && ((pcs.has(2) && (pcs.has(1) || pcs.has(3))) || (pcs.has(8) && (pcs.has(9) || pcs.has(7))))) return false
    return [...pcs].every((x) => allowed.has(x)) && required.every((x) => pcs.has(x))
      && (!anyOf.length || anyOf.some((x) => pcs.has(x)))
  })
  let rows = filterRows(bucket)
  if (rows.length < 10 && bucket !== cls) rows = filterRows(cls)
  const total = rows.reduce((a, r) => a + r.n, 0)
  const out = rows.map(({ shape, n, homeLo }) => {
    const gap0 = shape[1] - shape[0]
    const loPc = shape[0] % 12
    // acoustic low-interval limits: close clusters stay above F3, 3rds/4ths above C3, tritones above A2,
    // wide open shells down to E2 only when the bottom note is a chord tone (and matches the slash bass when written)
    const bassOk = stablePcs.has(loPc) && (bass === null || loPc === bass)
    const minLo = gap0 >= 7 && bassOk ? 40 : gap0 >= 6 && bassOk ? 45 : gap0 >= 4 ? 48 : 53
    return {
      shape,
      prior: -Math.log(n / total),
      lo0: shape[0],
      hi0: shape[shape.length - 1],
      homeLo,
      open: gap0 >= 6,
      minLo,
      sizeIdx: Math.min(5, Math.max(0, shape.length - 2)),
    }
  })
  corpusCache.set(key, out)
  return out
}

// weights fitted against the recordings; the offline corpus scripts adjust them to compare settings
export const CORPUS_TUNING = {
  prior: 1.0, home: 0.95, low: 0.28, anchor: 0.02, octNoise: 0.58,
  octTopMove: 0.45, octLowMove: 0.25, lead: 0.16,
  shapeTopMove: 0.65, shapeLowMove: 0.25, shapeLead: 0.0, shapeHome: 0.50,
  sizePmi: 0.85, same: 1.8, noise: 1.0, minLow: 40, hold: 0.0, rich: 2,
}

/**
 * Two-level hierarchical voicing picker:
 * 1) For each candidate shape, sample its octave placement around its own home keyboard register + voice-leading.
 * 2) Choose the shape from its empirical frequency, PMI texture continuity, and top-voice / inner-voice motion
 *    (2-note left-hand shells stay neutral on top-voice motion so dropping the right hand out isn't penalized).
 */
export function corpusVoice(
  c: Chord, prev: number[] | null, anchor: number, vary: boolean, random: () => number, rich = false, next: Chord | null = null, range?: [number, number],
): number[] | null {
  const shapes = corpusShapes(c, next)
  if (shapes.length < 3) return null
  const T = CORPUS_TUNING
  const instLo = range ? Math.max(T.minLow, range[0]) : T.minLow
  const instHi = range ? range[1] : 85
  const root = pitchClass(c.root)
  let bestShape: number[] | null = null
  let bestBase = 0
  let bestCost = Infinity
  const hasPrev = !!(prev && prev.length)
  const prevLo = hasPrev ? prev[0] : 0
  const prevTop = hasPrev ? prev[prev.length - 1] : 0
  const prevHasTop = hasPrev && prev.length >= 3
  const prevSizeIdx = hasPrev ? Math.min(5, Math.max(0, prev.length - 2)) : 0
  const tMoveCost = vary ? topMoveSameCost : topMoveNewCost
  const tMoveMean = vary ? topMoveSameMean : topMoveNewMean
  const lMoveCost = vary ? lowMoveSameCost : lowMoveNewCost
  const pmiRow = hasPrev ? sizePmiCost[prevSizeIdx] : null
  for (let si = 0; si < shapes.length; si++) {
    const row = shapes[si]
    const shape = row.shape
    if (rich && shape.length < 4) continue
    const loFloor = Math.max(instLo, row.minLo)
    const kMin = Math.ceil((loFloor - root - row.lo0) / 12)
    const kMax = Math.min(Math.floor((79 - root - row.lo0) / 12), Math.floor((instHi - root - row.hi0) / 12))
    if (kMin > kMax) continue
    // exact early-exit pruning: all Level-1 terms added to Level-2 are non-negative, so skip Level 1 if static cost already loses
    const baseShapeCost = T.prior * row.prior
      + (pmiRow ? T.sizePmi * pmiRow[row.sizeIdx] : 0)
      + (rich && shape.length < 5 ? T.rich : 0)
      + Math.log(-Math.log(Math.max(1e-6, random()))) * T.noise
    if (baseShapeCost >= bestCost) continue
    const lCost = row.open ? lowOpenCost : lowCloseCost
    const useTop = prevHasTop && shape.length >= 3
    // Level 1: place this shape in an octave around its own home register
    let chosenBase = 0
    let chosenTm = tMoveMean
    let chosenLm = 0
    let chosenLead = 0
    let chosenHome = 0
    let chosenSame = false
    if (kMin === kMax) {
      // single valid octave: skip octave comparison and inner-voice lead calculation when unused in Level 2
      chosenBase = root + kMin * 12
      const lo = chosenBase + row.lo0
      const top = chosenBase + row.hi0
      chosenHome = ((lo - row.homeLo) ** 2) / 12
      if (hasPrev) {
        if (useTop) chosenTm = tMoveCost[Math.min(15, Math.abs(top - prevTop))]
        chosenLm = lMoveCost[Math.min(15, Math.abs(lo - prevLo))]
        if (T.shapeLead > 0 || vary) {
          let lead = 0
          chosenSame = vary && shape.length === prev!.length
          for (let i = 0; i < shape.length; i++) {
            const n = chosenBase + shape[i]
            if (T.shapeLead > 0) {
              let move = 99
              for (let j = 0; j < prev!.length; j++) {
                const d = n > prev![j] ? n - prev![j] : prev![j] - n
                if (d < move) move = d
              }
              lead += move
            }
            if (chosenSame && n !== prev![i]) chosenSame = false
          }
          chosenLead = lead / shape.length
        }
      }
    } else {
      let bestOct = Infinity
      for (let k = kMin; k <= kMax; k++) {
        const base = root + k * 12
        const lo = base + row.lo0
        const top = base + row.hi0
        const mid = (lo + top) >> 1
        const lc = lCost[Math.min(lCost.length - 1, Math.max(0, lo - 40))]
        const hc = ((lo - row.homeLo) ** 2) / 12
        let tm = tMoveMean
        let lm = 0
        let meanLead = 0
        let same = false
        if (hasPrev) {
          if (useTop) tm = tMoveCost[Math.min(15, Math.abs(top - prevTop))]
          lm = lMoveCost[Math.min(15, Math.abs(lo - prevLo))]
          if (T.lead > 0 || T.shapeLead > 0 || vary) {
            let lead = 0
            same = vary && shape.length === prev!.length
            for (let i = 0; i < shape.length; i++) {
              const n = base + shape[i]
              if (T.lead > 0 || T.shapeLead > 0) {
                let move = 99
                for (let j = 0; j < prev!.length; j++) {
                  const d = n > prev![j] ? n - prev![j] : prev![j] - n
                  if (d < move) move = d
                }
                lead += move
              }
              if (same && n !== prev![i]) same = false
            }
            meanLead = lead / shape.length
          }
        }
        const octScore = T.home * hc + T.low * lc + T.anchor * Math.abs(mid - anchor)
          + T.octTopMove * tm + T.octLowMove * lm + T.lead * meanLead
          + Math.log(-Math.log(Math.max(1e-6, random()))) * T.octNoise
        if (octScore < bestOct) {
          bestOct = octScore
          chosenBase = base
          chosenTm = tm
          chosenLm = lm
          chosenLead = meanLead
          chosenHome = hc
          chosenSame = same
        }
      }
    }
    // Level 2: pick the shape from its own empirical prior + PMI texture continuity + voice-leading
    const shapeCost = baseShapeCost
      + T.shapeTopMove * chosenTm + T.shapeLowMove * chosenLm + T.shapeLead * chosenLead + T.shapeHome * chosenHome
      + (chosenSame ? T.same : 0)
    if (shapeCost < bestCost) {
      bestCost = shapeCost
      bestBase = chosenBase
      bestShape = shape
    }
  }
  return bestShape ? bestShape.map((s) => bestBase + s) : null
}
