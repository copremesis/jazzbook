// Converts between the app's UserData/AppPrefs and flat sync items.
// Playlists merged from two devices: the same name twice gets a number (see
// applyChanges); deleted on one and renamed on the other, the delete wins (engine.ts).
import type { AppPrefs, Playlist, SongPrefs, UserData } from '../state/store'
import type { Song } from '../lib/ireal'
import { uniqueName } from '../state/playlists'
import { clampName, isKey, isPos, isValidValue, prefix, SYNCED_PREFS } from './schema'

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

/**
 * Position keys of the user's playlists: `pos[listId][songId]` is a song's
 * place in a playlist, `pos[LISTS][listId]` a playlist's place among them.
 */
export type Positions = Record<string, Record<string, string>>
export const LISTS = '*'

const isPlain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const NAME_RE = /^[A-Za-z][A-Za-z0-9_]{0,40}$/

/** One item per setting: nested objects (play, play.volumes) become dotted paths. */
export function flattenPrefs(prefs: AppPrefs, out = new Map<string, unknown>()): Map<string, unknown> {
  const walk = (path: string, v: unknown, depth: number) => {
    if (v === undefined) return
    if (isPlain(v) && depth < 4) {
      for (const [k, x] of Object.entries(v)) if (NAME_RE.test(k)) walk(`${path}.${k}`, x, depth + 1)
      return
    }
    if (isKey(path)) out.set(path, v)
  }
  for (const name of SYNCED_PREFS) walk(`pr:${name}`, prefs[name], 1)
  return out
}

