// Optional account: tiny always-loaded part. Sign-in (Clerk) and the sync
// engine live in ./client and are only downloaded when someone opens sign-in
// or was already signed in on this device.
import { useSyncExternalStore } from 'react'
import { getState, subscribe, type UserData } from '../state/store'

export interface Account {
  status: 'off' | 'loading' | 'on'
  name?: string
  email?: string
  image?: string
  syncing?: boolean
  lastSync?: number
  error?: string
}

/** localStorage: Clerk user id while signed in, "pending" while a sign-in is in progress. */
export const ACCOUNT_FLAG = 'jazzbook.account'
const LAST_SYNC = 'jazzbook.lastSync'

const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v === null) localStorage.removeItem(k)
      else localStorage.setItem(k, v)
    } catch {
      /* private mode */
    }
  },
}
export const flag = {
  get: () => ls.get(ACCOUNT_FLAG),
  set: (v: string | null) => ls.set(ACCOUNT_FLAG, v),
}

let account: Account = { status: flag.get() ? 'loading' : 'off', lastSync: Number(ls.get(LAST_SYNC)) || undefined }
const listeners = new Set<() => void>()

export function setAccount(patch: Partial<Account>, replace = false) {
  account = replace ? { status: 'off', ...patch } : { ...account, ...patch }
  if (patch.lastSync) ls.set(LAST_SYNC, String(patch.lastSync))
  listeners.forEach((l) => l())
}
export function useAccount(): Account {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => account,
  )
}
// the tab that runs sync records the last sync time; show it in every tab
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key === LAST_SYNC && e.newValue) setAccount({ lastSync: Number(e.newValue) })
  })

const client = () => import('./client')

export async function signIn() {
  setAccount({ status: 'loading', error: undefined })
  try {
    await (await client()).signIn()
  } catch (e) {
    setAccount({ status: 'off', error: (e as Error).message || 'Could not load sign-in. Check your connection.' })
  }
}
export async function signOut() {
  await (await client()).signOut()
}
export async function openProfile() {
  await (await client()).openProfile()
}
export async function syncNow() {
  await (await client()).syncNow()
}

/** On start: reconnect if this device was signed in, after the app has loaded and the browser is idle. */
export function resumeSync() {
  if (!flag.get()) return
  const go = () =>
    void client()
      .then((c) => c.resume())
      .catch(() => setAccount({ status: 'off', error: 'Could not reach the sync service.' }))
  const whenReady = () => {
    if (getState().ready) return (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500)))(go)
    const un = subscribe(() => {
      if (!getState().ready) return
      un()
      whenReady()
    })
  }
  whenReady()
}

// ---- keep local data safe ----
// Safari can evict site data after 7 days without a visit unless storage is
// persistent. Ask once, the first time the user adds something of their own.
const PERSIST = 'jazzbook.persist'
let seen: UserData | null = null
let counts = [0, 0, 0]
subscribe(() => {
  const { ready, user } = getState()
  if (!ready || user === seen) return
  const next = [Object.keys(user.favorites).length, Object.keys(user.songs).length, user.playlists.length]
  const grew = seen && next.some((n, i) => n > counts[i])
  seen = user
  counts = next
  if (grew) requestPersistentStorage()
})

export function requestPersistentStorage() {
  if (ls.get(PERSIST) || typeof navigator === 'undefined' || !navigator.storage?.persist) return
  ls.set(PERSIST, '1')
  void navigator.storage
    .persisted()
    .then((p) => p || navigator.storage.persist())
    .catch(() => {})
}
