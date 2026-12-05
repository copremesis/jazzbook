import { describe, expect, test } from 'bun:test'
import type { Song } from '../lib/ireal'
import type { AppPrefs, UserData } from '../state/store'
import { backupSummary, makeBackup, mergeBackup, parseBackup, replaceWithBackup } from './backup'
import { newShadow, SyncEngine, type PullResult, type PushResult, type Transport } from './engine'
import { applyChanges, flatten, type Change } from './items'
import { checkItem, type SyncItem } from './schema'

// ---- fakes ----

/** In-memory twin of api/sync.ts (same rules as its Lua scripts). */
class FakeServer {
  rev = 0
  items = new Map<string, { t: number; json: string }>()
  log = new Map<string, number>()
  calls = { pull: 0, push: 0 }
  now = () => 10_000_000

  pull(since: number, limit = 1000): PullResult {
    this.calls.pull++
    if (since >= this.rev) return { rev: this.rev, items: [], more: false }
    const keys = [...this.log].filter(([, r]) => r > since).sort((a, b) => a[1] - b[1])
    const page = keys.slice(0, limit)
    const more = keys.length > limit
    return {
      rev: more ? page[page.length - 1][1] : this.rev,
      more,
      items: page.map(([k]) => ({ k, t: this.items.get(k)!.t, v: JSON.parse(this.items.get(k)!.json) })),
    }
  }

  push(base: number, items: SyncItem[]): PushResult {
    this.calls.push++
    for (const it of items) {
      const err = checkItem(JSON.parse(JSON.stringify(it)), this.now())
      if (err) throw new Error(err)
    }
    const ff = this.rev === base
    const rejected: SyncItem[] = []
    for (const it of items) {
      const cur = this.items.get(it.k)
      if (cur && cur.t >= it.t) {
        rejected.push({ k: it.k, t: cur.t, v: JSON.parse(cur.json) })
        continue
      }
      this.items.set(it.k, { t: it.t, json: JSON.stringify(it.v) })
      this.log.set(it.k, ++this.rev)
    }
    return { rev: this.rev, ff, rejected }
  }
}

const PREFS = { notation: 'symbols', showAlt: true, spelling: 'auto', diagrams: 'off', memorize: false, play: { tempo: 0, style: '' }, playerOpen: true } as unknown as AppPrefs

const emptyUser = (): UserData => ({ songs: {}, trash: {}, playlists: [], viewed: {}, edited: {}, imported: {}, songPrefs: {}, favorites: {}, deleted: {} })

const song = (id: string, title: string): Song => ({ id, title, composer: 'Me', style: 'Swing', key: 'C', transpose: 0, music: 'C^7|D-7|G7|C^7Z', groove: '', bpm: 0, repeats: 0 })

class Device {
  user = emptyUser()
  prefs = PREFS
  clock = 1_000_000
  engine: SyncEngine
  server: FakeServer
  online = true
  beforePull?: () => void
  constructor(server: FakeServer, user?: UserData) {
    this.server = server
    if (user) this.user = user
    const transport: Transport = {
      pull: async (since) => {
        if (!this.online) throw new Error('offline')
        const res = this.server.pull(since, 3)
        this.beforePull?.()
        return res
      },
      push: async (base, items) => {
        if (!this.online) throw new Error('offline')
        return this.server.push(base, items)
      },
    }
    this.engine = new SyncEngine(
      newShadow(),
      {
        get: () => ({ user: this.user, prefs: this.prefs }),
        apply: (changes: Change[]) => {
          const next = applyChanges(this.user, this.prefs, changes)
          this.user = next.user
          this.prefs = next.prefs
        },
      },
      transport,
      () => this.clock,
    )
  }
  edit(fn: (u: UserData) => UserData, dt = 1000) {
    this.clock += dt
    this.user = fn(this.user)
    this.engine.diff()
  }
  sync() {
    this.clock += 10
    return this.engine.sync()
  }
}

const fav = (id: string, t: number) => (u: UserData) => ({ ...u, favorites: { ...u.favorites, [id]: t } })
const unfav = (id: string) => (u: UserData) => {
  const favorites = { ...u.favorites }
  delete favorites[id]
  return { ...u, favorites }
}
const addPlaylist = (id: string, name: string, songs: string[] = []) => (u: UserData) => ({ ...u, playlists: [...u.playlists, { id, name, songs }] })
const sameData = (a: Device, b: Device) => expect(Object.fromEntries(flatten(a.user, a.prefs))).toEqual(Object.fromEntries(flatten(b.user, b.prefs)))

