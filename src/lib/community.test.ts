// Community charts (data/community-charts.json) come from forum posts, so they get checks the
// curated main playlists don't need: no poster's own settings, chords the player can read, and a form
// that plays as written.
import { describe, expect, test } from 'bun:test'
import { buildMeasures, parseMusic, playOrder } from './chart'
import { styleFor } from '../audio/styles'
import { titleKeys } from './library'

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

const lib = (await Bun.file(new URL('../../public/data/library.json', import.meta.url)).json()) as {
  songs: [string, string, string, string, number, string, string, number, number, string][]
  community: string[]
}
const communityIds = new Set(lib.community)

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

  test('a verse or intro is a section, not text: text-only labels replay every chorus', () => {
    // "<*72Intro>": text can carry a position prefix, so no word boundary before the label
    expect(problems((r) => r.music.match(/<[^>]*?(verse|intro|outro|vamp)[^>]*>/i)?.[0] ?? null)).toEqual([])
  })

  test('the style label picks a band feel (unknown labels fall back to medium swing)', () => {
    expect(styleFor('', 'Ballad Even').id).toBe('Jazz-Ballad Even')
    expect(
      problems((r) => (styleFor(r.groove, r.style).id === 'Jazz-Medium Swing' && !/swing|medium|jazz|bop|^$/i.test(r.style) ? r.style : null)),
    ).toEqual([])
  })

  test("the key is a chord root in the chart's first or last two bars (posters often leave it at C)", () => {
    const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
    const pc = (n: string) => (NOTE[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? 11 : 0)) % 12
    expect(
      problems((r) => {
        const bars = buildMeasures(parseMusic(r.music)).filter((m) => m.chords.some((c) => c.chord && c.chord.root !== 'W'))
        const edge = [...bars.slice(0, 2), ...bars.slice(-2)].flatMap((m) => m.chords).flatMap((c) => (c.chord && c.chord.root !== 'W' ? [c.chord.root] : []))
        return edge.some((root) => pc(root) === pc(r.key)) ? null : `key ${r.key}, edges ${edge.join(' ')}`
      }),
    ).toEqual([])
  })

  test('no bar holds only an alternate chord (the band ignores alternates)', () => {
    expect(
      problems((r) => {
        const cells = parseMusic(r.music)
        const m = buildMeasures(cells).find((m) => !m.chords.length && cells.slice(m.cellStart, m.cellEnd).some((c) => c.alt))
        return m ? `bar ${m.index + 1}` : null
      }),
    ).toEqual([])
  })

  test('titles are unique and none is a main-library tune under another spelling', () => {
    const main = new Set(lib.songs.filter((s) => !communityIds.has(s[9])).flatMap((s) => titleKeys(s[0])))
    const seen = new Set<string>()
    expect(
      problems((r) => {
        const ks = titleKeys(r.title)
        if (ks.some((k) => seen.has(k))) return 'twice'
        for (const k of ks) seen.add(k)
        return ks.some((k) => main.has(k)) ? 'already in the library' : null
      }),
    ).toEqual([])
  })

  test('library.json holds exactly these charts (rebuild after editing the file)', () => {
    const built = lib.songs.filter((s) => communityIds.has(s[9])).map((s) => JSON.stringify(s.slice(0, 9)))
    const want = rows.map((r) => JSON.stringify([r.title, r.composer, r.style, r.key, r.transpose, r.music, r.groove, r.bpm, r.repeats]))
    expect(built.sort()).toEqual(want.sort())
  })
})
