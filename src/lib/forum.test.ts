import { describe, expect, test } from 'bun:test'
import { extractLinks } from '../../api/forum-chart'
import { libraryTitles, prepareIndex, searchForum } from '../components/ForumSearch'

const raw = {
  built: '2026-12-08',
  genres: ['Jazz', 'Pop'],
  threads: [
    [1, 'Moonlight in Vermont - Karl Suessdorf', 0],
    [2, 'Blue Train - John Coltrane', 0],
    [3, 'Moon River - Henry Mancini', 1],
    [4, '(CLOSED) Moonlight help', 0],
    [5, 'Blue Moon', 1],
    [6, "A Monk's Dream - Johnny Griffin (Request)", 0],
    [7, 'Кохана - Народна', 1],
    [8, 'All of Me - John Legend', 1],
    [9, 'All of Me - Gerald Marks', 0],
    [10, 'How to write a new chart?', 0],
    [11, 'Formula Uno - Orlando Valle [Request)', 0],
    [12, 'Help', 0],
    [13, 'What a Fool Believes - Michael McDonald', 1],
    [14, "Ain't No Sunshine -Bill Withers", 1],
    [15, 'ABBA songs', 1],
    [16, 'Christmas Songs - Jazz Arrangements', 1],
  ] as [number, string, number][],
}
const index = prepareIndex(raw)

describe('forum search', () => {
  test('matches every word, splits the composer off, skips closed threads', () => {
    const hits = searchForum(index, 'moonlight', new Map())
    expect(hits).toEqual([{ id: 1, title: 'Moonlight in Vermont', by: 'Karl Suessdorf', genre: 'Jazz', collection: false, slug: 'moonlight-in-vermont-karl-suessdorf' }])
  })
  test('titles starting with the query come first', () => {
    expect(searchForum(index, 'moon', new Map()).map((h) => h.id)).toEqual([3, 1, 5])
  })
  test('leaves out songs the library already has, keeps same titles by other composers', () => {
    const lib = libraryTitles([
      { title: 'Blue Train', composer: 'John Coltrane' },
      { title: 'All Of Me', composer: 'Gerald Marks' },
    ])
    expect(searchForum(index, 'blue', lib).map((h) => h.id)).toEqual([5])
    expect(searchForum(index, 'all of me', lib).map((h) => h.id)).toEqual([8])
  })
  test('leaves out questions and help threads', () => {
    expect(searchForum(index, 'chart', new Map())).toEqual([])
    expect(searchForum(index, 'formula', new Map())).toEqual([])
    expect(searchForum(index, 'help', new Map())).toEqual([])
  })
  test('questions without a composer are left out, songs that sound like questions stay', () => {
    expect(searchForum(index, 'fool believes', new Map()).map((h) => h.id)).toEqual([13])
  })
  test('loose dashes split the composer; collections are told apart from songs', () => {
    expect(searchForum(index, 'sunshine', new Map())).toEqual([{ id: 14, title: "Ain't No Sunshine", by: 'Bill Withers', genre: 'Pop', collection: false, slug: 'aint-no-sunshine-bill-withers' }])
    expect(searchForum(index, 'abba', new Map())[0].collection).toBe(true)
    expect(searchForum(index, 'christmas', new Map())[0].collection).toBe(true)
    expect(searchForum(index, 'moonlight', new Map())[0].collection).toBe(false)
  })
  test('word starts rank above matches inside words', () => {
    const idx = prepareIndex({ built: '', genres: ['Pop'], threads: [[1, 'War Pigs - Black Sabbath', 0], [2, 'Does Your Mother Know - ABBA', 0]] })
    expect(searchForum(idx, 'abba', new Map()).map((h) => h.id)).toEqual([2, 1])
  })
  test('leaves out requests, finds non-Latin titles', () => {
    expect(searchForum(index, 'monk', new Map())).toEqual([])
    expect(searchForum(index, 'кохана', new Map()).map((h) => h.id)).toEqual([7])
  })
  test('one letter searches nothing', () => {
    expect(searchForum(index, 'm', new Map())).toEqual([])
  })
})

describe('forum thread links', () => {
  test('per post, irealb preferred over the old format, deduplicated', () => {
    const html = `<head></head>
      <article class="message a"><a href="irealbook://Old=X">o</a><a href="irealb://New%3DX">n</a><a href="irealb://New%3DX">n</a></article>
      <article class="message b">no chart here</article>
      <article class="message c"><a href="irealbook://Don&#039;t=Old&amp;x">o</a></article>`
    expect(extractLinks(html)).toEqual([['irealb://New%3DX'], ["irealbook://Don't=Old&x"]])
  })
})
