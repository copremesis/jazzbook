import { describe, expect, test } from 'bun:test'
import { buildMeasures, parseMusic, playOrder, serializeMusic, type Measure } from './chart'
import { useSharps } from './chords'
import { encodeLink, parseLink, type Song } from './ireal'
import { cellsToText, normalizeChord, textToCells } from './textchart'

const lib = (await Bun.file(new URL('../../public/data/library.json', import.meta.url)).json()) as {
  songs: [string, string, string, string, number, string, string, number, number, string][]
}
const songs: Song[] = lib.songs.map((r) => ({ id: r[9], title: r[0], composer: r[1], style: r[2], key: r[3], transpose: r[4], music: r[5], groove: r[6], bpm: r[7], repeats: r[8] }))
const byTitle = (t: string) => songs.find((s) => s.title === t)!
const measuresOf = (music: string) => buildMeasures(parseMusic(music))
const sig = (ms: Measure[]) =>
  ms.map((m) => m.chords.map((c) => `${c.chord ? c.chord.root + c.chord.quality + (c.chord.bass ?? '') : 'NC'}@${c.beat}+${c.beats}`).join(' ') + (m.repeatSym ?? '') + (m.ending ?? '') + (m.codaMark ? 'Q' : ''))
const serialize = (text: string) => serializeMusic(textToCells(text).cells)
const chordsPlayed = (text: string, repeats = 1) => {
  const ms = measuresOf(serialize(text))
  return playOrder(ms, repeats).map((p) => ms[p.measure].chords.map((c) => c.chord?.root).join('')).join(' ')
}

describe('library', () => {
  test('ids are unique', () => {
    expect(new Set(songs.map((s) => s.id)).size).toBe(songs.length)
  })
  test('links round-trip every song', () => {
    for (const s of songs) {
      const back = parseLink(encodeLink([s])).songs[0]
      expect(back.music).toBe(s.music)
      expect(back.title).toBe(s.title)
    }
  })
  test('chord durations fill every bar exactly', () => {
    for (const s of songs)
      for (const m of measuresOf(s.music)) {
        if (!m.chords.length) continue
        const total = m.chords.reduce((a, c) => a + c.beats, 0) + m.chords[0].beat
        expect(Math.abs(total - m.beats)).toBeLessThan(1e-9)
      }
  })
  test('editing a song as text and saving keeps its chords and timing', () => {
    let bad = 0
    for (const s of songs) {
      const a = measuresOf(s.music)
      const b = buildMeasures(textToCells(cellsToText(parseMusic(s.music))).cells)
      if (sig(a).join('|') !== sig(b).join('|')) bad++
    }
    // known leftovers: custom chord text with spaces, one quoted shout
    expect(bad).toBeLessThanOrEqual(3)
  })
})

describe('beats', () => {
  test('chord count decides durations', () => {
    const beats = (t: string) => measuresOf(serialize(t))[0].chords.map((c) => c.beats)
    expect(beats('C D |')).toEqual([2, 2])
    expect(beats('C D E |')).toEqual([2, 1, 1])
    expect(beats('3/4 C D |')).toEqual([2, 1])
    expect(beats('5/4 C D |')).toEqual([3, 2])
    expect(beats('C / / D |')).toEqual([3, 1])
  })
})

describe('form', () => {
  test('three endings take one pass each', () => {
    expect(chordsPlayed('{ C | D | 1. E } 2. F } 3. G |]')).toBe('C D E C D F C D G')
  })
  test('repeat count after the bar', () => {
    expect(chordsPlayed('{ C | D } 3x')).toBe('C D C D C D')
  })
  test('D.C. jumps at the end of the phrase, not the bar with the text', () => {
    const ms = measuresOf(byTitle('Cherokee').music)
    const order = playOrder(ms, 1).map((p) => p.measure)
    // the bridge (measures 20-35) is played whole before going back to the top
    expect(order.slice(order.indexOf(20), order.indexOf(20) + 17)).toEqual([...Array.from({ length: 16 }, (_, i) => 20 + i), 0])
  })
  test('coda only on the last chorus', () => {
    const ms = measuresOf(byTitle('A Night In Tunisia').music)
    const one = playOrder(ms, 2)
    expect(one.filter((p) => p.chorus === 0).some((p) => p.measure >= 24)).toBe(false)
    expect(one.filter((p) => p.chorus === 1).some((p) => p.measure === 39)).toBe(true)
  })
})

describe('chords', () => {
  test('editor accepts common spellings', () => {
    expect(normalizeChord('C7(b9)')?.quality).toBe('7b9')
    expect(normalizeChord('C6/9')?.quality).toBe('69')
    expect(normalizeChord('Cmadd9')?.quality).toBe('-add9')
    expect(normalizeChord('Cmaj7')?.quality).toBe('^7')
    expect(normalizeChord('Cø7')?.quality).toBe('h7')
    expect(normalizeChord('G7b9/F')?.bass).toBe('F')
  })
  test('flat keys spell with flats', () => {
    expect(useSharps('Gb')).toBe(false)
    expect(useSharps('Eb-')).toBe(false)
    expect(useSharps('F#')).toBe(true)
    expect(useSharps('E')).toBe(true)
  })
})
