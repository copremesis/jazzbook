// Builds public/data/library.json: chord charts decoded from the free public chord chart
// playlists (chord changes only: no melodies, no lyrics), the exercises written in
// src/data/exercises.ts and the built-in playlists listed in src/data/playlists.ts.
// Usage:
//   bun scripts/build-data.ts <saved main-playlists.html>   decode every chart again
//   bun scripts/build-data.ts --playlists                    keep the charts, rebuild exercises and playlists
// Both write the community charts in data/community-charts.json, replacing the ones from the last build.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { parseLink } from '../src/lib/ireal'
import { assembleLibrary, builtinId, type Row } from '../src/lib/library'

const OUT = 'public/data/library.json'
const arg = process.argv[2]
if (!arg) {
  console.log('usage: bun scripts/build-data.ts <main-playlists.html>\n       bun scripts/build-data.ts --playlists')
  process.exit(1)
}

let rows: Row[]
if (arg === '--playlists') {
  rows = (JSON.parse(readFileSync(OUT, 'utf8')) as { songs: Row[] }).songs
} else {
  const html = readFileSync(arg, 'utf8')
  const links = [...html.matchAll(/href="(irealb(?:ook)?:\/\/[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'))
  const usedIds = new Set<string>()
  const seen = new Set<string>()
  rows = []
  for (const link of links) {
    const { name, songs: list } = parseLink(link)
    for (const s of list) {
      const key = `${s.title}|${s.composer}|${s.music}`
      if (seen.has(key)) continue
      seen.add(key)
      rows.push([s.title, s.composer, s.style, s.key, s.transpose, s.music, s.groove, s.bpm, s.repeats, builtinId(s.title, s.composer, usedIds)])
    }
    console.log(name, list.length)
  }
}

// Community charts: standards the main playlists lack, picked from the iReal Pro forums (chord changes only).
// library.json lists their ids, so a rebuild replaces them with the file's current rows (fixed, renamed or
// removed ones included). They come after the main playlists: a main chart with the same title and composer wins.
const COMMUNITY = 'data/community-charts.json'
const community = JSON.parse(readFileSync(COMMUNITY, 'utf8')) as {
  title: string; composer: string; style: string; key: string; transpose: number; music: string; groove: string; bpm: number; repeats: number; source: string
}[]
const communityIds: string[] = []
{
  if (arg === '--playlists') {
    const prev = new Set((JSON.parse(readFileSync(OUT, 'utf8')) as { community?: string[] }).community ?? [])
    rows = rows.filter((r) => !prev.has(r[9]))
  }
  const have = new Set(rows.map((r) => `${r[0].toLowerCase()}|${r[1].toLowerCase()}`))
  const ids = new Set(rows.map((r) => r[9]))
  for (const c of community) {
    const k = `${c.title.toLowerCase()}|${c.composer.toLowerCase()}`
    if (have.has(k)) continue
    have.add(k)
    const id = builtinId(c.title, c.composer, ids)
    rows.push([c.title, c.composer, c.style, c.key, c.transpose, c.music, c.groove, c.bpm, c.repeats, id])
    communityIds.push(id)
  }
  console.log('community charts', communityIds.length)
}

const { lib, unmatched } = assembleLibrary(rows)
mkdirSync('public/data', { recursive: true })
writeFileSync(OUT, JSON.stringify({ ...lib, community: communityIds }))
console.log('songs', lib.songs.length)
for (const p of lib.playlists) console.log(`${p.name}: ${p.songs.length}`)
for (const u of unmatched) console.log(`not in the library (${u.playlist}): ${u.title}`)
