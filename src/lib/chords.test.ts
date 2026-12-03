import { expect, test } from 'bun:test'
import { displayChord, pitchClass, spellingUsesSharps, transposeChord } from './chords'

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
