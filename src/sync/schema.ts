// Sync item format, shared by the browser and the /api/sync function.
// User data is split into small items, each with its own last-write time, so
// two devices editing different things never overwrite each other.
//
//   s:<songId>    song (user songs and edited built-ins)
//   f:<songId>    favorite (value: time it was added)
//   tr:<songId>   in trash (value: time it was trashed)
//   d:<songId>    built-in song deleted for good
//   v:<songId>    last viewed time
//   e:<songId>    last edited time
//   i:<songId>    imported time
//   sp:<songId>   per-song player settings
//   p:<listId>    playlist { name, songs }
//   po            playlist order (ids)
//   pr:<name>     an app preference
//
// A null value is a tombstone (the item was deleted).

export interface SyncItem {
  k: string
  t: number
  v: unknown
}

export const LIMITS = {
  itemBytes: 100_000, // one item as JSON
  requestBytes: 1_000_000, // one push body
  itemsPerPush: 1000,
  itemsPerPull: 1000,
  pullBytes: 2_000_000,
  userBytes: 10_000_000, // everything stored for one account
  userItems: 50_000,
  futureMs: 24 * 3600_000, // reject times this far ahead of the server clock
}

export const SYNCED_PREFS = ['notation', 'showAlt', 'spelling', 'diagrams', 'memorize', 'play'] as const

const ID = '[A-Za-z0-9_-]{1,64}'
const KEY_RE = new RegExp(`^(?:(?:s|f|tr|d|v|e|i|sp|p):${ID}|po|pr:(?:${SYNCED_PREFS.join('|')}))$`)

export function isKey(k: unknown): k is string {
  return typeof k === 'string' && KEY_RE.test(k)
}

export function prefix(k: string): string {
  const i = k.indexOf(':')
  return i < 0 ? k : k.slice(0, i)
}

const isStr = (x: unknown, max: number) => typeof x === 'string' && x.length <= max
const isNum = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const isIdList = (x: unknown, max: number) => Array.isArray(x) && x.length <= max && x.every((s) => isStr(s, 64))

/** Shape check for one item value (null = deleted). */
export function isValidValue(k: string, v: unknown): boolean {
  if (v === null) return true
  switch (prefix(k)) {
    case 'f':
    case 'tr':
    case 'd':
    case 'v':
    case 'e':
    case 'i':
      return isNum(v)
    case 's':
      return isSong(v) && v.id === k.slice(2)
    case 'sp':
      return isObj(v) && Object.values(v).every((x) => isNum(x) || isStr(x, 100))
    case 'p':
      return isObj(v) && isStr(v.name, 200) && isIdList(v.songs, 10_000)
    case 'po':
      return isIdList(v, 10_000)
    case 'pr':
      return v !== undefined
  }
  return false
}

export function isSong(v: unknown): v is { id: string } & Record<string, unknown> {
  return (
    isObj(v) &&
    isStr(v.id, 64) &&
    isStr(v.title, 500) &&
    isStr(v.composer ?? '', 500) &&
    isStr(v.style ?? '', 200) &&
    isStr(v.key ?? '', 20) &&
    isStr(v.music, 60_000) &&
    (v.groove === undefined || isStr(v.groove, 200)) &&
    (v.bpm === undefined || isNum(v.bpm)) &&
    (v.repeats === undefined || isNum(v.repeats)) &&
    (v.transpose === undefined || isNum(v.transpose))
  )
}

/** Validates one pushed item; returns an error message or null. */
export function checkItem(x: unknown, now: number): string | null {
  if (!isObj(x)) return 'item must be an object'
  if (!isKey(x.k)) return 'bad key'
  if (!Number.isSafeInteger(x.t) || (x.t as number) < 1) return `${x.k}: bad time`
  if ((x.t as number) > now + LIMITS.futureMs) return `${x.k}: time is in the future`
  if (!('v' in x)) return `${x.k}: missing value`
  if (!isValidValue(x.k, x.v)) return `${x.k}: bad value`
  if (JSON.stringify(x.v).length > LIMITS.itemBytes) return `${x.k}: too large`
  return null
}
