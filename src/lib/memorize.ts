import type { Cell } from './chart'
import { chordTones, pitchClass, type Chord } from './chords'

/** Lower ranks disappear first. The first chord of each section is kept until the final stage. */
export function memorizeStages(cells: Cell[], showAlt: boolean, range?: [number, number] | null): ReadonlyMap<number, number> {
  const chords: { index: number; chord: Chord; sectionStart: boolean; score: number }[] = []
  let sectionStart = true
  for (const [index, cell] of cells.entries()) {
    if (cell.section) sectionStart = true
    const chord = cell.chord ?? (showAlt ? cell.alt : undefined)
    if (!chord) continue
    chords.push({ index, chord, sectionStart, score: 0 })
    sectionStart = false
  }

  const signature = (c: Chord) => `${c.root === 'W' ? 'W' : pitchClass(c.root)}:${c.quality}:${c.bass ? pitchClass(c.bass) : ''}`
  const counts = new Map<string, number>()
  for (const { chord } of chords) {
    const key = signature(chord)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  for (const [i, entry] of chords.entries()) {
    if ((counts.get(signature(entry.chord)) ?? 0) > 1) entry.score++
    const next = chords[i + 1]
    if (!next || next.sectionStart || entry.chord.root === 'W' || next.chord.root === 'W') continue
    const ii = chordTones(entry.chord.quality)
    const v = chordTones(next.chord.quality)
    if (ii.third === 3 && v.third !== 3 && v.seventh === 10 && (pitchClass(next.chord.root) - pitchClass(entry.chord.root) + 12) % 12 === 5) {
      entry.score++
      next.score++
    }
  }

  const practiced = range ? chords.filter(({ index }) => index >= range[0] && index < range[1]) : chords
  const ranked = practiced.filter((c) => !c.sectionStart).sort((a, b) => b.score - a.score || a.index - b.index)
  const stages = new Map(practiced.map(({ index }) => [index, 3]))
  for (const [rank, { index }] of ranked.entries()) {
    if (rank < Math.round(practiced.length * 0.5)) stages.set(index, 1)
    else if (rank < Math.round(practiced.length * 0.8)) stages.set(index, 2)
  }
  return stages
}
