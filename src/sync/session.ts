// Which account the data on this device belongs to, and the sync engine that
// records its edits. No DOM or Clerk here (see ./client), so it can be tested.
//
// Rules (sign-in is optional; local data is never lost or mixed between people):
// - The device saves which account owns its data (the owner), so everything
//   here works from the start, offline or not, without the sign-in service.
//   Data made without an account belongs to nobody; the first account that
//   signs in gets it merged in and owns it.
// - While there is an owner, the engine records every edit as it is made
//   (signed in or not); it talks to the server only while the owner is signed in.
// - Signing out keeps the data (still the owner's) or removes it from the device.
// - Signing in as another account than the owner never merges: it waits until
//   the user agrees (after saving a backup), then replaces the data here with
//   that account's.
// - The owner changes only after the data change is saved. Each owner record
//   has its own id (`sid`): bookkeeping saved under another one is never used,
//   and an engine (in any tab) whose record was replaced stops touching data.
import type { AppPrefs, UserData } from '../state/store'
import { loadShadow, SyncCancelled, SyncEngine, type Shadow, type Transport } from './engine'
import type { Change, Positions } from './items'
import { SYNCED_PREFS } from './schema'

export interface Owner {
  id: string
  /** email or name, to tell the user whose data is here */
  label?: string
  /** this ownership's id: new whenever the owner or its bookkeeping starts over */
  sid?: string
}

type Data = { user: UserData; prefs: AppPrefs }

export interface SessionDeps {
  owner: { get(): Owner | null; set(o: Owner | null): void }
  /** bookkeeping, by shadowKey() */
  shadows: { get(key: string): Promise<unknown>; set(key: string, s: Shadow): Promise<void>; del(key: string): Promise<void> }
  data: {
    get(): Data
    apply(changes: Change[], pos: Positions): void
    /** replaces the user data and settings in memory */
    set(d: Data): void
    /** writes the data to storage now; throws when it can't */
    flush(): Promise<void>
    defaults(): AppPrefs
  }
  /** requests for `uid`; `live()` turns false once they may no longer touch data */
  transport(uid: string, live: () => boolean): Transport
  now?: () => number
  newSid?: () => string
}

export type SignOutMode = 'keep' | 'remove' | 'detach' | 'local'

/**
 * What the user made on this device: songs (their own and edited built-ins),
 * playlists, favorites, and other changes (per-song settings, trash, deleted
 * songs). Viewing history and settings don't count.
 */
export function dataSummary(u: UserData) {
  return {
    songs: Object.keys(u.songs).length,
    playlists: u.playlists.length,
    favorites: Object.keys(u.favorites).length,
    other: Object.keys(u.songPrefs).length + Object.keys(u.trash).length + Object.keys(u.deleted).length,
  }
}

/** True when the device has anything the user made (see dataSummary): only then does switching accounts ask first. */
export function hasData(u: UserData): boolean {
  const s = dataSummary(u)
  return s.songs + s.playlists + s.favorites + s.other > 0
}

export const shadowKey = (o: Owner) => (o.sid ? `${o.id}:${o.sid}` : o.id)
const same = (a: Owner | null, b: Owner | null) => !!a && !!b && a.id === b.id && a.sid === b.sid
const randomSid = () => Math.random().toString(36).slice(2, 10)
const noNetwork: Transport = {
  pull: () => Promise.reject(new SyncCancelled()),
  push: () => Promise.reject(new SyncCancelled()),
}

export class SyncSession {
  /** the account signed in here (null: signed out) */
  uid: string | null = null
  label?: string
  /** records the owner's edits; null in tabs where another tab runs it */
  engine: SyncEngine | null = null
  /** the owner, while the signed-in account (another one) waits for the user to switch */
  waiting: Owner | null = null
  /** the owner record the engine belongs to */
  private of: Owner | null = null
  private gen = 0
  private deps: SessionDeps

  constructor(deps: SessionDeps) {
    this.deps = deps
  }

