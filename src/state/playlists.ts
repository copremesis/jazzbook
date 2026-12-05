// Pure playlist operations on the saved user data. The store wraps each one in setUser.
import type { Playlist, UserData } from './store'

type Fn = (p: Playlist) => Playlist

function edit(u: UserData, id: string, fn: Fn): UserData {
  return { ...u, playlists: u.playlists.map((p) => (p.id === id ? fn(p) : p)) }
}

/** `name`, or `name 2`, `name 3`… when one of `playlists` already has it */
export function uniqueName(name: string, playlists: Playlist[]): string {
  const base = name.trim() || 'Untitled Playlist'
  const taken = new Set(playlists.map((p) => p.name.toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`
}

export function create(u: UserData, id: string, name: string, songs: string[] = []): UserData {
  return { ...u, playlists: [...u.playlists, { id, name, songs: [...new Set(songs)] }] }
}

export function rename(u: UserData, id: string, name: string): UserData {
  const n = name.trim()
  return n ? edit(u, id, (p) => ({ ...p, name: n })) : u
}

export function remove(u: UserData, id: string): UserData {
  return { ...u, playlists: u.playlists.filter((p) => p.id !== id) }
}

/** put a deleted playlist back where it was (undo) */
export function insert(u: UserData, pl: Playlist, index: number): UserData {
  if (u.playlists.some((p) => p.id === pl.id)) return u
  const playlists = [...u.playlists]
  playlists.splice(Math.max(0, Math.min(index, playlists.length)), 0, pl)
  return { ...u, playlists }
}

export function addSongs(u: UserData, id: string, songIds: string[]): UserData {
  return edit(u, id, (p) => ({ ...p, songs: [...p.songs, ...[...new Set(songIds)].filter((s) => !p.songs.includes(s))] }))
}

export function removeSongs(u: UserData, id: string, songIds: string[]): UserData {
  const drop = new Set(songIds)
  return edit(u, id, (p) => ({ ...p, songs: p.songs.filter((s) => !drop.has(s)) }))
}

/** the songs all in the playlist: take them out; otherwise add the missing ones */
export function toggleSongs(u: UserData, id: string, songIds: string[]): UserData {
  const pl = u.playlists.find((p) => p.id === id)
  if (!pl || !songIds.length) return u
  return songIds.every((s) => pl.songs.includes(s)) ? removeSongs(u, id, songIds) : addSongs(u, id, songIds)
}

export function setSongs(u: UserData, id: string, songs: string[]): UserData {
  return edit(u, id, (p) => ({ ...p, songs: [...songs] }))
}

/**
 * Undo a removal: put `removed` back where they were in `before` (each one after the song that
 * came before it), keeping whatever changed in the playlist since.
 */
export function restoreSongs(u: UserData, id: string, before: string[], removed: string[]): UserData {
  const back = new Set(removed)
  return edit(u, id, (p) => {
    const songs = [...p.songs]
    let at = 0
    for (const s of before) {
      const i = songs.indexOf(s)
      if (i >= 0) at = i + 1
      else if (back.has(s)) songs.splice(at++, 0, s)
    }
    return { ...p, songs }
  })
}

/** move `fromSong` to where `toSong` is: after it when moving down, before it when moving up */
export function moveSong(u: UserData, id: string, fromSong: string, toSong: string): UserData {
  return edit(u, id, (p) => {
    const from = p.songs.indexOf(fromSong)
    const to = p.songs.indexOf(toSong)
    if (from < 0 || to < 0 || from === to) return p
    const songs = [...p.songs]
    songs.splice(from, 1)
    songs.splice(to, 0, fromSong)
    return { ...p, songs }
  })
}

/**
 * a user copy of any playlist (built-in ones included), right after the source if it is the user's.
 * A built-in's copy is "<name> (my copy)"; names stay unique against the user's lists and `builtins`.
 */
export function duplicate(u: UserData, source: Playlist, id: string, builtins: Playlist[] = []): UserData {
  const name = source.builtin ? `${source.name} (my copy)` : source.name
  const copy: Playlist = { id, name: uniqueName(name, [...u.playlists, ...builtins]), songs: [...source.songs] }
  const at = u.playlists.findIndex((p) => p.id === source.id)
  return insert(u, copy, at < 0 ? u.playlists.length : at + 1)
}