/** Every synced item of the local data, keyed by item key. */
export function flatten(user: UserData, prefs: AppPrefs, pos: Positions = positionsOf(user)): Map<string, unknown> {
  const out = new Map<string, unknown>()
  const add = (k: string, v: unknown) => {
    if (v !== undefined && isKey(k)) out.set(k, v)
  }
  for (const s of Object.values(user.songs)) add(`s:${s.id}`, s)
  for (const [field, p] of STAMPS) for (const [id, t] of Object.entries(user[field])) add(`${p}:${id}`, t)
  for (const [id, sp] of Object.entries(user.songPrefs)) for (const [f, v] of Object.entries(sp ?? {})) add(`sp:${id}:${f}`, v)
  for (const pl of user.playlists) {
    add(`p:${pl.id}`, { name: clampName(pl.name) }) // a name too long for the server (an import, an old backup) syncs cut short
    add(`po:${pl.id}`, pos[LISTS]?.[pl.id])
    const at = pos[pl.id] ?? {}
    for (const s of pl.songs) add(`pm:${pl.id}:${s}`, at[s])
  }
  flattenPrefs(prefs, out)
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

// ---- positions ----

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const MAX_POS = 80

/** A key sorting strictly between `a` and `b` ("" = the start, null = the end). */
export function between(a: string, b: string | null): string {
  if (b !== null && a >= b) throw new Error(`no key between ${a} and ${b}`)
  if (b !== null) {
    let n = 0
    while ((a[n] ?? '0') === b[n]) n++
    if (n > 0) return b.slice(0, n) + between(a.slice(n), b.slice(n))
  }
  const da = a ? DIGITS.indexOf(a[0]) : 0
  const db = b !== null ? DIGITS.indexOf(b[0]) : DIGITS.length
  if (db - da > 1) return DIGITS[Math.round((da + db) / 2)]
  if (b !== null && b.length > 1) return b.slice(0, 1)
  return DIGITS[da] + between(a.slice(1), null)
}

/** `n` keys between `a` and `b`, spread out so later inserts stay short. */
function spread(a: string, b: string | null, n: number): string[] {
  if (n <= 0) return []
  const m = n >> 1
  const mid = between(a, b)
  return [...spread(a, mid, m), mid, ...spread(mid, b, n - m - 1)]
}

/** Sort order of playlist entries: position, then id (two devices can pick the same position). */
const before = (pa: string, ia: string, pb: string, ib: string) => pa < pb || (pa === pb && ia < ib)

export function sortByPos(ids: string[], pos: Record<string, string>): string[] {
  return [...ids].sort((a, b) => (before(pos[a] ?? '', a, pos[b] ?? '', b) ? -1 : before(pos[b] ?? '', b, pos[a] ?? '', a) ? 1 : 0))
}

/**
 * Position keys for `ids` in this order, reusing the known keys of as many
 * entries as possible (the longest run already in order) so a move or insert
 * only gives new keys to the entries that moved.
 */
export function assignPositions(ids: string[], prev: Record<string, string> = {}): Record<string, string> {
  const n = ids.length
  // longest increasing subsequence of known positions (patience sorting)
  const tails: number[] = []
  const back: number[] = Array.from({ length: n }, () => -1)
  const lt = (i: number, j: number) => before(prev[ids[i]], ids[i], prev[ids[j]], ids[j])
  for (let i = 0; i < n; i++) {
    if (!isPos(prev[ids[i]])) continue
    let lo = 0
    let hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (lt(tails[mid], i)) lo = mid + 1
      else hi = mid
    }
    back[i] = lo > 0 ? tails[lo - 1] : -1
    tails[lo] = i
  }
  const keep: boolean[] = Array.from({ length: n }, () => false)
  for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = back[i]) keep[i] = true
  // new entries need room: drop a kept entry whose position equals the previous kept one's
  let last = -1
  for (let i = 0; i < n; i++) {
    if (!keep[i]) continue
    if (last >= 0 && i - last > 1 && !(prev[ids[last]] < prev[ids[i]])) keep[i] = false
    else last = i
  }
  const out: Record<string, string> = {}
  try {
    let left = ''
    let run: string[] = []
    const flush = (right: string | null) => {
      spread(left, right, run.length).forEach((p, j) => (out[run[j]] = p))
      run = []
    }
    for (let i = 0; i < n; i++) {
      if (!keep[i]) {
        run.push(ids[i])
        continue
      }
      flush(prev[ids[i]])
      out[ids[i]] = left = prev[ids[i]]
    }
    flush(null)
    if (ids.every((id) => out[id].length <= MAX_POS)) return out
  } catch {
    // fall through: start over with fresh keys
  }
  const fresh: Record<string, string> = {}
  spread('', null, n).forEach((p, j) => (fresh[ids[j]] = p))
  return fresh
}

/** Positions for every user playlist, keeping the ones in `prev` where the order still matches. */
export function positionsOf(user: UserData, prev: Positions = {}): Positions {
  const out: Positions = {
    [LISTS]: assignPositions(
      user.playlists.map((p) => p.id),
      prev[LISTS],
    ),
  }
  for (const pl of user.playlists) out[pl.id] = assignPositions([...new Set(pl.songs)], prev[pl.id])
  return out
}

// ---- applying remote changes ----

export interface Change {
  k: string
  v: unknown // null = deleted
}

function setPath(obj: Record<string, unknown>, path: string[], v: unknown): Record<string, unknown> {
  const out = { ...obj }
  const [head, ...rest] = path
  if (!rest.length) {
    if (v === null) delete out[head]
    else out[head] = v
  } else out[head] = setPath(isPlain(out[head]) ? (out[head] as Record<string, unknown>) : {}, rest, v)
  return out
}

/**
 * Applies remote item changes to local data. `pos` holds the playlist
 * positions (the sync engine's, already including these changes); without it
 * they are derived from the current order. Unknown or malformed items are skipped.
 */
