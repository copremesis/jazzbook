// The built-in "Exercises" playlist: practice charts written for Jazzbook from standard jazz
// teaching material (generic progressions, our own charts). Written in the editor's plain-text
// chart format and turned into library rows by scripts/build-data.ts.
import { noteName, pitchClass, useSharps } from '../lib/chords'

export interface Exercise {
  title: string
  /** style id from src/audio/styles.ts */
  groove: string
  /** the style's display name */
  style: string
  key: string // 'C', 'C-' for minor
  /** time signature of every bar ('44', '34', '54', '74', '78', '12' = 12/8) */
  time: string
  /** bars in one chorus, after repeats and endings */
  bars: number
  chart: string
}

export const EXERCISE_COMPOSER = 'Exercise'

const S = {
  afro: ['Jazz-Afro 12/8', 'Afro 12/8'],
  ballad: ['Jazz-Ballad Swing', 'Ballad Swing'],
  medium: ['Jazz-Medium Swing', 'Medium Swing'],
  mediumUp: ['Jazz-Medium Up Swing', 'Medium Up Swing'],
  up: ['Jazz-Up Tempo Swing', 'Up Tempo Swing'],
  waltz: ['Jazz-Waltz', 'Jazz Waltz'],
  bossa: ['Jazz-Bossa Nova', 'Bossa Nova'],
  even8: ['Jazz-Even 8ths', 'Even 8ths'],
  shuffle: ['Jazz-Shuffle', 'Shuffle'],
  samba: ['Latin-Brazil: Samba', 'Samba'],
} as const

const ex = (title: string, style: keyof typeof S, key: string, time: string, bars: number, chart: string): Exercise => ({
  title,
  groove: S[style][0],
  style: S[style][1],
  key,
  time,
  bars,
  chart: chart.trim(),
})

/** a note `semis` above `root`, spelled with sharps or flats */
const up = (root: string, semis: number, sharps: boolean) => noteName(pitchClass(root) + semis, sharps)

/** the same bars in every key: `bars(key, nextKey)`, `perLine` keys to a line, a section letter where `sectionAt` says */
function perKey(keys: string[], bars: (key: string, next: string) => string, perLine: number, sectionAt: number[] = [0]): string {
  const lines: string[] = []
  keys.forEach((k, i) => {
    const mark = sectionAt.includes(i) ? `[${String.fromCharCode(65 + sectionAt.indexOf(i))}] ` : ''
    const part = mark + bars(k, keys[(i + 1) % keys.length])
    if (i % perLine === 0) lines.push(part)
    else lines[lines.length - 1] += ' ' + part
  })
  return lines.join('\n').replace(/ \|$/, ' |]')
}

// tonics a whole step apart, then the other whole-tone set a half step lower
const WHOLE_STEPS = ['C', 'Bb', 'Ab', 'Gb', 'E', 'D', 'Db', 'B', 'A', 'G', 'F', 'Eb']
// around the cycle of fourths
const CYCLE = ['C', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'B', 'E', 'A', 'D', 'G']
const MINOR_CYCLE = ['C', 'F', 'Bb', 'Eb', 'Ab', 'C#', 'F#', 'B', 'E', 'A', 'D', 'G']
const CHROMATIC_DOWN = ['C', 'B', 'Bb', 'A', 'Ab', 'G', 'Gb', 'F', 'E', 'Eb', 'D', 'Db']
const sharpMinor = (k: string) => ['C#', 'F#', 'B', 'E'].includes(k)

