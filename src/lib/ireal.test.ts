import { describe, expect, test } from 'bun:test'
import { encodeLink, findLinks, parseLinks } from './ireal'

const STELLA =
  'irealb://Stella%20By%20Starlight%20%2D%20Slasherized=Young%20Victor==Medium%20Swing=Bb==1r34LbKcu7XyQ%7CZL==0=0==='

describe('findLinks', () => {
  test('a bare link, trimmed of the text around it', () => {
    expect(findLinks(STELLA)).toEqual([STELLA])
    expect(findLinks(`  check this out ${STELLA}\n`)).toEqual([STELLA])
  })

  test('the old irealbook:// format', () => {
    const l = 'irealbook://Blues=Me=Medium%20Swing=F=n=C7'
    expect(findLinks(l)).toEqual([l])
  })

  test('several links in an exported .html file, &amp; unescaped', () => {
    const html = `<a href="${STELLA}">Stella</a><br><a href="irealb://A=B==Swing=C==x&amp;y==0=0">A</a>`
    expect(findLinks(html)).toEqual([STELLA, 'irealb://A=B==Swing=C==x&y==0=0'])
  })

  test('a link encoded inside a Jazzbook share URL', () => {
    const url = `https://jazzbook.app/#import=${encodeURIComponent(STELLA)}`
    expect(findLinks(url)).toEqual([STELLA])
  })

  test('an encoded link ends at the next URL parameter', () => {
    const url = `https://example.com/?chart=${encodeURIComponent(STELLA)}&ref=reddit`
    expect(findLinks(url)).toEqual([STELLA])
  })

  test('ordinary searches and other URLs find nothing', () => {
    for (const q of ['', 'stella', 'Stella By Starlight', 'ireal', 'irealb:/', 'https://www.irealpro.com/', 'irealb%3A%2F%2F%E0%A4%A']) expect(findLinks(q)).toEqual([])
  })
})

describe('parseLinks', () => {
  test('reads the pasted Stella link into a playable song', () => {
    const [p] = parseLinks(findLinks(STELLA))
    expect(p.songs).toHaveLength(1)
    expect(p.songs[0]).toMatchObject({ title: 'Stella By Starlight - Slasherized', composer: 'Victor Young', style: 'Medium Swing', key: 'Bb' })
  })

  test('a playlist link keeps its name and every song', () => {
    const song = { id: 'x', title: 'A', composer: 'B C', style: 'Swing', key: 'C', transpose: 0, music: '{C^7 |D-7 G7 }', groove: '', bpm: 0, repeats: 0 }
    const link = encodeLink([song, { ...song, title: 'Second' }], 'My Gig')
    const [p] = parseLinks(findLinks(`here: ${link}`))
    expect(p.name).toBe('My Gig')
    expect(p.songs.map((s) => s.title)).toEqual(['A', 'Second'])
  })

  test('broken links are skipped', () => {
    expect(parseLinks(['not a link', 'irealb://only=two'])).toEqual([{ name: '', songs: [] }])
  })
})
