// Sync engine: tracks what changed locally since the last sync (by comparing
// item hashes with a saved "shadow" of the last known state), pulls remote
// changes, and pushes local ones. Last writer wins per item; deletes are
// tombstones. Pure logic: storage, network and clock are injected.
import type { AppPrefs, UserData } from '../state/store'
import { flatten, hashValue, intrinsicTime, type Change } from './items'
import { checkItem, isKey, isValidValue, LIMITS, type SyncItem } from './schema'

export interface Shadow {
  /** server revision this device has pulled up to */
  rev: number
  /** item key -> [value hash (0 = deleted), last write time] */
  items: Record<string, [number, number]>
  /** keys changed here and not yet accepted by the server */
  dirty: Record<string, 1>
  /** true until the first full sync with this account finished */
  first: boolean
}

export const newShadow = (): Shadow => ({ rev: 0, items: {}, dirty: {}, first: true })

export interface PullResult {
  rev: number
  items: SyncItem[]
  more: boolean
}
export interface PushResult {
  rev: number
  /** true when nobody else wrote since `base`, so the caller can move its cursor to `rev` */
  ff: boolean
  /** items the server kept its own (newer) version of */
  rejected: SyncItem[]
}
export interface Transport {
  pull(since: number): Promise<PullResult>
  push(base: number, items: SyncItem[]): Promise<PushResult>
}

export interface Local {
  get(): { user: UserData; prefs: AppPrefs }
  /** apply remote changes to local data (see applyChanges) */
  apply(changes: Change[]): void
}

export class SyncEngine {
  shadow: Shadow
  private local: Local
  private transport: Transport
  private now: () => number

  constructor(shadow: Shadow, local: Local, transport: Transport, now: () => number = Date.now) {
    this.shadow = shadow
    this.local = local
    this.transport = transport
    this.now = now
  }

  /** Records local changes since the last call; returns true if anything changed. */
  diff(): boolean {
    const { user, prefs } = this.local.get()
    const flat = flatten(user, prefs)
    const sh = this.shadow
    let changed = false
    const stamp = (prev: [number, number] | undefined) => Math.max(this.now(), (prev?.[1] ?? 0) + 1)
    for (const [k, v] of flat) {
      const h = hashValue(v)
      const prev = sh.items[k]
      if (prev && prev[0] === h) continue
      const t = !prev && sh.first ? intrinsicTime(k, v, user) : stamp(prev)
      sh.items[k] = [h, t]
      sh.dirty[k] = 1
      changed = true
    }
    for (const k in sh.items) {
      const prev = sh.items[k]
      if (prev[0] !== 0 && !flat.has(k)) {
        sh.items[k] = [0, stamp(prev)]
        sh.dirty[k] = 1
        changed = true
      }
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
        // remote is newer (or wins a same-time tie): take it
        sh.items[r.k] = [h, r.t]
        delete sh.dirty[r.k]
        flat ??= flatten(user, prefs)
        if (hashValue(flat.get(r.k) ?? null) !== h) changes.push({ k: r.k, v: r.v })
      } else if (r.t === prev[1]) {
        delete sh.dirty[r.k] // server already has exactly this
      } else {
        sh.dirty[r.k] = 1 // ours is newer: make sure it gets pushed
      }
    }
    if (changes.length) this.local.apply(changes)
  }

  async pull() {
    for (;;) {
      const res = await this.transport.pull(this.shadow.rev)
      if (res.rev < this.shadow.rev) {
        // the account's data was reset on the server: upload everything again
        this.shadow.rev = 0
        for (const k in this.shadow.items) this.shadow.dirty[k] = 1
        continue
      }
      this.applyRemote(res.items)
      this.shadow.rev = res.rev
      if (!res.more) break
    }
  }

  async push() {
    for (;;) {
      const keys = Object.keys(this.shadow.dirty)
      if (!keys.length) return
      const { user, prefs } = this.local.get()
      const flat = flatten(user, prefs)
      const batch: SyncItem[] = []
      let bytes = 0
      for (const k of keys) {
        const item = { k, t: this.shadow.items[k]?.[1] ?? this.now(), v: flat.get(k) ?? null }
        if (checkItem(item, this.now())) {
          delete this.shadow.dirty[k] // the server would refuse it (too large or malformed): keep it on this device only
          continue
        }
        const size = JSON.stringify(item.v).length + k.length + 40
        if (batch.length && (batch.length >= LIMITS.itemsPerPush || bytes + size > LIMITS.requestBytes * 0.9)) break
        batch.push(item)
        bytes += size
      }
      if (!batch.length) continue
      const base = this.shadow.rev
      const res = await this.transport.push(base, batch)
      for (const it of batch) {
        // leave it dirty if it changed again while the request was in flight
        if (this.shadow.items[it.k]?.[1] === it.t) delete this.shadow.dirty[it.k]
      }
      if (res.rejected.length) this.applyRemote(res.rejected)
      if (res.ff && this.shadow.rev === base) this.shadow.rev = res.rev
    }
  }

  /** One full round: record local changes, pull, push. */
  async sync() {
    this.diff()
    await this.pull()
    this.diff() // applying remote data can change derived items (playlist order)
    await this.push()
    this.shadow.first = false
  }
}
