import { describe, expect, test } from 'bun:test'
import { findFretting } from '../components/ChordDiagram'
import { mergePrefs } from '../state/store'
import { parseMusic } from './chart'
import { chordIntervals, chordTones, noteName, pitchClass, type Chord } from './chords'
import { frettedNotes, GUITAR, jazzFretting } from './guitar'

const lib = (await Bun.file(new URL('../../public/data/library.json', import.meta.url)).json()) as { songs: string[][] }

// every quality and slash bass (as an interval above the root) in the library, in all twelve keys
const combos = new Map<string, { quality: string; bass: number | null }>()
for (const row of lib.songs) for (const cell of parseMusic(row[5])) {
  const c = cell.chord
  if (!c) continue
  const root = c.root === 'W' ? null : pitchClass(c.root)
  const bass = c.bass && root !== null ? (pitchClass(c.bass) - root + 12) % 12 : null
  if (root === null) continue
  combos.set(`${c.quality}/${bass}`, { quality: c.quality, bass })
}
const chords: Chord[] = []
for (const { quality, bass } of combos.values()) for (let r = 0; r < 12; r++) {
  chords.push({ root: noteName(r, r === 6), quality, bass: bass === null ? undefined : noteName(r + bass, false) })
}

// the strings a jazz shape may sound (low E = 0): shells, drop 2 and drop 3 with the root on the 6th or 5th string
const SETS = new Set(['0,2,3', '0,2,3,4', '0,2,3,4,5', '0,1,2,3', '0,1,2', '1,2,3', '1,2,3,4', '1,3,4,5', '1,2,3,4,5'])

describe('jazz guitar voicings', () => {
  test('the library has the qualities the voicings cover', () => {
    expect(combos.size).toBeGreaterThan(100)
    for (const q of ['^7', '6', '-7', '-6', '-^7', '7', '9', '13', '7b9', '7#9', '7#11', '7alt', '7sus', 'sus', 'h7', 'o7', '+', 'add9', '']) expect([...combos.values()].some((c) => c.quality === q)).toBe(true)
  })

  test('every library chord in every key gets a closed, playable shape with the notes it needs', () => {
    const bad: string[] = []
    for (const c of chords) {
      const name = `${c.root}${c.quality}${c.bass ? '/' + c.bass : ''}`
      const f = jazzFretting(c)
      if (!f) {
        bad.push(`${name}: none`)
        continue
      }
      const root = pitchClass(c.root)
      const bass = c.bass ? pitchClass(c.bass) : root
      const notes = frettedNotes(f, GUITAR)
      const rels = new Set(notes.map((n) => (n - root + 120) % 12))
      const intervals = chordIntervals(c.quality)
      const t = chordTones(c.quality)
      const sounding = f.flatMap((x, s) => (x === null ? [] : [s]))
      const fretted = f.filter((x): x is number => x !== null)
      // (d) one note per string, a standard string set, no open strings, the bass lowest, four fingers (a barre at the lowest fret)
      if (f.length !== 6 || !SETS.has(sounding.join(','))) bad.push(`${name}: strings ${sounding}`)
      if (fretted.some((x) => x < 1)) bad.push(`${name}: open string`)
      if (notes.some((n, k) => k > 0 && n <= notes[k - 1]) || notes[0] % 12 !== bass) bad.push(`${name}: bass`)
      const lo = Math.min(...fretted)
      if (fretted.filter((x) => x > lo).length + 1 > 4) bad.push(`${name}: fingers`)
      // (c) a reach of four frets (the spec allows five; a diagram shows four)
      if (Math.max(...fretted) - lo > 3) bad.push(`${name}: span`)
      // (a) chord tones only (the slash bass too); never rootless: the root (or slash bass) is in the bass
      for (const x of rels) if (!intervals.includes(x) && (x + root) % 12 !== bass) bad.push(`${name}: ${x} is not a chord tone`)
      // (b) the 3rd (or the sus 4th), the 7th or the 6th, an altered 5th, and one alteration of an alt chord
      const third = t.third ?? (t.sus ? 5 : null)
      const seventh = t.seventh ?? (intervals.includes(9) ? 9 : null)
      for (const x of [third, seventh]) if (x !== null && !rels.has(x)) bad.push(`${name}: no ${x}`)
      if (/alt/.test(c.quality)) {
        if (![1, 3, 6, 8].some((x) => rels.has(x))) bad.push(`${name}: no alteration`)
      } else if (t.fifth !== 7 && intervals.includes(t.fifth) && !rels.has(t.fifth)) bad.push(`${name}: no ${t.fifth}`)
      // a sensible position
      if (f[sounding[0]]! > 12) bad.push(`${name}: bass fret ${f[sounding[0]]}`)
    }
    expect(bad).toEqual([])
  })

  test('classic shapes', () => {
    const shape = (root: string, quality: string) => jazzFretting({ root, quality })!.map((x) => (x === null ? 'x' : x)).join('')
    expect(shape('C', '^7')).toBe('8x998x') // drop 3
    expect(shape('C', '-7')).toBe('8x888x')
    expect(shape('C', '7')).toBe('8x898x')
    expect(shape('C', '7#9')).toBe('x3234x')
    expect(shape('C', 'h7')).toBe('x3434x')
    expect(shape('C', 'o7')).toBe('8x787x')
    expect(shape('C', '69')).toBe('x32233')
  })

  test('the diagram shows the jazz shape by default for guitar, the open one on request, ukulele as before', () => {
    const c = { root: 'G', quality: '7' }
    expect(findFretting(c, GUITAR, 'jazz')).toEqual(jazzFretting(c))
    expect(findFretting(c, GUITAR, 'open')).not.toEqual(jazzFretting(c))
    expect(findFretting(c, GUITAR)).toEqual(findFretting(c, GUITAR, 'open'))
    expect(findFretting(c, [67, 60, 64, 69], 'jazz')).toEqual(findFretting(c, [67, 60, 64, 69], 'open'))
  })

  test('played notes are the shown frets', () => {
    expect(frettedNotes([8, null, 9, 9, 8, null], GUITAR)).toEqual([48, 59, 64, 67])
  })

  test('old saved settings default to jazz voicings, a saved choice is kept', () => {
    expect(mergePrefs({}).guitarVoicings).toBe('jazz')
    expect(mergePrefs({ guitarVoicings: 'open' }).guitarVoicings).toBe('open')
    expect(mergePrefs({ guitarVoicings: 'bogus' as 'open' }).guitarVoicings).toBe('jazz')
  })
})
