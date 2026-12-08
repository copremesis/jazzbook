// Builds public/forum-index.json: titles of the song threads on the iReal Pro forums, so the song list
// can offer forum charts the library lacks. Only titles and thread ids are stored; the chart itself is
// fetched on demand by api/forum-chart.ts when someone imports it.
//
//   bun scripts/build-forum-index.ts --full     crawl every song forum (~530 pages, one per second) and
//                                               replace public/forum-index.json
//   bun scripts/build-forum-index.ts --pages 2  only the first pages of each forum, for testing
//                                               (writes /tmp/forum-index.test.json, not the app's file)
//
// The forum is XenForo; robots.txt allows /forums/ and /threads/ (it disallows /search/, so we index).

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const BASE = 'https://forums.irealpro.com'
const UA = 'Mozilla/5.0 (compatible; jazzbook-index/1.0; +https://jazzbook.app)'

// forum path -> short code stored with each thread (shown as the genre in the app)
const FORUMS: [string, string][] = [
  ['jazz.6', 'Jazz'],
  ['brazilian-latin.17', 'Latin'],
  ['pop-rock-blues-indie.7', 'Pop'],
  ['country-folk-bluegrass.12', 'Country'],
  ['holiday-film-worship-classical-world-other.13', 'Other'],
]
// left out: legacy-archives.30 (mostly help threads) and the help and feature-request forums

const USAGE = 'usage: bun scripts/build-forum-index.ts --full | --pages <n>'
const args = process.argv.slice(2).join(' ').replace('--pages=', '--pages ')
const m = /^(--full|--pages (\d+))$/.exec(args.trim())
if (!m) {
  console.error(USAGE)
  process.exit(1)
}
const maxPages = m[1] === '--full' ? Infinity : Number(m[2])
if (!(maxPages >= 1)) {
  console.error(USAGE)
  process.exit(1)
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function get(url: string): Promise<string | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } })
      if (res.ok) return await res.text()
      console.error('http', res.status, url)
      if (res.status === 404) return null
    } catch (e) {
      console.error('retry', url, e)
    }
    await sleep(5000)
  }
  return null
}

const unescape = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

// [thread id, title, genre index]
const threads = new Map<number, [number, string, number]>()

for (const [g, [path, genre]] of FORUMS.entries()) {
  let last = 1
  for (let page = 1; page <= Math.min(last, maxPages); page++) {
    const html = await get(`${BASE}/forums/${path}/${page > 1 ? `page-${page}` : ''}`)
    // a missing page would drop its threads from the app: stop rather than write a partial index
    if (!html) {
      console.error(`could not load ${path} page ${page}, index not written`)
      process.exit(1)
    }
    if (page === 1) {
      const nums = [...html.matchAll(new RegExp(`/forums/${path.replace('.', '\\.')}/page-(\\d+)`, 'g'))].map((m) => Number(m[1]))
      last = Math.max(1, ...nums)
    }
    const found = [...html.matchAll(/<a href="\/threads\/(?:[^"/]*\.)?(\d+)\/"[^>]*data-tp-primary="on"[^>]*>([\s\S]*?)<\/a>/g)]
    // a page with no threads is a block page or a new layout, not an empty forum
    if (!found.length) {
      console.error(`no threads on ${path} page ${page}, index not written`)
      process.exit(1)
    }
    for (const t of found) {
      const id = Number(t[1])
      const title = unescape(t[2])
      if (title && !threads.has(id)) threads.set(id, [id, title, g])
    }
    console.error(`${genre} ${page}/${last} threads=${threads.size}`)
    await sleep(1000)
  }
}

const out = {
  built: new Date().toISOString().slice(0, 10),
  genres: FORUMS.map(([, genre]) => genre),
  threads: [...threads.values()].sort((a, b) => a[1].localeCompare(b[1])),
}
const file = maxPages === Infinity ? join(import.meta.dir, '../public/forum-index.json') : '/tmp/forum-index.test.json'
writeFileSync(file, JSON.stringify(out))
console.error(`wrote ${out.threads.length} threads to ${file}`)
