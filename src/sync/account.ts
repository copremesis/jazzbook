// Optional account: tiny always-loaded part. Sign-in (Clerk) and the sync
// engine live in ./client and are only downloaded when someone opens sign-in
// or was already signed in on this device.
import { useSyncExternalStore } from 'react'
import { getState, subscribe, type UserData } from '../state/store'
import { isSignInReturn, parseFlag, retryDelay, startAction, type Owner, type SignOutMode } from './session'

export interface Profile {
  name?: string
  email?: string
  image?: string
}

export interface Account extends Profile {
  status: 'off' | 'loading' | 'on'
  syncing?: boolean
  lastSync?: number
  error?: string
  /** signed in, but the sign-in or sync service can't be reached right now; retrying */
  offline?: boolean
  /** local changes not synced yet */
  unsynced?: number
  /** the data on this device belongs to another account: waiting for the user before switching */
  switching?: { from: string; /** changes here that account's synced copy doesn't have */ unsynced?: number }
  /** the synced data of this account was deleted (from another device, and maybe uploaded again): sync is paused */
  reset?: boolean
  /** one-off message after an account action */
  notice?: string
}

/** localStorage: Clerk user id while signed in, "pending:<time>" while a sign-in is in progress. */
export const ACCOUNT_FLAG = 'jazzbook.account'
/** localStorage: the account the data on this device belongs to ({ id, label }). */
export const OWNER = 'jazzbook.owner'
/** localStorage: name, email and picture of the signed-in account, shown while offline. */
const PROFILE = 'jazzbook.profile'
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
const jsonLs = <T>(key: string) => ({
  get(): T | null {
    try {
      return JSON.parse(ls.get(key) ?? 'null') as T | null
    } catch {
      return null
    }
  },
  set: (v: T | null) => ls.set(key, v === null ? null : JSON.stringify(v)),
})

export const flag = {
  get: () => ls.get(ACCOUNT_FLAG),
  set: (v: string | null) => ls.set(ACCOUNT_FLAG, v),
  /** the account signed in on this device, if any */
  uid: () => {
    const f = parseFlag(ls.get(ACCOUNT_FLAG), Date.now())
    return f && f !== 'pending' ? f.uid : null
  },
  pending: () => parseFlag(ls.get(ACCOUNT_FLAG), Date.now()) === 'pending',
}
export const owner = jsonLs<Owner>(OWNER)
export const profile = jsonLs<Profile>(PROFILE)

// devices signed in before the owner was recorded: the signed-in account owns the data
if (!owner.get() && flag.uid()) owner.set({ id: flag.uid()! })

const initial = (): Account => {
  const lastSync = Number(ls.get(LAST_SYNC)) || undefined
  if (!flag.uid()) return { status: 'off', lastSync }
  const p = profile.get()
  return p ? { status: 'on', ...p, lastSync } : { status: 'loading', lastSync }
}
let account: Account = initial()
const listeners = new Set<() => void>()

export function getAccount() {
  return account
}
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
  setAccount({ status: 'loading', error: undefined, notice: undefined })
  try {
    await (await client()).signIn()
  } catch (e) {
    setAccount({ status: 'off', error: (e as Error).message || 'Could not load sign-in. Check your connection.' })
  }
}
export async function signOut(mode: SignOutMode = 'keep') {
  await (await client()).signOut(mode)
}
export async function openProfile() {
  await (await client()).openProfile()
}
export async function syncNow() {
  const c = await client()
  if (c.connected()) return c.syncNow()
  attempts = 0
  tryResume()
}
export async function confirmSwitch() {
  await (await client()).confirmSwitch()
}
export async function deleteSyncedData() {
  await (await client()).deleteSyncedData()
}
export async function uploadAgain() {
  await (await client()).uploadAgain()
}
// ---- reconnect on start ----

let attempts = 0
let retryTimer: ReturnType<typeof setTimeout> | undefined

/** One reconnect attempt; network problems keep the device signed in and retry with backoff. */
function tryResume() {
  clearTimeout(retryTimer)
  if (!flag.uid()) return
  const again = () => {
    setAccount({ offline: true, status: account.status === 'loading' ? 'on' : account.status })
    retryTimer = setTimeout(tryResume, retryDelay(attempts++))
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setAccount({ offline: true, status: account.status === 'loading' ? 'on' : account.status })
    return // the "online" listener tries again
  }
  void client()
    .then(async (c) => {
      const r = await c.resume()
      if (r === 'offline') again()
      else attempts = 0
    })
    .catch(again)
}

/** The address the page was opened with (sign-in may tidy it up while loading). */
const startUrl = typeof location !== 'undefined' ? location.href : ''

/**
 * On start: reconnect if this device was signed in, or finish a sign-in that
 * left the page (Google), after the app has loaded and the browser is idle.
 * Nothing is loaded for people who never started a sign-in.
 */
export function resumeSync() {
  const action = startAction(flag.get(), Date.now())
  if (action === 'forget') flag.set(null) // a sign-in that never finished
  if (action !== 'resume' && action !== 'finish') return
  // finishing a sign-in, like reconnecting, waits for the data here to load: it decides whose data this is
  const go =
    action === 'resume'
      ? tryResume
      : () =>
          void client()
            .then((c) => c.finishSignIn(isSignInReturn(startUrl)))
            .catch(() => setAccount({ status: 'off' }))
  if (action === 'finish') setAccount({ status: 'loading' })
  const whenReady = () => {
    if (getState().ready) return action === 'finish' ? go() : (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500)))(go)
    const un = subscribe(() => {
      if (!getState().ready) return
      un()
      whenReady()
    })
  }
  whenReady()
  const retryNow = () => {
    if (account.offline && flag.uid()) {
      attempts = 0
      tryResume()
    }
  }
  window.addEventListener('online', retryNow)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && retryNow())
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
