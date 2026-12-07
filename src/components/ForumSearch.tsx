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

let indexPromise: Promise<ForumIndex> | null = null
function loadIndex(): Promise<ForumIndex> {
  indexPromise ??= fetch('/forum-index.json').then((r) => {
    if (!r.ok) throw new Error(`forum index ${r.status}`)
    return r.json() as Promise<ForumIndex>
  })
  indexPromise.catch(() => (indexPromise = null))
  return indexPromise
}

export const normTitle = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/^(the|a|an) /, '')
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** "Blue Train - John Coltrane" -> title "Blue Train", by "John Coltrane" */
function splitTitle(t: string): { title: string; by: string } {
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(t)
  return m ? { title: m[1].trim(), by: m[2].trim() } : { title: t, by: '' }
}

/** Forum threads whose title has every word of the query, titles that start with it first. */
export function searchForum(index: ForumIndex, query: string, skip: Set<string>, max = 30): ForumHit[] {
  const q = normTitle(query)
  if (q.length < 2) return []
  const words = q.split(' ')
  const hits: [number, ForumHit][] = []
  for (const [id, full, g] of index.threads) {
    const hay = normTitle(full)
    if (!words.every((w) => hay.includes(w))) continue
    if (/^\(closed\)/i.test(full)) continue
    const { title, by } = splitTitle(full)
    const t = normTitle(title)
    if (skip.has(t)) continue
    hits.push([t === q ? 0 : t.startsWith(q) ? 1 : 2, { id, title, by, genre: index.genres[g] ?? '' }])
  }
  return hits
    .sort((a, b) => a[0] - b[0] || a[1].title.localeCompare(b[1].title))
    .slice(0, max)
    .map((h) => h[1])
}

/** The charts posted in a thread: the first post that has any (later replies are usually fixes or variants). */
export async function fetchForumCharts(id: number): Promise<{ url: string; name: string; songs: Omit<Song, 'id'>[] }> {
  const res = await fetch(`/api/forum-chart?thread=${id}`)
  if (res.status === 429) throw new Error('Too many imports, try again in a minute')
  if (!res.ok) throw new Error('Could not reach the forum')
  const { url, posts } = (await res.json()) as { url: string; posts: string[][] }
  for (const links of posts) {
    const parsed = links.flatMap((l) => {
      try {
        return [parseLink(l)]
      } catch {
        return []
      }
    })
    const songs = parsed.flatMap((p) => p.songs).filter((s) => s.music && s.title)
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
  const [index, setIndex] = useState<ForumIndex | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState<number | null>(null)

  useEffect(() => {
    let live = true
    loadIndex().then(
      (i) => live && setIndex(i),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [])

  const hits = useMemo(() => (index ? searchForum(index, query, libraryTitles) : []), [index, query, libraryTitles])

  if (failed || !index || !hits.length) return <>{fallback}</>

  const pick = async (h: ForumHit) => {
    if (busy !== null) return
    setBusy(h.id)
    try {
      const { name, songs } = await fetchForumCharts(h.id)
      if (!songs.length) onError(`No chart in that thread, open it on the forum to check`)
      else onImport(songs, name || h.title)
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
