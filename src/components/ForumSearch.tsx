// Search fallback: when the library has no match, offer song threads from the iReal Pro forums.
// The title index (public/forum-index.json, built by scripts/build-forum-index.ts) loads on first use;
// importing a thread fetches its charts through /api/forum-chart.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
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

/** "Blue Train - John Coltrane" -> title "Blue Train", by "John Coltrane" */
function splitTitle(t: string): { title: string; by: string } {
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(t)
  return m ? { title: m[1].trim(), by: m[2].trim() } : { title: t, by: '' }
}

interface Thread extends ForumHit {
  hay: string // normalized full title, searched
  key: string // normalized song title, ranked and matched against the library
}
type PreparedIndex = Thread[]

/** Normalize every title once, so each keystroke only compares strings. */
export function prepareIndex(index: ForumIndex): PreparedIndex {
  return index.threads
    // closed threads and requests (no chart posted, or only much later in the thread)
    .filter(([, full]) => !/^\(closed\)|^request\b|\(request(ed)?\)/i.test(full))
    .map(([id, full, g]) => {
      const { title, by } = splitTitle(full)
      return { id, title, by, genre: index.genres[g] ?? '', hay: normTitle(full), key: normTitle(title) }
    })
}

let indexPromise: Promise<PreparedIndex> | null = null
function loadIndex(): Promise<PreparedIndex> {
  indexPromise ??= fetch('/forum-index.json')
    .then((r) => {
      if (!r.ok) throw new Error(`forum index ${r.status}`)
      return r.json() as Promise<ForumIndex>
    })
    .then(prepareIndex)
  indexPromise.catch(() => (indexPromise = null))
  return indexPromise
}

/** Forum threads whose title has every word of the query, titles that start with it first. */
export function searchForum(index: PreparedIndex, query: string, skip: Set<string>, max = 30): ForumHit[] {
  const q = normTitle(query)
  if (q.length < 2) return []
  const words = q.split(' ')
  const hits: [number, Thread][] = []
  for (const t of index) {
    if (!words.every((w) => t.hay.includes(w)) || skip.has(t.key)) continue
    hits.push([t.key === q ? 0 : t.key.startsWith(q) ? 1 : 2, t])
  }
  return hits
    .sort((a, b) => a[0] - b[0] || a[1].title.localeCompare(b[1].title))
    .slice(0, max)
    .map(([, { id, title, by, genre }]) => ({ id, title, by, genre }))
}

/** The charts posted in a thread: the first post that has any (later replies are usually fixes or variants). */
export async function fetchForumCharts(id: number): Promise<{ url: string; name: string; songs: Omit<Song, 'id'>[] }> {
  const res = await fetch(`/api/forum-chart?thread=${id}`).catch(() => {
    throw new Error('Could not reach the forum, check your connection')
  })
  if (res.status === 429) throw new Error('Too many imports, try again in a minute')
  if (!res.ok) throw new Error('Could not reach the forum')
  const body = (await res.json().catch(() => null)) as { url?: string; posts?: unknown } | null
  if (!body || !Array.isArray(body.posts)) throw new Error('Could not reach the forum')
  const url = body.url ?? ''
  const posts = body.posts.filter((p): p is string[] => Array.isArray(p) && p.every((l) => typeof l === 'string'))
  for (const links of posts) {
    const parsed = links.flatMap((l) => {
      try {
        return [parseLink(l)]
      } catch {
        return []
      }
    })
    // a post often has a playlist link plus one link per song in it: keep each chart once
    const seen = new Set<string>()
    const songs = parsed
      .flatMap((p) => p.songs)
      .filter((s) => {
        const k = `${s.title}\n${s.music}`
        if (!s.music || !s.title || seen.has(k)) return false
        seen.add(k)
        return true
      })
    if (songs.length) return { url, name: parsed.find((p) => p.name)?.name ?? '', songs }
  }
  return { url, name: '', songs: [] }
}

export const forumUrl = (id: number) => `https://forums.irealpro.com/threads/${id}/`

interface Props {
  query: string
  /** normalized titles already in the library: those threads are left out */
  libraryTitles: Set<string>
  onImport: (songs: Omit<Song, 'id'>[], name: string) => void
  onError: (msg: string) => void
  onClear: () => void
  /** the usual "no matches" state, shown when the forum has nothing either */
  fallback: ReactNode
}

export function ForumResults({ query, libraryTitles, onImport, onError, onClear, fallback }: Props) {
  const [index, setIndex] = useState<PreparedIndex | null>(null)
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

  const hits = useMemo(() => (index ? searchForum(index, query, libraryTitles) : []), [index, query, libraryTitles])

  if (!index && !failed) return <p className="forum-loading">Searching the iReal Pro forum…</p>
  if (failed || !index || !hits.length) return <>{fallback}</>

  const pick = async (h: ForumHit) => {
    if (busy !== null) return
    setBusy(h.id)
    try {
      const { name, songs } = await fetchForumCharts(h.id)
      if (!songs.length) onError('No chart in that thread, open it on the forum to check')
      else if (songs.length <= 20 || confirm(`“${h.title}” is a playlist of ${songs.length.toLocaleString()} songs. Add them all?`)) onImport(songs, name || h.title)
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
