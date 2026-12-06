import { useEffect, useState, type CSSProperties } from 'react'
import { CLICK_SOUNDS, type ClickSound } from '../audio/drums'
import { effectiveTempo, INSTRUMENTS, player, RANDOM_KEY, renderMidi, renderWav, resolveStyle, type PlaySettings, type Visual } from '../audio/engine'
import { STYLES, styleFor, type Track } from '../audio/styles'
import { MAJOR_KEYS, MINOR_KEYS, keyRoot, transposeKey } from '../lib/chords'
import type { Song } from '../lib/ireal'
import { RecordControls } from './Record'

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

/** Slider whose filled part is drawn in the accent color, like a native macOS slider. */
function Range({ value, min = 0, max = 1, step = 0.01, onChange, label }: { value: number; min?: number; max?: number; step?: number; onChange: (v: number) => void; label: string }) {
  const p = ((value - min) / (max - min)) * 100
  return (
    <input
      type="range"
      className="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={label}
      style={{ '--p': `${Math.max(0, Math.min(100, p))}%` } as CSSProperties}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  )
}

/** Small up/down arrows next to a number, like a macOS stepper. */
function UpDown({ onUp, onDown, up, down }: { onUp: () => void; onDown: () => void; up: string; down: string }) {
  return (
    <span className="updown">
      <button onClick={onUp} aria-label={up}>
        <svg viewBox="0 0 12 8">
          <path d="M2 6.5 6 2.5l4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button onClick={onDown} aria-label={down}>
        <svg viewBox="0 0 12 8">
          <path d="M2 1.5 6 5.5l4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </span>
  )
}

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
  { v: RANDOM_KEY, n: 'Random key' },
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
        <button className="tp-stop" onClick={onStop} disabled={!playing} aria-label="Stop">
          <svg viewBox="0 0 24 24">
            <rect x="5" y="5" width="14" height="14" rx="2" />
          </svg>
        </button>
        <button className={`tp-play${playing ? ' on' : ''}`} onClick={playing ? onStop : onPlay} aria-label={playing ? 'Stop' : 'Play'}>
          {loading ? (
            <span className="spinner" />
          ) : playing ? (
            <svg viewBox="0 0 24 24">
              <rect x="5" y="5" width="14" height="14" rx="2" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24">
              <path d="M6 3.5v17l15-8.5z" />
            </svg>
          )}
        </button>
        <div className="chorus-info">{playing && visual ? (visual.intro ? 'Intro' : visual.order < 0 ? `Count-in ${visual.beat + 1}` : visual.loop ? `Loop ${visual.chorus + 1}` : `Chorus ${visual.chorus + 1}${settings.repeats ? `/${settings.repeats}` : ''}${visual.trade ? ' · Drums' : ''}`) : ''}</div>
        <RecordControls song={song} settings={settings} onPlay={onPlay} />
      </div>
      <div className="steppers">
        <div className="stepper">
          <span className="stepper-value">
            <b title={settings.repeats ? undefined : 'Until stopped'}>{settings.repeats || '∞'}</b>
            {/* past 99 (or one more than you need) it plays until stopped */}
            <UpDown
              up="More repeats"
              down="Fewer repeats"
              onUp={() => onChange({ repeats: settings.repeats && settings.repeats < 99 ? settings.repeats + 1 : 0 }, true)}
              onDown={() => onChange({ repeats: settings.repeats ? Math.max(1, settings.repeats - 1) : 99 }, true)}
            />
          </span>
          <small>Repeats</small>
        </div>
        <div className="stepper">
          <span className="stepper-value">
            <TempoInput value={shownTempo} onCommit={(v) => onChange({ tempo: v }, true)} />
            <UpDown up="Faster" down="Slower" onUp={() => onChange({ tempo: Math.min(400, tempo + 5) }, true)} onDown={() => onChange({ tempo: Math.max(20, tempo - 5) }, true)} />
          </span>
          <small>Tempo</small>
        </div>
        <label className="stepper">
          <select
            value={keys.find((k) => keyRoot(k).pc === keyRoot(key).pc) ?? ''}
            onChange={(e) => {
              const target = e.target.value
              let d = (keyRoot(target).pc - keyRoot(song.key || 'C').pc + 12) % 12
              if (d > 6) d -= 12
              onChange({ transpose: d }, true)
            }}
            aria-label="Key"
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
  const songStyle = styleFor(song.groove, song.style)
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
  const transposeName = PRACTICE_TRANSPOSE.find((p) => p.v === settings.practiceTranspose)?.n ?? 'Off'
  return (
    <div className="player">
      <Transport {...props} />
      <label className="style-pick">
        <select
          value={settings.style || ''}
          onChange={(e) => onChange({ style: e.target.value, instruments: { chords: '', pad: '', bass: '', drums: settings.instruments.drums === 'off' ? 'off' : '' } }, true)}
        >
          <optgroup label="Song default">
            <option value="">
              {songStyle.group} - {songStyle.name}
            </option>
          </optgroup>
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {STYLES.filter((s) => s.group === g).map((s) => (
                <option key={s.id} value={s.id}>
                  {g} - {s.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <small>{settings.style ? 'Style' : 'Style (song default)'}</small>
      </label>
      <div className="seg">
        <span>Bar Length</span>
        <div className="seg-group">
          {([0.5, 1, 2] as const).map((b) => (
            <button key={b} className={settings.barLength === b ? 'on' : ''} onClick={() => onChange({ barLength: b }, true)}>
              {b === 0.5 ? 'Half' : b === 1 ? 'Normal' : 'Double'}
            </button>
          ))}
        </div>
      </div>
      <div className="seg" title="How often the piano plays in the swing styles">
        <span>Comping</span>
        <div className="seg-group">
          {(['sparse', 'normal', 'busy'] as const).map((c) => (
            <button key={c} className={settings.comping === c ? 'on' : ''} onClick={() => onChange({ comping: c }, true)}>
              {c[0].toUpperCase() + c.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <hr />
      <div className="volume">
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
          <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <Range label="Volume" value={settings.master} onChange={(v) => onChange({ master: v }, false)} />
      </div>
      <small className="under">Volume</small>
      {TRACKS.map((t) => (
        <div className={`mixer-row${instFor(t.id) === 'off' ? ' off' : ''}`} key={t.id}>
          <select className="popup" value={instFor(t.id)} onChange={(e) => onChange({ instruments: { ...settings.instruments, [t.id]: e.target.value } }, true)} aria-label={t.name}>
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
          <Range label={`${t.name} volume`} value={settings.volumes[t.id]} onChange={(v) => onChange({ volumes: { ...settings.volumes, [t.id]: v } }, false)} />
        </div>
      ))}
      <div className="slider-row">
        <span>Reverb:</span>
        <Range label="Reverb" max={0.8} value={settings.reverb} onChange={(v) => onChange({ reverb: v }, false)} />
      </div>
      <button
        className="btn small center"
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
        Reset Instruments
      </button>
      <div className="checks">
        <label className="check">
          <input type="checkbox" checked={settings.rich} onChange={(e) => onChange({ rich: e.target.checked }, true)} />
          Embellished Chords
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.metronome} onChange={(e) => onChange({ metronome: e.target.checked }, true)} />
          Metronome Click
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.repeats === 0} onChange={(e) => onChange({ repeats: e.target.checked ? 0 : 3 }, true)} />
          Play Until Stopped
        </label>
      </div>
      <hr />
      <div className="checks">
        <label className="check" title="A lighter first chorus, solos that build, the last head and a final chord">
          <input type="checkbox" checked={settings.arrange} onChange={(e) => onChange({ arrange: e.target.checked }, true)} />
          Band Arrangement
        </label>
        <label className="check" title="The band plays the last four bars in before the head">
          <input type="checkbox" checked={settings.intro} onChange={(e) => onChange({ intro: e.target.checked }, false)} />
          Intro
        </label>
        <label className="check" title="Four bars you, four bars drums, in the chorus before the last head">
          <input type="checkbox" checked={settings.trade4} disabled={!settings.arrange} onChange={(e) => onChange({ trade4: e.target.checked }, true)} />
          Trade Fours with Drums
        </label>
        <label className="check" title="In swing, the bass plays half notes through the head and walks from the solos">
          <input type="checkbox" checked={settings.twoFeel} disabled={!settings.arrange} onChange={(e) => onChange({ twoFeel: e.target.checked }, true)} />
          Head in Two
        </label>
      </div>
      <hr />
      <div className="slider-block">
        <span>Practice Tempo: {settings.practiceTempo ? `+${settings.practiceTempo} bpm each chorus` : 'Off'}</span>
        <Range label="Practice tempo" min={0} max={20} step={1} value={settings.practiceTempo} onChange={(v) => onChange({ practiceTempo: v }, true)} />
        <span className="ticks" aria-hidden>
          {Array.from({ length: 21 }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      </div>
      <div className="slider-block">
        <span>Practice Transposition: {transposeName}</span>
        <select className="popup" value={settings.practiceTranspose} onChange={(e) => onChange({ practiceTranspose: Number(e.target.value) }, true)} aria-label="Practice transposition">
          {PRACTICE_TRANSPOSE.map((p) => (
            <option key={p.v} value={p.v}>
              {p.v ? `${p.n} each chorus` : p.n}
            </option>
          ))}
        </select>
      </div>
      <hr />
      <div className="form-row">
        <span>Count-In Duration:</span>
        <select className="popup" value={settings.countIn} onChange={(e) => onChange({ countIn: e.target.value as PlaySettings['countIn'] }, false)} aria-label="Count-in duration">
          <option value="off">Off</option>
          <option value="1">1 bar</option>
          <option value="2">2 bars</option>
        </select>
      </div>
      <div className="slider-row">
        <span>Count-In Volume:</span>
        <Range label="Count-in volume" value={settings.countInVolume} onChange={(v) => onChange({ countInVolume: v }, false)} />
      </div>
      <div className="two">
        <label className="field">
          <select className="popup" value={settings.click1} onChange={(e) => onChange({ click1: e.target.value as ClickSound }, false)}>
            {CLICK_SOUNDS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <small>Click 1</small>
        </label>
        <label className="field">
          <select className="popup" value={settings.click2} onChange={(e) => onChange({ click2: e.target.value as ClickSound }, false)}>
            {CLICK_SOUNDS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <small>Click 2</small>
        </label>
      </div>
      <hr />
      <div className="two">
        <button
          className="btn small"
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
          {exporting || 'Export Audio'}
        </button>
        <button className="btn small" onClick={() => download(renderMidi(song, settings), `${song.title}.mid`)}>
          Export MIDI
        </button>
      </div>
    </div>
  )
}
