// Photos are read, resized and stripped on the phone. The original never leaves it.
import { within } from './limit'
import { cleanText } from './log'
export interface Exif { time?: number; lat?: number; lon?: number }
export interface Prepared { bytes: Uint8Array<ArrayBuffer>; w: number; h: number; exif: Exif }
const LONG_SIDE = 1600, QUALITY = 0.82

/** Time and place from the original, for suggesting stations. Never uploaded. Time is camera local time, only good for ordering. */
export function readExif(b: Uint8Array): Exif {
  try {
    const tiff = findTiff(b)
    return tiff < 0 ? {} : readTiff(new DataView(b.buffer, b.byteOffset + tiff, b.byteLength - tiff))
  } catch { return {} }
}
function findTiff(b: Uint8Array): number {
  const isExif = (i: number) => b[i] === 0x45 && b[i + 1] === 0x78 && b[i + 2] === 0x69 && b[i + 3] === 0x66 && b[i + 4] === 0 && b[i + 5] === 0
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 4 < b.length && b[i] === 0xff && b[i + 1] !== 0xda;) { if (b[i + 1] === 0xe1 && isExif(i + 4)) return i + 10; i += 2 + (b[i + 2] << 8 | b[i + 3]) }
    return -1
  }
  // HEIC keeps the same block somewhere inside the file.
  for (let i = 0; i + 8 < b.length; i++) if (b[i] === 0x45 && isExif(i) && ((b[i + 6] === 0x49 && b[i + 7] === 0x49) || (b[i + 6] === 0x4d && b[i + 7] === 0x4d))) return i + 6
  return -1
}
function readTiff(v: DataView): Exif {
  const le = v.getUint16(0) === 0x4949, u16 = (o: number) => v.getUint16(o, le), u32 = (o: number) => v.getUint32(o, le)
  if (u16(2) !== 42) return {}
  const tags = (at: number) => { const m = new Map<number, number>(); if (at) for (let i = 0, n = u16(at); i < n && i < 500; i++) m.set(u16(at + 2 + i * 12), at + 2 + i * 12); return m }
  const text = (e: number) => { const n = u32(e + 4), o = n > 4 ? u32(e + 8) : e + 8; let s = ''; for (let i = 0; i < Math.min(n, 64); i++) { const c = v.getUint8(o + i); if (!c) break; s += String.fromCharCode(c) } return s }
  const degrees = (e: number) => { const o = u32(e + 8), r = (i: number) => { const d = u32(o + i * 8 + 4); return d ? u32(o + i * 8) / d : 0 }; return r(0) + r(1) / 60 + r(2) / 3600 }
  const out: Exif = {}, zero = tags(u32(4)), sub = zero.get(0x8769), gps = zero.get(0x8825)
  const when = sub ? tags(u32(sub + 8)).get(0x9003) : undefined, stamp = when ?? zero.get(0x0132)
  const m = stamp && /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(text(stamp))
  if (m && +m[1] > 1990) out.time = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])
  if (gps) {
    const g = tags(u32(gps + 8)), la = g.get(2), lo = g.get(4)
    if (la && lo) {
      const lat = degrees(la) * (g.has(1) && text(g.get(1)!) === 'S' ? -1 : 1), lon = degrees(lo) * (g.has(3) && text(g.get(3)!) === 'W' ? -1 : 1)
      if ((lat || lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) { out.lat = lat; out.lon = lon }
    }
  }
  return out
}

/** Every APP1 to APP15 and comment block: EXIF, GPS, XMP, IPTC, colour profile, maker notes. */
export function metadataBlocks(b: Uint8Array): { marker: number; start: number; end: number }[] {
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error('Not a JPEG')
  const found = []; let i = 2
  for (; i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda && b[i + 1] !== 0xd9;) {
    const end = i + 2 + (b[i + 2] << 8 | b[i + 3]), marker = b[i + 1]
    if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) found.push({ marker, start: i, end })
    i = end
  }
  // Only the picture itself may follow. Anything else could be hiding something.
  if (b[i] !== 0xff || b[i + 1] !== 0xda) throw new Error('Not a whole JPEG')
  return found
}
export function stripMetadata(b: Uint8Array): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = []; let at = 0
  for (const m of metadataBlocks(b)) { parts.push(b.subarray(at, m.start)); at = m.end }
  parts.push(b.subarray(at))
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}

