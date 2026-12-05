// Sync engine: tracks what changed locally since the last sync (by comparing
// item hashes with a saved "shadow" of the last known state), pulls remote
// changes, and pushes local ones. Last writer wins per item; deletes are
// tombstones. Times come from the server's clock (the device clock corrected
// by the offset seen in server replies). Pure logic: storage, network and
// clock are injected.
import type { AppPrefs, UserData } from '../state/store'
import { flatten, flattenPrefs, hashValue, intrinsicTime, LISTS, positionsOf, type Change, type Positions } from './items'
import { checkItem, isKey, isValidValue, LIMITS, prefix, type SyncItem } from './schema'

export const SHADOW_VERSION = 2

export interface Shadow {
  v: typeof SHADOW_VERSION
  /** server revision this device has pulled up to */
  rev: number
  /** item key -> [value hash (0 = deleted), last write time] */
  items: Record<string, [number, number]>
  /** keys changed here and not yet accepted by the server */
  dirty: Record<string, 1>
  /** true until the first full sync with this account finished */
  first: boolean
  /** playlist position keys (see items.ts) */
  pos: Positions
  /**
   * Values from the account that this version stores differently (a click
   * sound it doesn't know, a setting it doesn't have): key -> [hash of what
   * this device keeps instead, the account's value]. While the local value
   * stays the same it is not an edit, so the account's value is never overwritten.
   */
  raw: Record<string, [number, unknown]>
  /** items the server refused: key -> [value hash, reason]; retried when the value changes */
  held: Record<string, [number, string]>
  /** server clock minus device clock, in ms */
  skew: number
}

export const newShadow = (): Shadow => ({ v: SHADOW_VERSION, rev: 0, items: {}, dirty: {}, first: true, pos: {}, raw: {}, held: {}, skew: 0 })

/** A saved shadow, or a fresh one if it is missing or from an older format. */
export function loadShadow(saved: unknown): Shadow {
  const s = saved as Partial<Shadow> | undefined
  if (!s || s.v !== SHADOW_VERSION) return newShadow()
  return { ...newShadow(), ...s }
}

export interface PullResult {
  rev: number
  items: SyncItem[]
  more: boolean
  /** server clock */
  now?: number
}
export interface PushResult {
  rev: number
  /** true when nobody else wrote since `base`, so the caller can move its cursor to `rev` */
  ff: boolean
  /** items the server kept its own (newer) version of */
  rejected: SyncItem[]
  /** items the server refused, with the reason (see checkItem) */
  invalid?: { k: string; error: string }[]
  now?: number
}
export interface Transport {
  pull(since: number): Promise<PullResult>
  push(base: number, items: SyncItem[]): Promise<PushResult>
}

export interface Local {
  get(): { user: UserData; prefs: AppPrefs }
  /** apply remote changes to local data (see applyChanges) */
  apply(changes: Change[], pos: Positions): void
  /** the app's default settings: on a first sync, an account value equal to the default doesn't replace a setting chosen here */
  defaults?(): AppPrefs
}

/** The account's synced data is gone from the server (deleted, or reset). */
export class SyncReset extends Error {
  constructor() {
    super('The synced data for this account was deleted.')
  }
}
/** The engine was stopped (signed out, or another account) while a request was in flight. */
export class SyncCancelled extends Error {
  constructor() {
    super('cancelled')
  }
}

export class SyncEngine {
  shadow: Shadow
  private local: Local
  private transport: Transport
  private now: () => number
  private cancelled = false
  private defaults: Map<string, number> | null = null

  constructor(shadow: Shadow, local: Local, transport: Transport, now: () => number = Date.now) {
    this.shadow = shadow
    this.local = local
    this.transport = transport
    this.now = now
  }

  /** Stops this engine: results of requests still in flight are dropped. */
  cancel() {
    this.cancelled = true
  }
  private check() {
    if (this.cancelled) throw new SyncCancelled()
  }

  /** Current time on the server's clock. */
  time(): number {
    return Math.round(this.now() + this.shadow.skew)
  }

  /** Local changes not on the server yet. */
  pending(): number {
    return Object.keys(this.shadow.dirty).length
  }
  /** Items the server refuses (kept on this device and retried when they change). */
  problems(): string[] {
    return Object.entries(this.shadow.held).map(([k, [, why]]) => `${k}: ${why}`)
  }

