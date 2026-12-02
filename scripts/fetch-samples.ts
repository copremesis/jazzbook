// Downloads a small subset of FluidR3_GM samples (CC BY 3.0, rendered by
// gleitz/midi-js-soundfonts) into public/samples. Every 3rd semitone; the
// player pitch-shifts the rest.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs'

const BASE = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM'
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const name = (m: number) => NAMES[m % 12] + (Math.floor(m / 12) - 1)

const INSTRUMENTS: Record<string, [string, number, number]> = {
  piano: ['acoustic_grand_piano', 36, 84],
  epiano: ['electric_piano_1', 36, 84],
  guitar: ['acoustic_guitar_nylon', 40, 76],
  bass: ['acoustic_bass', 24, 60],
  ebass: ['electric_bass_finger', 24, 60],
  strings: ['string_ensemble_1', 36, 84],
  vibes: ['vibraphone', 48, 84],
  organ: ['drawbar_organ', 36, 84],
}

for (const [key, [gm, lo, hi]] of Object.entries(INSTRUMENTS)) {
  mkdirSync(`public/samples/${key}`, { recursive: true })
  const jobs: Promise<void>[] = []
  for (let m = lo; m <= hi; m += 3) {
    const out = `public/samples/${key}/${m}.mp3`
    if (existsSync(out)) continue
    jobs.push(
      fetch(`${BASE}/${gm}-mp3/${name(m)}.mp3`).then(async (r) => {
        if (!r.ok) throw new Error(`${gm} ${name(m)} ${r.status}`)
        writeFileSync(out, new Uint8Array(await r.arrayBuffer()))
      }),
    )
  }
  await Promise.all(jobs)
  console.log(key, 'ok')
}
