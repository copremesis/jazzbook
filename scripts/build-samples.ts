// Builds the instrument and drum samples in public/samples (needs ffmpeg).
//   piano:   Salamander Grand Piano by Alexander Holm (CC BY 3.0), via the Tone.js mirror
//   others:  MusyngKite soundfont (CC BY-SA 3.0), rendered by gleitz/midi-js-soundfonts
//   kit:     Virtuosity Drums by Versilian Studios and Karoryfer Samples (CC0)
//   sticks:  "Drumsticks small room" by voxlab on Freesound (CC0), the HQ previews
// Every 3rd semitone is kept; the player pitch-shifts the notes between.
// Usage: bun scripts/build-samples.ts [--force]   (existing files are kept unless --force)
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { KIT, kitFile, sourcePath } from '../src/audio/kit'

const force = process.argv.includes('--force')
const CACHE = '/tmp/jazzbook-sample-cache'
mkdirSync(CACHE, { recursive: true })

const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const SALAMANDER = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B']
const octave = (m: number) => Math.floor(m / 12) - 1
const db = (x: number) => Math.pow(10, x / 20)

function ffmpeg(args: string[]) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`ffmpeg ${args.join(' ')}\n${r.stderr}`)
}

async function download(url: string, file: string) {
  if (existsSync(file)) return file
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url} ${r.status}`)
  writeFileSync(file, new Uint8Array(await r.arrayBuffer()))
  return file
}

/** trim leading silence, keep `len` seconds with a fade at the end (default: the last third), encode mp3 */
function encode(inputs: [string, number][], out: string, len: number, opts: { mono?: boolean; kbps: number; gain?: number; fade?: number }) {
  const n = inputs.length
  const pre = inputs.map((_, i) => `[${i}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=${inputs[i][1]}[a${i}]`).join(';')
  const mix = n > 1 ? `${inputs.map((_, i) => `[a${i}]`).join('')}amix=inputs=${n}:normalize=0:duration=longest` : '[a0]anull'
  const fade = len - (opts.fade ?? len / 3)
  const chain = `${pre};${mix},silenceremove=start_periods=1:start_threshold=-55dB,atrim=0:${len},afade=t=out:st=${fade}:d=${len - fade},volume=${opts.gain ?? 1}[o]`
  ffmpeg([...inputs.flatMap(([f]) => ['-i', f]), '-filter_complex', chain, '-map', '[o]', '-ac', opts.mono ? '1' : '2', '-ar', '44100', '-b:a', `${opts.kbps}k`, out])
}

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  const queue = [...items]
  await Promise.all(Array.from({ length: n }, async () => {
    while (queue.length) await fn(queue.shift()!)
  }))
}

// ---------- piano ----------
async function piano() {
  const dir = 'public/samples/piano'
  if (force) rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const notes: number[] = []
  for (let m = 36; m <= 84; m += 3) notes.push(m)
  await pool(notes, 6, async (m) => {
    const out = `${dir}/${m}.mp3`
    if (existsSync(out)) return
    const name = SALAMANDER[m % 12] + octave(m)
    const src = await download(`https://tonejs.github.io/audio/salamander/${name}.mp3`, `${CACHE}/salamander-${name}.mp3`)
    encode([[src, 1]], out, 6, { kbps: 112, gain: db(-7.5) })
  })
  console.log('piano ok')
}

// ---------- MusyngKite instruments ----------
// the source notes last about 3.16 s; a very short fade at the end avoids a click;
// gain (dB) keeps each instrument about as loud as the old samples, so mixes keep their balance
const MUSYNG: Record<string, { gm: string; lo: number; hi: number; len: number; mono?: boolean; db: number }> = {
  epiano: { gm: 'electric_piano_1', lo: 36, hi: 84, len: 3.2, db: 4 },
  guitar: { gm: 'acoustic_guitar_nylon', lo: 40, hi: 76, len: 3.2, db: 8.5 },
  bass: { gm: 'acoustic_bass', lo: 24, hi: 60, len: 3.2, mono: true, db: 1 },
  ebass: { gm: 'electric_bass_finger', lo: 24, hi: 60, len: 3.2, mono: true, db: -4.5 },
  strings: { gm: 'string_ensemble_1', lo: 36, hi: 84, len: 3.2, db: -3 },
  vibes: { gm: 'vibraphone', lo: 48, hi: 84, len: 3.2, db: 4.5 },
  organ: { gm: 'drawbar_organ', lo: 36, hi: 84, len: 3.2, db: 0 },
}