export const EXERCISES: Exercise[] = [
  ex('Afro 1', 'afro', 'D-', '12', 16, `
[A] 12/8 Dm7 | % | Dm7 | % |
Bbmaj7 | % | A7alt | % ||
[B] Gm7 | % | Dm7 | % |
Eø7 | A7b9 | Dm7 | A7alt |]
`),
  ex('Afro 2', 'afro', 'C-', '12', 16, `
[A] 12/8 Cm9 | % | Dbmaj7#11 | % |
Cm9 | % | Dbmaj7#11 | G7alt ||
[B] Fm7 | Bb7 | Ebmaj7 | Abmaj7 |
Dø7 | G7alt | Cm9 | G7alt |]
`),
  // I-vi-ii-V and iii-VI-ii-V, the minor iv, a backdoor bVII7 and a passing diminished
  ex('Ballad 1', 'ballad', 'Eb', '44', 16, `
[A] Ebmaj7 Cm7 | Fm7 Bb7 | Gm7 C7b9 | Fm7 Bb7 |
Ebmaj7 Eb7 | Abmaj7 Abm6 | Gm7 C7b9 | Fm7 Bb7 ||
[A] Ebmaj7 Cm7 | Fm7 Bb7 | Bbm7 Eb7 | Abmaj7 Db7 |
Ebmaj7/G Gbo7 | Fm7 Bb7 | Ebmaj7 Cm7 | Fm7 Bb7 |]
`),
  // AABA with first and second endings; the bridge drops through Eb, Db and B
  ex('Ballad 2', 'ballad', 'Bb', '44', 32, `
{[A] Bbmaj7 G7b9 | Cm7 F7 | Dm7 Dbo7 | Cm7 F7 |
Fm7 Bb7 | Ebmaj7 Ab7 | 1. Dm7 G7b9 | Cm7 F7 } 2. Cm7 F7 | Bbmaj7 ||
[B] Fm7 Bb7 | Ebmaj7 | Ebm7 Ab7 | Dbmaj7 |
Dbm7 Gb7 | Bmaj7 | Cm7 | F7sus F7 ||
[A] Bbmaj7 G7b9 | Cm7 F7 | Dm7 Dbo7 | Cm7 F7 |
Fm7 Bb7 | Ebmaj7 Ab7 | Cm7 F7 | Bbmaj7 / Cm7 F7 |]
`),
  // minor line cliché, ii-V to the relative major and back
  ex('Ballad 3', 'ballad', 'C-', '44', 16, `
[A] Cm CmMaj7 | Cm7 Cm6 | Fm7 Bb7 | Ebmaj7 Abmaj7 |
Dø7 G7b9 | Cm CmMaj7 | Cm7 F7 | Dø7 G7b9 ||
[B] Fm FmMaj7 | Fm7 Fm6 | Dø7 G7b9 | Cm7 |
Abmaj7 | Dø7 G7b9 | Cm6 | Dø7 G7b9 |]
`),
  // descending ii-Vs from the IV chord down to the tonic, in the bebop way
  ex('Blues - Bird', 'mediumUp', 'F', '44', 12, `
[A] Fmaj7 | Eø7 A7b9 | Dm7 G7 | Cm7 F7 |
Bb7 | Bbm7 Eb7 | Am7 D7 | Abm7 Db7 |
Gm7 | C7 | Fmaj7 D7 | Gm7 C7 |]
`),
  // IV7 in bar 2, #IV diminished in bar 6, VI7 into the ii-V, I-VI-ii-V turnaround
  ex('Blues - Jazz', 'mediumUp', 'Bb', '44', 12, `
[A] Bb7 | Eb7 | Bb7 | Fm7 Bb7 |
Eb7 | Eo7 | Bb7 | Dm7 G7 |
Cm7 | F7 | Bb7 G7 | Cm7 F7 |]
`),
  // ii-V into the iv chord, bVI7 to V7 in bars 9 and 10
  ex('Blues - Minor', 'medium', 'C-', '44', 12, `
[A] Cm7 | Fm7 | Cm7 | Gø7 C7b9 |
Fm7 | % | Cm7 | % |
Ab7 | G7alt | Cm7 | Dø7 G7alt |]
`),
  // the minor blues stretched to 24 bars of 3/4
  ex('Blues - Minor Waltz', 'waltz', 'D-', '34', 24, `
[A] 3/4 Dm7 | % | Gm7 | % |
Dm7 | % | Aø7 | D7b9 |
[B] Gm7 | % | Gm7 | % |
Dm7 | % | Dm7 | % |
[C] Bb7 | % | A7alt | % |
Dm7 | Bb7 | Eø7 | A7alt |]
`),
  // three chords: I, IV and V
  ex('Blues - Simple', 'shuffle', 'G', '44', 12, `
[A] G7 | % | G7 | % |
C7 | % | G7 | % |
D7 | C7 | G7 | D7 |]
`),
  // sus chords all the way, with a bII sus turnaround
  ex('Blues - Sus', 'even8', 'F', '44', 12, `
[A] F7sus | % | F7sus | % |
Bb7sus | % | F7sus | % |
C7sus | Bb7sus | F7sus | Gb7sus |]
`),
  // the jazz blues stretched to 24 bars of 3/4
  ex('Blues - Waltz', 'waltz', 'F', '34', 24, `
[A] 3/4 F7 | % | Bb7 | % |
F7 | % | Cm7 | F7 |
[B] Bb7 | % | Bo7 | % |
F7 | % | Am7 | D7 |
[C] Gm7 | % | C7 | % |
F7 | D7 | Gm7 | C7 |]
`),
  ex('Bossa 1', 'bossa', 'C', '44', 16, `
[A] Cmaj7 | % | Dm7 | G7 |
Cmaj7 | % | Gm7 | C7 ||
[B] Fmaj7 | Fm6 | Em7 | A7b9 |
Dm7 | G7 | Cmaj7 | Dm7 G7 |]
`),
  // minor line cliché, then the bVI7 to V7
  ex('Bossa 2', 'bossa', 'D-', '44', 16, `
[A] Dm | DmMaj7 | Dm7 | Dm6 |
Gm7 | C7 | Fmaj7 | Bbmaj7 ||
[B] Eø7 | A7b9 | Dm7 | D7b9 |
Gm7 | Bb7#11 A7b9 | Dm6 | Eø7 A7b9 |]
`),
  // first and second endings, a bridge up a major third
  ex('Bossa 3', 'bossa', 'Eb', '44', 24, `
{[A] Ebmaj7 | % | Bbm7 | Eb7 |
Abmaj7 | Db7 | 1. Gm7 C7b9 | Fm7 Bb7 } 2. Fm7 Bb7 | Ebmaj7 ||
[B] Am7 | D7 | Gmaj7 | Gm7 C7 |
Fm7 | Bb7 | Ebmaj7 | Fm7 Bb7 |]
`),
  // dominant sevenths around the cycle of fourths, two bars each
  ex('Dominant 7 Workout', 'medium', 'C', '44', 24, perKey(CYCLE, (k) => `${k}7 | % |`, 2, [0, 6])),
  // Lydian dominants down in half steps, the way tritone subs move
  ex('Dominant 7#11 Workout', 'medium', 'C', '44', 24, perKey(CHROMATIC_DOWN, (k) => `${k}7#11 | % |`, 2, [0, 6])),
  // altered dominants around the cycle: each one resolves to the next
  ex('Dominant 7alt Workout', 'medium', 'C', '44', 24, perKey(CYCLE, (k) => `${k}7alt | % |`, 2, [0, 6])),
  ex('Even 8ths 1', 'even8', 'C', '44', 16, `
[A] Cmaj7 | Am7 | Dm7 | G7sus G7 |
Em7 | A7 | Dm7 | G7 ||
[B] Fmaj7 | Fm7 Bb7 | Em7 | A7 |
Dm7 | G7sus | Cmaj7 | Dm7 G7 |]
`),
  ex('Even 8ths 2', 'even8', 'A-', '44', 16, `
[A] Am9 | % | Fmaj7#11 | % |
Am9 | % | Bø7 | E7alt ||
[B] Dm9 | G13 | Cmaj7 | Fmaj7 |
Bø7 | E7alt | Am9 | E7alt |]
`),
  // major sevenths planing down, landing on a sus dominant
  ex('Even 8ths 3', 'even8', 'F', '44', 16, `
[A] Fmaj7 | Ebmaj7 | Dbmaj7 | C7sus |
Fmaj7 | Abmaj7 | Gbmaj7 | C7sus ||
[B] Bbmaj7 | Am7 | Gm7 | C7sus |
Dbmaj7 | C7sus | Fmaj7 | C7sus |]
`),
  ex('Fast Jazz 1', 'up', 'F', '44', 16, `
[A] Fmaj7 | % | Gm7 | C7 |
Fmaj7 | % | Cm7 | F7 ||
[B] Bbmaj7 | Bbm7 | Am7 | D7 |
Gm7 | C7 | Fmaj7 | Gm7 C7 |]
`),
  ex('Fast Jazz 2', 'up', 'Bb', '44', 32, `
{[A] Bbmaj7 | % | Cm7 | F7 |
Dm7 | G7 | 1. Cm7 | F7 } 2. Fm7 | Bb7 ||
[B] Ebmaj7 | % | Ebm7 | Ab7 |
Dm7 | G7 | Cm7 | F7 ||
[A] Bbmaj7 | % | Cm7 | F7 |
Dm7 G7 | Cm7 F7 | Bbmaj7 | Cm7 F7 |]
`),
  ex('Fast Jazz 3', 'up', 'C-', '44', 16, `
[A] Cm7 | % | Dø7 | G7alt |
Cm7 | % | Gø7 | C7b9 ||
[B] Fm7 | Bb7 | Ebmaj7 | Abmaj7 |
Dø7 | G7alt | Cm7 | Dø7 G7alt |]
`),
  // tonics a whole step apart, so each new ii is the old tonic made minor; a half step down halfway
  ex(
    'II-V-I in 12 Major Keys',
    'medium',
    'C',
    '44',
    48,
    perKey(WHOLE_STEPS, (k) => {
      const sh = useSharps(k)
      return `${up(k, 2, sh)}m7 | ${up(k, 7, sh)}7 | ${k}maj7 | % |`
    }, 1, [0, 6]),
  ),
  // around the cycle of fourths: each tonic becomes the V of the next key
  ex(
    'II-V-I in 12 Minor Keys',
    'medium',
    'C-',
    '44',
    48,
    perKey(MINOR_CYCLE, (k) => {
      const sh = sharpMinor(k)
      return `${up(k, 2, sh)}ø7 | ${up(k, 7, sh)}7alt | ${k}m6 | % |`
    }, 1, [0, 6]),
  ),
  ex('Jazz Waltz 1', 'waltz', 'F', '34', 16, `
[A] 3/4 Fmaj7 | % | Gm7 | C7 |
Am7 | D7 | Gm7 | C7 ||
[B] Cm7 | F7 | Bbmaj7 | Eb7 |
Am7 | D7 | Gm7 | C7 |]
`),
  ex('Jazz Waltz 2', 'waltz', 'G-', '34', 16, `
[A] 3/4 Gm7 | % | Aø7 | D7b9 |
Gm7 | G7b9 | Cm7 | % ||
[B] Cm7 | F7 | Bbmaj7 | Ebmaj7 |
Gm6 | Eb7 | Aø7 | D7b9 |]
`),
  // major keys a whole step apart, each reached by its ii-V
  ex('Jazz Waltz 3', 'waltz', 'Eb', '34', 16, `
[A] 3/4 Ebmaj7 | % | Ebm7 | Ab7 |
Dbmaj7 | % | Dbm7 | Gb7 ||
[B] Bmaj7 | % | Cm7 | F7 |
Fm7 | Bb7 | Ebmaj7 | Fm7 Bb7 |]
`),
  // a 32-bar AABA: I-vi-ii-V, iii-VI-ii-V, IV to iv, a bridge on the IV
  ex('Medium Jazz 1', 'medium', 'C', '44', 32, `
{[A] Cmaj7 Am7 | Dm7 G7 | Em7 A7 | Dm7 G7 |
Cmaj7 C7 | Fmaj7 Fm7 | 1. Em7 A7 | Dm7 G7 } 2. Dm7 G7 | Cmaj7 C7 ||
[B] Fmaj7 | % | Fm7 | Bb7 |
Em7 | A7 | Dm7 | G7 ||
[A] Cmaj7 Am7 | Dm7 G7 | Em7 A7 | Dm7 G7 |
Cmaj7 C7 | Fmaj7 Fm7 | Em7 A7 | Dm7 G7 |]
`),
  // minor ii-V to the ii, secondary dominants, IV to iv
  ex('Medium Jazz 2', 'mediumUp', 'F', '44', 16, `
[A] Fmaj7 | Eø7 A7b9 | Dm7 | G7 |
Gm7 | C7 | Am7 D7 | Gm7 C7 ||
[B] Fmaj7 | Cm7 F7 | Bbmaj7 | Bbm7 Eb7 |
Am7 D7 | Gm7 C7 | Fmaj7 D7 | Gm7 C7 |]
`),
  // a ii-V a whole step down to bVII, and a passing diminished
  ex('Medium Jazz 3', 'medium', 'G', '44', 16, `
[A] Gmaj7 | Bm7 E7 | Am7 D7 | Gmaj7 |
Cm7 | F7 | Bbmaj7 | Am7 D7 ||
[B] Bm7 | E7 | Am7 | D7 |
Bm7 Bbo7 | Am7 D7 | Gmaj7 E7 | Am7 D7 |]
`),
  // natural minor: i, bVI, bVII, iv and v
  ex('Modal - Aeolian', 'even8', 'A-', '44', 16, `
[A] Am7 | % | Am7 | % |
Fmaj7 | % | G6 | % ||
[B] Am7 | % | Am7 | % |
Dm7 | % | Em7 | % |]
`),
  // one minor seventh for a long stretch, a bridge up a minor third then down a step
  ex('Modal - Dorian', 'up', 'G-', '44', 24, `
[A] Gm7 | % | Gm7 | % |
Gm7 | % | Gm7 | % ||
[B] Bbm7 | % | Bbm7 | % |
Abm7 | % | Abm7 | % ||
[A] Gm7 | % | Gm7 | % |
Gm7 | % | Gm7 | % |]
`),
  // long sus chord vamps in a 32-bar AABA, a Lydian bridge
  ex('Modal - Herbs', 'even8', 'G', '44', 32, `
{[A] G7sus | % | G7sus | % |
Bb7sus | % | A7sus | % }
[B] Ebmaj7#11 | % | Dbmaj7#11 | % |
C7sus | % | D7sus | % ||
[A] G7sus | % | G7sus | % |
Bb7sus | % | A7sus | % |]
`),
  ex('Modal - Lydian', 'mediumUp', 'F', '44', 16, `
[A] Fmaj7#11 | % | Fmaj7#11 | % |
Abmaj7#11 | % | Abmaj7#11 | % ||
[B] Dbmaj7#11 | % | Dbmaj7#11 | % |
Ebmaj7#11 | % | Ebmaj7#11 | % |]
`),
  // 32 bars: 16 of D Dorian, 8 a half step up, 8 back home
  ex('Modal - Miles', 'up', 'D-', '44', 32, `
{[A] Dm7 | % | Dm7 | % |
Dm7 | % | Dm7 | % }
[B] Ebm7 | % | Ebm7 | % |
Ebm7 | % | Ebm7 | % ||
[A] Dm7 | % | Dm7 | % |
Dm7 | % | Dm7 | % |]
`),
  // two chords in a bar split 3+2
  ex('Odd Meter 5-4', 'medium', 'C-', '54', 16, `
[A] 5/4 Cm7 | % | Abmaj7 | G7alt |
Cm7 | % | Dø7 | G7alt ||
[B] Fm7 | Bb7 | Ebmaj7 | Abmaj7 |
Dø7 | G7alt | Cm7 | Dø7 G7alt |]
`),
  // two chords in a bar split 4+3
  ex('Odd Meter 7-4', 'mediumUp', 'F', '74', 12, `
[A] 7/4 Fmaj7 | Gm7 C7 | Fmaj7 | Cm7 F7 |
Bbmaj7 | Bbm7 Eb7 | Am7 D7 | Gm7 C7 ||
[B] Dm7 | G7 | Gm7 | C7 |]
`),
  ex('Odd Meter 7-8', 'even8', 'E-', '78', 16, `
[A] 7/8 Em7 | % | Cmaj7 | B7sus |
Em7 | % | Am7 | B7alt ||
[B] Cmaj7 | D | Em7 | % |
Cmaj7 | D | B7sus | B7alt |]
`),
  // beyond the basics
  ex('Rhythm Changes', 'mediumUp', 'Bb', '44', 32, `
{[A] Bbmaj7 Gm7 | Cm7 F7 | Dm7 G7 | Cm7 F7 |
Fm7 Bb7 | Ebmaj7 Eo7 | 1. Dm7 G7 | Cm7 F7 } 2. Cm7 F7 | Bb6 ||
[B] D7 | % | G7 | % |
C7 | % | F7 | % ||
[A] Bbmaj7 Gm7 | Cm7 F7 | Dm7 G7 | Cm7 F7 |
Fm7 Bb7 | Ebmaj7 Eo7 | Cm7 F7 | Bb6 |]
`),
  // I-VI7-ii-V, then I-I7 and the ii-V of the next key up a fourth
  ex(
    'Turnarounds in 12 Keys',
    'medium',
    'C',
    '44',
    48,
    perKey(CYCLE, (k, next) => {
      const sh = useSharps(k)
      const nsh = useSharps(next)
      return `${k}maj7 ${up(k, 9, sh)}7 | ${up(k, 2, sh)}m7 ${up(k, 7, sh)}7 | ${k}maj7 ${k}7 | ${up(next, 2, nsh)}m7 ${up(next, 7, nsh)}7 |`
    }, 1, [0, 6]),
  ),
  // ii, then the dominant a tritone away (bII7), around the cycle
  ex(
    'Tritone Subs in 12 Keys',
    'medium',
    'C',
    '44',
    24,
    perKey(CYCLE, (k) => {
      const sh = useSharps(k)
      return `${up(k, 2, sh)}m7 ${up(k, 1, false)}7 | ${k}maj7 |`
    }, 2, [0, 6]),
  ),
  // ii-Vs falling in half steps through all twelve
  ex('II-V Chain', 'mediumUp', 'C', '44', 12, `
[A] Em7 A7 | Ebm7 Ab7 | Dm7 G7 | Dbm7 Gb7 |
Cm7 F7 | Bm7 E7 | Bbm7 Eb7 | Am7 D7 |
Abm7 Db7 | Gm7 C7 | F#m7 B7 | Fm7 Bb7 |]
`),
  // ii-V-I with Coltrane's major-third cycle, into C, Ab and E
  ex('Coltrane Changes', 'mediumUp', 'C', '44', 16, `
[A] Dm7 Eb7 | Abmaj7 B7 | Emaj7 G7 | Cmaj7 |
Bbm7 B7 | Emaj7 G7 | Cmaj7 Eb7 | Abmaj7 |
F#m7 G7 | Cmaj7 Eb7 | Abmaj7 B7 | Emaj7 |
[B] Em7 A7 | Dm7 G7 | Cmaj7 | Em7 A7 |]
`),
  ex('Samba 1', 'samba', 'D-', '44', 16, `
[A] Dm7 | % | Eø7 | A7b9 |
Dm7 | % | Gm7 | C7 ||
[B] Fmaj7 | Bbmaj7 | Eø7 | A7b9 |
Dm7 | Bb7 | Eø7 | A7b9 |]
`),
  ex('Samba 2', 'samba', 'F', '44', 16, `
[A] Fmaj7 | % | Gm7 | C7 |
Am7 | D7 | Gm7 | C7 ||
[B] Cm7 | F7 | Bbmaj7 | Bbm6 |
Am7 | D7b9 | Gm7 | C7 |]
`),
]
