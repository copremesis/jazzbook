// Search fallback: when the library has no match, offer song threads from the iReal Pro forums.
// The title index (public/forum-index.json, built by scripts/build-forum-index.ts) loads on first use;
// importing a thread fetches its charts through /api/forum-chart.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { threadSlug } from '../lib/forumSlug'
import { parseLink, type Song } from '../lib/ireal'

interface ForumIndex {
  built: string
  genres: string[]
  threads: [id: number, title: string, genre: number][]
}

export interface ForumHit {
  id: number
  title: string
  by: string
  genre: string
  /** many songs, one per reply: import them all */
  collection: boolean
  /** the thread's URL slug, so the forum answers without a redirect */
  slug: string
}

export const normTitle = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/^(the|a|an) /, '')
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** "Blue Train - John Coltrane", "76 Trombones -- Meredith Willson", "Ain't No Sunshine -Bill Withers"
 *  -> title and by; a hyphen inside a word ("Hi-Fi") doesn't split. */
function splitTitle(t: string): { title: string; by: string } {
  const m = /^(.+?)(?:\s+-{1,2}\s*|\s*-{1,2}\s+|\s*[–—]\s*)(\S.*)$/.exec(t)
  return m ? { title: m[1].trim(), by: m[2].trim() } : { title: t, by: '' }
}

interface Thread extends ForumHit {
  hay: string // normalized full title, searched
  key: string // normalized song title, ranked and matched against the library
}
type PreparedIndex = Thread[]

// never a chart: closed threads, requests, failed uploads
const NOT_A_CHART = /^\(closed\)|\(fail\)|^request(?=\s|$)|[[(]request(ed)?(?=[\s\])]|$)/iu
// questions, only when the title names no composer ("What a Fool Believes - Michael McDonald" is a song)
const QUESTION = /\?|^(help|how|can|question|problem|issue|why|what|is there|where)(?=\s|$)/iu
// threads that hold many songs, one per reply ("ABBA songs", "Christmas Songs - Jazz Arrangements")
const COLLECTION = /(^|\s)(songs|tunes|standards|collection|arrangements|playlists?|charts|book)(?=\s|$)/iu

/** Normalize every title once, so each keystroke only compares strings. */
export function prepareIndex(index: ForumIndex): PreparedIndex {
  return index.threads
    .filter(([, full]) => !NOT_A_CHART.test(full))
    .map(([id, full, g]) => {
      const { title, by } = splitTitle(full)
      return { id, title, by, genre: index.genres[g] ?? '', collection: !by || COLLECTION.test(full), slug: threadSlug(full), hay: normTitle(full), key: normTitle(title) }
    })
    .filter((t) => t.by || !QUESTION.test(t.title))
}

/** AbortSignal.timeout, which Safari only has from 16 */
function timeout(ms: number): AbortSignal {
  const c = new AbortController()
  setTimeout(() => c.abort(), ms)
  return c.signal
}

let loaded: PreparedIndex | null = null
let indexPromise: Promise<PreparedIndex> | null = null
let failedAt = 0
function loadIndex(): Promise<PreparedIndex> {
  if (loaded) return Promise.resolve(loaded)
  // after a failure (offline), try again at most every 10 s rather than on every keystroke
  if (!indexPromise && Date.now() - failedAt < 10_000) return Promise.reject(new Error('forum index unavailable'))
  indexPromise ??= fetch('/forum-index.json', { signal: timeout(20_000) })
    .then((r) => {
      if (!r.ok) throw new Error(`forum index ${r.status}`)
      return r.json() as Promise<ForumIndex>
    })
    .then((i) => (loaded = prepareIndex(i)))
  indexPromise.catch(() => {
    indexPromise = null
    failedAt = Date.now()
  })
  return indexPromise
}

/** normalized title -> words of each library composer with that title */
export type LibraryTitles = Map<string, string[][]>

const words = (s: string) => normTitle(s).split(' ').filter((w) => w.length > 2)

/** The library has this song: same title, and the thread names no composer or one that shares a name with ours. */
function inLibrary(lib: LibraryTitles, t: Thread): boolean {
  const composers = lib.get(t.key)
  if (!composers) return false
  if (!t.by) return true
  const by = words(t.by)
  return composers.some((c) => c.some((w) => by.includes(w)))
}

export function libraryTitles(songs: { title: string; composer: string }[]): LibraryTitles {
  const lib: LibraryTitles = new Map()
  for (const s of songs) {
    const k = normTitle(s.title)
    lib.set(k, [...(lib.get(k) ?? []), words(s.composer)])
  }
  return lib
}

/** Forum threads whose title has every word of the query: exact titles, then titles that start with it,
 *  then titles whose words start with the query's words, then any match. */
export function searchForum(index: PreparedIndex, query: string, lib: LibraryTitles, max = 30): ForumHit[] {
  const q = normTitle(query)
  if (q.length < 2) return []
  const qw = q.split(' ')
  const hits: [number, Thread][] = []
  for (const t of index) {
    if (!qw.every((w) => t.hay.includes(w)) || inLibrary(lib, t)) continue
    const hw = t.hay.split(' ')
    const rank = t.key === q ? 0 : t.key.startsWith(q) ? 1 : qw.every((w) => hw.some((h) => h.startsWith(w))) ? 2 : 3
    hits.push([rank, t])
  }
  return hits
    .sort((a, b) => a[0] - b[0] || a[1].title.localeCompare(b[1].title))
    .slice(0, max)
    .map(([, { id, title, by, genre, collection, slug }]) => ({ id, title, by, genre, collection, slug }))
}