/** A square of the picture, in its own pixels. */
export interface Crop { x: number; y: number; side: number }
const FACE_SIDE = 600
/** `hint` says why, and what to do about it. `other` files are not photos at all. */
export class Unread extends Error { hint: string; other: boolean; constructor(hint = '', other = false) { super(other ? 'That is not a photo.' : `That photo could not be opened.${hint && ' ' + hint}`); this.hint = hint; this.other = other } }
class Full extends Unread { constructor() { super('The phone may be short of memory: close some tabs and try again.') } }
const isOther = (f: Blob & { name?: string }) => f.type ? !f.type.startsWith('image/') : /\.(mov|mp4|m4v|avi|webm|pdf|docx?|txt|zip|gpx|mp3|m4a|wav)$/i.test(f.name ?? '')
/** Whether a JPEG has an end. One that was cut off on its way here has not. Anything else is given the benefit of the doubt. */
export async function whole(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer()); if (head[0] !== 0xff || head[1] !== 0xd8) return true
  const b = new Uint8Array(await file.slice(-65_536).arrayBuffer())
  for (let i = b.length - 2; i >= 0; i--) if (b[i] === 0xff && b[i + 1] === 0xd9) return true
  return false
}
export async function prepare(file: Blob & { name?: string }, crop?: Crop): Promise<Prepared> {
  if (isOther(file)) throw new Unread('', true)
  // A photo is still a photo if its time and place cannot be read.
  const exif = await within(15, origin(file)).catch(() => ({}))
  // An iPhone frees the last big photo a moment after we let go of it, so a second try often works.
  const out = await draw(file, crop).catch(async e => { if (!(e instanceof Full)) throw e; if (!await whole(file)) throw new Unread(); await new Promise(r => setTimeout(r, 1000)); return draw(file, crop) })
  return { ...out, exif }
}
/** A JPEG says it all at the start. Reading only that much spares the memory of a 48 megapixel photo. */
export async function origin(file: Blob): Promise<Exif> {
  const head = new Uint8Array(await file.slice(0, 262_144).arrayBuffer())
  return head[0] === 0xff && head[1] === 0xd8 || file.size > 60e6 ? readExif(head) : readExif(new Uint8Array(await file.arrayBuffer()))
}
async function draw(file: Blob & { name?: string }, crop?: Crop) {
  const url = URL.createObjectURL(file), img = new Image(), c = document.createElement('canvas')
  try {
    const loaded = new Promise<void>((yes, no) => { img.onload = () => yes(); img.onerror = () => no(new Error()) })
    img.src = url
    try { await within(30, loaded) } catch {
      throw new Unread(/hei[cf]/i.test(file.type + (file.name ?? '')) ? 'This browser cannot open HEIC photos. Add them from the iPhone they were taken on, or save them as JPEGs first.' : '')
    }
    await within(15, img.decode()).catch(() => {})   // refused for some very big photos that still draw
    // Browsers turn the picture the right way up from its EXIF, in both these sizes and drawImage.
    const W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, LONG_SIDE / Math.max(W, H))
    const w = crop ? Math.max(1, Math.round(Math.min(FACE_SIDE, crop.side))) : Math.max(1, Math.round(W * k)), h = crop ? w : Math.max(1, Math.round(H * k))
    c.width = w; c.height = h
    const x = c.getContext('2d')
    if (!x) throw new Full()
    x.imageSmoothingQuality = 'high'
    if (crop) x.drawImage(img, crop.x, crop.y, crop.side, crop.side, 0, 0, w, h); else x.drawImage(img, 0, 0, w, h)
    // Out of memory, an iPhone draws nothing and says nothing. Photos are solid, so a clear canvas means that.
    if (!/png|webp|gif|svg|avif/.test(file.type) && [.1, .5, .9].every(a => [.1, .5, .9].every(b => x.getImageData(Math.floor(w * a), Math.floor(h * b), 1, 1).data[3] === 0))) throw new Full()
    x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h)
    const blob = await within(30, new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', QUALITY)), () => new Full())
    if (!blob) throw new Full()
    const bytes = stripMetadata(new Uint8Array(await blob.arrayBuffer()))
    if (metadataBlocks(bytes).length) throw new Error('A photo still had metadata in it, so it was not added.')
    return { bytes, w, h }
  } finally { c.width = c.height = 0; img.src = ''; URL.revokeObjectURL(url) }   // iPhones hold this memory until told otherwise
}