  /** `uid` is signed in here. "switch": the data here is another account's, and nothing changes until confirmSwitch() or signOut(). */
  async signIn(uid: string, label?: string): Promise<'sync' | 'switch'> {
    if (this.uid !== uid) this.label = undefined
    this.uid = uid
    this.label = label ?? this.label
    this.waiting = null
    const o = this.deps.owner.get()
    if (o?.id === uid) return 'sync'
    if (o && hasData(this.deps.data.get().user)) {
      this.waiting = o
      return 'switch'
    }
    await this.setOwner({ id: uid, label: this.label }, !!o) // nobody's data is merged in; another account's settings and history leave
    return 'sync'
  }

  /** The user agreed (after saving a backup): replace the other account's data here with this account's. */
  async confirmSwitch() {
    if (!this.uid || !this.waiting) return
    await this.setOwner({ id: this.uid, label: this.label }, true)
    this.waiting = null
  }

  /**
   * keep: the data stays here, still the owner's.
   * remove: the owner's data is deleted from this device (the account keeps its synced copy).
   * detach: the data stays here, still the owner's, with its bookkeeping started over (its synced copy was deleted).
   * local: the data stays here and belongs to nobody (the account was deleted).
   */
  async signOut(mode: SignOutMode) {
    const o = this.deps.owner.get()
    if (o && mode !== 'keep') await this.setOwner(mode === 'detach' ? o : null, mode === 'remove')
    this.uid = null
    this.waiting = null
  }

  /**
   * Makes `next` the owner (null: nobody), emptying the data first if `clear`.
   * Throws when the emptied data can't be saved: then nothing changed.
   */
  private async setOwner(next: Owner | null, clear: boolean) {
    const prev = this.deps.owner.get()
    await this.save().catch(() => {})
    const sid = this.deps.newSid ?? randomSid
    // first a new record: the engine in every tab pauses before the data changes (still prev's until it is saved)
    if (prev) this.deps.owner.set({ ...prev, sid: sid() })
    if (clear) {
      const before = this.deps.data.get()
      const d = this.deps.data.defaults()
      const prefs = { ...before.prefs, ...Object.fromEntries(SYNCED_PREFS.map((k) => [k, d[k]])) }
      this.deps.data.set({ user: { songs: {}, trash: {}, playlists: [], viewed: {}, edited: {}, imported: {}, songPrefs: {}, favorites: {}, deleted: {} }, prefs })
      try {
        await this.deps.data.flush()
      } catch (e) {
        this.deps.data.set(before)
        this.deps.owner.set(prev) // nothing changed: its engines carry on, bookkeeping and all
        throw e
      }
    }
    this.halt()
    this.deps.owner.set(next && { id: next.id, label: next.label, sid: sid() })
    if (prev) await this.deps.shadows.del(shadowKey(prev)).catch(() => {})
  }

  /** Starts recording edits for the owner of the data here (from what this device saved: no network needed). */
  async start(): Promise<SyncEngine | null> {
    const o = this.deps.owner.get()
    if (this.engine && same(o, this.of)) return this.engine
    this.halt()
    if (!o) return null
    const gen = this.gen
    const shadow = loadShadow(await this.deps.shadows.get(shadowKey(o)))
    if (gen !== this.gen) return this.engine
    const live = () => this.gen === gen && same(this.deps.owner.get(), o)
    const data = this.deps.data
    const guard = <T,>(f: () => T) => {
      if (!live()) throw new SyncCancelled()
      return f()
    }
    this.of = o
    this.engine = new SyncEngine(
      shadow,
      { get: () => guard(() => data.get()), apply: (c, p) => guard(() => data.apply(c, p)), defaults: () => data.defaults() },
      // the server only while the owner is signed in
      this.deps.transport(o.id, () => live() && this.uid === o.id),
      this.deps.now,
    )
    return this.engine
  }

  /** Changes here that the owner (`waiting`) doesn't have in its synced copy: lost from everywhere but a backup if the user switches now. */
  async unsynced(): Promise<number> {
    const o = this.waiting
    if (!o) return 0
    let e = this.engine
    if (!e || !same(o, this.of)) {
      const data = this.deps.data
      e = new SyncEngine(loadShadow(await this.deps.shadows.get(shadowKey(o))), { get: () => data.get(), apply: () => {}, defaults: () => data.defaults() }, noNetwork, this.deps.now)
    }
    e.diff()
    return e.pending()
  }

