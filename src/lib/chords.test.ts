import { expect, test } from 'bun:test'
import { degreeLabel, displayChord, instrumentShift, keyRoot, MAJOR_KEYS, MINOR_KEYS, noteDegree, noteName, pitchClass, spellingUsesSharps, transposeChord, transposeKey } from './chords'

const chord = { root: 'Db', quality: '7#9b13', bass: 'F#' }

test('automatic spelling preserves the original and uses the destination key when transposed', () => {
  expect(displayChord(chord, 0, 'D', 'auto')).toBe(chord)
  expect(displayChord(chord, 2, 'D', 'auto')).toEqual(transposeChord(chord, 2, true))
  expect(displayChord(chord, 2, 'F', 'auto')).toEqual(transposeChord(chord, 2, false))
})

test('forced spelling changes only root and bass names, with and without transposition', () => {
  expect(displayChord(chord, 0, 'D', 'flats')).toEqual({ ...chord, bass: 'Gb' })
  expect(displayChord(chord, 0, 'F', 'sharps')).toEqual({ ...chord, root: 'C#' })
  const shifted = displayChord(chord, -3, 'D', 'flats')
  expect(shifted).toEqual({ ...chord, root: 'Bb', bass: 'Eb' })
  expect(pitchClass(shifted.root)).toBe(pitchClass(transposeChord(chord, -3, true).root))
  expect(displayChord({ root: 'W', quality: '', bass: 'Bb' }, 0, 'F', 'sharps')).toEqual({ root: 'W', quality: '', bass: 'A#' })
  expect(spellingUsesSharps('F', 'sharps')).toBe(true)
  expect(spellingUsesSharps('D', 'flats')).toBe(false)
})

test('number notation names chords by scale degree of the key', () => {
  const n = (root: string, quality: string, key: string, bass?: string) => degreeLabel({ root, quality, bass }, key, 'numbers')
  expect(n('D', '-7', 'C')).toBe('2−7')
  expect(n('G', '7', 'C')).toBe('57')
  expect(n('C', '^7', 'C')).toBe('1Δ7')
  expect(n('Bb', '7', 'F')).toBe('47')
  expect(n('Eb', '7', 'F')).toBe('♭77')
  expect(n('F#', 'h7', 'C')).toBe('♯4ø7')
  expect(n('Gb', '7', 'C')).toBe('♭57')
  expect(n('Db', '7', 'C')).toBe('♭27')
  expect(n('Ab', '^7', 'C-')).toBe('♭6Δ7')
  expect(n('Eb', '^7', 'C-')).toBe('♭3Δ7')
  expect(n('D', 'h7', 'C-')).toBe('2ø7')
  expect(n('Db', '7', 'C#-')).toBe('17') // scale notes are plain numbers however they are spelled
  expect(n('E', '7', 'Db')).toBe('♭37') // the pitch decides, not how the chart spells it
  expect(n('B', '7', 'Db')).toBe('♭77')
  expect(n('F#', '-7', 'Eb-')).toBe('♭3−7')
  expect(n('E', '7', 'Eb-')).toBe('♭27')
  expect(n('G#', 'o7', 'C')).toBe('♭6°7')
  expect(n('Fb', '^7', 'C')).toBe('3Δ7')
  expect(n('F#', '-7', 'Gb')).toBe('1−7')
  expect(n('C', '', 'C', 'E')).toBe('1/3')
  expect(n('F', '-6', 'C', 'Ab')).toBe('4−6/♭6')
  expect(n('W', '', 'C', 'Bb')).toBe('/♭7')
})

test('roman numerals are lower case for minor, half-diminished and diminished chords', () => {
  const r = (root: string, quality: string, key: string) => degreeLabel({ root, quality }, key, 'roman')
  expect(r('D', '-7', 'C')).toBe('ii−7')
  expect(r('G', '7', 'C')).toBe('V7')
  expect(r('B', 'h7', 'C')).toBe('viiø7')
  expect(r('C#', 'o7', 'C')).toBe('♭ii°7')
  expect(degreeLabel({ root: 'C', quality: '^7', bass: 'E' }, 'C', 'roman')).toBe('IΔ7/3') // a bass note is a number
  expect(degreeLabel({ root: 'D', quality: '-7', bass: 'Ab' }, 'C', 'roman')).toBe('ii−7/♭6')
  expect(r('Bb', '7', 'C')).toBe('♭VII7')
  expect(r('F', '-^7', 'C')).toBe('iv−Δ7')
  expect(r('C', '*-^*', 'Eb')).toBe('vi−Δ')
  expect(r('F', '*m7*', 'C')).toBe('ivm7')
  expect(r('F', '*maj7*', 'C')).toBe('IVmaj7')
  expect(r('G', '7*sus*', 'C')).toBe('V7sus')
})

test('every degree of every key round-trips to its pitch class', () => {
  for (const key of [...MAJOR_KEYS, ...MINOR_KEYS]) {
    for (let pc = 0; pc < 12; pc++) {
      for (const sharps of [true, false]) {
        const { acc, n } = noteDegree(noteName(pc, sharps), key)
        const tonic = keyRoot(key).pc
        const back = (tonic + [0, 2, 4, 5, 7, 9, 11][n - 1] + (acc === 'b' ? -1 : acc === '#' ? 1 : 0) + 12) % 12
        expect(back).toBe(pc)
      }
    }
  }
})

test('transposing instruments read their written part', () => {
  // concert C: trumpet reads D, alto sax A, horn G, alto flute F
  expect(transposeKey('C', instrumentShift('Bb'))).toBe('D')
  expect(transposeKey('C', instrumentShift('Eb'))).toBe('A')
  expect(transposeKey('C', instrumentShift('F'))).toBe('G')
  expect(transposeKey('C', instrumentShift('G'))).toBe('F')
  // concert Eb blues: alto sax reads C
  expect(transposeKey('Eb', instrumentShift('Eb'))).toBe('C')
  expect(instrumentShift('C')).toBe(0)
  // real intervals up: an alto sax reads a sixth above concert
  expect(instrumentShift('Eb')).toBe(9)
})
