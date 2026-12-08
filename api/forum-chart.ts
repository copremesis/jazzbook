// /api/forum-chart?thread=<id>[&slug=<url slug>][&pages=<1-5>]: the chord chart links posted in one
// iReal Pro forum thread. The browser can't read the forum itself (no CORS), so this fetches the
// thread's first pages and returns their irealb:// links per post, in order. Only numeric thread ids on
// the forum host are fetched. The forum is often slow (10-20 s a page), so each answer is kept in Redis
// for 30 days and in the CDN for a day: a thread is fetched from the forum about once.
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'

/** the link as written in the page: href values are HTML-escaped (&amp; &#039; &quot; ...) */
const unescapeAttr = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

const UA = 'Mozilla/5.0 (compatible; jazzbook/1.0; +https://jazzbook.app)'

const redis = process.env.UPSTASH_REDIS_REST_URL ? Redis.fromEnv() : null
const CACHE_TTL = 30 * 24 * 3600
const MAX_CACHED = 900_000 // bytes; bigger answers (huge playlists) only go to the CDN

let limiter: Ratelimit | null | undefined
function limit(ip: string): Promise<boolean> {
  if (limiter === undefined) {
    limiter = redis ? new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, '1 m'), prefix: `jbforum:${process.env.VERCEL_ENV ?? 'dev'}:rl` }) : null
  }
  // a Redis outage shouldn't stop imports: the CDN cache already shields the forum
  return limiter ? limiter.limit(ip).then((r) => r.success, () => true) : Promise.resolve(true)
}

const json = (body: unknown, status = 200, cache = false) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': cache ? 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800' : 'no-store',
    },
  })

/** irealb:// links per post that has any, in post order; a post with both formats keeps only the newer irealb ones. */
export function extractLinks(html: string): string[][] {
  return html
    .split(/<article class="message /)
    .slice(1)
    .map((post) => {
      const all = [...post.matchAll(/href="(irealb(?:ook)?:\/\/[^"]+)"/g)].map((m) => unescapeAttr(m[1]))
      const modern = all.filter((l) => l.startsWith('irealb://'))
      return [...new Set(modern.length ? modern : all)]
    })
    .filter((links) => links.length > 0)
}

type Page = { ok: true; html: string } | { ok: false; status: number }

async function getPage(url: string, ms: number): Promise<Page> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(ms) })
    if (!res.ok || !new URL(res.url).hostname.endsWith('forums.irealpro.com')) return { ok: false, status: res.status === 404 ? 404 : 502 }
    return { ok: true, html: await res.text() }
  } catch {
    return { ok: false, status: 504 }
  }
}

export async function GET(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams
  const id = params.get('thread') ?? ''
  if (!/^\d{1,7}$/.test(id)) return json({ error: 'bad thread id' }, 400)
  const slug = params.get('slug') ?? ''
  if (!/^[a-z0-9_-]{0,200}$/.test(slug)) return json({ error: 'bad slug' }, 400)
  const pages = Math.min(5, Math.max(1, Math.floor(Number(params.get('pages'))) || 1))
  // production keeps its own cache, so a preview or dev build with different parsing can't poison it
  const key = `jbforum:${process.env.VERCEL_ENV === 'production' ? 'prod' : 'dev'}:posts:v1:${id}:${pages}`
  const cached = await redis?.get<string[][]>(key).catch(() => null)
  if (cached) return json({ posts: cached }, 200, true)

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon'
  if (!(await limit(ip))) return json({ error: 'too many requests' }, 429)
  // the canonical URL skips a redirect, which on this forum costs as much as the page itself
  const base = `https://forums.irealpro.com/threads/${slug ? `${slug}.` : ''}${id}/`
  const first = await getPage(base, 30_000)
  if (!first.ok) return json({ error: first.status === 404 ? 'thread not found' : 'forum unreachable' }, first.status, first.status === 404)
  const posts = extractLinks(first.html)
  // later pages at once (XenForo links them as .../page-<n>), so a collection takes one slow round trip more
  const last = Math.min(pages, Math.max(1, ...[...first.html.matchAll(new RegExp(`\\.${id}/page-(\\d+)"`, 'g'))].map((m) => Number(m[1]))))
  const rest = await Promise.all(Array.from({ length: last - 1 }, (_, i) => getPage(`${base}page-${i + 2}`, 25_000)))
  // a later page failed: answer with what we have, but don't keep it
  let partial = false
  for (const p of rest) {
    if (p.ok) posts.push(...extractLinks(p.html))
    else partial = true
  }
  // a page without posts is a maintenance or error page, not an empty thread: don't keep it
  if (!partial && redis && first.html.includes('<article class="message ')) {
    const body = JSON.stringify(posts)
    if (body.length < MAX_CACHED) await redis.set(key, body, { ex: CACHE_TTL }).catch(() => {})
  }
  return json({ posts }, 200, !partial)
}
