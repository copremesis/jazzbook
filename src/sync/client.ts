// Sign-in and sync, loaded on demand (see ./account). Clerk's script and UI come
// from Clerk's CDN, so none of it is in the app bundle or the offline cache.
import type { Clerk } from '@clerk/clerk-js'
import { get, set } from 'idb-keyval'
import { getState, mergePrefs, setPrefs, setUser, subscribe } from '../state/store'
import { flag, requestPersistentStorage, setAccount } from './account'
import { newShadow, SyncEngine, type PullResult, type PushResult, type Shadow, type Transport } from './engine'
import { applyChanges } from './items'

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

function loadClerk(): Promise<Clerk> {
  clerkP ??= (async () => {
    await loadScript(`https://${frontendApi()}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, { 'data-clerk-publishable-key': PK! })
    const clerk = window.Clerk
    if (!clerk) throw new Error('Could not load sign-in.')
    // the sign-in screens are a second script, fetched only when they're opened
    const ui = new Promise<unknown>((r) => (resolveUI = r))
    await clerk.load({ ui: { ClerkUI: ui as never }, routerPush: spaNavigate, routerReplace: spaNavigate })
    clerk.addListener(({ user }) => onUser(user ?? null))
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

export async function signIn() {
  flag.set(flag.get() ?? 'pending') // so a Google sign-in that leaves the page finishes on return
  const clerk = await loadClerk()
  if (clerk.user) return onUser(clerk.user)
  await loadUI()
  setAccount({ status: 'off' })
  clerk.openSignIn({ appearance: appearance() } as never)
}

export async function openProfile() {
  const clerk = await loadClerk()
  await loadUI()
  clerk.openUserProfile({ appearance: appearance() } as never)
}

export async function signOut() {
  uidWanted = null
  await stop()
  flag.set(null)
  setAccount({ status: 'off' }, true)
  const clerk = await loadClerk()
  await clerk.signOut()
}

/** Page load on a device that was signed in. */
export async function resume() {
  const clerk = await loadClerk()
  if (!clerk.user) flag.set(null)
  onUser(clerk.user ?? null)
}

export async function syncNow() {
  if (runner) return kick(true)
  channel?.postMessage('sync') // another tab is running sync
}

// ---- sync runner ----

type ClerkUser = NonNullable<Clerk['user']>

interface Runner {
  uid: string
  engine: SyncEngine | null
  release: () => void
  cleanup: (() => void)[]
}
let runner: Runner | null = null
let uidWanted: string | null = null
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('jazzbook-account') : null
channel?.addEventListener('message', (e) => {
  if (e.data === 'sync' && runner?.engine) void kick(true)
})

function onUser(user: ClerkUser | null) {
  if (!user) {
    // keep "pending" while the sign-in window is open (or a Google sign-in left the page)
    if (flag.get() !== 'pending') flag.set(null)
    setAccount({ status: 'off' }, true)
    uidWanted = null
    void stop()
    return
  }
  flag.set(user.id)
  setAccount({
    status: 'on',
    name: user.fullName || user.username || undefined,
    email: user.primaryEmailAddress?.emailAddress,
    image: user.hasImage ? user.imageUrl : undefined,
  })
  // Clerk calls this on every session refresh: only (re)start when the account changes
  if (uidWanted === user.id) return
  uidWanted = user.id
  void stop().then(() => start(user.id))
}

function start(uid: string) {
  // one tab per browser runs sync; the others pick up its changes through the store
  const run = async (release: () => void) => {
    if (uidWanted !== uid) return release()
    runner = { uid, engine: null, release, cleanup: [] }
    const shadow = (await get<Shadow>(`sync:${uid}`)) ?? newShadow()
    if (runner?.uid !== uid) return
    runner.engine = new SyncEngine(shadow, local, transport)
    const on = (target: EventTarget, ev: string, fn: () => void) => {
      target.addEventListener(ev, fn)
      runner!.cleanup.push(() => target.removeEventListener(ev, fn))
    }
    let seenUser = getState().user
    let seenPrefs = getState().prefs
    runner.cleanup.push(
      subscribe(() => {
        const s = getState()
        if (s.user === seenUser && s.prefs === seenPrefs) return
        seenUser = s.user
        seenPrefs = s.prefs
        schedule(2000, false)
      }),
    )
    on(document, 'visibilitychange', () => document.visibilityState === 'visible' && void kick(true))
    on(window, 'online', () => void kick(true))
    let ticks = 0
    const iv = window.setInterval(() => {
      ticks++
      if (document.visibilityState === 'visible' || ticks % 5 === 0) void kick(true)
    }, 60_000)
    runner.cleanup.push(() => clearInterval(iv))
    requestPersistentStorage()
    await kick(true)
  }
  if (navigator.locks)
    void navigator.locks.request(`jazzbook-sync`, () => new Promise<void>((release) => void run(release)))
  else void run(() => {})
}

/** Stops this tab's sync runner (if it has one), saving its bookkeeping. */
async function stop() {
  const r = runner
  if (!r) return
  runner = null
  clearTimeout(timer)
  r.cleanup.forEach((f) => f())
  if (r.engine) await set(`sync:${r.uid}`, r.engine.shadow)
  r.release()
}

const local = {
  get: () => ({ user: getState().user, prefs: getState().prefs }),
  apply(changes: Parameters<typeof applyChanges>[2]) {
    const user = changes.filter((c) => !c.k.startsWith('pr:'))
    const prefs = changes.filter((c) => c.k.startsWith('pr:'))
    if (user.length) setUser((u) => applyChanges(u, getState().prefs, user).user)
    if (prefs.length) setPrefs((p) => mergePrefs(applyChanges(getState().user, p, prefs).prefs))
  },
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function call<T>(method: 'GET' | 'POST', url: string, body?: unknown): Promise<T> {
  const clerk = await loadClerk()
  const token = await clerk.session?.getToken()
  if (!token) throw new HttpError(401, 'Signed out')
  const init: RequestInit = { method, headers: { authorization: `Bearer ${token}` } }
  if (body !== undefined) {
    init.headers = { ...init.headers, 'content-type': 'application/json' }
    init.body = JSON.stringify(body)
  }
  const res = await fetch(url, init)
  if (!res.ok) {
    const msg = await res.json().then((j: { error?: string }) => j.error, () => '')
    throw new HttpError(res.status, msg || `Sync failed (${res.status})`)
  }
  return res.json() as Promise<T>
}

const transport: Transport = {
  pull: (since) => call<PullResult>('GET', `/api/sync?since=${since}`),
  push: (base, items) => call<PushResult>('POST', '/api/sync', { base, items }),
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

/** Runs a sync round now. Without `pull`, only talks to the server if something changed here. */
async function kick(pull: boolean) {
  const r = runner
  const engine = r?.engine
  if (!engine) return
  if (busy) {
    again = true
    return
  }
  if (!pull) {
    engine.diff()
    if (!Object.keys(engine.shadow.dirty).length) return saveSoon()
  }
  if (!navigator.onLine) return
  busy = true
  setAccount({ syncing: true })
  try {
    await engine.sync()
    failures = 0
    if (runner === r) setAccount({ syncing: false, lastSync: Date.now(), error: undefined })
  } catch (e) {
    const err = e as HttpError
    if (runner !== r) return
    setAccount({ syncing: false, error: err.status === 401 ? undefined : err.message || 'Offline, will retry' })
    if (err.status === 401) {
      const clerk = await loadClerk()
      if (!clerk.user) return onUser(null)
    }
    failures++
    schedule(Math.min(5000 * 2 ** failures, 300_000), true)
  } finally {
    busy = false
    saveSoon()
    if (again && runner === r) {
      again = false
      void kick(true)
    }
  }
}

/** Saves the sync bookkeeping a little after the store has saved the data it describes. */
function saveSoon() {
  const r = runner
  if (!r?.engine) return
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => void set(`sync:${r.uid}`, r.engine!.shadow), 1000)
}
