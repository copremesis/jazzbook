// bun scripts/score-swing.ts [checkout to score]
// Rebuild the aggregate reference from locally aligned, beat-relative transcriptions:
// bun scripts/score-swing.ts --summarize /path/to/aligned-clips.json
// The reference piano chords group MIDI attacks within 65 ms. Bass uses the stable pitch
// between attacks on the beat grid. Align form starts against pitch classes on chord changes.
// The Just Friends arrangement differs from the chart, so it only contributes piano
// timing, register and voicing shape, and bass register. Pedal sections leave out walk metrics.
import { resolve } from 'node:path'
import type { Song } from '../src/lib/ireal'

type Piano = { t: number; d: number; notes: number[]; v: number }
type Bass = { t: number; midi: number }
type Harmony = { beat: number; root: number; bass: number; quality: string }
type Bar = { chords: Harmony[]; hits: Piano[]; bass: Bass[] }
type Passage = {
  recording: string
  title: string
  bpm: number
  transpose?: number
  head?: boolean
  piano?: boolean
  walking?: boolean
  startBar?: number
}
type Histogram = Record<string, number[]>
type Reference = Passage & { count: number; histograms: Histogram }

const pc = (n: number) => ((n % 12) + 12) % 12
const bin = (n: number, edges: number[]) => edges.filter((edge) => n >= edge).length
const step = (a: number, b: number) => bin(Math.abs(a - b), [1, 2, 3, 5, 8])
const mean = (xs: number[]) => xs.reduce((total, x) => total + x, 0) / xs.length
const median = (xs: number[]) => {
  const sorted = xs.sort((a, b) => a - b)
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
}
const phase = (t: number, bpm: number) => {
  const ratio = bpm > 220 ? .58 : bpm > 160 ? .62 : .66
  const b = Math.floor(t)
  const frac = t - b
  const slot = frac < ratio / 2 ? b * 2 : frac < (1 + ratio) / 2 ? b * 2 + 1 : (b + 1) * 2
  return (slot + 8) % 8
}
const quality = (q: string) => q.startsWith('h') ? 'half-dim' :
  q.startsWith('-') ? 'minor' : q.startsWith('^') || q.startsWith('6') ? 'major' :
    /^([79]|1[13])/.test(q) ? 'dominant' : 'other'

function summarize(clip: Passage, bars: Bar[]): Histogram {
  const h: Histogram = {}
  const inc = (key: string, i: number) => {
    const xs = h[key] ??= []
    xs[i] = (xs[i] ?? 0) + 1
  }
  let previousTop: number | undefined
  let previousBass: number | undefined
  let previousHarmony: Harmony | undefined
  for (const [i, bar] of bars.entries()) {
    if (clip.piano !== false) {
      inc('Hits per bar', Math.min(5, bar.hits.length))
      for (const hit of bar.hits) {
        const low = Math.min(...hit.notes)
        const high = Math.max(...hit.notes)
        inc('Hit placement', phase(hit.t, clip.bpm))
        inc('Hit duration', bin(hit.d, [.18, .32, .6, 1, 1.7]))
        inc('Notes per hit', Math.min(6, hit.notes.length))
        inc('Voicing spread', bin(high - low, [6, 10, 14, 18, 24]))
        inc('Velocity', bin(hit.v, [.30, .40, .50, .60]))
        if (previousTop !== undefined) inc('Top voice motion', step(previousTop, high))
        const c = bars[i + 1]?.chords[0] && hit.t >= 3.49
          ? bars[i + 1].chords[0]
          : bar.chords.findLast((c) => c.beat <= hit.t + .43) ?? previousHarmony
        for (const note of hit.notes) {
          inc('Piano register', bin(note, [48, 54, 60, 66, 72, 78]))
          if (c) inc(`Chord intervals: ${quality(c.quality)}`, pc(note - c.root))
        }
        previousTop = high
      }
    }
    for (const note of bar.bass) {
      const b = Math.round(note.t)
      if (Math.abs(note.t - b) > .20) continue
      inc('Bass register', bin(note.midi, [33, 37, 41, 45, 49]))
      if (clip.walking !== false && previousBass !== undefined) {
        inc('Bass motion', step(previousBass, note.midi))
        const landed = bar.chords.find((c) => c.beat === b)
        if (landed && pc(note.midi) === landed.bass && (b > 0 || previousHarmony)) {
          inc('Bass approach to a root', step(previousBass, note.midi))
        }
      }
      previousBass = note.midi
    }
    previousHarmony = bar.chords.at(-1)
  }
  return Object.fromEntries(Object.entries(h).sort().map(([name, xs]) => [
    name, Array.from(xs, (n) => n ?? 0),
  ]))
}

