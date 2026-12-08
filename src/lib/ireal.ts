// Reader/writer for the irealb:// chord chart link format (the open format
// used by community-shared chord charts).

export interface Song {
  id: string
  title: string
  composer: string
  style: string
  key: string
  transpose: number
  music: string // unscrambled chord chart token string
  groove: string // accompaniment style, e.g. "Jazz-Medium Swing" ("" = default for style)
  bpm: number // 0 = default
  repeats: number // 0 = default
  playlists?: string[]
}

const MUSIC_PREFIX = '1r34LbKcu7'

function obfusc50(s: string): string {
  const out = s.split('')
  for (let i = 0; i < 5; i++) {
    out[49 - i] = s[i]
    out[i] = s[49 - i]
  }
  for (let i = 10; i < 24; i++) {
    out[49 - i] = s[i]
    out[i] = s[49 - i]
  }
  return out.join('')
}

function shuffle(s: string): string {
  let r = ''
  while (s.length > 51) {
    r += obfusc50(s.substring(0, 50))
    s = s.substring(50)
  }
  return r + s
}

export function unscramble(s: string): string {
  return shuffle(s).replace(/Kcl/g, '| x').replace(/LZ/g, ' |').replace(/XyQ/g, '   ')
}

export function scramble(s: string): string {
  return shuffle(s.replace(/ {3}/g, 'XyQ').replace(/ \|/g, 'LZ').replace(/\| x/g, 'Kcl'))
}

/** "Hancock Herbie" -> "Herbie Hancock" */
export function displayComposer(c: string): string {
  const parts = c.trim().split(/\s+/)
  if (parts.length === 2) return `${parts[1]} ${parts[0]}`
  return c.trim()
}

/** "Girl From Ipanema, The" -> "The Girl From Ipanema" */
export function displayTitle(t: string): string {
  const m = /^(.*), (The|A|An)$/i.exec(t.trim())
  return m ? `${m[2]} ${m[1]}` : t.trim()
}

let idCounter = 0
export function newId(): string {
  return `u${Date.now().toString(36)}${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

function decodeSong(data: string, oldFormat: boolean): Omit<Song, 'id'> | null {
  const p = data.split('=')
  if (oldFormat) {
    // irealbook://Title=Composer=Style=Key=n=Music
    if (p.length < 6) return null
    return {
      title: displayTitle(p[0]),
      composer: displayComposer(p[1]),
      style: p[2],
      key: p[3],
      transpose: 0,
      music: p[5],
      groove: '',
      bpm: 0,
      repeats: 0,
    }
  }
  if (p.length < 7) return null
  const raw = p[6]
  const music = raw.startsWith(MUSIC_PREFIX) ? unscramble(raw.slice(MUSIC_PREFIX.length)) : raw
  return {
    title: displayTitle(p[0]),
    composer: displayComposer(p[1]),
    style: p[3],
    key: p[4],
    transpose: Number(p[5]) || 0,
    music,
    groove: p[7] || '',
    bpm: Number(p[8]) || 0,
    repeats: Number(p[9]) || 0,
  }
}

/**
 * Every irealb:// or irealbook:// link in pasted text: bare, HTML-escaped (an exported .html file), or
 * percent-encoded inside another URL (a Jazzbook share link, https://jazzbook.app/#import=irealb%3A%2F%2F…).
 */
export function findLinks(text: string): string[] {
  const out: string[] = []
  for (const [l] of text.replace(/&amp;/g, '&').matchAll(/irealb(?:ook)?(?::\/\/|%3A%2F%2F)[^\s"'<>]+/gi)) {
    if (/^irealb(?:ook)?:\/\//.test(l)) {
      out.push(l)
      continue
    }
    // encoded: the link ends where the outer URL's next parameter starts
    try {
      const d = decodeURIComponent(l.split(/[&#]/)[0])
      if (/^irealb(?:ook)?:\/\//.test(d)) out.push(d)
    } catch {
      /* not a link after all */
    }
  }
  return out
}

/** Parse an irealb:// or irealbook:// link (song or playlist). */
export function parseLink(link: string): { name: string; songs: Omit<Song, 'id'>[] } {
  let s = link.trim()
  const m = /^(irealb(?:ook)?):\/\/(.*)$/s.exec(s)
  if (!m) throw new Error('Not an iReal link')
  const oldFormat = m[1] === 'irealbook'
  s = m[2]
  try {
    s = decodeURIComponent(s)
  } catch {
    s = decodeURIComponent(s.replace(/%(?![0-9a-f]{2})/gi, '%25'))
  }
  const parts = s.split('===')
  let name = ''
  if (parts.length > 1) name = parts.pop() || ''
  const songs = parts.map((x) => decodeSong(x, oldFormat)).filter((x): x is Omit<Song, 'id'> => !!x)
  return { name, songs }
}

/** Each link that reads, with its songs and playlist name; broken links are skipped. */
export function parseLinks(links: string[]): { name: string; songs: Omit<Song, 'id'>[] }[] {
  return links.flatMap((l) => {
    try {
      return [parseLink(l)]
    } catch {
      return []
    }
  })
}

/** "Herbie Hancock" -> "Hancock Herbie" (link format stores last name first) */
function linkComposer(c: string): string {
  const parts = c.trim().split(/\s+/)
  if (parts.length === 2) return `${parts[1]} ${parts[0]}`
  return c.trim()
}

function linkTitle(t: string): string {
  const m = /^(The|A|An) (.*)$/.exec(t.trim())
  return m ? `${m[2]}, ${m[1]}` : t.trim()
}

export function encodeSong(s: Song): string {
  // '=' separates fields in the link format
  const f = (x: string) => x.replace(/=/g, '-')
  return [
    f(linkTitle(s.title)),
    f(linkComposer(s.composer)),
    '',
    f(s.style),
    s.key,
    s.transpose ? String(s.transpose) : '',
    MUSIC_PREFIX + scramble(f(s.music)),
    f(s.groove),
    s.bpm ? String(s.bpm) : '0',
    s.repeats ? String(s.repeats) : '0',
  ].join('=')
}

export function encodeLink(songs: Song[], name?: string): string {
  let body = songs.map(encodeSong).join('===')
  if (name || songs.length > 1) body += '===' + (name || 'Playlist')
  return 'irealb://' + encodeURIComponent(body).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
}
