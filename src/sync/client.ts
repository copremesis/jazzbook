// Sign-in and sync, loaded on demand (see ./account). Clerk's script and UI come
// from Clerk's CDN, so none of it is in the app bundle or the offline cache.
// Which account owns the data here, and switching between accounts, is in ./session.
import type { Clerk } from '@clerk/clerk-js'
import { del, get, set } from 'idb-keyval'
import { flushPersist, getState, mergePrefs, setPrefs, setUser, subscribe, type UserData } from '../state/store'
import { flag, getAccount, OWNER, owner, profile, requestPersistentStorage, setAccount, type Profile } from './account'
import { SyncCancelled, SyncReset, type PullResult, type PushResult } from './engine'
import { applyChanges } from './items'
import { FORMAT, FORMAT_HEADER, SYNCED_PREFS, USER_HEADER } from './schema'
import { finishOutcome, resumeOutcome, retryDelay, SyncSession, type SignOutMode } from './session'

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

function loadClerk(): Promise<Clerk> {
  clerkP ??= (async () => {
    if (!window.Clerk) await loadScript(`https://${frontendApi()}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, { 'data-clerk-publishable-key': PK! })
    const clerk = window.Clerk
    if (!clerk) throw new Error('Could not load sign-in.')
    // the sign-in screens are a second script, fetched only when they're opened
    const ui = new Promise<unknown>((r) => (resolveUI = r))
    await clerk.load({ ui: { ClerkUI: ui as never }, routerPush: spaNavigate, routerReplace: spaNavigate })
    clerk.addListener(({ user }) => {
      if (user) onUser(user)
      else if (saysSignedOut(clerk)) onUser(null)
      else if (flag.uid()) setAccount({ offline: true }) // couldn't check: stay signed in
    })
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
export async function finishSignIn(returning: boolean) {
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
  clerk.openUserProfile({ appearance: appearance() } as never)
}

/** True when this tab talks to the sign-in service (otherwise a reconnect is needed first). */
export const connected = () => wanted !== null

/**
 * keep: data stays on this device (still this account's).
 * remove: data is deleted from this device (the account keeps its copy).
 */
export async function signOut(mode: SignOutMode = 'keep') {
  wanted = null
  flag.set(null) // first: other tabs stop syncing before anything changes
  await serial(async () => {
    await stopRunner()
    await session.signOut(mode)
  })
  profile.set(null)
  setAccount({ status: 'off', lastSync: getAccount().lastSync }, true)
  try {
    const clerk = await loadClerk()
    await clerk.signOut()
  } catch {
    // offline: this device is signed out anyway (it won't reconnect on start)
  }
}

/** Page load on a device that was signed in. Network problems keep it signed in (see account.ts tryResume). */
export async function resume(): Promise<'signed-in' | 'signed-out' | 'offline'> {
  let clerk: Clerk
  try {
    clerk = await loadClerk()
  } catch {
    setAccount({ offline: true })
    return 'offline'
  }
  const out = resumeOutcome({ loaded: clerk.loaded, status: clerk.status, hasUser: !!clerk.user, online: navigator.onLine })
  if (out === 'signed-in') onUser(clerk.user!)
  else if (out === 'signed-out') {
    flag.set(null)
    onUser(null)
  } else setAccount({ offline: true })
  return out
}

export async function syncNow() {
  if (runner) return kick(true)
  channel?.postMessage('sync') // another tab is running sync
}

/** The user saved a backup and agreed: replace the other account's data here with this account's. */
export async function confirmSwitch() {
  const uid = wanted
  if (!uid) return
  await serial(() => session.confirmSwitch())
  if (wanted !== uid) return
  setAccount({ switching: undefined })
  startRunner(uid)
}

/** Deletes everything synced for this account from the server, then signs this device out (its data stays). */
export async function deleteSyncedData() {
  const uid = wanted
  if (!uid) throw new Error('Sign in first.')
  await serial(async () => {
    await stopRunner()
    await session.stop(true)
  })
  try {
    await call('DELETE', '/api/sync', uid, () => wanted === uid)
  } catch (e) {
    if (wanted === uid) void serial(() => begin(uid, getAccount().email || getAccount().name))
    throw e
  }
  await signOut('detach')
  setAccount({ notice: 'Your synced data was deleted from the server and this device is signed out. Everything on this device is still here.' })
}

/** After the account's synced data was deleted elsewhere: upload this device's data to it again. */
export async function uploadAgain() {
  session.engine?.restart()
  setAccount({ reset: false })
  await kick(true)
}

// ---- account changes ----

type ClerkUser = NonNullable<Clerk['user']>

const session = new SyncSession({
  owner,
  shadows: {
    get: (uid) => get(`sync2:${uid}`),
    set: (uid, s) => set(`sync2:${uid}`, s),
    del: async (uid) => {
      await del(`sync2:${uid}`)
      await del(`sync:${uid}`) // the format before items were per setting and per playlist song
    },
  },
  data: {
    get: () => ({ user: getState().user, prefs: getState().prefs }),
    apply(changes, pos) {
      const user = changes.filter((c) => !c.k.startsWith('pr:'))
      const prefs = changes.filter((c) => c.k.startsWith('pr:'))
      if (user.length) setUser((u) => applyChanges(u, getState().prefs, user, pos).user)
      if (prefs.length) setPrefs((p) => mergePrefs(applyChanges(getState().user, p, prefs).prefs))
    },
    clear() {
      const empty: UserData = { songs: {}, trash: {}, playlists: [], viewed: {}, edited: {}, imported: {}, songPrefs: {}, favorites: {}, deleted: {} }
      setUser(() => empty)
      const d = mergePrefs(undefined)
      setPrefs((p) => ({ ...p, ...Object.fromEntries(SYNCED_PREFS.map((k) => [k, d[k]])) }))
    },
    flush: flushPersist,
    defaults: () => mergePrefs(undefined),
  },
  transport: (uid, live) => ({
    pull: (since) => call<PullResult>('GET', `/api/sync?since=${since}`, uid, live),
    push: (base, items, epoch) => call<PushResult>('POST', '/api/sync', uid, live, { base, epoch, items }),
  }),
})

/** the account this tab wants to sync (null = signed out) */
let wanted: string | null = null
let queue: Promise<unknown> = Promise.resolve()
/** account changes run one at a time */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const p = queue.then(fn, fn)
  queue = p.catch(() => {})
  return p
}

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('jazzbook-account') : null
channel?.addEventListener('message', (e) => {
  if (e.data === 'sync' && runner) void kick(true)
})
// another tab switched accounts (or signed out): follow it
window.addEventListener('storage', (e) => {
  if (e.key !== OWNER || !wanted) return
  const uid = wanted
  // signing out there: stop here and let Clerk's sign-out event do the rest
  if (flag.uid() !== uid) return void serial(stopRunner)
  void serial(() => begin(uid, getAccount().email || getAccount().name))
})

function onUser(user: ClerkUser | null) {
  if (!user) {
    // keep "pending" while the sign-in window is open (or a Google sign-in left the page)
    if (!flag.pending()) flag.set(null)
    profile.set(null)
    setAccount({ status: 'off', lastSync: getAccount().lastSync }, true)
    wanted = null
    void serial(async () => {
      await stopRunner()
      await session.signOut('keep')
    })
    return
  }
  flag.set(user.id)
  const p: Profile = {
    name: user.fullName || user.username || undefined,
    email: user.primaryEmailAddress?.emailAddress,
    image: user.hasImage ? user.imageUrl : undefined,
  }
  profile.set(p)
  setAccount({ status: 'on', ...p, offline: false, notice: undefined })
  // Clerk calls this on every session refresh: only (re)start when the account changes
  if (wanted === user.id) return
  wanted = user.id
  void serial(() => begin(user.id, p.email || p.name))
}

async function begin(uid: string, label?: string) {
  if (wanted !== uid) return
  await stopRunner()
  const r = await session.signIn(uid, label)
  if (wanted !== uid) return
  if (r === 'switch') {
    const from = session.waiting?.label || 'another account'
    setAccount({ switching: { from } })
    const unsynced = await session.unsynced().catch(() => 0)
    if (wanted === uid && session.waiting) setAccount({ switching: { from, unsynced } })
    return
  }
  setAccount({ switching: undefined })
  startRunner(uid)
}

// ---- sync runner ----

interface Runner {
  uid: string
  release: () => void
  cleanup: (() => void)[]
}
let runner: Runner | null = null
let lockGen = 0

function startRunner(uid: string) {
  const my = ++lockGen
  // one tab per browser runs sync; the others pick up its changes through the store
  const run = async (release: () => void) => {
    if (my !== lockGen || wanted !== uid) return release()
    const engine = await session.start().catch(() => null)
    if (!engine || my !== lockGen || wanted !== uid) return release()
    const r: Runner = (runner = { uid, release, cleanup: [] })
    const on = (target: EventTarget, ev: string, fn: () => void) => {
      target.addEventListener(ev, fn)
      r.cleanup.push(() => target.removeEventListener(ev, fn))
    }
    let seenUser = getState().user
    let seenPrefs = getState().prefs
    r.cleanup.push(
      subscribe(() => {
        const s = getState()
        if (s.user === seenUser && s.prefs === seenPrefs) return
        seenUser = s.user
        seenPrefs = s.prefs
        schedule(2000, false)
      }),
    )
    on(document, 'visibilitychange', () => (document.visibilityState === 'visible' ? void kick(true) : void session.save()))
    on(window, 'pagehide', () => void session.save())
    on(window, 'online', () => void kick(true))
    let ticks = 0
    const iv = window.setInterval(() => {
      ticks++
      if (document.visibilityState === 'visible' || ticks % 5 === 0) void kick(true)
    }, 60_000)
    r.cleanup.push(() => clearInterval(iv))
    requestPersistentStorage()
    await kick(true)
  }
  if (navigator.locks) void navigator.locks.request('jazzbook-sync', () => new Promise<void>((release) => void run(release)))
  else void run(() => {})
}

/** Stops this tab's sync runner (if it has one), saving its bookkeeping before another tab can take over. */
async function stopRunner() {
  lockGen++
  const r = runner
  runner = null
  clearTimeout(timer)
  clearTimeout(saveTimer)
  if (!r) return
  r.cleanup.forEach((f) => f())
  await session.save().catch(() => {})
  r.release()
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function call<T>(method: 'GET' | 'POST' | 'DELETE', url: string, uid: string, live: () => boolean, body?: unknown): Promise<T> {
  const clerk = await loadClerk()
  // only ever with this account's session, and only while this account is still the one syncing
  if (!live() || clerk.user?.id !== uid) throw new SyncCancelled()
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

/** Runs a sync round now. Without `pull`, only talks to the server if something changed here. */
async function kick(pull: boolean) {
  const r = runner
  const engine = session.engine
  if (!r || !engine || getAccount().reset) return
  if (busy) {
    again = true
    return
  }
  if (!pull) {
    try {
      engine.diff()
    } catch {
      return // signed out or switched meanwhile
    }
    if (!engine.pending()) return saveSoon()
  }
  if (!navigator.onLine) {
    setAccount({ offline: true, unsynced: engine.pending() })
    return saveSoon()
  }
  busy = true
  setAccount({ syncing: true })
  try {
    await engine.sync()
    failures = 0
    if (runner === r) setAccount({ syncing: false, offline: false, lastSync: Date.now(), error: problems(engine.problems().length), unsynced: engine.pending() })
  } catch (e) {
    if (runner !== r || e instanceof SyncCancelled) return setAccount({ syncing: false })
    if (e instanceof SyncReset) return setAccount({ syncing: false, reset: true, unsynced: engine.pending() })
    const err = e as HttpError
    const status = err.status ?? 0
    // no reply at all: a network problem, not an error to show
    setAccount({ syncing: false, offline: !status, error: status === 401 || !status ? undefined : err.message || 'Sync failed, will retry', unsynced: engine.pending() })
    if (status === 401 || status === 409) {
      const clerk = await loadClerk().catch(() => null)
      if (clerk && runner === r) {
        if (clerk.user && clerk.user.id !== r.uid) return onUser(clerk.user)
        if (!clerk.user && saysSignedOut(clerk)) return onUser(null)
      }
    }
    failures++
    schedule(retryDelay(failures), true)
  } finally {
    busy = false
    saveSoon()
    // asked again meanwhile (by this runner, or by a new one after an account change)
    if (again) {
      again = false
      if (runner) void kick(true)
    }
  }
}

/** Saves the sync bookkeeping soon (always after the data it describes: see SyncSession.save). */
function saveSoon() {
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => void session.save().catch(() => {}), 1000)
}
