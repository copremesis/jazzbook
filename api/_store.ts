// Shared by the API routes (files starting with "_" are not routes on Vercel).
// Storage per Clerk user id, under a prefix per environment (src/sync/server.ts namespace):
//   <ns>:v<format>:u:<id>:items  hash   item key -> "<time>|<json value>" ("null" = deleted)
//   <ns>:v<format>:u:<id>:log    zset   item key scored by the revision of its last write
//   <ns>:v<format>:u:<id>:meta   hash   rev (write counter), bytes (stored size), epoch (data epoch, see server.ts)
// The first format had no version: jb:u:<id>:items|log|meta (removed with the rest when an account is deleted).
// Writes are last-writer-wins per item, decided atomically in a Lua script.
// JB_MEMORY_STORE=1 (never in production) keeps everything in memory instead, for local UI checks.
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { FORMAT } from '../src/sync/schema.js'
import { MemoryStore, namespace, type Entry, type PushOutcome, type ServerEnv, type SyncStore } from '../src/sync/server.js'

const PUSH = `
local epoch = redis.call('HGET', KEYS[3], 'epoch') or ''
if ARGV[4] ~= '' and epoch ~= ARGV[4] then return {'reset', epoch} end
local rev = tonumber(redis.call('HGET', KEYS[3], 'rev') or '0')
local bytes = tonumber(redis.call('HGET', KEYS[3], 'bytes') or '0')
local count = redis.call('HLEN', KEYS[1])
local ff = '0'
if rev == tonumber(ARGV[1]) then ff = '1' end
local writes = {}
local out = {}
for i = 6, #ARGV, 3 do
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
if #writes > 0 and epoch == '' then
  epoch = ARGV[5]
  redis.call('HSET', KEYS[3], 'epoch', epoch)
end
redis.call('HSET', KEYS[3], 'rev', rev, 'bytes', bytes)
table.insert(out, 1, epoch)
table.insert(out, 1, ff)
table.insert(out, 1, string.format('%d', rev))
return out
`

const PULL = `
local rev = tonumber(redis.call('HGET', KEYS[3], 'rev') or '0')
local epoch = redis.call('HGET', KEYS[3], 'epoch') or ''
local since = tonumber(ARGV[1])
if since >= rev then return {tostring(rev), '0', epoch} end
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
table.insert(out, 1, epoch)
table.insert(out, 1, more)
table.insert(out, 1, string.format('%d', cursor))
return out
`

function pairs(flat: string[], from: number): Entry[] {
  const out: Entry[] = []
  for (let i = from; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]])
  return out
}

/** The Redis commands the store uses (so tests can count what it touches). */
type RedisLike = Pick<Redis, 'eval' | 'scan' | 'del'>

export class RedisStore implements SyncStore {
  private redis: RedisLike
  private ns: string
  constructor(redis: RedisLike, ns: string) {
    this.redis = redis
    this.ns = ns
  }
  private keys(uid: string) {
    const base = `${this.ns}:v${FORMAT}:u:${uid}`
    return [`${base}:items`, `${base}:log`, `${base}:meta`]
  }
  async pull(uid: string, since: number, limit: number, maxBytes: number) {
    const res = (await this.redis.eval(PULL, this.keys(uid), [String(since), String(limit), String(maxBytes)])) as string[]
    return { rev: Number(res[0]), more: res[1] === '1', epoch: res[2] ?? '', entries: pairs(res, 3) }
  }
  async push(uid: string, base: number, expect: string, fresh: string, items: { k: string; t: number; json: string }[], maxBytes: number, maxItems: number): Promise<PushOutcome> {
    const args = [String(base), String(maxBytes), String(maxItems), expect, fresh]
    for (const it of items) args.push(it.k, String(it.t), it.json)
    const res = (await this.redis.eval(PUSH, this.keys(uid), args)) as string[]
    if (res[0] === 'quota') return 'quota'
    if (res[0] === 'reset') return { reset: true, epoch: res[1] ?? '' }
    return { rev: Number(res[0]), ff: res[1] === '1', epoch: res[2] ?? '', rejected: pairs(res, 3) }
  }
  /** Every key of the account, in this format and older ones (found by name, so a format nobody remembers is removed too). */
  async remove(uid: string) {
    if (!/^[A-Za-z0-9_]{1,100}$/.test(uid)) throw new Error('bad user id') // never a glob pattern
    const found = new Set(this.keys(uid))
    const patterns = new Set([`${this.ns}:v*:u:${uid}:*`, `${this.ns}:u:${uid}:*`, `jb:u:${uid}:*`])
    for (const match of patterns) {
      let cursor = '0'
      do {
        const [next, keys] = await this.redis.scan(cursor, { match, count: 1000 })
        for (const k of keys) found.add(k)
        cursor = String(next)
      } while (cursor !== '0')
    }
    const all = [...found]
    for (let i = 0; i < all.length; i += 500) await this.redis.del(...all.slice(i, i + 500))
  }
}

let cached: { store: SyncStore; limit: (uid: string) => Promise<boolean> } | undefined
const memory = new MemoryStore()

export function backend(env: ServerEnv & Record<string, string | undefined>) {
  if (cached) return cached
  if (env.JB_MEMORY_STORE === '1' && env.VERCEL_ENV !== 'production') return (cached = { store: memory, limit: async () => true })
  const ns = namespace(env)
  // raw strings in and out: values are stored as "<time>|<json>"
  const redis = new Redis({ url: env.UPSTASH_REDIS_REST_URL!, token: env.UPSTASH_REDIS_REST_TOKEN!, automaticDeserialization: false })
  const limiter = new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(120, '1 m'), prefix: `${ns}:rl` })
  return (cached = { store: new RedisStore(redis, ns), limit: async (uid: string) => (await limiter.limit(uid)).success })
}
