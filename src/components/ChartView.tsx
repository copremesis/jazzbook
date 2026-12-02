import { memo, useMemo } from 'react'
import { CELLS_PER_ROW, parseMusic, type Cell } from '../lib/chart'
import { chordParts, transposeChord, transposeKey, useSharps, type Chord } from '../lib/chords'
import type { Song } from '../lib/ireal'
import { chordToText } from '../lib/textchart'

interface Props {
  song: Song
  transpose: number
  notation: 'symbols' | 'text'
  showAlt: boolean
  activeCell: number | null
  activeMeasure: [number, number] | null // cell range
  onCellTap?: (cell: number) => void
  styleLabel?: string
  compact?: boolean
}

/** Quality spelled out in letters: maj7, m7, m7b5, dim7 */
function textQuality(q: string): string {
  return chordToText({ root: 'C', quality: q })
    .slice(1)
    .replace(/^ø7?/, 'm7b5')
    .replace(/\*([^*]*)\*/g, '$1')
}

function estimateWidth(c: Chord, notation: 'symbols' | 'text'): number {
  // width in em of a rendered chord (root 1em font)
  const p = chordParts(c)
  const q = notation === 'text' ? textQuality(c.quality) : p.qual
  return (p.root ? 0.52 : 0) + (p.acc ? 0.3 : 0) + q.length * 0.29 + (p.bass ? 0.2 + p.bass.length * 0.32 : 0)
}

