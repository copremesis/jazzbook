import { useEffect, useMemo, useRef, useState } from 'react'
import type { Song } from '../lib/ireal'
import type { AppPrefs } from '../state/store'


export interface ListRow {
  song: Song
  index: number
}

interface Props {
  songs: Song[]
  sort: AppPrefs['sort'] | null // null = keep list order (playlists)
  onSort?: (k: AppPrefs['sort']['key']) => void
  selected: string | null
  onSelect: (id: string) => void
  onContext: (song: Song, x: number, y: number) => void
  query: string
  empty?: string
  reorder?: (from: number, to: number) => void
}

function norm(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

export function filterSongs(songs: Song[], query: string): Song[] {
  const q = norm(query.trim())
  if (!q) return songs
  const words = q.split(/\s+/)
  return songs.filter((s) => {
    const hay = norm(`${s.title} ${s.composer} ${s.style} ${s.key}`)
    return words.every((w) => hay.includes(w))
  })
}

export function sortSongs(songs: Song[], sort: AppPrefs['sort']): Song[] {
  const k = sort.key
  const val = (s: Song) => norm(k === 'title' ? s.title.replace(/^(the|a|an) /i, '') : (s[k] ?? ''))
  return [...songs].sort((a, b) => {
    const c = val(a).localeCompare(val(b))
    return (c || norm(a.title).localeCompare(norm(b.title))) * sort.dir
  })
}

export function SongList({ songs, sort, onSort, selected, onSelect, onContext, query, empty, reorder }: Props) {
  const list = useMemo(() => {
    const f = filterSongs(songs, query)
    return sort ? sortSongs(f, sort) : f
  }, [songs, sort, query])
  const ref = useRef<HTMLDivElement>(null)
  const [ROW, setRow] = useState(() => (matchMedia('(max-width: 899px)').matches ? 52 : 30))
  useEffect(() => {
    const mq = matchMedia('(max-width: 899px)')
    const h = () => setRow(mq.matches ? 52 : 30)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [])
  const [scroll, setScroll] = useState(0)
  const [height, setHeight] = useState(600)
  const [drag, setDrag] = useState<number | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setHeight(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // keep selection visible
  useEffect(() => {
    const el = ref.current
    if (!el || !selected) return
    const i = list.findIndex((s) => s.id === selected)
    if (i < 0) return
    const top = i * ROW
    if (top < el.scrollTop) el.scrollTop = top
    else if (top + ROW > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW - el.clientHeight
  }, [selected, list, ROW])

  const start = Math.max(0, Math.floor(scroll / ROW) - 10)
  const end = Math.min(list.length, Math.ceil((scroll + height) / ROW) + 10)

  const header = (k: AppPrefs['sort']['key'], label: string) => (
    <button className={`col col-${k}${sort?.key === k ? ' sorted' : ''}`} onClick={() => onSort?.(k)} disabled={!sort}>
      {label}
      {sort?.key === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
    </button>
  )

  return (
    <div className="songlist">
      <div className="list-head">
        {header('title', 'Title')}
        {header('composer', 'Composer')}
        {header('style', 'Style')}
        {header('key', 'Key')}
      </div>
      <div className="list-body" ref={ref} onScroll={(e) => setScroll(e.currentTarget.scrollTop)} role="listbox" aria-label="Songs">
        {!list.length && <div className="list-empty">{empty ?? 'No songs'}</div>}
        <div style={{ height: list.length * ROW, position: 'relative' }}>
          {list.slice(start, end).map((s, k) => {
            const i = start + k
            return (
              <div
                key={s.id + i}
                role="option"
                aria-selected={selected === s.id}
                className={`list-row${selected === s.id ? ' selected' : ''}${i % 2 ? ' odd' : ''}${drag === i ? ' dragging' : ''}`}
                style={{ top: i * ROW }}
                onClick={() => onSelect(s.id)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  onContext(s, e.clientX, e.clientY)
                }}
                draggable={!!reorder}
                onDragStart={() => setDrag(i)}
                onDragOver={(e) => reorder && e.preventDefault()}
                onDrop={() => {
                  if (reorder && drag !== null && drag !== i) reorder(drag, i)
                  setDrag(null)
                }}
                onDragEnd={() => setDrag(null)}
              >
                <span className="col col-title">{s.title}</span>
                <span className="col col-composer">{s.composer}</span>
                <span className="col col-style">{s.style}</span>
                <span className="col col-key">{s.key.replace('-', 'm')}</span>
                <button
                  className="row-more"
                  aria-label="More"
                  onClick={(e) => {
                    e.stopPropagation()
                    const r = e.currentTarget.getBoundingClientRect()
                    onContext(s, r.left, r.bottom)
                  }}
                >
                  ⋯
                </button>
              </div>
            )
          })}
        </div>
      </div>
      <div className="list-foot">{list.length} songs</div>
    </div>
  )
}
