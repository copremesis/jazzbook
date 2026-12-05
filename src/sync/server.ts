// Request handling for /api/sync, independent of Redis and Clerk so it can be
// tested (and run locally) against the in-memory store below.
//
//   GET    /api/sync?since=<rev>             -> { rev, items: [{k, t, v}], more, epoch, now }
//   POST   /api/sync { base, epoch, items }  -> { rev, ff, rejected: [{k, t, v}], invalid: [{k, error}], epoch, now }
//                                               or { reset: true, epoch, now } when `epoch` is not the account's
//   DELETE /api/sync                         -> { ok: true }   removes everything synced for the account
//
// The epoch is a random id stored with the account's data, made by the first
// write after the data was created or deleted. A device that synced with one
// epoch and sees another (or none) knows the data was deleted, and maybe
// uploaded again, elsewhere: it pauses instead of mixing old and new data.
// A push names the epoch it expects, so it never writes into data it hasn't seen.
//
// Every request carries the Clerk session token ("Authorization: Bearer"),
// the item format (FORMAT_HEADER) and the account the browser means to sync
// (USER_HEADER). Bad items are refused one by one; the rest of the push is kept.
import { checkItem, FORMAT, FORMAT_HEADER, isEpoch, LIMITS, USER_HEADER, type SyncItem } from './schema.js'

/** Raw stored entries: item key -> "<time>|<json value>". */
export type Entry = [k: string, raw: string]

export type PushOutcome = 'quota' | { reset: true; epoch: string } | { reset?: false; rev: number; ff: boolean; rejected: Entry[]; epoch: string }

export interface SyncStore {
  /** `epoch` is "" while the account has no data epoch (nothing written since it was created or deleted). */
  pull(uid: string, since: number, limit: number, maxBytes: number): Promise<{ rev: number; more: boolean; entries: Entry[]; epoch: string }>
  /**
   * Last-writer-wins write of `items` (raw JSON values). `expect` is the data
   * epoch the device synced with ("" = any): if the account has another one (or
   * none) nothing is written and the answer is `reset`. `fresh` becomes the epoch
   * when the account has none yet. `quota` when the account would grow past its limits.
   */
  push(uid: string, base: number, expect: string, fresh: string, items: { k: string; t: number; json: string }[], maxBytes: number, maxItems: number): Promise<PushOutcome>
  /** Deletes everything stored for the account (every storage format). */
  remove(uid: string): Promise<void>
}

export interface ServerEnv {
  VERCEL_ENV?: string
  VERCEL_URL?: string
  VERCEL_BRANCH_URL?: string
}

/** Redis key prefix: production data is kept apart from previews and local dev. */
export function namespace(env: ServerEnv): string {
  return env.VERCEL_ENV === 'production' ? 'jb' : 'jbdev'
}

const PROD_ORIGINS = ['https://jazzbook.app', 'https://www.jazzbook.app']
/** this Vercel project's preview hosts: changes-<hash>-… and changes-git-<branch>-… */
const PREVIEW_HOST = /^changes-(?:[a-z0-9]+|git-[a-z0-9-]+)-ytkimirtis-projects\.vercel\.app$/
const LOCAL_ORIGIN = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/

/** Sites allowed to call the API with a session token (the token's azp claim, and the Origin header when sent). */
export function originAllowed(origin: string, env: ServerEnv): boolean {
  if (PROD_ORIGINS.includes(origin)) return true
  const host = /^https:\/\/([^/:]+)$/.exec(origin)?.[1]
  // only this deployment's own preview hosts, never another project's look-alike
  if (host && PREVIEW_HOST.test(host) && (host === env.VERCEL_URL || host === env.VERCEL_BRANCH_URL)) return true
  return env.VERCEL_ENV !== 'production' && LOCAL_ORIGIN.test(origin)
}

export interface Deps {
  env: ServerEnv
  /** verifies a Clerk session token; throws when it isn't valid */
  verify(token: string): Promise<{ sub?: unknown; azp?: unknown }>
  /** rate limit per account; false = too many requests */
  limit(uid: string): Promise<boolean>
  store: SyncStore
  now?: () => number
  /** a new random data epoch */
  newEpoch?: () => string
}

export const randomEpoch = () => crypto.randomUUID().replace(/-/g, '')

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}

class Unavailable extends Error {}
/** Storage or rate-limit failures are the service's fault, not the session's: 503, never 401. */
async function service<T>(p: () => Promise<T>): Promise<T> {
  try {
    return await p()
  } catch (e) {
    throw new Unavailable((e as Error).message)
  }
}

async function auth(req: Request, deps: Deps): Promise<string | Response> {
  const origin = req.headers.get('origin')
  if (origin && !originAllowed(origin, deps.env)) return json({ error: 'origin not allowed' }, 403)
  if (req.headers.get(FORMAT_HEADER) !== String(FORMAT)) return json({ error: 'This version of Jazzbook is out of date. Reload the app to keep syncing.' }, 426)
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'sign in first' }, 401)
  let payload: { sub?: unknown; azp?: unknown }
  try {
    payload = await deps.verify(token)
  } catch {
    return json({ error: 'session expired' }, 401)
  }
  if (typeof payload.azp !== 'string' || !originAllowed(payload.azp, deps.env)) return json({ error: 'origin not allowed' }, 403)
  const uid = payload.sub
  if (typeof uid !== 'string' || !/^[A-Za-z0-9_]{1,100}$/.test(uid)) return json({ error: 'bad session' }, 401)
  const wanted = req.headers.get(USER_HEADER)
  if (wanted && wanted !== uid) return json({ error: 'signed in as another account' }, 409)
  if (!(await service(() => deps.limit(uid)))) return json({ error: 'too many requests' }, 429)
  return uid
}

