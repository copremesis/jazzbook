import { describe, expect, test } from 'bun:test'
import { buildPerformance, DEFAULT_SETTINGS, newKeySeed, practiceShift, RANDOM_KEY } from '../audio/engine'
import { styleFor } from '../audio/styles'
import { EXERCISE_COMPOSER, EXERCISES } from '../data/exercises'
import { CURATED } from '../data/playlists'
import { buildMeasures, expandForm, parseMusic } from './chart'
import type { Song } from './ireal'
import { assembleLibrary, builtinId, exerciseMusic, matchEntry, titleKeys, type Library } from './library'
import { textToCells } from './textchart'

const lib = (await Bun.file(new URL('../../public/data/library.json', import.meta.url)).json()) as Library
const rowSong = (r: Library['songs'][number]): Song => ({ id: r[9], title: r[0], composer: r[1], style: r[2], key: r[3], transpose: r[4], music: r[5], groove: r[6], bpm: r[7], repeats: r[8] })

describe('exercises', () => {
  test('every chart parses, in the time signature and bar count it was written for', () => {
    for (const e of EXERCISES) {
      expect({ title: e.title, errors: textToCells(e.chart).errors }).toEqual({ title: e.title, errors: [] })
      const ms = buildMeasures(parseMusic(exerciseMusic(e.chart)))
      expect({ title: e.title, times: [...new Set(ms.map((m) => m.time))] }).toEqual({ title: e.title, times: [e.time] })
      expect({ title: e.title, bars: expandForm(ms, { first: true, last: true }).length }).toEqual({ title: e.title, bars: e.bars })
      // every bar has a chord to play (written or repeated)
      for (const m of ms) expect(m.chords.length > 0 || !!m.repeatSym).toBe(true)
    }
  })

  test('titles are unique, in alphabetical order, and each style is the one named', () => {
    expect(new Set(EXERCISES.map((e) => e.title)).size).toBe(EXERCISES.length)
    const titles = EXERCISES.map((e) => e.title)
    expect(titles).toEqual([...titles].sort())
    for (const e of EXERCISES) {
      const st = styleFor(e.groove, e.style)
      expect(st.id).toBe(e.groove)
      expect(st.name).toBe(e.style)
    }
  })

  test('the 12-key drills visit every key once', () => {
    const roots = (title: string, q: RegExp) => {
      const e = EXERCISES.find((x) => x.title === title)!
      const ms = buildMeasures(parseMusic(exerciseMusic(e.chart)))
      return ms.flatMap((m) => m.chords).filter((c) => c.chord && q.test(c.chord.quality)).map((c) => c.chord!.root)
    }
    const pcs = (r: string[]) => new Set(r.map((n) => ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[n[0] as 'C']! + (n[1] === 'b' ? -1 : n[1] === '#' ? 1 : 0)).map((x) => (x + 12) % 12))
    expect(pcs(roots('II-V-I in 12 Major Keys', /^\^7$/)).size).toBe(12)
    expect(pcs(roots('II-V-I in 12 Minor Keys', /^-6$/)).size).toBe(12)
    expect(pcs(roots('Dominant 7 Workout', /^7$/)).size).toBe(12)
    expect(pcs(roots('Dominant 7#11 Workout', /^7#11$/)).size).toBe(12)
    expect(pcs(roots('Dominant 7alt Workout', /^7alt$/)).size).toBe(12)
    expect(pcs(roots('Turnarounds in 12 Keys', /^\^7$/)).size).toBe(12)
    expect(pcs(roots('Tritone Subs in 12 Keys', /^\^7$/)).size).toBe(12)
  })

  test('every exercise plays in its style, with no errors and the band in time', () => {
    for (const e of EXERCISES) {
      const row = lib.songs.find((r) => r[0] === e.title && r[1] === EXERCISE_COMPOSER)!
      const song = rowSong(row)
      for (const repeats of [1, 3]) {
        const perf = buildPerformance(song, { ...DEFAULT_SETTINGS, countIn: 'off', repeats }, 0)
        expect(perf.style.id).toBe(e.groove)
        const bars = perf.visuals.filter((v) => v.beat === 0 && v.order >= 0)
        expect(bars.length).toBe(e.bars * repeats)
        const notes = perf.events.filter((x) => x.kind === 'note')
        expect(notes.length).toBeGreaterThan(e.bars * repeats)
        for (const ev of perf.events) {
          expect(Number.isFinite(ev.time)).toBe(true)
          if (ev.kind === 'note') expect(Number.isFinite(ev.midi) && ev.dur > 0).toBe(true)
        }
        // every bar gets a bass note on its downbeat
        const bass = notes.filter((x) => x.kind === 'note' && x.track === 'bass')
        for (const b of bars) expect(bass.some((n) => Math.abs(n.time - b.time) < 0.03)).toBe(true)
      }
    }
  })

  test('ids are stable hashes of title and composer and never clash with the charts', () => {
    const ids = new Set(lib.songs.map((r) => r[9]))
    expect(ids.size).toBe(lib.songs.length)
    for (const e of EXERCISES) {
      const row = lib.songs.find((r) => r[0] === e.title && r[1] === EXERCISE_COMPOSER)!
      expect(row[9]).toBe(builtinId(e.title, EXERCISE_COMPOSER, new Set()))
    }
    // pinned, so a change to the hash shows up here
    expect(lib.songs.find((r) => r[0] === 'Blues - Bird')![9]).toBe('b1n6yu1y')
    expect(lib.songs.find((r) => r[0] === 'Autumn Leaves')![9]).toBe('b1eki6x5')
  })
})

describe('built-in playlists', () => {
  test('library.json is up to date with the exercises and playlists', () => {
    const { lib: built } = assembleLibrary(lib.songs)
    expect(built.songs).toEqual(lib.songs)
    expect(built.playlists).toEqual(lib.playlists)
    expect(lib.playlists.map((p) => p.id)).toEqual(['exercises', 'jam-200', 'open-studio-57', 'top-100', 'first-tunes'])
    expect(lib.playlists[0].songs.length).toBe(EXERCISES.length)
    expect(lib.playlists[1].songs.length).toBe(200)
    expect(lib.playlists[1].about?.length).toBeGreaterThan(0)
    expect(lib.playlists[3].songs.length).toBe(100)
  })

  test('titles match across spellings', () => {
    const k = (a: string, b: string) => titleKeys(a).some((x) => titleKeys(b).includes(x))
    expect(k('Take the "A" Train', 'Take The A Train')).toBe(true)
    expect(k("'Round Midnight", 'Round Midnight')).toBe(true)
    expect(k('Star Dust', 'Stardust')).toBe(true)
    expect(k('The Saint Louis Blues', 'St. Louis Blues')).toBe(true)
    expect(k('Night in Tunisia', 'A Night In Tunisia')).toBe(true)
    expect(k('(I Don\'t Stand A) Ghost of a Chance', 'A Ghost Of A Chance')).toBe(true)
    expect(k('Autumn Leaves (Les Feuilles Mortes)', 'Autumn Leaves')).toBe(true)
    expect(k('Girl From Ipanema, The', 'The Girl from Ipanema')).toBe(true)
    expect(k('Recordame', 'Recordame')).toBe(true)
    expect(k('Body and Soul', 'Soul Eyes')).toBe(false)
  })

  test('the matched songs are the ones named', () => {
    const rows = lib.songs
    const index = new Map<string, number[]>()
    rows.forEach((r, i) => {
      if (r[1] !== EXERCISE_COMPOSER) for (const key of titleKeys(r[0])) index.set(key, [...(index.get(key) ?? []), i])
    })
    for (const pl of CURATED)
      for (const e of pl.songs) {
        if (typeof e === 'string') continue
        const i = matchEntry(e, rows, index)
        if (i === null) continue
        const last = e[1].split(/\s+/).pop()!.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
        expect({ title: e[0], composer: rows[i][1].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(last.slice(0, 4)) }).toEqual({ title: e[0], composer: true })
      }
  })
})

describe('random key practice', () => {
  test('starts in the written key, visits all twelve, never repeats a key back to back', () => {
    for (const seed of [1, 2, 99, 123456]) {
      const keys = Array.from({ length: 60 }, (_, c) => (((practiceShift(RANDOM_KEY, c, seed) % 12) + 12) % 12))
      expect(keys[0]).toBe(0)
      for (let r = 0; r < 5; r++) expect(new Set(keys.slice(r * 12, r * 12 + 12)).size).toBe(12)
      for (let i = 1; i < keys.length; i++) expect(keys[i]).not.toBe(keys[i - 1])
      // the same seed gives the same keys (blocks of one performance agree)
      expect(practiceShift(RANDOM_KEY, 17, seed)).toBe(practiceShift(RANDOM_KEY, 17, seed))
    }
    expect(practiceShift(5, 3)).toBe(15)
  })

  test('the band plays each chorus in its random key', () => {
    newKeySeed(42)
    const song = rowSong(lib.songs.find((r) => r[0] === 'Blues - Jazz')!)
    const perf = buildPerformance(song, { ...DEFAULT_SETTINGS, countIn: 'off', repeats: 6, practiceTranspose: RANDOM_KEY })
    const firstBars = perf.visuals.filter((v) => v.beat === 0 && v.order >= 0 && v.measure === 0)
    expect(firstBars.map((v) => v.transpose)).toEqual([0, 1, 2, 3, 4, 5].map((c) => practiceShift(RANDOM_KEY, c, 42)))
    // the bass lands on the transposed root (Bb + shift) on each chorus's first beat
    for (const v of firstBars) {
      const b = perf.events.find((e) => e.kind === 'note' && e.track === 'bass' && Math.abs(e.time - v.time) < 0.03)
      expect(b && b.kind === 'note' && (((b.midi - 10 - v.transpose) % 12) + 12) % 12).toBe(0)
    }
  })
})
