import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import type { Song } from '../lib/ireal'
import { mergePrefs } from '../state/store'
import { CLICK_SOUNDS, clickDrum } from './drums'
import { buildPerformance, countInClick, DEFAULT_SETTINGS } from './engine'
import { KIT, kitFile } from './kit'

const lib = (await Bun.file(new URL('../../public/data/library.json', import.meta.url)).json()) as {
  songs: [string, string, string, string, number, string, string, number, number, string][]
}
const songs: Song[] = lib.songs.map((r) => ({ id: r[9], title: r[0], composer: r[1], style: r[2], key: r[3], transpose: r[4], music: r[5], groove: r[6], bpm: r[7], repeats: r[8] }))
const byTitle = (t: string) => songs.find((s) => s.title === t)!

const clicks = (song: Song, countIn: '1' | '2') => {
  const perf = buildPerformance(song, { ...DEFAULT_SETTINGS, countIn, tempo: 120 })
  return perf.events.filter((e) => e.kind === 'drum' && e.click).map((e) => ({ beat: Math.round((e.time - 0.05) * 2), drum: e.kind === 'drum' ? e.drum : '', vel: e.kind === 'drum' ? e.vel : 0 }))
}

describe('count-in', () => {
  test('one bar clicks every beat, two bars count off half time first', () => {
    const song = byTitle('Autumn Leaves')
    expect(clicks(song, '1').map((c) => c.beat)).toEqual([0, 1, 2, 3])
    expect(clicks(song, '2').map((c) => c.beat)).toEqual([0, 2, 4, 5, 6, 7])
  })
  test('a waltz counts off "one ... one two three"', () => {
    const waltz = songs.find((s) => s.music && buildPerformance(s, { ...DEFAULT_SETTINGS, countIn: '2', repeats: 1 }).visuals.filter((v) => v.order === -1).length === 6)!
    expect(waltz).toBeTruthy()
    expect(clicks(waltz, '2').map((c) => c.beat)).toEqual([0, 3, 4, 5])
  })
  test('other meters', () => {
    const on = (beats: number) => Array.from({ length: beats }, (_, b) => b).filter((b) => countInClick(2, beats, b))
    expect(on(2)).toEqual([0])
    expect(on(5)).toEqual([0, 3])
    expect(on(6)).toEqual([0, 2, 4])
    expect(on(7)).toEqual([0, 4])
    for (const n of [2, 3, 4, 5, 6, 7]) for (let b = n; b < 2 * n; b++) expect(countInClick(2, n, b)).toBe(true)
  })
  test('sticks by default, the downbeat a harder hit, repeatable', () => {
    const song = byTitle('Autumn Leaves')
    const a = clicks(song, '1')
    expect(a.every((c) => c.drum === 'sticks')).toBe(true)
    expect(a[0].vel).toBeGreaterThan(Math.max(...a.slice(1).map((c) => c.vel)))
    expect(clicks(song, '1')).toEqual(a)
  })
  test('every recorded click sound has its samples', () => {
    for (const c of CLICK_SOUNDS) {
      for (const accent of [true, false]) {
        const drum = clickDrum(c.id, accent)
        const p = KIT[drum]
        if (c.id === 'click' || c.id === 'brushTap') {
          expect(p).toBeUndefined()
          continue
        }
        expect(p).toBeTruthy()
        p!.layers.forEach((names, layer) => names.forEach((_, rr) => expect(existsSync(new URL(`../../public${kitFile(drum, layer, rr)}`, import.meta.url))).toBe(true)))
      }
    }
  })
})

describe('click settings', () => {
  const saved = (click1: string, click2: string, version?: number) =>
    mergePrefs({ version, play: { ...DEFAULT_SETTINGS, click1, click2 } } as Parameters<typeof mergePrefs>[0]).play
  test('old default clicks become sticks', () => {
    expect(saved('cowbell', 'rim')).toMatchObject({ click1: 'sticks', click2: 'sticks' })
  })
  test('a choice is kept', () => {
    expect(saved('clave', 'rim')).toMatchObject({ click1: 'clave', click2: 'rim' })
    expect(saved('cowbell', 'rim', 2)).toMatchObject({ click1: 'cowbell', click2: 'rim' })
  })
  test('unknown sounds fall back to sticks', () => {
    expect(saved('woodblock', 'hat')).toMatchObject({ click1: 'sticks', click2: 'hat' })
  })
  test('migrated settings are marked', () => {
    expect(mergePrefs({}).version).toBe(2)
    expect(mergePrefs(undefined).play.click1).toBe('sticks')
  })
})
