// Chrome and Firefox write MediaRecorder WebM files as a live stream, with no duration in the
// header, so players show no length and can't seek. This adds the Duration element.

const ID_EBML = 0x1a45dfa3
const ID_SEGMENT = 0x18538067
const ID_INFO = 0x1549a966
const ID_SEEKHEAD = 0x114d9b74
const ID_DURATION = 0x4489

function readId(b: Uint8Array, p: number): { id: number; len: number } | null {
  const first = b[p]
  if (first === undefined || first === 0) return null
  let len = 1
  while (len <= 4 && !(first & (0x80 >> (len - 1)))) len++
  if (len > 4 || p + len > b.length) return null
  let id = 0
  for (let i = 0; i < len; i++) id = id * 256 + b[p + i]
  return { id, len }
}

function readSize(b: Uint8Array, p: number): { size: number; len: number; unknown: boolean } | null {
  const first = b[p]
  if (first === undefined || first === 0) return null
  let len = 1
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++
  if (len > 8 || p + len > b.length) return null
  let v = first & (0xff >> len)
  let allOnes = v === 0xff >> len
  for (let i = 1; i < len; i++) {
    v = v * 256 + b[p + i]
    if (b[p + i] !== 0xff) allOnes = false
  }
  return { size: v, len, unknown: allOnes }
}

/** 8-byte EBML size, so it never needs to grow */
function size8(n: number): Uint8Array {
  const out = new Uint8Array(8)
  out[0] = 0x01
  let v = n
  for (let i = 7; i >= 1; i--) {
    out[i] = v % 256
    v = Math.floor(v / 256)
  }
  return out
}

/**
 * The header bytes with a Duration (in ms at the default timecode scale) added to the Info
 * element, or null when the file already has one or doesn't look like a MediaRecorder WebM.
 */
export function addWebmDuration(b: Uint8Array, durationMs: number): Uint8Array | null {
  let p = 0
  const ebml = readId(b, p)
  if (!ebml || ebml.id !== ID_EBML) return null
  p += ebml.len
  const ebmlSize = readSize(b, p)
  if (!ebmlSize || ebmlSize.unknown) return null
  p += ebmlSize.len + ebmlSize.size
  const seg = readId(b, p)
  if (!seg || seg.id !== ID_SEGMENT) return null
  p += seg.len
  const segSize = readSize(b, p)
  if (!segSize) return null
  // a known segment size would have to change too; MediaRecorder always writes it as unknown
  if (!segSize.unknown) return null
  p += segSize.len
  while (p < b.length) {
    const el = readId(b, p)
    if (!el) return null
    const sz = readSize(b, p + el.len)
    if (!sz || sz.unknown) return null
    const bodyStart = p + el.len + sz.len
    const bodyEnd = bodyStart + sz.size
    // positions in a seek head would point past the bytes we insert
    if (el.id === ID_SEEKHEAD) return null
    if (el.id === ID_INFO) {
      if (bodyEnd > b.length) return null
      // already has a duration?
      let q = bodyStart
      while (q < bodyEnd) {
        const c = readId(b, q)
        if (!c) return null
        const cs = readSize(b, q + c.len)
        if (!cs) return null
        if (c.id === ID_DURATION) return null
        q += c.len + cs.len + cs.size
      }
      const dur = new Uint8Array(11)
      dur[0] = 0x44
      dur[1] = 0x89
      dur[2] = 0x88 // size 8
      new DataView(dur.buffer).setFloat64(3, durationMs)
      const newSize = sz.size + dur.length
      const out = new Uint8Array(b.length - (bodyEnd - p) + el.len + 8 + newSize)
      out.set(b.subarray(0, p), 0)
      let o = p
      out.set(b.subarray(p, p + el.len), o)
      o += el.len
      out.set(size8(newSize), o)
      o += 8
      out.set(b.subarray(bodyStart, bodyEnd), o)
      o += sz.size
      out.set(dur, o)
      o += dur.length
      out.set(b.subarray(bodyEnd), o)
      return out
    }
    p = bodyEnd
  }
  return null
}

/** The recording with its duration set, or as it was if that isn't possible. */
export async function fixWebmDuration(blob: Blob, seconds: number): Promise<Blob> {
  if (!blob.type.includes('webm') || !(seconds > 0)) return blob
  try {
    const head = Math.min(blob.size, 256 * 1024)
    const bytes = new Uint8Array(await blob.slice(0, head).arrayBuffer())
    const fixed = addWebmDuration(bytes, seconds * 1000)
    if (!fixed) return blob
    return new Blob([fixed as BlobPart, blob.slice(head)], { type: blob.type })
  } catch {
    return blob
  }
}
