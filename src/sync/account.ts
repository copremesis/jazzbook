// Optional account: tiny always-loaded part. Sign-in (Clerk) and the sync
// engine live in ./client, which is loaded only on a device that holds an
// account's data or while someone signs in; Clerk itself only when needed.
import { useSyncExternalStore } from 'react'
import { getState, subscribe, type UserData } from '../state/store'
import { isSignInReturn, parseFlag, startAction, type Owner, type SignOutMode } from './session'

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
/** localStorage: the account the data on this device belongs to (see session.ts Owner). */
export const OWNER = 'jazzbook.owner'
/** localStorage: name, email and picture of the signed-in account, shown while offline. */
const PROFILE = 'jazzbook.profile'
export const LAST_SYNC = 'jazzbook.lastSync'

export const ls = {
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

// devices signed in before the owner was recorded: the signed-in account owns the data.
// An owner whose synced data was deleted (older versions marked it "detached") starts its bookkeeping over.
{
  const o = owner.get() as (Owner & { detached?: boolean }) | null
  if (!o && flag.uid()) owner.set({ id: flag.uid()! })
  else if (o?.detached) owner.set({ id: o.id, label: o.label, sid: 'detached' })
}

const initial = (): Account => {
  const lastSync = Number(ls.get(LAST_SYNC)) || undefined
  if (!flag.uid()) return { status: 'off', lastSync }
  return { status: 'on', email: owner.get()?.label, ...profile.get(), lastSync }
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

const client = () => import('./client')

export async function signIn() {
  setAccount({ status: 'loading', error: undefined, notice: undefined })
  try {
    await (await client()).signIn()
  } catch (e) {
    setAccount({ status: 'off', error: (e as Error).message || 'Could not load sign-in. Check your connection.' })
  }
}
export const signOut = async (mode: SignOutMode = 'keep') => (await client()).signOut(mode)
export const openProfile = async () => (await client()).openProfile()
export const confirmSwitch = async () => (await client()).confirmSwitch()
export const deleteSyncedData = async () => (await client()).deleteSyncedData()
export const syncNow = async () => void (await client()).command('sync')
export const uploadAgain = async () => void (await client()).command('upload')

/** The address the page was opened with (sign-in may tidy it up while loading). */
const startUrl = typeof location !== 'undefined' ? location.href : ''

/**
 * On start, once the data here has loaded: a device holding an account's data
 * starts recording its edits (and syncing, if that account is signed in), and
 * a sign-in that left the page (Google) is finished. Nothing is loaded for
 * people who never signed in.
 */
export function resumeSync() {
  const action = startAction(flag.get(), Date.now())
  if (action === 'forget') flag.set(null) // a sign-in that never finished
  // another tab signed in (or now holds an account's data): the rest loads here too, and follows it from then on
  window.addEventListener('storage', (e) => (e.key === ACCOUNT_FLAG || e.key === OWNER) && (owner.get() || flag.uid()) && getState().ready && go(null))
  if (action !== 'finish' && !owner.get() && !flag.uid()) return
  if (action === 'finish') setAccount({ status: 'loading' })
  const returning = action === 'finish' ? isSignInReturn(startUrl) : null
  if (getState().ready) return go(returning)
  const un = subscribe(() => {
    if (!getState().ready) return
    un()
    go(returning)
  })
}
let started = false
function go(returning: boolean | null) {
  if (started) return
  started = true
  void client()
    .then((c) => c.start(returning))
    .catch(() => setAccount(returning !== null ? { status: 'off' } : { offline: true }))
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
  // Firefox asks the user with a permission prompt (Safari and Chrome decide on their own): never there
  if (ls.get(PERSIST) || typeof navigator === 'undefined' || !navigator.storage?.persist || /Firefox\//.test(navigator.userAgent)) return
  ls.set(PERSIST, '1')
  void navigator.storage
    .persisted()
    .then((p) => p || navigator.storage.persist())
    .catch(() => {})
}
