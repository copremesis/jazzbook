// Sign-in and sync, loaded on demand (see ./account). Clerk's script and UI come
// from Clerk's CDN, so none of it is in the app bundle or the offline cache. It
// is fetched only to sign in or out, for the account screens, and for the
// session token of a sync request: everything else runs from what this device
// saved (see ./session), the same with or without a connection.
import type { Clerk } from '@clerk/clerk-js'
import { del, get, set } from 'idb-keyval'
import { deleteTakes } from '../components/Record'
import { flushPersist, getState, mergePrefs, setPrefs, setUser, songById, subscribe } from '../state/store'
import { ACCOUNT_FLAG, flag, getAccount, lastSyncOf, ls, OWNER, owner, profile, requestPersistentStorage, setAccount, type Account, type Profile } from './account'
import { SyncCancelled, SyncReset, type PullResult, type PushResult } from './engine'
import { applyChanges, type Change } from './items'
import { FORMAT, FORMAT_HEADER, USER_HEADER } from './schema'
import { deleteAccount as deleteAccountSteps, finishOutcome, resumeOutcome, retryDelay, SyncSession, type SignOutMode } from './session'

declare global {
  interface Window {
    Clerk?: Clerk
    __internal_ClerkUICtor?: unknown
  }
}

const PK = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined

// ---- Clerk ----

function frontendApi(): string {
  if (!PK) throw new Error('Sign-in is not set up on this site.')
  return atob(PK.split('_')[2] ?? '').replace(/\$$/, '')
}

function loadScript(src: string, attrs: Record<string, string> = {}) {
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.crossOrigin = 'anonymous'
    for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v)
    s.onload = () => resolve()
    s.onerror = () => {
      s.remove()
      reject(new Error('Could not load sign-in. Check your connection.'))
    }
    document.head.appendChild(s)
  })
}

/**
 * Clerk "navigates" after signing in (by default to the page it's on). The app
 * has no sign-in pages, so stay put unless it's really a different page.
 */
function spaNavigate(to: string) {
  const u = new URL(to, location.href)
  if (u.origin === location.origin && u.pathname === location.pathname && u.search === location.search) return
  location.assign(u)
}

let clerkP: Promise<Clerk> | null = null
let resolveUI: ((ctor: unknown) => void) | null = null
let uiP: Promise<void> | null = null

/** Clerk answered and said nobody is signed in (as opposed to: it couldn't be reached). */
const saysSignedOut = (clerk: Clerk) => resumeOutcome({ loaded: clerk.loaded, status: clerk.status, hasUser: !!clerk.user, online: navigator.onLine }) === 'signed-out'

/** localStorage: this device signed out while Clerk couldn't be reached; its session ends the next time Clerk loads. */
const SIGN_OUT = 'jazzbook.signOut'
async function endClerkSession(clerk: Clerk) {
  if (!ls.get(SIGN_OUT)) return
  await clerk.signOut()
  ls.set(SIGN_OUT, null)
}

