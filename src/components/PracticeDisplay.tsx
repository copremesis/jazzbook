import { memo, useEffect, useState } from 'react'
import { player } from '../audio/engine'
import { noteName, prettyNote, spellingUsesSharps, type Spelling } from '../lib/chords'
import { Keyboard } from './ChordDiagram'

const SILENCE = { chords: [] as number[], bass: null }

/** `shift`: semitones from concert pitch to the reader's written part (see TRANSPOSING) */
export const LiveVoicing = memo(function LiveVoicing({ playing, musicKey, spelling, shift = 0 }: { playing: boolean; musicKey: string; spelling: Spelling; shift?: number }) {
  const [notes, setNotes] = useState<NonNullable<ReturnType<typeof player.sounding>>>(SILENCE)
  useEffect(() => {
    if (!playing) return
    let frame: number
    let previous = ''
    const update = () => {
      const current = player.sounding() ?? SILENCE
      const signature = `${current.chords.join(',')}/${current.bass ?? ''}`
      if (signature !== previous) {
        previous = signature
        setNotes(current)
      }
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [playing])

  const sounding = playing ? notes : SILENCE
  const chords = shift ? sounding.chords.map((n) => n + shift) : sounding.chords
  const bass = sounding.bass === null ? null : sounding.bass + shift
  const sharps = spellingUsesSharps(musicKey, spelling)
  const name = (midi: number) => prettyNote(noteName(midi, sharps)) + (Math.floor(midi / 12) - 1)
  return (
    <section className="live-voicing" aria-label="Live voicing">
      <div className="voicing-notes">
        <span><b>Chords</b> {chords.length ? chords.map(name).join(' ') : <i className="none">–</i>}</span>
        <span className="voicing-bass"><b>Bass</b> {bass === null ? <i className="none">–</i> : name(bass)}</span>
      </div>
      <Keyboard chords={chords} bass={bass} lo={24} hi={84 + shift} />
    </section>
  )
})

export function SectionCue() {
  const [section, setSection] = useState<string | null>(null)
  useEffect(() => {
    let frame: number
    let previous: string | null = null
    const update = () => {
      const next = player.upcomingSection()
      if (next !== previous) {
        setSection(next)
        previous = next
      }
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [])
  if (!section) return null
  return (
    <div className="section-cue-anchor">
      <div className="section-cue">Next <b>{section === 'i' ? 'Intro' : section === 'v' ? 'Verse' : section}</b></div>
    </div>
  )
}