export const ChordSymbol = memo(function ChordSymbol({ chord, notation, scale = 1 }: { chord: Chord; notation: 'symbols' | 'text'; scale?: number }) {
  const p = chordParts(chord)
  const qual = notation === 'text' ? textQuality(chord.quality).replace(/b/g, '♭').replace(/#/g, '♯') : p.qual
  return (
    <span className="chord" style={scale < 1 ? { transform: `scaleX(${scale})` } : undefined}>
      <span className="root">{p.root}</span>
      {p.acc && <span className="acc">{p.acc}</span>}
      {qual && <span className="qual">{qual}</span>}
      {p.bass && (
        <span className="bass">
          <span className="slash">/</span>
          {p.bass}
        </span>
      )}
    </span>
  )
})

function RepeatSign({ double }: { double?: boolean }) {
  return (
    <svg className="repeat-sign" viewBox={double ? '0 0 60 40' : '0 0 40 40'} aria-label={double ? 'repeat two measures' : 'repeat measure'}>
      <circle cx="9" cy="12" r="4" />
      {double ? (
        <>
          <path d="M8 34 L30 6 L36 6 L14 34 Z" />
          <path d="M22 34 L44 6 L50 6 L28 34 Z" />
          <circle cx="50" cy="29" r="4" />
        </>
      ) : (
        <>
          <path d="M6 34 L30 6 L36 6 L12 34 Z" />
          <circle cx="33" cy="29" r="4" />
        </>
      )}
    </svg>
  )
}

function Coda() {
  return (
    <svg className="mark-svg" viewBox="0 0 40 40" aria-label="coda">
      <ellipse cx="20" cy="20" rx="10" ry="13" fill="none" stroke="currentColor" strokeWidth="3.5" />
      <path d="M20 2 V38 M3 20 H37" stroke="currentColor" strokeWidth="3" />
    </svg>
  )
}
function Segno() {
  return (
    <svg className="mark-svg" viewBox="0 0 40 40" aria-label="segno">
      <path d="M26 10 C24 4 12 4 12 11 C12 18 28 20 28 28 C28 36 15 36 14 30" fill="none" stroke="currentColor" strokeWidth="3.5" />
      <path d="M8 34 L32 6" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="9" cy="20" r="2.6" />
      <circle cx="31" cy="20" r="2.6" />
    </svg>
  )
}
function Fermata() {
  return (
    <svg className="mark-svg fermata" viewBox="0 0 40 24" aria-label="fermata">
      <path d="M4 22 C4 4 36 4 36 22" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="20" cy="18" r="3" />
    </svg>
  )
}

function Bar({ kind, side }: { kind: string; side: 'left' | 'right' }) {
  const cls = {
    '|': 'single',
    '[': 'double-open',
    ']': 'double-close',
    '{': 'repeat-open',
    '}': 'repeat-close',
    Z: 'final',
  }[kind]
  if (!cls) return null
  return (
    <span className={`bar ${side} ${cls}`}>
      <i />
      <i />
      {(kind === '{' || kind === '}') && <b />}
    </span>
  )
}

const SECTION_LABEL: Record<string, string> = { i: 'In', v: 'V' }

export function ChartView({ song, transpose, notation, showAlt, activeCell, activeMeasure, onCellTap, styleLabel, compact }: Props) {
  const cells = useMemo(() => parseMusic(song.music), [song.music])
  const key = transposeKey(song.key || 'C', transpose)
  const sharps = useSharps(key)
  const rows = useMemo(() => {
    const out: Cell[][] = []
    for (let i = 0; i < cells.length; i += CELLS_PER_ROW) out.push(cells.slice(i, i + CELLS_PER_ROW))
    return out
  }, [cells])

  // ending brackets: span from ending cell to the end of that ending (closing bar or next ending)
  const endingSpan = useMemo(() => {
    const spans = new Map<number, number>()
    cells.forEach((c, i) => {
      if (!c.ending) return
      let j = i
      const rowEnd = Math.floor(i / CELLS_PER_ROW) * CELLS_PER_ROW + CELLS_PER_ROW
      while (j < cells.length && j < rowEnd) {
        if (j > i && cells[j].left) break
        if (cells[j].right) {
          j++
          break
        }
        j++
      }
      spans.set(i, Math.max(1, Math.min(j - i, CELLS_PER_ROW * 2)))
    })
    return spans
  }, [cells])

  // available width (cells) for each chord: following empty cells in the measure
  const spanOf = (i: number) => {
    let n = 1
    for (let j = i + 1; j < cells.length && j % CELLS_PER_ROW !== 0; j++) {
      const c = cells[j]
      if (c.chord || c.sym || c.left || c.alt) break
      n++
      if (c.right) break
    }
    if (cells[i].right) n = 1
    return n
  }

  const tr = (c: Chord) => transposeChord(c, transpose, sharps)

  return (
    <div className={`chart${compact ? ' compact' : ''}`}>
      <header className="chart-head">
        <div className="chart-style">{styleLabel ? `(${styleLabel})` : ''}</div>
        <h1 className="chart-title">{song.title}</h1>
        <div className="chart-composer">{song.composer}</div>
        <div className="chart-key">Key of {key.replace('-', 'm').replace('b', '♭').replace('#', '♯')}</div>
      </header>
      <div className="grid">
        {rows.map((row, r) => {
          const spacer = row.reduce((a, c) => Math.max(a, c.spacer ?? 0), 0)
          return (
            <div className="row" key={r} style={spacer ? { marginTop: `calc(var(--cell) * ${0.45 * spacer})` } : undefined}>
              {row.map((c, k) => {
                const i = r * CELLS_PER_ROW + k
                const active = activeCell === i
                const inMeasure = activeMeasure && i >= activeMeasure[0] && i < activeMeasure[1]
                const small = c.small
                let chordEl = null
                if (c.chord) {
                  const t = tr(c.chord)
                  const span = spanOf(i)
                  const w = estimateWidth(t, notation) * (small ? 0.7 : 1)
                  const scale = Math.min(1, (span * 0.97) / Math.max(0.1, w * 1.02))
                  chordEl = <ChordSymbol chord={t} notation={notation} scale={scale} />
                }
                const eSpan = c.ending ? endingSpan.get(i) : 0
                return (
                  <div
                    key={k}
                    className={`cell${active ? ' active' : ''}${inMeasure ? ' in-measure' : ''}${small ? ' small' : ''}`}
                    onClick={onCellTap ? () => onCellTap(i) : undefined}
                  >
                    {c.left && <Bar kind={c.left} side="left" />}
                    {c.right && <Bar kind={c.right} side="right" />}
                    {c.section && <span className={`section${c.section === 'i' || c.section === 'v' ? ' wide' : ''}`}>{SECTION_LABEL[c.section] ?? c.section}</span>}
                    {c.time && (
                      <span className="time">
                        <span>{c.time === '12' ? '12' : c.time[0]}</span>
                        <span>{c.time === '12' ? '8' : c.time[1]}</span>
                      </span>
                    )}
                    {c.ending && (
                      <span className="ending" style={{ width: `calc(${eSpan} * 100% - 8%)` }}>
                        {c.ending === '0' ? '' : `${c.ending}.`}
                      </span>
                    )}
                    {c.segno && (
                      <span className="mark segno">
                        <Segno />
                      </span>
                    )}
                    {c.coda && (
                      <span className="mark coda">
                        <Coda />
                      </span>
                    )}
                    {c.fermata && (
                      <span className="mark fermata-wrap">
                        <Fermata />
                      </span>
                    )}
                    {showAlt && c.alt && (
                      <span className="alt">
                        <ChordSymbol chord={tr(c.alt)} notation={notation} />
                      </span>
                    )}
                    {chordEl}
                    {c.sym === 'x' && (
                      <span className="sym repeat">
                        <RepeatSign />
                      </span>
                    )}
                    {c.sym === 'r' && (
                      <span className="sym repeat2">
                        <RepeatSign double />
                      </span>
                    )}
                    {c.sym === 'n' && <span className="sym nc">N.C.</span>}
                    {c.sym === 'p' && <span className="sym slash">/</span>}
                    {c.end && <span className="staff-text end">END</span>}
                    {c.text && <span className={`staff-text${c.textY !== undefined && c.textY < 50 ? ' top' : ''}`}>{c.text.trim()}</span>}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}
