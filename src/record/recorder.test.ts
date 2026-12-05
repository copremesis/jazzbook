import { afterAll, describe, expect, test } from 'bun:test'
import { player } from '../audio/engine'
import type { Song } from '../lib/ireal'
import { Recorder } from './recorder'

// just enough browser for the recorder to get as far as asking for the mic
const g = globalThis as Record<string, unknown>
const saved = { window: g.window, MediaRecorder: g.MediaRecorder, AudioContext: g.AudioContext }
const nav = navigator as unknown as Record<string, unknown>
const audioSession = { type: 'auto' }
const pending: ((s: MediaStream) => void)[] = []
g.window = globalThis
g.MediaRecorder = class {}
g.AudioContext = class {}
Object.defineProperty(nav, 'audioSession', { value: audioSession, configurable: true })
Object.defineProperty(nav, 'mediaDevices', {
  value: { getUserMedia: () => new Promise<MediaStream>((res) => pending.push(res)) },
  configurable: true,
})
const node = { connect: () => node, disconnect: () => {}, start: () => {}, buffer: null as unknown }
player.ctx = { state: 'running', destination: node, createBufferSource: () => node, createBuffer: () => ({}) } as unknown as AudioContext
afterAll(() => {
  Object.assign(g, saved)
  delete nav.audioSession
  delete nav.mediaDevices
  player.ctx = null
})

const song = { id: 'b1', title: 'Autumn Leaves', key: 'G-', music: '' } as Song
const stream = { getTracks: () => [{ stop: () => {} }] } as unknown as MediaStream

describe('recorder audio session', () => {
  test("a cancelled take's late cleanup leaves the next take's session alone", async () => {
    const rec = new Recorder()
    rec.start({ song, settings: player.settings, video: false, play: () => {} })
    expect(audioSession.type).toBe('play-and-record')
    // cancelled while the permission prompt is up
    rec.stopAll()
    expect(rec.state.status).toBe('idle')
    expect(audioSession.type).toBe('playback')
    // the next take starts, then the first prompt finally answers
    rec.start({ song, settings: player.settings, video: false, play: () => {} })
    expect(audioSession.type).toBe('play-and-record')
    pending[0](stream)
    await new Promise((r) => setTimeout(r, 0))
    expect(audioSession.type).toBe('play-and-record')
    expect(rec.state.status).toBe('starting')
    // the take that is still live cleans up as usual
    rec.stopAll()
    expect(audioSession.type).toBe('playback')
  })
})
