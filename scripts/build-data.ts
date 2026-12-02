// Builds public/data/library.json from the free public chord chart playlists
// (chord changes only: no melodies, no lyrics).
// Usage: bun scripts/build-data.ts <saved main-playlists.html>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { parseLink } from '../src/lib/ireal'

const file = process.argv[2]
if (!file) {
  console.log('usage: bun scripts/build-data.ts <main-playlists.html>')
  process.exit(1)
}
const html = readFileSync(file, 'utf8')
const links = [...html.matchAll(/href="(irealb(?:ook)?:\/\/[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'))

const NAMES: Record<string, string> = {
  'Jazz 1460': 'Jazz Standards',
  'Brazilian 220': 'Brazilian',
  'Latin 50': 'Latin',
  'Blues 50': 'Blues',
  'Pop 400': 'Pop',
  'Country 50': 'Country',
}

type Row = [string, string, string, string, number, string, string, number, number]
const songs: Row[] = []
const seen = new Map<string, number>()
const playlists: { name: string; songs: number[] }[] = []

for (const link of links) {
  const { name, songs: list } = parseLink(link)
  const pl = { name: NAMES[name] ?? name, songs: [] as number[] }
  for (const s of list) {
    const key = `${s.title}|${s.composer}|${s.music}`
    let idx = seen.get(key)
    if (idx === undefined) {
      idx = songs.length
      seen.set(key, idx)
      songs.push([s.title, s.composer, s.style, s.key, s.transpose, s.music, s.groove, s.bpm, s.repeats])
    }
    pl.songs.push(idx)
  }
  playlists.push(pl)
  console.log(pl.name, list.length)
}

mkdirSync('public/data', { recursive: true })
writeFileSync('public/data/library.json', JSON.stringify({ v: 1, songs, playlists }))
console.log('songs', songs.length)