if (Bun.argv[2] === '--summarize') {
  const clips = await Bun.file(Bun.argv[3]).json() as (Passage & { bars: Bar[] })[]
  console.log(JSON.stringify(clips.map(({ bars, ...clip }) => ({
    ...clip, count: bars.length, histograms: summarize(clip, bars),
  }))))
  process.exit()
}

const checkout = resolve(Bun.argv[2] ?? new URL('..', import.meta.url).pathname)
const { buildPerformance, DEFAULT_SETTINGS } = await import(resolve(checkout, 'src/audio/engine.ts')) as typeof import('../src/audio/engine')
const { resolvedChords } = await import(resolve(checkout, 'src/lib/chart.ts')) as typeof import('../src/lib/chart')
const { pitchClass, bassNote, transposeChord } = await import(resolve(checkout, 'src/lib/chords.ts')) as typeof import('../src/lib/chords')
const { songs } = await Bun.file(resolve(checkout, 'public/data/library.json')).json() as {
  songs: [string, string, string, string, number, string, string, number, number, string][]
}
const library: Song[] = songs.map(([title, composer, style, key, transpose, music, groove, bpm, repeats, id]) => ({
  title, composer, style, key, transpose, music, groove, bpm, repeats, id,
}))

function generate(ref: Reference): Bar[] {
  const song = library.find((s) => s.title === ref.title)
  if (!song) throw new Error(`Missing chart for ${ref.title}`)
  const perf = buildPerformance(song, {
    ...DEFAULT_SETTINGS, countIn: 'off', style: 'Jazz-Medium Swing', repeats: 4,
    tempo: ref.bpm, transpose: ref.transpose ?? 0,
  })
  const starts = perf.visuals.filter((v) => v.beat === 0 && v.order >= 0)
  const first = starts.findIndex((v) => v.chorus === (ref.head ? 0 : 1)) + (ref.startBar ?? 0)
  const notes = perf.events.filter((e) => e.kind === 'note')
  const aligned = Object.hasOwn(ref.histograms, 'Bass approach to a root')
    || Object.keys(ref.histograms).some((k) => k.startsWith('Chord intervals:'))
  return starts.slice(first, first + ref.count).map((v, i) => {
    const beat = 60 / v.tempo
    const end = starts[first + i + 1]?.time ?? v.time + 4 * beat
    const chords = aligned ? resolvedChords(perf.measures, v.measure).flatMap(({ chord, beat }) => {
      if (!chord || chord.root === 'W') return []
      const c = transposeChord(chord, v.transpose, false)
      return [{ beat, root: pitchClass(c.root), bass: pc(bassNote(c)), quality: c.quality }]
    }) : []
    const groups: (typeof notes)[] = []
    const bass: Bass[] = []
    for (const e of notes) {
      if (e.time < v.time - .001 || e.time >= end - .001) continue
      const t = (e.time - v.time) / beat
      if (e.track === 'bass') bass.push({ t, midi: e.midi })
      if (e.track !== 'chords') continue
      const group = groups.at(-1)
      if (group && e.time - group[0].time <= .065) group.push(e)
      else groups.push([e])
    }
    const hits: Piano[] = groups.map((group) => ({
      t: (median(group.map((e) => e.time)) - v.time) / beat,
      d: median(group.map((e) => e.dur)) / beat,
      notes: [...new Set(group.map((e) => e.midi))],
      v: mean(group.map((e) => e.vel)),
    }))
    return { chords, hits, bass }
  })
}

// Total variation distance. Zero means identical proportions across the bins.
function distance(a: number[], b: number[]): number {
  const sum = (xs: number[]) => xs.reduce((total, x) => total + x, 0)
  const [na, nb] = [sum(a), sum(b)]
  if (!na || !nb) return na === nb ? 0 : 1
  let diff = 0
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff += Math.abs((a[i] ?? 0) / na - (b[i] ?? 0) / nb)
  return diff / 2
}

const refs = await Bun.file(new URL('swing-reference.json', import.meta.url)).json() as Reference[]
const metrics = new Map<string, number[]>()
for (const ref of refs) {
  const generated = summarize(ref, generate(ref))
  const scores = Object.entries(ref.histograms).map(([name, bins]) => {
    const score = distance(bins, generated[name] ?? [])
    const row = metrics.get(name) ?? []
    row.push(score)
    metrics.set(name, row)
    return score
  })
  console.log(`${ref.recording.padEnd(55)} ${mean(scores).toFixed(3)}`)
}
console.log('')
for (const [name, scores] of metrics) console.log(`${name.padEnd(30)} ${mean(scores).toFixed(3)}`)
console.log(`${'Mean distance'.padEnd(30)} ${mean([...metrics.values()].map(mean)).toFixed(3)}`)