  /** Saves the bookkeeping, after the data it describes. */
  async save() {
    const e = this.engine
    const o = this.of
    if (!e || !o || !same(this.deps.owner.get(), o)) return
    e.diff()
    await this.deps.data.flush()
    e.shadow.saved = e.time()
    if (this.engine === e && same(this.deps.owner.get(), o)) await this.deps.shadows.set(shadowKey(o), e.shadow)
  }

  /** Saves and stops the engine (another tab takes over, or the owner changes). */
  async stop() {
    await this.save().catch(() => {})
    this.halt()
  }

  /** Drops the engine: requests in flight are dropped too. */
  private halt() {
    this.gen++
    this.engine?.cancel()
    this.engine = null
    this.of = null
  }
}

// ---- small rules used by the browser glue ----

/** localStorage flag: an account id while signed in, "pending:<time>" while a sign-in is in progress. */
export function parseFlag(raw: string | null, now: number): { uid: string } | 'pending' | null {
  if (!raw) return null
  if (raw.startsWith('pending')) {
    const t = Number(raw.slice(8))
    // a sign-in that never finished (window closed, page killed) is forgotten after 15 minutes
    return t > 0 && now - t < 15 * 60_000 ? 'pending' : null
  }
  return { uid: raw }
}

/**
 * What to do on start: reconnect a signed-in device, finish a sign-in that left
 * the page (Google sign-in comes back with a page load), forget a stale flag,
 * or nothing (people who never started a sign-in load nothing of it).
 */
export function startAction(raw: string | null, now: number): 'resume' | 'finish' | 'forget' | 'none' {
  const f = parseFlag(raw, now)
  if (f === 'pending') return 'finish'
  if (f) return 'resume'
  return raw ? 'forget' : 'none'
}

/**
 * Finishing a sign-in that left the page, once the sign-in service loaded:
 * signed in; still going (the page came back from the sign-in provider, and the
 * sign-in screens take it from there); abandoned (nothing to finish: forget
 * it); or offline (try again later, until the flag expires).
 */
export function finishOutcome(r: { loaded: boolean; status?: string; hasUser: boolean; online: boolean; returning: boolean }): 'signed-in' | 'continue' | 'abandoned' | 'offline' {
  const out = resumeOutcome(r)
  if (out === 'signed-in') return 'signed-in'
  if (out === 'offline') return 'offline'
  return r.returning ? 'continue' : 'abandoned'
}

/** True when a page address carries a sign-in provider's answer (Clerk adds these on the way back). */
export const isSignInReturn = (url: string) => /[?&#]__clerk_|sso-callback/.test(url)

/**
 * What the sign-in service says about this device. Only a service that loaded
 * and answered says "signed out"; anything else (offline, blocked, half-loaded)
 * is a network problem, and the device stays signed in and retries.
 */
export function resumeOutcome(r: { loaded: boolean; status?: string; hasUser: boolean; online: boolean }): 'signed-in' | 'signed-out' | 'offline' {
  if (r.loaded && r.hasUser) return 'signed-in'
  if (r.loaded && r.online && r.status === 'ready') return 'signed-out'
  return 'offline'
}

/**
 * Deleting the account: its synced data on the server first, and only once that
 * worked the sign-in account (afterwards nobody could sign in to delete the
 * data), then this device signs out keeping its data, owned by nobody.
 */
export async function deleteAccount(steps: { deleteData(): Promise<unknown>; deleteUser(): Promise<unknown>; signOut(): Promise<unknown> }) {
  await steps.deleteData()
  await steps.deleteUser()
  await steps.signOut()
}

/** Delay before retry `n` (0-based): 5 s, 10 s, 20 s... up to 5 min. */
export const retryDelay = (n: number) => Math.min(5000 * 2 ** n, 300_000)