  private isDefault(k: string, v: unknown): boolean {
    if (!this.local.defaults || prefix(k) !== 'pr') return false
    if (!this.defaults) {
      this.defaults = new Map()
      for (const [dk, dv] of flattenPrefs(this.local.defaults())) this.defaults.set(dk, hashValue(dv))
    }
    const h = this.defaults.get(k)
    return h !== undefined && h === hashValue(v)
  }

  /** Learns the server clock from a reply that left at `sent` (device clock). */
  private learnClock(serverNow: unknown, sent: number) {
    if (typeof serverNow !== 'number' || !Number.isFinite(serverNow)) return
    const skew = Math.round(serverNow - (sent + this.now()) / 2)
    const delta = skew - this.shadow.skew
    if (Math.abs(delta) < 1000) return
    if (Math.abs(delta) > 60_000) {
      // the device clock jumped: edits stamped with it move with it
      for (const k in this.shadow.dirty) {
        const it = this.shadow.items[k]
        if (it && it[1] > 1) it[1] = Math.max(2, it[1] + delta)
      }
    }
    this.shadow.skew = skew
  }

  /** Records local changes since the last call; returns true if anything changed. */
  diff(): boolean {
    const { user, prefs } = this.local.get()
    const sh = this.shadow
    sh.pos = positionsOf(user, sh.pos)
    const flat = flatten(user, prefs, sh.pos)
    let changed = false
    const stamp = (prev: [number, number] | undefined) => Math.max(this.time(), (prev?.[1] ?? 0) + 1)
    for (const [k, v] of flat) {
      const h = hashValue(v)
      const prev = sh.items[k]
      if (prev && prev[0] === h) continue
      const raw = sh.raw[k]
      if (raw) {
        if (raw[0] === h) continue // still the account's value, as this version stores it
        delete sh.raw[k]
      }
      if (sh.held[k] && sh.held[k][0] !== h) delete sh.held[k]
      let t: number
      if (!prev && sh.first) {
        if (this.isDefault(k, v)) {
          sh.items[k] = [h, 0] // an untouched default: anything the account has wins, nothing to upload
          continue
        }
        t = intrinsicTime(k, v, user)
      } else t = stamp(prev)
      sh.items[k] = [h, t]
      sh.dirty[k] = 1
      changed = true
    }
    for (const k in sh.items) {
      const prev = sh.items[k]
      if (prev[0] === 0 || flat.has(k)) continue
      if (sh.raw[k]?.[0] === 0) continue // a setting this version doesn't keep
      sh.items[k] = [0, stamp(prev)]
      sh.dirty[k] = 1
      changed = true
    }
    return changed
  }

  /** Merges remote items into the shadow and local data. */
  applyRemote(items: SyncItem[]) {
    this.diff() // local edits made while the request was in flight count as newer
    const sh = this.shadow
    const changes: Change[] = []
    const { user, prefs } = this.local.get()
    let flat: Map<string, unknown> | null = null
    for (const r of items) {
      // skip anything this version can't read, so it is never mistaken for a local delete
      if (!isKey(r.k) || !isValidValue(r.k, r.v) || !Number.isFinite(r.t)) continue
      const h = hashValue(r.v)
      const prev = sh.items[r.k]
      if (!prev || r.t > prev[1] || (r.t === prev[1] && h !== prev[0])) {
        flat ??= flatten(user, prefs, sh.pos)
        const mine = flat.get(r.k)
        if (sh.first && prev && prev[1] <= 1 && mine !== undefined && this.isDefault(r.k, r.v) && !this.isDefault(r.k, mine)) {
          // first sign-in: a setting chosen on this device beats the account's untouched default
          sh.items[r.k] = [prev[0], Math.max(this.time(), r.t + 1)]
          sh.dirty[r.k] = 1
          continue
        }
        // remote is newer (or wins a same-time tie): take it
        sh.items[r.k] = [h, r.t]
        delete sh.dirty[r.k]
        delete sh.raw[r.k]
        delete sh.held[r.k]
        const p = prefix(r.k)
        if (p === 'pm' || p === 'po') {
          const [list, id] = p === 'pm' ? r.k.slice(3).split(':') : [LISTS, r.k.slice(3)]
          const m = (sh.pos[list] = { ...sh.pos[list] })
          if (r.v === null) delete m[id]
          else m[id] = r.v as string
        }
        if (hashValue(mine ?? null) !== h) changes.push({ k: r.k, v: r.v })
      } else if (r.t === prev[1]) {
        delete sh.dirty[r.k] // server already has exactly this
      } else {
        sh.dirty[r.k] = 1 // ours is newer: make sure it gets pushed
      }
    }
    if (!changes.length) return
    this.local.apply(changes, sh.pos)
    // settings this version stores differently (or not at all) are remembered as they came
    const settings = changes.filter((c) => prefix(c.k) === 'pr')
    if (settings.length) {
      const now = flattenPrefs(this.local.get().prefs)
      for (const c of settings) {
        const h = hashValue(now.get(c.k) ?? null)
        if (h !== hashValue(c.v)) sh.raw[c.k] = [h, c.v]
      }
    }
  }

