// Which account the data on this device belongs to, and the sync engine of the
// signed-in account. No DOM or Clerk here (see ./client), so it can be tested.
//
// Rules (sign-in is optional; local data is never lost or mixed between people):
// - Data made without an account belongs to nobody; the first account that
//   signs in gets it merged in and becomes its owner.
// - Signing out keeps the data (still owned by that account, so a different
//   account signing in later doesn't absorb it) or removes it from the device.
// - Deleting an account's synced data keeps the data here, still that
//   account's ("detached": no sync bookkeeping), so the next different account
//   asks before replacing it, and the same account merges it back in.
// - Signing in with a different account than the owner never merges: it waits
//   until the user agrees (after saving a backup), then replaces the data here
//   with that account's.
// - Every account change bumps a generation; requests and saves of an older
//   generation are dropped, so one account's data never lands in another's.
import type { AppPrefs, UserData } from '../state/store'
import { loadShadow, newShadow, SyncCancelled, SyncEngine, type Shadow, type Transport } from './engine'
import type { Change, Positions } from './items'

export interface Owner {
  id: string
  /** email or name, to tell the user whose data is here */
  label?: string
  /** the account's synced data was deleted: the data here is still its, but nothing syncs until it signs in again */
  detached?: boolean
}

export interface SessionDeps {
  owner: { get(): Owner | null; set(o: Owner | null): void }
  shadows: { get(uid: string): Promise<unknown>; set(uid: string, s: Shadow): Promise<void>; del(uid: string): Promise<void> }
  data: {
    get(): { user: UserData; prefs: AppPrefs }
    apply(changes: Change[], pos: Positions): void
    /** empties the user data and resets the synced settings (device settings like the theme stay) */
    clear(): void
    /** writes pending data to storage now, so bookkeeping is never saved before the data it describes */
    flush(): Promise<void>
    defaults(): AppPrefs
  }
  /** requests for `uid`; `live()` turns false once the session moved on */
  transport(uid: string, live: () => boolean): Transport
  now?: () => number
}

export type SignOutMode = 'keep' | 'remove' | 'detach'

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

const noNetwork: Transport = {
  pull: () => Promise.reject(new Error('offline')),
  push: () => Promise.reject(new Error('offline')),
}

export class SyncSession {
  /** the signed-in account (null when signed out) */
  uid: string | null = null
  label?: string
  engine: SyncEngine | null = null
  /** the account that owns the data here, while signing in as another one waits for the user */
  waiting: Owner | null = null
  private gen = 0
  private deps: SessionDeps

  constructor(deps: SessionDeps) {
    this.deps = deps
  }

  /** True when the data here is `uid`'s and syncs with it. */
  private owns(uid: string) {
    const o = this.deps.owner.get()
    return o?.id === uid && !o.detached
  }

  /** Whether results for `uid` from generation `gen` may still touch data. */
  private live(uid: string, gen: number) {
    return this.gen === gen && this.uid === uid && this.owns(uid)
  }

  /**
   * Signed in as `uid`. Returns "switch" when the data here belongs to another
   * account: nothing changes until confirmSwitch() (or signOut()).
   */
  async signIn(uid: string, label?: string): Promise<'sync' | 'switch'> {
    if (this.uid === uid) {
      this.label = label ?? this.label
      if (this.owns(uid)) {
        this.waiting = null // (another tab may have done the switch)
        return 'sync'
      }
      if (this.waiting) return 'switch'
    }
    await this.stop(true)
    this.uid = uid
    this.label = label
    this.waiting = null
    const owner = this.deps.owner.get()
    if (owner?.id === uid) {
      if (owner.detached) await this.adopt(null) // its own data: merged back into its account
      return 'sync'
    }
    if (owner && hasData(this.deps.data.get().user)) {
      this.waiting = owner
      return 'switch'
    }
    await this.adopt(owner)
    return 'sync'
  }

  /**
   * Changes on this device that the account owning the data here (`waiting`)
   * doesn't have in its synced copy: lost from everywhere but a backup if the
   * user switches now.
   */
  async unsynced(): Promise<number> {
    const o = this.waiting
    if (!o) return 0
    const shadow = o.detached ? newShadow() : loadShadow(await this.deps.shadows.get(o.id))
    const data = this.deps.data
    const e = new SyncEngine(shadow, { get: () => data.get(), apply: () => {}, defaults: () => data.defaults() }, noNetwork, this.deps.now)
    e.diff()
    return e.pending()
  }

