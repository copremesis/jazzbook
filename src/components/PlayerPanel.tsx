import { useEffect, useState } from 'react'

function TempoInput({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const v = Math.round(Number(draft))
    if (draft !== null && v >= 20 && v <= 400) onCommit(v)
    setDraft(null)
  }
  return (
    <input
      type="number"
      inputMode="numeric"
      value={draft ?? value}
      min={20}
      max={400}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
      aria-label="Tempo"
    />
  )
}
import { CLICK_SOUNDS, type ClickSound } from '../audio/drums'
import { effectiveTempo, INSTRUMENTS, player, renderMidi, renderWav, resolveStyle, type PlaySettings, type Visual } from '../audio/engine'
import { STYLES, type Track } from '../audio/styles'
import { MAJOR_KEYS, MINOR_KEYS, keyRoot, transposeKey } from '../lib/chords'
import type { Song } from '../lib/ireal'

export function usePlayerState() {
  const [s, setS] = useState<{ v: Visual | null; playing: boolean; loading: boolean }>({ v: null, playing: false, loading: false })
  useEffect(() => player.subscribe((v, playing, loading) => setS({ v, playing, loading })), [])
  return s
}

const TRACKS: { id: Track; name: string }[] = [
  { id: 'chords', name: 'Chords' },
  { id: 'pad', name: 'Pad' },
  { id: 'bass', name: 'Bass' },
  { id: 'drums', name: 'Drums' },
]

const PRACTICE_TRANSPOSE = [
  { v: 0, n: 'Off' },
  { v: 1, n: 'Up ½ step' },
  { v: -1, n: 'Down ½ step' },
  { v: 2, n: 'Up whole step' },
  { v: -2, n: 'Down whole step' },
  { v: 3, n: 'Up minor 3rd' },
  { v: 4, n: 'Up major 3rd' },
  { v: 5, n: 'Up 4th (cycle)' },
  { v: -5, n: 'Down 4th (up 5th)' },
  { v: 6, n: 'Tritone' },
]

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

export interface PlayerProps {
  song: Song
  settings: PlaySettings
  onChange: (s: Partial<PlaySettings>, rebuild: boolean) => void
  onPlay: () => void
  onStop: () => void
  playing: boolean
  loading: boolean
  visual: Visual | null
  full?: boolean
}

export function Transport({ song, settings, onChange, onPlay, onStop, playing, loading, visual }: PlayerProps) {
  const tempo = effectiveTempo(song, settings)
  const key = transposeKey(song.key || 'C', settings.transpose)
  const minor = keyRoot(song.key || 'C').minor
  const keys = minor ? MINOR_KEYS : MAJOR_KEYS
  const shownTempo = visual && playing ? Math.round(visual.tempo) : tempo
  return (
    <div className="transport">
      <div className="transport-buttons">
        <button className={`btn-icon big${playing ? ' on' : ''}`} onClick={playing ? onStop : onPlay} aria-label={playing ? 'Stop' : 'Play'}>
          {loading ? <span className="spinner" /> : playing ? <svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1.5" /></svg> : <svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z" /></svg>}
        </button>
        <div className="chorus-info">{playing && visual ? (visual.order < 0 ? `Count-in ${visual.beat + 1}` : `Chorus ${visual.chorus + 1}/${settings.repeats}`) : ''}</div>
      </div>
      <div className="steppers">
        <label className="stepper">
          <span className="stepper-value">
            <button onClick={() => onChange({ repeats: Math.max(1, settings.repeats - 1) }, true)} aria-label="Fewer repeats">−</button>
            <b>{settings.repeats}</b>
            <button onClick={() => onChange({ repeats: Math.min(99, settings.repeats + 1) }, true)} aria-label="More repeats">+</button>
          </span>
          <small>Repeats</small>
        </label>
        <label className="stepper">
          <span className="stepper-value">
            <button onClick={() => onChange({ tempo: Math.max(20, tempo - 5) }, true)} aria-label="Slower">−</button>
            <TempoInput value={shownTempo} onCommit={(v) => onChange({ tempo: v }, true)} />
            <button onClick={() => onChange({ tempo: Math.min(400, tempo + 5) }, true)} aria-label="Faster">+</button>
          </span>
          <small>Tempo</small>
        </label>
        <label className="stepper">
          <select
            value={keys.find((k) => keyRoot(k).pc === keyRoot(key).pc) ?? ''}
            onChange={(e) => {
              const target = e.target.value
              let d = (keyRoot(target).pc - keyRoot(song.key || 'C').pc + 12) % 12
              if (d > 6) d -= 12
              onChange({ transpose: d }, true)
            }}
          >
            {keys.map((k) => (
              <option key={k} value={k}>
                {k.replace('-', 'm')}
              </option>
            ))}
          </select>
          <small>Key</small>
        </label>
      </div>
    </div>
  )
}

