// /api/forum-chart?thread=<id>[&pages=<1-5>]: the chord chart links posted in one iReal Pro forum thread.
// The browser can't read the forum itself (no CORS), so this fetches the thread's first pages and
// returns their irealb:// links per post, in order. Only numeric thread ids on the forum host are
// fetched, and the CDN caches each answer for a day so the forum sees at most one request per thread.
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

let limiter: Ratelimit | null | undefined
function limit(ip: string): Promise<boolean> {
  if (limiter === undefined) {
    const env = process.env
    limiter = env.UPSTASH_REDIS_REST_URL
      ? new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(30, '1 m'), prefix: `jbforum:${env.VERCEL_ENV ?? 'dev'}:rl` })
      : null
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

export async function GET(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams
  const id = params.get('thread') ?? ''
  if (!/^\d{1,7}$/.test(id)) return json({ error: 'bad thread id' }, 400)
  const pages = Math.min(5, Math.max(1, Number(params.get('pages')) || 1))
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon'
  if (!(await limit(ip))) return json({ error: 'too many requests' }, 429)
  const posts: string[][] = []
  let partial = false // a later page failed: answer with what we have, but don't cache it
  for (let page = 1; page <= pages; page++) {
    let res: Response
    try {
      res = await fetch(`https://forums.irealpro.com/threads/${id}/${page > 1 ? `page-${page}` : ''}`, {
        headers: { 'User-Agent': UA },
        redirect: 'follow',
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      if (page > 1 && (partial = true)) break
      return json({ error: 'forum unreachable' }, 504)
    }
    if (res.status === 404 && page === 1) return json({ error: 'thread not found' }, 404, true)
    if (!res.ok || !new URL(res.url).hostname.endsWith('forums.irealpro.com')) {
      if (page > 1 && (partial = true)) break
      return json({ error: 'forum error' }, 502)
    }
    const html = await res.text()
    posts.push(...extractLinks(html))
    // XenForo links the next page as .../page-<n+1>; without one this was the last page
    if (!html.includes(`/page-${page + 1}"`)) break
  }
  return json({ posts }, 200, !partial)
}