  /** The user agreed (after saving a backup): replace the other account's data here with this account's. */
  async confirmSwitch() {
    if (!this.uid || !this.waiting) return
    this.waiting = null
    const owner = this.deps.owner.get()
    if (owner?.id !== this.uid) await this.adopt(owner)
  }

  /** Makes the signed-in account the owner of the data here. */
  private async adopt(prev: Owner | null) {
    const uid = this.uid!
    this.gen++
    if (prev) {
      // another account's data: it leaves this device (its own copy stays in that account)
      this.deps.owner.set(null)
      this.deps.data.clear()
      await this.deps.data.flush()
      await this.deps.shadows.del(prev.id)
    }
    // bookkeeping is only valid while its account owned the data the whole time
    await this.deps.shadows.del(uid)
    this.deps.owner.set({ id: uid, label: this.label })
  }

  /** Loads the bookkeeping and creates the engine (call once signIn() returned "sync"). */
  async start(): Promise<SyncEngine | null> {
    const uid = this.uid
    if (!uid || this.waiting || !this.owns(uid)) return null
    if (this.engine) return this.engine
    const gen = this.gen
    const shadow = loadShadow(await this.deps.shadows.get(uid))
    if (!this.live(uid, gen) || this.engine) return this.engine
    const live = () => this.live(uid, gen)
    const data = this.deps.data
    this.engine = new SyncEngine(
      shadow,
      {
        get: () => {
          if (!live()) throw new SyncCancelled()
          return data.get()
        },
        apply: (changes, pos) => {
          if (!live()) throw new SyncCancelled()
          data.apply(changes, pos)
        },
        defaults: () => data.defaults(),
      },
      this.deps.transport(uid, live),
      this.deps.now,
    )
    return this.engine
  }

  /** Saves the bookkeeping, after the data it describes. */
  async save() {
    const e = this.engine
    const uid = this.uid
    if (!e || !uid) return
    await this.deps.data.flush()
    if (this.engine === e && this.owns(uid)) await this.deps.shadows.set(uid, e.shadow)
  }

  /** Stops the engine: requests in flight are dropped. */
  async stop(save: boolean) {
    const e = this.engine
    const uid = this.uid
    this.gen++
    this.engine = null
    if (!e) return
    e.cancel()
    if (save && uid && this.owns(uid)) {
      await this.deps.data.flush()
      await this.deps.shadows.set(uid, e.shadow)
    }
  }

  /**
   * keep: the data stays here, still owned by this account.
   * remove: the data is deleted from this device (the account keeps its copy).
   * detach: the data stays here, still the account's, without its sync bookkeeping (its synced copy was deleted).
   */
  async signOut(mode: SignOutMode) {
    const uid = this.uid
    await this.stop(mode === 'keep')
    this.uid = null
    this.waiting = null
    if (!uid || mode === 'keep') return
    const o = this.deps.owner.get()
    if (o?.id === uid) {
      // first, so sync in other tabs stops before anything changes
      if (mode === 'remove') {
        this.deps.owner.set(null)
        this.deps.data.clear()
        await this.deps.data.flush()
      } else this.deps.owner.set({ ...o, detached: true })
    }
    await this.deps.shadows.del(uid)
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
 * What a reconnect attempt found. Only a sign-in service that loaded and
 * answered says "signed out"; anything else (offline, blocked, half-loaded) is
 * a network problem, and the device stays signed in and retries.
 */
export function resumeOutcome(r: { loaded: boolean; status?: string; hasUser: boolean; online: boolean }): 'signed-in' | 'signed-out' | 'offline' {
  if (r.loaded && r.hasUser) return 'signed-in'
  if (r.loaded && r.online && r.status === 'ready') return 'signed-out'
  return 'offline'
}

/** Delay before reconnect attempt `n` (0-based): 5 s, 10 s, 20 s... up to 5 min. */
export const retryDelay = (n: number) => Math.min(5000 * 2 ** n, 300_000)