  async pull() {
    const all: SyncItem[] = []
    let since = this.shadow.rev
    for (;;) {
      const sent = this.now()
      const res = await this.transport.pull(since)
      this.check()
      this.learnClock(res.now, sent)
      // the account's revision went backwards: its data was deleted or reset on the server
      if (res.rev < since) throw new SyncReset()
      all.push(...res.items)
      since = res.rev
      if (!res.more) break
    }
    // all pages at once, so a playlist and its songs always arrive together
    this.applyRemote(all)
    this.shadow.rev = since
  }

  /** After a SyncReset: upload everything on this device to the (now empty) account. */
  restart() {
    const sh = this.shadow
    sh.rev = 0
    for (const k in sh.items) if (sh.items[k][0] !== 0 && sh.items[k][1] > 0) sh.dirty[k] = 1
  }

  async push() {
    let restamps = 0
    for (;;) {
      const sh = this.shadow
      const keys = Object.keys(sh.dirty).filter((k) => !sh.held[k])
      if (!keys.length) return
      const { user, prefs } = this.local.get()
      const flat = flatten(user, prefs, sh.pos)
      const now = this.time()
      const batch: SyncItem[] = []
      let bytes = 0
      for (const k of keys) {
        const it = (sh.items[k] ??= [hashValue(flat.get(k) ?? null), now])
        // stamped by a clock that was far ahead: the server would refuse it, so use its time now
        if (it[1] > now + LIMITS.futureMs / 2) it[1] = now
        const item = { k, t: it[1], v: flat.get(k) ?? null }
        const err = checkItem(item, now)
        if (err) {
          sh.held[k] = [hashValue(item.v), err] // too large or malformed: stays here, reported, retried when it changes
          continue
        }
        const size = JSON.stringify(item.v).length + k.length + 40
        if (batch.length && (batch.length >= LIMITS.itemsPerPush || bytes + size > LIMITS.requestBytes * 0.9)) break
        batch.push(item)
        bytes += size
      }
      if (!batch.length) continue
      const base = sh.rev
      const sent = this.now()
      const res = await this.transport.push(base, batch)
      this.check()
      this.learnClock(res.now, sent)
      const invalid = new Map((res.invalid ?? []).map((x) => [x.k, x.error]))
      let future = false
      for (const it of batch) {
        const why = invalid.get(it.k)
        const cur = sh.items[it.k]
        if (why === 'future' && restamps < 3) {
          // the server's clock disagrees: restamp with it and send again
          if (cur?.[1] === it.t) cur[1] = this.time()
          future = true
        } else if (why) {
          sh.held[it.k] = [hashValue(it.v), why] // kept here and reported; retried when it changes
        } else if (cur?.[1] === it.t) {
          delete sh.dirty[it.k] // (left dirty if it changed again while the request was in flight)
        }
      }
      if (future) restamps++
      if (res.rejected.length) this.applyRemote(res.rejected)
      if (res.ff && sh.rev === base) sh.rev = res.rev
    }
  }

  /** One full round: record local changes, pull, push. */
  async sync() {
    const sh = this.shadow
    for (const k in sh.held) if (sh.held[k][1] === 'future') delete sh.held[k]
    this.diff()
    await this.pull()
    this.diff() // applying remote data can change derived items (playlist positions)
    await this.push()
    sh.first = false
  }
}
