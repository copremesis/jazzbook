// Community charts (data/community-charts.json) come from forum posts, so they get checks the
// curated main playlists don't need: no poster's own settings, chords the player can read, and a form
// that plays as written.
import { describe, expect, test } from 'bun:test'
import { buildMeasures, parseMusic, playOrder } from './chart'

const rows = (await Bun.file(new URL('../../data/community-charts.json', import.meta.url)).json()) as {
  title: string
  composer: string
  key: string
  transpose: number
  music: string
  groove: string
  bpm: number
  repeats: number
  source: string
}[]

const problems = (check: (r: (typeof rows)[number]) => string | null) =>
  rows.flatMap((r) => {
    const p = check(r)
    return p ? [`${r.title}: ${p}`] : []
  })

describe('community charts', () => {
  test('carry no poster settings: transpose, groove, tempo and choruses stay the app defaults', () => {
    expect(problems((r) => (r.transpose || r.groove || r.bpm || r.repeats ? 'poster setting' : null))).toEqual([])
  })

  test('every chart links its forum thread', () => {
    expect(problems((r) => (/^https:\/\/forums\.irealpro\.com\/threads\/\d+\/$/.test(r.source) ? null : r.source))).toEqual([])
  })

  test('chords are real symbols, not custom text the player reads as major', () => {
    expect(problems((r) => r.music.match(/[A-G][b#]?\*[^*]*\*/)?.[0] ?? null)).toEqual([])
  })

  test('no bar runs across a row break (unpadded rows split bars in two)', () => {
    expect(
      problems((r) => {
        // the parser ends a bar at every row end; a real bar line must be there too
        const cells = parseMusic(r.music)
        const ms = buildMeasures(cells)
        const m = ms.find((m, i) => i < ms.length - 1 && m.cellEnd % 16 === 0 && !cells[m.cellEnd - 1]?.right && !cells[m.cellEnd]?.left)
        return m ? `bar ${m.index + 1}` : null
      }),
    ).toEqual([])
  })

  test('a middle chorus is a plausible form and nothing empty trails the chart', () => {
    expect(
      problems((r) => {
        const ms = buildMeasures(parseMusic(r.music))
        const bars = playOrder(ms, 3).filter((p) => p.chorus === 1).length
        if (bars < 12 || bars > 64) return `${bars} bars per chorus`
        const lastWithChords = ms.findLastIndex((m) => m.chords.length > 0)
        if (ms.length - 1 - lastWithChords > 1) return `${ms.length - 1 - lastWithChords} empty bars at the end`
        return null
      }),
    ).toEqual([])
  })

  test('titles are unique and none repeats a main-library title', async () => {
    const lib = (await Bun.file(new URL('../../public/data/library.json', import.meta.url)).json()) as { songs: string[][]; community: string[] }
    const community = new Set(lib.community)
    const main = new Set(lib.songs.filter((s) => !community.has(s[9])).map((s) => s[0].toLowerCase()))
    const seen = new Set<string>()
    expect(
      problems((r) => {
        const t = r.title.toLowerCase()
        if (seen.has(t)) return 'twice'
        seen.add(t)
        return main.has(t) ? 'already in the library' : null
      }),
    ).toEqual([])
  })
})