export function applyChanges(user: UserData, prefs: AppPrefs, changes: Change[], pos?: Positions): { user: UserData; prefs: AppPrefs } {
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
  const P: Positions = { ...(pos ?? positionsOf(user)) }
  const posCopied = new Set<string>()
  const posOf = (list: string) => {
    if (!posCopied.has(list)) {
      posCopied.add(list)
      P[list] = { ...P[list] }
    }
    return P[list]
  }
  const touched = new Set<string>()
  let reorder = false
  let named = false
  for (const { k, v } of changes) {
    if (!isKey(k) || !isValidValue(k, v)) continue
    const p = prefix(k)
    const rest = k.slice(p.length + 1)
    if (FIELD_OF[p]) {
      const m = field(FIELD_OF[p]) as Record<string, number>
      if (v === null) delete m[rest]
      else m[rest] = v as number
    } else if (p === 's') {
      const m = field('songs')
      if (v === null) delete m[rest]
      else m[rest] = v as Song
    } else if (p === 'sp') {
      const [id, f] = rest.split(':')
      const m = field('songPrefs')
      const next = { ...m[id] } as Record<string, unknown>
      if (v === null) delete next[f]
      else next[f] = v
      if (Object.keys(next).length) m[id] = next as SongPrefs
      else delete m[id]
    } else if (p === 'p') {
      const list = field('playlists')
      const at = list.findIndex((x) => x.id === rest)
      if (v === null) {
        if (at >= 0) list.splice(at, 1)
      } else {
        named = true
        const name = clampName((v as { name: string }).name)
        if (at >= 0) list[at] = { ...list[at], name }
        else {
          list.push({ id: rest, name, songs: [] })
          touched.add(rest)
          reorder = true
        }
      }
    } else if (p === 'pm') {
      const [list, song] = rest.split(':')
      const m = posOf(list)
      if (v === null) delete m[song]
      else m[song] = v as string
      touched.add(list)
    } else if (p === 'po') {
      const m = posOf(LISTS)
      if (v === null) delete m[rest]
      else m[rest] = v as string
      reorder = true
    } else if (p === 'pr') {
      const path = rest.split('.')
      // settings this version keeps per device (or doesn't know) are left alone
      if ((SYNCED_PREFS as readonly string[]).includes(path[0])) pr = setPath(pr as unknown as Record<string, unknown>, path, v) as unknown as AppPrefs
    }
  }
  if (touched.size) {
    const list = field('playlists')
    for (let i = 0; i < list.length; i++) {
      const id = list[i].id
      if (touched.has(id)) list[i] = { ...list[i], songs: sortByPos(Object.keys(P[id] ?? {}), P[id] ?? {}) }
    }
  }
  if (named) {
    // two devices that each made a playlist with the same name: going by id, a later one gets
    // a number ("Gig 2"), so every device that has both picks the same names
    const list = field('playlists')
    const taken = new Set<string>()
    for (const p of [...list].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      const name = taken.has(p.name.toLowerCase()) ? uniqueName(p.name, list) : p.name
      if (name !== p.name) list[list.indexOf(p)] = { ...p, name }
      taken.add(name.toLowerCase())
    }
  }
  if (reorder) {
    // playlists with a position in that order, then any without one (kept as they were)
    const at = P[LISTS] ?? {}
    const list = field('playlists')
    const known = sortByPos(
      list.filter((p) => at[p.id]).map((p) => p.id),
      at,
    )
    const byId = new Map(list.map((p) => [p.id, p]))
    u.playlists = [...known.map((id) => byId.get(id)!), ...list.filter((p) => !at[p.id])] as Playlist[]
  }
  return { user: u, prefs: pr }
}

/** Songs that applied `changes` took off this device for good, so their recordings go too. `builtin`: a built-in song has that id. */
export function songsGone(changes: Change[], user: UserData, builtin: (id: string) => boolean): string[] {
  const ids = changes.filter((c) => (prefix(c.k) === 's' && c.v === null) || (prefix(c.k) === 'd' && c.v !== null)).map((c) => c.k.slice(2))
  return ids.filter((id) => !user.songs[id] && (!builtin(id) || !!user.deleted[id]))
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
