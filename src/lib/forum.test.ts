import { describe, expect, test } from 'bun:test'
import { extractLinks } from '../../api/forum-chart'
import { normTitle, prepareIndex, searchForum } from '../components/ForumSearch'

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
  ] as [number, string, number][],
}
const index = prepareIndex(raw)

describe('forum search', () => {
  test('matches every word, splits the composer off, skips closed threads', () => {
    const hits = searchForum(index, 'moonlight', new Set())
    expect(hits).toEqual([{ id: 1, title: 'Moonlight in Vermont', by: 'Karl Suessdorf', genre: 'Jazz' }])
  })
  test('titles starting with the query come first', () => {
    expect(searchForum(index, 'moon', new Set()).map((h) => h.id)).toEqual([3, 1, 5])
  })
  test('leaves out songs the library already has', () => {
    expect(searchForum(index, 'blue', new Set([normTitle('Blue Train')])).map((h) => h.id)).toEqual([5])
  })
  test('leaves out requests, finds non-Latin titles', () => {
    expect(searchForum(index, 'monk', new Set())).toEqual([])
    expect(searchForum(index, 'кохана', new Set()).map((h) => h.id)).toEqual([7])
  })
  test('one letter searches nothing', () => {
    expect(searchForum(index, 'm', new Set())).toEqual([])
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
