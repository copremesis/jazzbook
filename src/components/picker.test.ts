import { describe, expect, test } from 'bun:test'
import { enterAction } from './SongPicker'

describe('add songs picker', () => {
  test("a phone keyboard's Enter only hides the keyboard; arrow keys or a desktop keyboard make it toggle", () => {
    expect(enterAction(true, false)).toBe('hide-keyboard')
    expect(enterAction(true, true)).toBe('toggle')
    expect(enterAction(false, false)).toBe('toggle')
    expect(enterAction(false, true)).toBe('toggle')
  })
})