export function PlayerPanel(props: PlayerProps) {
  const { song, settings, onChange } = props
  const style = resolveStyle(song, settings)
  const [exporting, setExporting] = useState('')
  const groups = [...new Set(STYLES.map((s) => s.group))]
  const instFor = (t: Track) => {
    const v = settings.instruments[t]
    if (v) return v
    if (t === 'chords') return style.chords
    if (t === 'bass') return style.bass
    if (t === 'pad') return style.pad || 'off'
    return 'kit'
  }
  return (
    <div className="player">
      <Transport {...props} />
      <div className="field">
        <select value={settings.style || ''} onChange={(e) => onChange({ style: e.target.value, instruments: { chords: '', pad: '', bass: '', drums: settings.instruments.drums === 'off' ? 'off' : '' } }, true)}>
          <option value="">Song default ({style.name})</option>
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {STYLES.filter((s) => s.group === g).map((s) => (
                <option key={s.id} value={s.id}>
                  {g} – {s.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <small>Style</small>
      </div>
      <div className="seg">
        <span>Bar length</span>
        {([0.5, 1, 2] as const).map((b) => (
          <button key={b} className={settings.barLength === b ? 'on' : ''} onClick={() => onChange({ barLength: b }, true)}>
            {b === 0.5 ? 'Half' : b === 1 ? 'Normal' : 'Double'}
          </button>
        ))}
      </div>
      <div className="slider-row">
        <span>Volume</span>
        <input type="range" min={0} max={1} step={0.01} value={settings.master} onChange={(e) => onChange({ master: Number(e.target.value) }, false)} />
      </div>
      {TRACKS.map((t) => (
        <div className="mixer-row" key={t.id}>
          <select value={instFor(t.id)} onChange={(e) => onChange({ instruments: { ...settings.instruments, [t.id]: e.target.value } }, true)}>
            {t.id === 'drums' ? (
              <option value="kit">Drums</option>
            ) : (
              Object.entries(INSTRUMENTS)
                .filter(([, d]) => d.tracks.includes(t.id))
                .map(([id, d]) => (
                  <option key={id} value={id}>
                    {d.name}
                  </option>
                ))
            )}
            <option value="off">{t.name}: Off</option>
          </select>
          <input type="range" min={0} max={1} step={0.01} value={settings.volumes[t.id]} onChange={(e) => onChange({ volumes: { ...settings.volumes, [t.id]: Number(e.target.value) } }, false)} />
        </div>
      ))}
      <div className="slider-row">
        <span>Reverb</span>
        <input type="range" min={0} max={0.8} step={0.01} value={settings.reverb} onChange={(e) => onChange({ reverb: Number(e.target.value) }, false)} />
      </div>
      <label className="check">
        <input type="checkbox" checked={settings.rich} onChange={(e) => onChange({ rich: e.target.checked }, true)} />
        Embellished chords
      </label>
      <label className="check">
        <input type="checkbox" checked={settings.metronome} onChange={(e) => onChange({ metronome: e.target.checked }, true)} />
        Metronome click
      </label>
      <hr />
      <div className="slider-row col">
        <span>Practice tempo: {settings.practiceTempo ? `+${settings.practiceTempo} bpm each chorus` : 'Off'}</span>
        <input type="range" min={0} max={20} step={1} value={settings.practiceTempo} onChange={(e) => onChange({ practiceTempo: Number(e.target.value) }, true)} />
      </div>
      <div className="field">
        <select value={settings.practiceTranspose} onChange={(e) => onChange({ practiceTranspose: Number(e.target.value) }, true)}>
          {PRACTICE_TRANSPOSE.map((p) => (
            <option key={p.v} value={p.v}>
              {p.n}
            </option>
          ))}
        </select>
        <small>Practice transposition (each chorus)</small>
      </div>
      <hr />
      <div className="field">
        <select value={settings.countIn} onChange={(e) => onChange({ countIn: e.target.value as PlaySettings['countIn'] }, false)}>
          <option value="auto">Automatic</option>
          <option value="off">Off</option>
          <option value="1">1 bar</option>
          <option value="2">2 bars</option>
        </select>
        <small>Count-in</small>
      </div>
      <div className="slider-row">
        <span>Count-in volume</span>
        <input type="range" min={0} max={1} step={0.01} value={settings.countInVolume} onChange={(e) => onChange({ countInVolume: Number(e.target.value) }, false)} />
      </div>
      <div className="two">
        <div className="field">
          <select value={settings.click1} onChange={(e) => onChange({ click1: e.target.value as ClickSound }, false)}>
            {CLICK_SOUNDS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <small>Click 1</small>
        </div>
        <div className="field">
          <select value={settings.click2} onChange={(e) => onChange({ click2: e.target.value as ClickSound }, false)}>
            {CLICK_SOUNDS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <small>Click 2</small>
        </div>
      </div>
      <button
        className="btn wide"
        onClick={() =>
          onChange(
            {
              instruments: { chords: '', pad: '', bass: '', drums: '' },
              volumes: { chords: 0.75, pad: 0.6, bass: 0.85, drums: 0.7 },
              reverb: 0.2,
              style: '',
              barLength: 1,
            },
            true,
          )
        }
      >
        Reset instruments
      </button>
      <hr />
      <div className="two">
        <button
          className="btn"
          disabled={!!exporting}
          onClick={async () => {
            setExporting('Rendering…')
            try {
              download(await renderWav(song, settings), `${song.title}.wav`)
            } catch {
              alert('Audio export failed. Try fewer repeats, or check your connection for the sounds.')
            } finally {
              setExporting('')
            }
          }}
        >
          {exporting || 'Export audio'}
        </button>
        <button className="btn" onClick={() => download(renderMidi(song, settings), `${song.title}.mid`)}>
          Export MIDI
        </button>
      </div>
    </div>
  )
}