function parseEntry([k, raw]: Entry): SyncItem | null {
  const sep = raw.indexOf('|')
  if (sep < 0) return null
  try {
    return { k, t: Number(raw.slice(0, sep)), v: JSON.parse(raw.slice(sep + 1)) }
  } catch {
    return null
  }
}
const items = (entries: Entry[]) => entries.map(parseEntry).filter((x): x is SyncItem => !!x)

async function route(req: Request, deps: Deps): Promise<Response> {
  const uid = await auth(req, deps)
  if (uid instanceof Response) return uid
  const now = (deps.now ?? Date.now)()
  if (req.method === 'GET') {
    const since = Number(new URL(req.url).searchParams.get('since') ?? 0)
    if (!Number.isSafeInteger(since) || since < 0) return json({ error: 'bad since' }, 400)
    const res = await service(() => deps.store.pull(uid, since, LIMITS.itemsPerPull, LIMITS.pullBytes))
    return json({ rev: res.rev, more: res.more, items: items(res.entries), epoch: res.epoch, now })
  }
  if (req.method === 'DELETE') {
    await service(() => deps.store.remove(uid))
    return json({ ok: true, now })
  }
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  const text = await req.text()
  if (text.length > LIMITS.requestBytes) return json({ error: 'request too large' }, 413)
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return json({ error: 'bad json' }, 400)
  }
  const { base, items: list, epoch } = (body ?? {}) as { base?: unknown; items?: unknown; epoch?: unknown }
  if (!Number.isSafeInteger(base) || (base as number) < 0) return json({ error: 'bad base' }, 400)
  if (epoch !== undefined && epoch !== '' && !isEpoch(epoch)) return json({ error: 'bad epoch' }, 400)
  if (!Array.isArray(list) || list.length > LIMITS.itemsPerPush) return json({ error: 'bad items' }, 400)
  // a bad item is refused on its own; newest write per key wins within one request too
  const invalid: { k: string; error: string }[] = []
  const byKey = new Map<string, SyncItem>()
  for (const it of list as SyncItem[]) {
    const error = checkItem(it, now)
    if (error) {
      invalid.push({ k: typeof it?.k === 'string' ? it.k.slice(0, 200) : '', error })
      continue
    }
    const prev = byKey.get(it.k)
    if (!prev || it.t > prev.t) byKey.set(it.k, it)
  }
  const writes = [...byKey.values()].map((it) => ({ k: it.k, t: it.t, json: JSON.stringify(it.v) }))
  const fresh = (deps.newEpoch ?? randomEpoch)()
  const res = await service(() => deps.store.push(uid, base as number, (epoch as string | undefined) ?? '', fresh, writes, LIMITS.userBytes, LIMITS.userItems))
  if (res === 'quota') return json({ error: 'storage limit reached' }, 413)
  if (res.reset) return json({ reset: true, epoch: res.epoch, now })
  return json({ rev: res.rev, ff: res.ff, rejected: items(res.rejected), invalid, epoch: res.epoch, now })
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  try {
    return await route(req, deps)
  } catch (e) {
    if (e instanceof Unavailable) return json({ error: 'Sync is unavailable right now. Will retry.' }, 503)
    throw e
  }
}

/** In-memory twin of the Redis store (same rules as its Lua scripts), for tests and local dev. */
export class MemoryStore implements SyncStore {
  users = new Map<string, { rev: number; bytes: number; epoch: string; items: Map<string, string>; log: Map<string, number> }>()

  private user(uid: string) {
    let u = this.users.get(uid)
    if (!u) this.users.set(uid, (u = { rev: 0, bytes: 0, epoch: '', items: new Map(), log: new Map() }))
    return u
  }

  async pull(uid: string, since: number, limit: number, maxBytes: number) {
    const u = this.user(uid)
    if (since >= u.rev) return { rev: u.rev, more: false, entries: [], epoch: u.epoch }
    const keys = [...u.log].filter(([, r]) => r > since).sort((a, b) => a[1] - b[1])
    const entries: Entry[] = []
    let bytes = 0
    let last = since
    let more = false
    for (const [k, r] of keys.slice(0, limit)) {
      const v = u.items.get(k)!
      if (entries.length && bytes + v.length > maxBytes) {
        more = true
        break
      }
      last = r
      entries.push([k, v])
      bytes += v.length
    }
    if (!more && keys.length > limit) more = true
    return { rev: more ? last : u.rev, more, entries, epoch: u.epoch }
  }

  async push(uid: string, base: number, expect: string, fresh: string, items: { k: string; t: number; json: string }[], maxBytes: number, maxItems: number): Promise<PushOutcome> {
    const u = this.user(uid)
    if (expect && u.epoch !== expect) return { reset: true, epoch: u.epoch }
    const ff = u.rev === base
    const rejected: Entry[] = []
    const writes: [string, string][] = []
    let bytes = u.bytes
    let count = u.items.size
    for (const it of items) {
      const cur = u.items.get(it.k)
      if (cur && Number(cur.slice(0, cur.indexOf('|'))) >= it.t) {
        rejected.push([it.k, cur])
        continue
      }
      const nv = `${it.t}|${it.json}`
      if (cur) bytes += nv.length - cur.length
      else {
        bytes += nv.length + it.k.length
        count++
      }
      writes.push([it.k, nv])
    }
    if (writes.length && (bytes > maxBytes || count > maxItems)) return 'quota' as const
    for (const [k, nv] of writes) {
      u.items.set(k, nv)
      u.log.set(k, ++u.rev)
    }
    u.bytes = bytes
    if (writes.length && !u.epoch) u.epoch = fresh
    return { rev: u.rev, ff, rejected, epoch: u.epoch }
  }

  async remove(uid: string) {
    this.users.delete(uid)
  }
}