function parseAll(links: string[]) {
  return links.flatMap((l) => {
    try {
      return [parseLink(l)]
    } catch {
      return []
    }
  })
}

/** Each chart once: a post often has a playlist link plus a link per song, a collection thread reposts fixes. */
function unique(songs: Omit<Song, 'id'>[], by: (s: Omit<Song, 'id'>) => string) {
  const seen = new Set<string>()
  return songs.filter((s) => {
    const k = by(s)
    if (!s.music || !s.title || seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/**
 * The charts in a thread. A song thread ("Blue Train - John Coltrane") gives the first post that has any,
 * since later replies are usually fixes or variants. A collection ("ABBA songs", no composer in the title)
 * gives every song posted in its first pages, the first version of each title.
 */
export async function fetchForumCharts(h: Pick<ForumHit, 'id' | 'slug' | 'collection'>): Promise<{ name: string; songs: Omit<Song, 'id'>[] }> {
  const q = new URLSearchParams({ thread: String(h.id), slug: h.slug })
  if (h.collection) q.set('pages', '5')
  const res = await fetch(`/api/forum-chart?${q}`).catch(() => {
    throw new Error('Could not reach the forum, check your connection')
  })
  if (res.status === 429) throw new Error('Too many imports, try again in a minute')
  if (res.status === 504) throw new Error('The forum is very slow right now, try again in a minute')
  if (res.status === 404) throw new Error('That thread is gone from the forum')
  if (!res.ok) throw new Error('Could not reach the forum')
  const body = (await res.json().catch(() => null)) as { posts?: unknown } | null
  if (!body || !Array.isArray(body.posts)) throw new Error('Could not reach the forum')
  const posts = body.posts.filter((p): p is string[] => Array.isArray(p) && p.every((l) => typeof l === 'string'))
  if (h.collection) {
    const parsed = parseAll(posts.flat())
    return { name: '', songs: unique(parsed.flatMap((p) => p.songs), (s) => s.title.toLowerCase()) }
  }
  for (const links of posts) {
    const parsed = parseAll(links)
    const songs = unique(parsed.flatMap((p) => p.songs), (s) => `${s.title}\n${s.music}`)
    if (songs.length) return { name: parsed.find((p) => p.name)?.name ?? '', songs }
  }
  return { name: '', songs: [] }
}

export const forumUrl = (id: number) => `https://forums.irealpro.com/threads/${id}/`

interface Props {
  query: string
  /** songs already in the library: those threads are left out */
  library: LibraryTitles
  /** `query`: the search the import started from (the app only shows the songs if it's still the search) */
  onImport: (songs: Omit<Song, 'id'>[], name: string, query: string) => void
  onError: (msg: string) => void
  onClear: () => void
  /** the usual "no matches" state, shown when the forum has nothing either */
  fallback: ReactNode
}

export function ForumResults({ query, library, onImport, onError, onClear, fallback }: Props) {
  const [index, setIndex] = useState<PreparedIndex | null>(loaded)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState<number | null>(null)

  // a failed load (offline) is retried on the next search
  const retry = failed ? query : ''
  useEffect(() => {
    let live = true
    loadIndex().then(
      (i) => live && (setIndex(i), setFailed(false)),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [retry])

  const hits = useMemo(() => (index ? searchForum(index, query, library) : []), [index, query, library])

  if (!index && !failed) return <p className="forum-loading">Searching the iReal Pro forum…</p>
  if (failed || !index || !hits.length) return <>{fallback}</>

  const pick = async (h: ForumHit) => {
    if (busy !== null) return
    setBusy(h.id)
    const asked = query
    try {
      const { name, songs } = await fetchForumCharts(h)
      if (!songs.length) onError('No chart in that thread, open it on the forum to check')
      else if (songs.length <= 20 || confirm(`“${h.title}” has ${songs.length.toLocaleString()} songs. Add them all as a playlist?`))
        onImport(songs, name || h.title, asked)
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="forum-results">
      <p className="forum-none">
        No songs in your library match “{query.trim()}”.{' '}
        <button className="link" onClick={onClear}>
          Clear search
        </button>
      </p>
      <div className="forum-head">
        <h4>On the iReal Pro forum</h4>
        <p>Charts shared by players, not checked by us. Tap one to add it to your library.</p>
      </div>
      <ul>
        {hits.map((h) => (
          <li key={h.id}>
            <button className="forum-hit" onClick={() => pick(h)} disabled={busy !== null} aria-busy={busy === h.id}>
              <span className="forum-title">{h.title}</span>
              <span className="forum-meta">{[h.by, h.genre].filter(Boolean).join(', ')}</span>
              <span className="forum-action">{busy === h.id ? 'Adding…' : 'Add'}</span>
            </button>
            <a className="forum-open" href={forumUrl(h.id)} target="_blank" rel="noreferrer" title="Open the thread on the forum" aria-label={`Open ${h.title} on the forum`}>
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M14 5h5v5M19 5l-8 8M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
