import { expect, test } from 'bun:test'
import { parseMusic } from './chart'
import { memorizeStages } from './memorize'

test('hides repeated chords and ii–V pairs first, keeping section starts until chorus four', () => {
  const cells = parseMusic('*AC^7|D-7|G7|Eb^7|C^7|D-7|*BF^7|Ab7|C^7|Bb^7Z')
  const stages = memorizeStages(cells, true)
  const hidden = (chorus: number) => [...stages].filter(([, stage]) => stage < chorus).map(([i]) => i)
  expect(hidden(1)).toEqual([])
  expect(hidden(2)).toEqual([1, 2, 4, 5, 8])
  expect(hidden(3)).toEqual([1, 2, 3, 4, 5, 7, 8, 9])
  expect(hidden(4)).toHaveLength(10)
})

test('keeps the first chord after a section marker and ignores repeat signs', () => {
  const cells = parseMusic('*A |C^7|x|*B |F7|G7|x(Bb7)Z')
  expect([...memorizeStages(cells, true)]).toEqual([[1, 3], [4, 3], [5, 1], [6, 1]])
  expect(memorizeStages(cells, false).has(6)).toBe(false)
})

test('ranks the selected loop and keeps its written section starts', () => {
  const cells = parseMusic('*AC^7|G7|C^7|*BF^7|Db7Z')
  expect([...memorizeStages(cells, true, [2, 5])]).toEqual([[2, 1], [3, 3], [4, 1]])
  expect([...memorizeStages(cells, true, [3, 5])]).toEqual([[3, 3], [4, 1]])
})