function loadClerk(): Promise<Clerk> {
  clerkP ??= (async () => {
    if (!window.Clerk) await loadScript(`https://${frontendApi()}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, { 'data-clerk-publishable-key': PK! })
    const clerk = window.Clerk
    if (!clerk) throw new Error('Could not load sign-in.')
    // the sign-in screens are a second script, fetched only when they're opened
    const ui = new Promise<unknown>((r) => (resolveUI = r))
    await clerk.load({ ui: { ClerkUI: ui as never }, routerPush: spaNavigate, routerReplace: spaNavigate })
    await endClerkSession(clerk).catch(() => {})
    const report = () => {
      if (ls.get(SIGN_OUT)) return // signed out here: never signed back in by a stale session
      if (clerk.user) onUser(clerk.user)
      else if (saysSignedOut(clerk)) onUser(null)
    }
    clerk.addListener(report)
    report()
    return clerk
  })()
  clerkP.catch(() => (clerkP = null))
  return clerkP
}

function loadUI() {
  uiP ??= loadScript(`https://${frontendApi()}/npm/@clerk/ui@1/dist/ui.browser.js`).then(() => resolveUI?.(window.__internal_ClerkUICtor))
  uiP.catch(() => (uiP = null))
  return uiP
}

/** Clerk colors from the app's own theme variables. */
function appearance() {
  const css = getComputedStyle(document.documentElement)
  const v = (name: string) => css.getPropertyValue(name).trim()
  return {
    variables: {
      colorPrimary: v('--accent'),
      colorBackground: v('--pane'),
      colorForeground: v('--text'),
      colorText: v('--text'),
      colorMutedForeground: v('--muted'),
      colorTextSecondary: v('--muted'),
      colorInput: v('--field'),
      colorInputBackground: v('--field'),
      colorInputForeground: v('--text'),
      colorInputText: v('--text'),
      colorNeutral: v('--text'),
      colorDanger: v('--danger'),
      borderRadius: '8px',
    },
  }
}

/** When the sign-in window closes without a session, the sign-in is over: forget "pending". */
function watchSignInClose(clerk: Clerk) {
  let seen = false
  const done = () => {
    obs.disconnect()
    clearTimeout(giveUp)
  }
  const obs = new MutationObserver(() => {
    if (document.querySelector('.cl-modalBackdrop')) {
      seen = true
      return
    }
    if (!seen) return
    done()
    // a finished sign-in closes the window too: give Clerk a moment to report the session
    setTimeout(() => {
      if (clerk.user || !flag.pending()) return
      flag.set(null)
      if (getAccount().status !== 'on') setAccount({ status: 'off' })
    }, 1500)
  })
  obs.observe(document.body, { childList: true, subtree: true })
  const giveUp = setTimeout(() => !seen && done(), 30_000)
}

export async function signIn() {
  if (!flag.uid()) flag.set(`pending:${Date.now()}`) // so a Google sign-in that leaves the page finishes on return
  try {
    const clerk = await loadClerk()
    await endClerkSession(clerk)
    if (clerk.user) return onUser(clerk.user)
    await loadUI()
    setAccount({ status: 'off' })
    clerk.openSignIn({ appearance: appearance() } as never)
    watchSignInClose(clerk)
  } catch (e) {
    if (flag.pending()) flag.set(null)
    throw e
  }
}

/**
 * Page load while a sign-in was in progress (a Google sign-in leaves the page
 * and comes back): load sign-in, finish the session, and with it replace the
 * "pending" flag by the account (see onUser). `returning`: the page address
 * carried the sign-in provider's answer.
 */
async function finishSignIn(returning: boolean) {
  let clerk: Clerk
  try {
    clerk = await loadClerk()
  } catch {
    setAccount({ status: 'off' }) // offline: the flag stays until it expires, and the next start tries again
    return
  }
  const out = finishOutcome({ loaded: clerk.loaded, status: clerk.status, hasUser: !!clerk.user, online: navigator.onLine, returning })
  if (out === 'signed-in') return onUser(clerk.user!)
  if (out === 'continue') {
    // the sign-in screens pick up where the provider left off; Clerk then reports the user (see loadClerk)
    try {
      await loadUI()
    } catch {
      setAccount({ status: 'off' })
      return
    }
    watchSignInClose(clerk)
    setTimeout(() => {
      if (clerk.user || !flag.pending() || document.querySelector('.cl-modalBackdrop')) return
      flag.set(null)
      if (getAccount().status !== 'on') setAccount({ status: 'off' })
    }, 20_000)
    return
  }
  if (out === 'abandoned' && flag.pending()) flag.set(null)
  if (getAccount().status !== 'on') setAccount({ status: 'off' })
}

export async function openProfile() {
  const clerk = await loadClerk()
  await loadUI()
  // the account is deleted from Settings (see deleteAccount), which deletes its synced data first
  clerk.openUserProfile({ appearance: { ...appearance(), elements: { profileSection__danger: { display: 'none' } } } } as never)
}

// ---- the account on this device ----

type ClerkUser = NonNullable<Clerk['user']>

const session = new SyncSession({
  owner,
  shadows: {
    get: (key) => get(`sync2:${key}`),
    set: (key, s) => set(`sync2:${key}`, s),
    del: (key) => del(`sync2:${key}`),
  },
  data: {
    get: () => ({ user: getState().user, prefs: getState().prefs }),
    apply(changes: Change[], pos) {
      const user = changes.filter((c) => !c.k.startsWith('pr:'))
      const prefs = changes.filter((c) => c.k.startsWith('pr:'))
      if (user.length) setUser((u) => applyChanges(u, getState().prefs, user, pos).user)
      if (prefs.length) setPrefs((p) => mergePrefs(applyChanges(getState().user, p, prefs).prefs))
      // (recordings of songs deleted elsewhere stay: the takes panel lists them under deleted songs)
    },
    set({ user, prefs }) {
      setUser(() => user)
      setPrefs(() => prefs)
    },
    flush: flushPersist,
    defaults: () => mergePrefs(undefined),
  },
  transport: (uid, live) => {
    // only while this account is still the one signed in here (another tab may have signed out)
    const ok = () => live() && flag.uid() === uid
    return {
      pull: (since) => call<PullResult>('GET', `/api/sync?since=${since}`, uid, ok),
      push: (base, items, epoch) => call<PushResult>('POST', '/api/sync', uid, ok, { base, epoch, items }),
    }
  },
})

let queue: Promise<unknown> = Promise.resolve()
/** account changes run one at a time */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const p = queue.then(fn, fn)
  queue = p.catch(() => {})
  return p
}

const label = (p: Profile | null) => p?.email || p?.name
function showSignedOut() {
  profile.set(null)
  setAccount({ status: 'off' }, true)
}

/** On start (see account.ts resumeSync), and when another tab signs in, out or switches: follow what this device saved, without waiting for Clerk. */
export async function start(returning: boolean | null = null) {
  if (returning !== null) void finishSignIn(returning)
  const uid = flag.uid()
  if (uid) setAccount({ status: 'on', ...profile.get(), lastSync: lastSyncOf(uid) })
  await (uid ? begin(uid, label(profile.get())) : serial(() => session.signOut('keep')).then(follow))
}
window.addEventListener('storage', (e) => {
  if (e.key !== OWNER && e.key !== ACCOUNT_FLAG) return
  if (!flag.uid() && getAccount().status === 'on') showSignedOut()
  void start()
})

/** `uid` is signed in here: sync with it, or ask before replacing another account's data. */
async function begin(uid: string, label?: string) {
  try {
    const r = await serial(() => session.signIn(uid, label))
    if (flag.uid() !== uid) return
    if (r === 'switch') {
      const from = session.waiting?.label || 'another account'
      setAccount({ switching: { from } })
      const unsynced = await session.unsynced().catch(() => 0)
      if (session.waiting) setAccount({ switching: { from, unsynced } })
    } else setAccount({ switching: undefined })
  } catch (e) {
    setAccount({ error: `Could not save the data on this device (${(e as Error).message}). Nothing changed, and sync is off.` })
  }
  await follow()
}

function onUser(user: ClerkUser | null) {
  if (!user) {
    if (flag.pending() || !flag.uid()) return // (the sign-in window may be open, or a Google sign-in left the page)
    // signed out elsewhere, or the session ended: the data stays here, still its owner's
    flag.set(null)
    showSignedOut()
    void serial(() => session.signOut('keep'))
    return
  }
  flag.set(user.id)
  const p: Profile = {
    name: user.fullName || user.username || undefined,
    email: user.primaryEmailAddress?.emailAddress,
    image: user.hasImage ? user.imageUrl : undefined,
  }
  profile.set(p)
  setAccount({ status: 'on', ...p, notice: undefined, lastSync: lastSyncOf(user.id) })
  // Clerk calls this on every session refresh: only act when the account changes
  if (session.uid !== user.id) void begin(user.id, label(p))
}

/**
 * keep: the data stays on this device (still this account's).
 * remove: the data and every recording are deleted from this device (the account keeps its synced copy).
 * detach: keep, after the account's synced data was deleted.
 * Works offline: the sign-in service hears of it when it can be reached.
 */
export async function signOut(mode: SignOutMode = 'keep') {
  const uid = flag.uid()
  flag.set(null) // first: no tab syncs while the data changes
  try {
    await serial(() => session.signOut(mode))
  } catch (e) {
    flag.set(uid)
    throw new Error(`Could not remove the data from this device (${(e as Error).message}). Nothing was removed.`)
  }
  showSignedOut()
  if (mode === 'remove') void deleteTakes(null).catch(() => {})
  ls.set(SIGN_OUT, '1')
  void loadClerk()
    .then(endClerkSession)
    .catch(() => {})
  await follow()
}

/** The user saved a backup and agreed: replace the other account's data here with this account's. */
export async function confirmSwitch() {
  const songs = Object.keys(getState().user.songs)
  await serial(() => session.confirmSwitch()) // throws when the emptied data can't be saved: then nothing changed
  setAccount({ switching: undefined })
  void deleteTakes(songs.filter((id) => !songById(id))).catch(() => {}) // the other account's own songs left
  await follow()
}

/** Deletes everything synced for this account from the server, then signs this device out (its data stays). */
export async function deleteSyncedData() {
  const uid = flag.uid()
  if (!uid || owner.get()?.id !== uid) throw new Error('Sign in first.')
  await call('DELETE', '/api/sync', uid, () => flag.uid() === uid)
  await signOut('detach')
  setAccount({ notice: 'Your synced data was deleted from the server and this device is signed out. Everything on this device is still here.' })
}

/** Deletes the synced data, then the account itself; this device keeps its data, owned by nobody. */
export async function deleteAccount() {
  const uid = flag.uid()
  if (!uid || owner.get()?.id !== uid) throw new Error('Sign in first.')
  const clerk = await loadClerk()
  await deleteAccountSteps({
    deleteData: () => call('DELETE', '/api/sync', uid, () => flag.uid() === uid),
    deleteUser: async () => {
      if (clerk.user?.id !== uid) throw new Error('Signed in as another account.')
      await clerk.user.delete().catch((e: Error) => {
        throw new Error(`Your synced data was deleted, but the account could not be (${e.message}). Try again.`)
      })
    },
    signOut: () => signOut('local'),
  })
  setAccount({ notice: 'Your account and its synced data were deleted. Everything on this device is still here.' })
}

/** "Sync now", or "Upload this device's data" after the synced copy was deleted: done by the tab that runs sync. */
export function command(c: 'sync' | 'upload') {
  if (!runner) return channel?.postMessage({ command: c })
  if (c === 'upload') {
    session.engine?.restart()
    status({ reset: false })
  }
  failures = 0
  void kick(true)
}

// ---- sync runner: one tab per browser records the edits and syncs; the others get its changes through the store ----

interface Runner {
  release: () => void
  cleanup: (() => void)[]
}
let runner: Runner | null = null
let lockGen = 0

/** Runs the engine for the owner of the data here (in the tab holding the lock), or stops it. */
async function follow() {
  if (!owner.get()) return stopRunner()
  if (!runner) return startRunner()
  const e = await serial(() => session.start())
  if (e) status({ reset: e.shadow.paused })
  await kick(true)
}

function startRunner() {
  const my = ++lockGen
  const run = async (release: () => void) => {
    if (my !== lockGen || !owner.get()) return release()
    const r: Runner = (runner = { release, cleanup: [] })
    const on = (target: EventTarget, ev: string, fn: () => void) => {
      target.addEventListener(ev, fn)
      r.cleanup.push(() => target.removeEventListener(ev, fn))
    }
    let seen = { user: getState().user, prefs: getState().prefs }
    r.cleanup.push(
      subscribe(() => {
        const { user, prefs } = getState()
        if (user === seen.user && prefs === seen.prefs) return
        seen = { user, prefs }
        session.engine?.touch() // stamped now, recorded a moment later
        schedule(1000, false)
      }),
    )
    on(document, 'visibilitychange', () => (document.visibilityState === 'visible' ? void kick(true) : void session.save().catch(() => {})))
    on(window, 'pagehide', () => void session.save().catch(() => {}))
    on(window, 'online', () => command('sync'))
    let ticks = 0
    const iv = window.setInterval(() => {
      ticks++
      if (document.visibilityState === 'visible' || ticks % 5 === 0) void kick(true)
    }, 60_000)
    r.cleanup.push(() => clearInterval(iv))
    requestPersistentStorage()
    await follow()
  }
  if (navigator.locks) void navigator.locks.request('jazzbook-sync', () => new Promise<void>((release) => void run(release)))
  else void run(() => {})
}

/** Stops this tab's runner (if it has one), saving its bookkeeping before another tab can take over. */
async function stopRunner() {
  lockGen++
  const r = runner
  runner = null
  clearTimeout(timer)
  clearTimeout(saveTimer)
  if (!r) return
  r.cleanup.forEach((f) => f())
  await session.stop()
  r.release()
}

// the runner's sync status, shown in every tab
const STATUS = ['syncing', 'lastSync', 'offline', 'error', 'unsynced', 'reset'] as const
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('jazzbook-account') : null
channel?.addEventListener('message', (e: MessageEvent<{ command?: 'sync' | 'upload'; status?: Partial<Account>; hello?: true }>) => {
  if (e.data.command && runner) command(e.data.command)
  if (e.data.status && !runner) setAccount(e.data.status)
  if (e.data.hello && runner) status(Object.fromEntries(STATUS.map((k) => [k, getAccount()[k]])))
})
channel?.postMessage({ hello: true })

function status(patch: Partial<Account>) {
  setAccount(patch)
  channel?.postMessage({ status: patch })
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function call<T>(method: 'GET' | 'POST' | 'DELETE', url: string, uid: string, live: () => boolean, body?: unknown): Promise<T> {
  const clerk = await loadClerk() // can't be reached: a network problem, retried
  // only ever with this account's session; when Clerk says otherwise, onUser follows it
  if (!live() || clerk.user?.id !== uid) throw clerk.user || saysSignedOut(clerk) || !live() ? new SyncCancelled() : new Error('Could not check the sign-in.')
  const token = await clerk.session?.getToken()
  if (!token) throw new HttpError(401, 'Signed out')
  if (!live()) throw new SyncCancelled()
  const headers: Record<string, string> = { authorization: `Bearer ${token}`, [FORMAT_HEADER]: String(FORMAT), [USER_HEADER]: uid }
  const init: RequestInit = { method, headers }
  if (body !== undefined) {
    headers['content-type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  const res = await fetch(url, init)
  if (!live()) throw new SyncCancelled()
  if (!res.ok) {
    const msg = await res.json().then((j: { error?: string }) => j.error, () => '')
    throw new HttpError(res.status, msg || `Sync failed (${res.status})`)
  }
  return res.json() as Promise<T>
}

let timer: number | undefined
let busy = false
let again = false
let failures = 0
let saveTimer: number | undefined

function schedule(ms: number, pull: boolean) {
  clearTimeout(timer)
  timer = window.setTimeout(() => void kick(pull), ms)
}

function problems(n: number) {
  return n ? `${n === 1 ? '1 change' : `${n} changes`} can't be synced (too large or not valid). ${n === 1 ? 'It stays' : 'They stay'} on this device.` : undefined
}

/** Records the edits made here, and syncs them while the owner is signed in. Without `pull`, only talks to the server if something changed. */
async function kick(pull: boolean) {
  const e = session.engine
  if (!runner || !e) return
  if (busy) {
    again = true
    return
  }
  try {
    e.diff()
  } catch {
    return // the owner changed meanwhile
  }
  saveSoon()
  if (flag.uid() !== owner.get()?.id || session.waiting) return status({ unsynced: e.pending() }) // synced once the owner signs in
  if (e.shadow.paused) return status({ reset: true, unsynced: e.pending() })
  if (!pull && !e.pending()) return
  if (!navigator.onLine) return status({ offline: true, unsynced: e.pending() })
  busy = true
  status({ syncing: true })
  try {
    await e.sync()
    failures = 0
    status({ syncing: false, offline: false, lastSync: Date.now(), error: problems(e.problems().length), unsynced: e.pending() })
  } catch (err) {
    if (err instanceof SyncCancelled) return status({ syncing: false })
    if (err instanceof SyncReset) return status({ syncing: false, reset: true, unsynced: e.pending() })
    const code = (err as HttpError).status ?? 0
    // no reply at all: a network problem, not an error to show
    status({ syncing: false, offline: !code, error: code === 401 || !code ? undefined : (err as Error).message || 'Sync failed, will retry', unsynced: e.pending() })
    schedule(retryDelay(failures++), true)
  } finally {
    busy = false
    saveSoon()
    if (again) {
      again = false
      void kick(true)
    }
  }
}

/** Saves the sync bookkeeping soon (always after the data it describes: see SyncSession.save). */
function saveSoon() {
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => void session.save().catch(() => {}), 1000)
}