async function musyng() {
  for (const [key, d] of Object.entries(MUSYNG)) {
    const dir = `public/samples/${key}`
    if (force) rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
    const js = await download(`https://gleitz.github.io/midi-js-soundfonts/MusyngKite/${d.gm}-mp3.js`, `${CACHE}/musyng-${d.gm}.js`)
    const text = await Bun.file(js).text()
    const notes: number[] = []
    for (let m = d.lo; m <= d.hi; m += 3) notes.push(m)
    await pool(notes, 6, async (m) => {
      const out = `${dir}/${m}.mp3`
      if (existsSync(out)) return
      const name = FLATS[m % 12] + octave(m)
      const hit = text.match(new RegExp(`"${name}":\\s*"data:audio/mp[a-z0-9]*;base64,([^"]+)"`))
      if (!hit) throw new Error(`${d.gm} has no ${name}`)
      const src = `${CACHE}/musyng-${d.gm}-${name}.mp3`
      if (!existsSync(src)) writeFileSync(src, Buffer.from(hit[1], 'base64'))
      encode([[src, 1]], out, d.len, { kbps: d.mono ? 80 : 96, mono: d.mono, gain: db(d.db), fade: 0.12 })
    })
    console.log(key, 'ok')
  }
}

// ---------- drum kit ----------
/** mean loudness (dB) of the hit itself, the first 80 ms */
function loudness(file: string): number {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'atrim=0:0.08,volumedetect', '-f', 'null', '-'], { encoding: 'utf8' })
  const m = r.stderr.match(/mean_volume: (-?[\d.]+) dB/)
  if (!m) throw new Error(`no loudness for ${file}`)
  return Number(m[1])
}

async function kit() {
  const dir = 'public/samples/kit'
  if (force) rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const RAW = 'https://raw.githubusercontent.com/sfzinstruments/virtuosity_drums/master/'
  for (const [drum, p] of Object.entries(KIT)) {
    if (p!.layers.every((names, layer) => names.every((_, rr) => existsSync(`public${kitFile(drum, layer, rr)}`)))) continue
    // mix each hit, then bring every layer to the hardest one's level, so velocity
    // (not the choice of recording) sets how loud a hit is
    const hits: { layer: number; rr: number; wav: string; db: number }[] = []
    await pool(p!.layers.flatMap((names, layer) => names.map((name, rr) => ({ name, layer, rr }))), 6, async ({ name, layer, rr }) => {
      const inputs: [string, number][] = []
      for (const [mic, level] of p!.mics) {
        const path = sourcePath(p!, mic, name)
        const url = path.startsWith('https://') ? path : RAW + encodeURI(path)
        inputs.push([await download(url, `${CACHE}/vd-${path.replace(/^https:\/\/[^/]+\//, '').replace(/[/ ]/g, '_')}`), level])
      }
      const wav = `${CACHE}/hit-${drum}-${layer}-${rr}.wav`
      encode(inputs, wav, p!.len, { kbps: 0 })
      hits.push({ layer, rr, wav, db: loudness(wav) })
    })
    const L = p!.layers.length
    const top = hits.filter((h) => h.layer === L - 1)
    const topDb = top.reduce((a, h) => a + h.db, 0) / top.length
    for (const h of hits) {
      ffmpeg(['-i', h.wav, '-af', `volume=${(topDb - h.db).toFixed(2)}dB`, '-ar', '44100', '-b:a', '112k', `public${kitFile(drum, h.layer, h.rr)}`])
    }
  }
  console.log('kit ok')
}

const only = process.argv.slice(2).filter((a) => !a.startsWith('--'))
if (!only.length || only.includes('piano')) await piano()
if (!only.length || only.includes('musyng')) await musyng()
if (!only.length || only.includes('kit')) await kit()
