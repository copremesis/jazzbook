// Converts between the app's UserData/AppPrefs and flat sync items.
import type { AppPrefs, Playlist, SongPrefs, UserData } from '../state/store'
import type { Song } from '../lib/ireal'
import { isKey, isValidValue, prefix, SYNCED_PREFS } from './schema'

/** Timestamp maps in UserData and their item prefix. */
const STAMPS = [
  ['favorites', 'f'],
  ['trash', 'tr'],
  ['deleted', 'd'],
  ['viewed', 'v'],
  ['edited', 'e'],
  ['imported', 'i'],
] as const satisfies readonly (readonly [keyof UserData, string])[]

type StampField = (typeof STAMPS)[number][0]
const FIELD_OF: Record<string, StampField> = Object.fromEntries(STAMPS.map(([f, p]) => [p, f]))

/** Every synced item of the local data, keyed by item key. */
export function flatten(user: UserData, prefs: AppPrefs): Map<string, unknown> {
  const out = new Map<string, unknown>()
  const add = (k: string, v: unknown) => {
    if (isKey(k)) out.set(k, v)
  }
  for (const s of Object.values(user.songs)) add(`s:${s.id}`, s)
  for (const [field, p] of STAMPS) for (const [id, t] of Object.entries(user[field])) add(`${p}:${id}`, t)
  for (const [id, sp] of Object.entries(user.songPrefs)) add(`sp:${id}`, sp)
  for (const pl of user.playlists) add(`p:${pl.id}`, { name: pl.name, songs: pl.songs })
  add('po', user.playlists.map((p) => p.id))
  for (const name of SYNCED_PREFS) add(`pr:${name}`, prefs[name])
  return out
}

/**
 * Time to use for an item that was on this device before it first synced with
 * the account: the time stored with it when there is one, otherwise "very
 * old", so whatever the account already has for it wins.
 */
export function intrinsicTime(k: string, v: unknown, user: UserData): number {
  const p = prefix(k)
  if (FIELD_OF[p] && typeof v === 'number' && v > 0) return Math.round(v)
  if (p === 's') {
    const id = k.slice(2)
    return Math.max(user.edited[id] ?? 0, user.imported[id] ?? 0, 1)
  }
  return 1
}

export interface Change {
  k: string
  v: unknown // null = deleted
}

/** Applies remote item changes to local data. Unknown or malformed items are skipped. */
export function applyChanges(user: UserData, prefs: AppPrefs, changes: Change[]): { user: UserData; prefs: AppPrefs } {
  if (!changes.length) return { user, prefs }
  const u: UserData = { ...user }
  let pr = prefs
  const copied = new Set<string>()
  const field = <K extends keyof UserData>(f: K): UserData[K] => {
    if (!copied.has(f)) {
      copied.add(f)
      u[f] = (Array.isArray(u[f]) ? [...(u[f] as unknown[])] : { ...(u[f] as object) }) as UserData[K]
    }
    return u[f]
  }
  let order: string[] | null = null
  for (const { k, v } of changes) {
    if (!isKey(k) || !isValidValue(k, v)) continue
    const p = prefix(k)
    const id = k.slice(p.length + 1)
    if (FIELD_OF[p]) {
      const m = field(FIELD_OF[p]) as Record<string, number>
      if (v === null) delete m[id]
      else m[id] = v as number
    } else if (p === 's') {
      const m = field('songs')
      if (v === null) delete m[id]
      else m[id] = v as Song
    } else if (p === 'sp') {
      const m = field('songPrefs')
      if (v === null) delete m[id]
      else m[id] = v as SongPrefs
    } else if (p === 'p') {
      const list = field('playlists')
      const at = list.findIndex((x) => x.id === id)
      if (v === null) {
        if (at >= 0) list.splice(at, 1)
      } else {
        const pv = v as { name: string; songs: string[] }
        const next: Playlist = { ...(at >= 0 ? list[at] : {}), id, name: pv.name, songs: [...pv.songs] }
        if (at >= 0) list[at] = next
        else list.push(next)
      }
    } else if (p === 'po') {
      if (v !== null) order = v as string[]
    } else if (p === 'pr') {
      if (v !== null) pr = { ...pr, [id]: v }
    }
  }
  if (order) {
    // listed playlists first in that order, then any the order doesn't know about yet
    const rank = new Map(order.map((id, i) => [id, i]))
    const list = field('playlists')
    const known = list.filter((p) => rank.has(p.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
    u.playlists = [...known, ...list.filter((p) => !rank.has(p.id))]
  }
  return { user: u, prefs: pr }
}

// ---- stable hashing ----

export function stableJson(v: unknown): string {
  if (v === undefined) return 'null'
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableJson(o[k])}`)
    .join(',')}}`
}

/** 53-bit string hash (cyrb53). */
function cyrb53(str: string): number {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}

const objHash = new WeakMap<object, number>()
/** Hash of a value; 0 means deleted. Object hashes are cached by identity (app data is immutable). */
export function hashValue(v: unknown): number {
  if (v === null || v === undefined) return 0
  if (typeof v === 'object') {
    let h = objHash.get(v)
    if (h === undefined) {
      h = cyrb53(stableJson(v)) || 1
      objHash.set(v, h)
    }
    return h
  }
  return cyrb53(stableJson(v)) || 1
}
