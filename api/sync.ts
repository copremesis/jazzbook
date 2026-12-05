// /api/sync: per-account storage for synced user data (Upstash Redis).
//
//   GET  /api/sync?since=<rev>          -> { rev, items: [{k, t, v}], more }
//   POST /api/sync { base, items }      -> { rev, ff, rejected: [{k, t, v}] }
//
// Auth: Clerk session token in "Authorization: Bearer <token>".
// Storage per Clerk user id:
//   jb:u:<id>:items  hash   item key -> "<time>|<json value>" ("null" = deleted)
//   jb:u:<id>:log    zset   item key scored by the revision of its last write
//   jb:u:<id>:meta   hash   rev (write counter), bytes (stored size)
// Writes are last-writer-wins per item, decided atomically in a Lua script.
import { verifyToken } from '@clerk/backend'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { checkItem, LIMITS, type SyncItem } from '../src/sync/schema.js'

const PUSH = `
local rev = tonumber(redis.call('HGET', KEYS[3], 'rev') or '0')
local bytes = tonumber(redis.call('HGET', KEYS[3], 'bytes') or '0')
local count = redis.call('HLEN', KEYS[1])
local ff = '0'
if rev == tonumber(ARGV[1]) then ff = '1' end
local writes = {}
local out = {}
for i = 4, #ARGV, 3 do
  local k = ARGV[i]
  local cur = redis.call('HGET', KEYS[1], k)
  local win = true
  if cur then
    local sep = string.find(cur, '|', 1, true)
    if tonumber(string.sub(cur, 1, sep - 1)) >= tonumber(ARGV[i + 1]) then win = false end
  end
  if win then
    local nv = ARGV[i + 1] .. '|' .. ARGV[i + 2]
    if cur then bytes = bytes + #nv - #cur else bytes = bytes + #nv + #k; count = count + 1 end
    table.insert(writes, k)
    table.insert(writes, nv)
  else
    table.insert(out, k)
    table.insert(out, cur)
  end
end
if #writes > 0 and (bytes > tonumber(ARGV[2]) or count > tonumber(ARGV[3])) then return {'quota'} end
for i = 1, #writes, 2 do
  rev = rev + 1
  redis.call('HSET', KEYS[1], writes[i], writes[i + 1])
  redis.call('ZADD', KEYS[2], rev, writes[i])
end
redis.call('HSET', KEYS[3], 'rev', rev, 'bytes', bytes)
table.insert(out, 1, ff)
table.insert(out, 1, string.format('%d', rev))
return out
`

const PULL = `
local rev = tonumber(redis.call('HGET', KEYS[3], 'rev') or '0')
local since = tonumber(ARGV[1])
if since >= rev then return {tostring(rev), '0'} end
local limit = tonumber(ARGV[2])
local keys = redis.call('ZRANGEBYSCORE', KEYS[2], '(' .. since, rev, 'WITHSCORES', 'LIMIT', 0, limit)
local out = {}
local bytes = 0
local last = since
local more = '0'
for i = 1, #keys, 2 do
  local v = redis.call('HGET', KEYS[1], keys[i])
  local len = 0
  if v then len = #v end
  if #out > 0 and bytes + len > tonumber(ARGV[3]) then more = '1' break end
  last = tonumber(keys[i + 1])
  if v then
    table.insert(out, keys[i])
    table.insert(out, v)
    bytes = bytes + len
  end
end
if more == '0' and #keys >= limit * 2 then more = '1' end
local cursor = rev
if more == '1' then cursor = last end
table.insert(out, 1, more)
table.insert(out, 1, string.format('%d', cursor))
return out
`

let redis: Redis | undefined
let limiter: Ratelimit | undefined
function db() {
  // raw strings in and out: values are stored as "<time>|<json>"
  redis ??= new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN!, automaticDeserialization: false })
  limiter ??= new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(120, '1 m'), prefix: 'jb:rl' })
  return { redis, limiter }
}

const keysFor = (uid: string) => [`jb:u:${uid}:items`, `jb:u:${uid}:log`, `jb:u:${uid}:meta`]

/** Sites allowed to call the API with a session token (Clerk's azp claim). */
const ALLOWED_ORIGIN = /^(?:https:\/\/(?:www\.)?jazzbook\.app|https:\/\/(?:changes|playchanges)[a-z0-9-]*\.vercel\.app|http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?)$/

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}

async function auth(req: Request): Promise<string | Response> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'sign in first' }, 401)
  try {
    const payload = await verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY })
    const azp = typeof payload.azp === 'string' ? payload.azp : ''
    if (azp && !ALLOWED_ORIGIN.test(azp)) return json({ error: 'origin not allowed' }, 403)
    if (typeof payload.sub !== 'string' || !/^[A-Za-z0-9_]{1,100}$/.test(payload.sub)) return json({ error: 'bad session' }, 401)
    const { success } = await db().limiter.limit(payload.sub)
    if (!success) return json({ error: 'too many requests' }, 429)
    return payload.sub
  } catch {
    return json({ error: 'session expired' }, 401)
  }
}

function parseStored(k: string, raw: string): SyncItem | null {
  const sep = raw.indexOf('|')
  if (sep < 0) return null
  try {
    return { k, t: Number(raw.slice(0, sep)), v: JSON.parse(raw.slice(sep + 1)) }
  } catch {
    return null
  }
}

function pairs(flat: string[], from: number): SyncItem[] {
  const out: SyncItem[] = []
  for (let i = from; i + 1 < flat.length; i += 2) {
    const it = parseStored(flat[i], flat[i + 1])
    if (it) out.push(it)
  }
  return out
}

export async function GET(req: Request) {
  const uid = await auth(req)
  if (uid instanceof Response) return uid
  const since = Number(new URL(req.url).searchParams.get('since') ?? 0)
  if (!Number.isSafeInteger(since) || since < 0) return json({ error: 'bad since' }, 400)
  const res = (await db().redis.eval(PULL, keysFor(uid), [String(since), String(LIMITS.itemsPerPull), String(LIMITS.pullBytes)])) as string[]
  return json({ rev: Number(res[0]), more: res[1] === '1', items: pairs(res, 2) })
}

export async function POST(req: Request) {
  const uid = await auth(req)
  if (uid instanceof Response) return uid
  const text = await req.text()
  if (text.length > LIMITS.requestBytes) return json({ error: 'request too large' }, 413)
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return json({ error: 'bad json' }, 400)
  }
  const { base, items } = (body ?? {}) as { base?: unknown; items?: unknown }
  if (!Number.isSafeInteger(base) || (base as number) < 0) return json({ error: 'bad base' }, 400)
  if (!Array.isArray(items) || items.length > LIMITS.itemsPerPush) return json({ error: 'bad items' }, 400)
  const now = Date.now()
  // newest write per key wins within one request too
  const byKey = new Map<string, SyncItem>()
  for (const it of items) {
    const err = checkItem(it, now)
    if (err) return json({ error: err }, 400)
    const prev = byKey.get(it.k)
    if (!prev || it.t > prev.t) byKey.set(it.k, it)
  }
  const args = [String(base), String(LIMITS.userBytes), String(LIMITS.userItems)]
  for (const it of byKey.values()) args.push(it.k, String(it.t), JSON.stringify(it.v))
  const res = (await db().redis.eval(PUSH, keysFor(uid), args)) as string[]
  if (res[0] === 'quota') return json({ error: 'storage limit reached' }, 413)
  return json({ rev: Number(res[0]), ff: res[1] === '1', rejected: pairs(res, 2) })
}