// ---- tests ----

describe('sync', () => {
  test('a favorite and a playlist made on one device show up on another, and deleting them there removes them here', async () => {
    const server = new FakeServer()
    const a = new Device(server)
    const b = new Device(server)
    a.edit(fav('b1', 5))
    a.edit(addPlaylist('u1', 'Gig', ['b1']))
    await a.sync()
    await b.sync()
    expect(b.user.favorites).toEqual({ b1: 5 })
    expect(b.user.playlists).toEqual([{ id: 'u1', name: 'Gig', songs: ['b1'] }])

    b.edit(unfav('b1'))
    b.edit((u) => ({ ...u, playlists: [] }))
    await b.sync()
    await a.sync()
    expect(a.user.favorites).toEqual({})
    expect(a.user.playlists).toEqual([])
    sameData(a, b)
  })

  test('conflicting edits to the same song: the later edit wins on both devices', async () => {
    const server = new FakeServer()
    const a = new Device(server)
    const b = new Device(server)
    a.edit((u) => ({ ...u, songs: { u9: song('u9', 'Draft') } }))
    await a.sync()
    await b.sync()
    a.online = b.online = false
    a.edit((u) => ({ ...u, songs: { u9: song('u9', 'From A') } }), 1000)
    b.clock = a.clock
    b.edit((u) => ({ ...u, songs: { u9: song('u9', 'From B') } }), 5000) // later
    a.online = b.online = true
    await b.sync()
    await a.sync()
    await b.sync()
    expect(a.user.songs.u9.title).toBe('From B')
    expect(b.user.songs.u9.title).toBe('From B')

    // and the other way round: the earlier edit pushed last still loses
    a.edit((u) => ({ ...u, songs: { u9: song('u9', 'A again') } }), 9000)
    b.clock = a.clock - 4000
    b.edit((u) => ({ ...u, songs: { u9: song('u9', 'B older') } }), 0)
    await a.sync()
    await b.sync()
    expect(b.user.songs.u9.title).toBe('A again')
    sameData(a, b)
  })

  test('edits to different items of the same account merge', async () => {
    const server = new FakeServer()
    const a = new Device(server)
    const b = new Device(server)
    a.edit(fav('b1', 1))
    b.edit(fav('b2', 2))
    b.edit((u) => ({ ...u, viewed: { b3: 7 } }))
    await a.sync()
    await b.sync()
    await a.sync()
    expect(a.user.favorites).toEqual({ b1: 1, b2: 2 })
    expect(a.user.viewed).toEqual({ b3: 7 })
    sameData(a, b)
  })

  test('first sign-in merges the data already on the device into the account, never wiping it', async () => {
    const server = new FakeServer()
    const a = new Device(server)
    a.edit(fav('b1', 100))
    a.edit(addPlaylist('pa', 'Account list', ['b1']))
    a.prefs = { ...a.prefs, notation: 'text' }
    a.engine.diff()
    await a.sync()

    // a phone used without an account, then signed in
    const before = emptyUser()
    before.favorites = { b2: 50 }
    before.songs = { u5: song('u5', 'Phone tune') }
    before.edited = { u5: 60 }
    before.playlists = [{ id: 'pb', name: 'Phone list', songs: ['u5'] }]
    before.songPrefs = { b2: { tempo: 180 } }
    const b = new Device(server, before)
    b.clock = a.clock + 100_000 // signs in later
    await b.sync()
    expect(b.user.favorites).toEqual({ b1: 100, b2: 50 })
    expect(b.user.songs.u5.title).toBe('Phone tune')
    expect(b.user.playlists.map((p) => p.id).sort()).toEqual(['pa', 'pb'])
    expect(b.user.songPrefs.b2).toEqual({ tempo: 180 })
    expect(b.prefs.notation).toBe('text') // the account's settings win over untouched defaults

    await a.sync()
    expect(a.user.favorites).toEqual({ b1: 100, b2: 50 })
    expect(a.user.songs.u5.title).toBe('Phone tune')
    await b.sync()
    sameData(a, b)
    expect(a.user.playlists.map((p) => p.id)).toEqual(b.user.playlists.map((p) => p.id))
  })

  test('re-syncing is idempotent: no writes when nothing changed, and signing in again duplicates nothing', async () => {
    const server = new FakeServer()
    const a = new Device(server)
    a.edit(fav('b1', 1))
    a.edit((u) => ({ ...u, songs: { u1: song('u1', 'One') }, edited: { u1: 2 } }))
    a.edit(addPlaylist('p1', 'L', ['u1']))
    await a.sync()
    const rev = server.rev
    const pushes = server.calls.push
    await a.sync()
    await a.sync()
    expect(server.rev).toBe(rev)
    expect(server.calls.push).toBe(pushes)

    // same device, bookkeeping lost (signed in again after clearing it): merges back to the same data
    const data = Object.fromEntries(flatten(a.user, a.prefs))
    a.engine.shadow = newShadow()
    await a.sync()
    expect(Object.fromEntries(flatten(a.user, a.prefs))).toEqual(data)
    expect(a.user.playlists).toHaveLength(1)
    await a.sync()
    const rev2 = server.rev
    await a.sync()
    expect(server.rev).toBe(rev2)
  })

  test('offline changes are kept and pushed once back online', async () => {
    const server = new FakeServer()
    const a = new Device(server)
    const b = new Device(server)
    a.online = false
    a.edit(fav('b7', 7))
    await expect(a.sync()).rejects.toThrow('offline')
    expect(Object.keys(a.engine.shadow.dirty)).toContain('f:b7')
    a.online = true
    await a.sync()
    await b.sync()
    expect(b.user.favorites).toEqual({ b7: 7 })
  })

  test('playlists created on two devices at once both survive, in the same order everywhere', async () => {
    const server = new FakeServer()
    const a = new Device(server)
    const b = new Device(server)
    await a.sync()
    await b.sync()
    a.edit(addPlaylist('x', 'X'))
    b.edit(addPlaylist('y', 'Y'))
    await a.sync()
    await b.sync()
    await a.sync()
    expect(a.user.playlists.map((p) => p.id).sort()).toEqual(['x', 'y'])
    expect(a.user.playlists.map((p) => p.id)).toEqual(b.user.playlists.map((p) => p.id))
    // and a reorder syncs
    b.edit((u) => ({ ...u, playlists: [...u.playlists].reverse() }))
    await b.sync()
    await a.sync()
    expect(a.user.playlists.map((p) => p.id)).toEqual(b.user.playlists.map((p) => p.id))
  })

  test('a song moved to trash and deleted for good is gone on the other device', async () => {
    const server = new FakeServer()
    const a = new Device(server)
    const b = new Device(server)
    a.edit((u) => ({ ...u, songs: { u1: song('u1', 'Temp') }, edited: { u1: 1 } }))
    await a.sync()
    await b.sync()
    a.edit((u) => ({ ...u, trash: { u1: 5 } }))
    await a.sync()
    await b.sync()
    expect(b.user.trash).toEqual({ u1: 5 })
    a.edit((u) => ({ ...u, trash: {}, songs: {}, edited: {} }))
    await a.sync()
    await b.sync()
    expect(b.user.songs).toEqual({})
    expect(b.user.trash).toEqual({})
  })

  test('an edit made while a sync is in flight is not overwritten by older remote data', async () => {
    const server = new FakeServer()
    const a = new Device(server)
    const b = new Device(server)
    a.edit((u) => ({ ...u, songPrefs: { b1: { tempo: 100 } } }))
    await a.sync()
    await b.sync()
    a.edit((u) => ({ ...u, songPrefs: { b1: { tempo: 150 } } }))
    await a.sync()
    b.clock = a.clock + 1000
    b.beforePull = () => {
      b.beforePull = undefined
      b.clock += 50
      b.user = { ...b.user, songPrefs: { b1: { tempo: 220 } } } // the user moves the tempo slider mid-request
    }
    await b.sync()
    await a.sync()
    expect(b.user.songPrefs.b1).toEqual({ tempo: 220 })
    expect(a.user.songPrefs.b1).toEqual({ tempo: 220 })
  })

  test('items this version cannot read are ignored, not deleted', async () => {
    const server = new FakeServer()
    server.items.set('s:bad', { t: 5, json: JSON.stringify({ title: 3 }) })
    server.log.set('s:bad', ++server.rev)
    const a = new Device(server)
    await a.sync()
    expect(a.user.songs).toEqual({})
    expect(server.items.get('s:bad')!.json).toBe(JSON.stringify({ title: 3 }))
  })

  test('pulls page through large accounts', async () => {
    const server = new FakeServer()
    const a = new Device(server)
    const favorites: Record<string, number> = {}
    for (let i = 0; i < 20; i++) favorites[`b${i}`] = i + 1
    a.edit((u) => ({ ...u, favorites }))
    await a.sync()
    const b = new Device(server)
    await b.sync()
    expect(b.user.favorites).toEqual(favorites)
  })
})

