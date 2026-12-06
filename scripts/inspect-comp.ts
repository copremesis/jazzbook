// Print what the band plays for the first bars of a song: bass line and comping voicings per bar.
// bun scripts/inspect-comp.ts "Autumn Leaves" [style id] [bars] [repeats] [intro,trade,detail]
import { buildPerformance, DEFAULT_SETTINGS } from '../src/audio/engine'
import { chordLabel } from '../src/lib/chords'
import { buildMeasures, parseMusic, resolvedChords } from '../src/lib/chart'

const [title = 'Autumn Leaves', style = '', bars = '16', repeats = '3', extra = ''] = process.argv.slice(2)
const lib = (await Bun.file(new URL('../public/data/library.json', import.meta.url)).json()) as { songs: (string | number)[][] }
const songs = lib.songs.map((r) => ({ id: r[9], title: r[0], composer: r[1], style: r[2], key: r[3], transpose: r[4], music: r[5], groove: r[6], bpm: r[7], repeats: r[8] })) as { title: string; music: string }[]
const song = songs.find((s) => s.title.toLowerCase().startsWith(title.toLowerCase()))
if (!song) throw new Error('no song ' + title)
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const nm = (n: number) => NAMES[n % 12] + (Math.floor(n / 12) - 1)
const perf = buildPerformance(song as never, { ...DEFAULT_SETTINGS, countIn: 'off', style, repeats: +repeats, barLength: (Number(process.env.BAR) || 1) as never, rich: !!process.env.RICH, comping: (process.env.COMP || 'normal') as never, intro: extra.includes('intro'), trade4: extra.includes('trade') })
const measures = buildMeasures(parseMusic(song.music))
const starts = perf.visuals.filter((v) => v.beat === 0 && (v.order >= 0 || v.intro))
console.log(song.title, '|', perf.style.name, '| tempo', starts[0].tempo)
for (let i = 0; i < Math.min(+bars, starts.length); i++) {
  const t0 = starts[i].time
  const t1 = starts[i + 1]?.time ?? Infinity
  const spb = 60 / starts[i].tempo
  const evs = perf.events.filter((e) => e.kind === 'note' && e.time >= t0 - 0.02 && e.time < t1 - 0.02)
  const beat = (t: number) => ((t - t0) / spb + 1).toFixed(2)
  const detail = (e: typeof evs[number]) => extra.includes('detail')
    ? ` (${(e.dur / spb).toFixed(2)} beats, v${Math.round(e.vel * 127)})`
    : ''
  const bass = evs.filter((e) => e.track === 'bass').map((e) => `${beat(e.time)}:${nm(e.midi)}${detail(e)}`).join(' ')
  // a rolled chord is one hit
  const hits = new Map<string, typeof evs>()
  let at = -1
  for (const e of evs.filter((e) => e.track === 'chords')) {
    if (e.time - at > 0.04) at = e.time
    hits.set(beat(at), [...(hits.get(beat(at)) ?? []), e])
  }
  const chords = resolvedChords(measures, starts[i].measure).map((c) => (c.chord ? chordLabel(c.chord) : 'NC')).join(' ')
  const drums = perf.events.filter((e) => e.kind === 'drum' && e.time >= t0 - 0.02 && e.time < t1 - 0.02 && !['ride', 'hatFoot', 'brush'].includes((e as { drum: string }).drum) && !(e as { drum: string; vel: number }).drum.startsWith('kick') || false) as { time: number; drum: string; vel: number }[]
  const tag = starts[i].intro ? 'I' : starts[i].trade ? 'T' : String(starts[i].chorus + 1)
  console.log(`${tag} ${String(i + 1).padStart(3)} ${chords.padEnd(16)} bass ${bass}`)
  if (process.env.DRUMS) console.log(`   ${''.padEnd(16)} drum ${drums.filter((d) => d.vel > 0.2).map((d) => `${beat(d.time)}:${d.drum}`).join(' ')}`)
  console.log(`   ${''.padEnd(16)} comp ${[...hits].map(([k, v]) =>
    `${k}:[${v.map((e) => e.midi).sort((a, b) => a - b).map(nm).join(' ')}]${detail(v[0])}`,
  ).join(' ')}`)
}