describe('items', () => {
  test('flatten and applyChanges round-trip', () => {
    const u = emptyUser()
    u.songs = { u1: song('u1', 'A') }
    u.favorites = { b1: 3 }
    u.trash = { b2: 4 }
    u.playlists = [
      { id: 'p2', name: 'Two', songs: ['b1'] },
      { id: 'p1', name: 'One', songs: [] },
    ]
    u.songPrefs = { b1: { tempo: 200, style: 'Bossa' } }
    const flat = flatten(u, PREFS)
    const rebuilt = applyChanges(emptyUser(), { ...PREFS, notation: 'text' }, [...flat].map(([k, v]) => ({ k, v })))
    expect(rebuilt.user).toEqual(u)
    expect(rebuilt.prefs.notation).toBe('symbols')
  })
})

describe('backup', () => {
  const u = emptyUser()
  u.songs = { u1: song('u1', 'Mine'), b5: song('b5', 'Edited built-in') }
  u.edited = { b5: 10 }
  u.favorites = { b1: 1 }
  u.playlists = [{ id: 'p1', name: 'Set', songs: ['u1', 'b1'] }]
  u.songPrefs = { b1: { tempo: 160 } }

  test('round-trips', () => {
    const b = parseBackup(makeBackup(u, PREFS, new Date('2026-12-05T10:00:00Z')))
    expect(b.user).toEqual(u)
    expect(b.prefs).toEqual(PREFS)
    expect(b.exportedAt).toBe('2026-12-05T10:00:00.000Z')
    expect(backupSummary(b)).toEqual({ songs: 2, playlists: 1, favorites: 1 })
  })

  test('reads the older "changes" backup format', () => {
    const b = parseBackup(JSON.stringify({ app: 'changes', v: 1, user: u, prefs: PREFS }))
    expect(b.user.songs.u1.title).toBe('Mine')
  })

  test('rejects files that are not backups and drops malformed entries', () => {
    expect(() => parseBackup('not json')).toThrow('not a Jazzbook backup')
    expect(() => parseBackup('{"app":"other","user":{}}')).toThrow('not a Jazzbook backup')
    expect(() => parseBackup('{"app":"jazzbook","v":99,"user":{}}')).toThrow('newer version')
    const b = parseBackup(JSON.stringify({ app: 'jazzbook', v: 2, user: { songs: { x: { id: 'y', title: 'wrong id', music: '' }, u1: song('u1', 'ok') }, favorites: { a: 'no', b: 2 }, playlists: [{ id: 1 }] } }))
    expect(Object.keys(b.user.songs)).toEqual(['u1'])
    expect(b.user.favorites).toEqual({ b: 2 })
    expect(b.user.playlists).toEqual([])
  })

  test('merge keeps both sides; replace takes the file', () => {
    const local = emptyUser()
    local.favorites = { b9: 9 }
    local.songs = { b5: song('b5', 'Newer local edit') }
    local.edited = { b5: 20 }
    local.playlists = [{ id: 'p1', name: 'Set (renamed)', songs: ['b9'] }]
    const merged = mergeBackup(local, u)
    expect(merged.favorites).toEqual({ b1: 1, b9: 9 })
    expect(merged.songs.b5.title).toBe('Newer local edit')
    expect(merged.songs.u1.title).toBe('Mine')
    expect(merged.playlists).toEqual([{ id: 'p1', name: 'Set (renamed)', songs: ['b9', 'u1', 'b1'] }])
    expect(mergeBackup(merged, u)).toEqual(merged) // merging twice changes nothing
    expect(replaceWithBackup(local, u)).toEqual(u)
  })
})
