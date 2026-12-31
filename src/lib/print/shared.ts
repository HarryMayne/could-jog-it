// Bits the share image and the poster both need. Both are always light: they leave the site.
import type { Entry, Guest, Line, Network, Photo } from '../types'
import { edgeKey, type Progress } from '../progress'
import { photoUrl } from '../data'

export const INK = '#121317', PAPER = '#ffffff', UNRUN = '#d3d5d9', RIVER = '#d8ecf7'
/** Weights run from 400 to 700. The rest is for a guest's name the typeface has no letters for. */
export const FACE = '"Google Sans Flex", system-ui, sans-serif'
export const ADDRESS = 'harrymayne.github.io/could-jog-it'

export type Pt = [number, number]

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
/** White or ink, whichever is easier to read. The same rule as the site. */
export const textOn = (bg: string) => contrast(bg, PAPER) >= 3 ? PAPER : INK
/** `keep` of a colour, the rest paper. Solid, so track that crosses never shows through. */
export const tint = (hex: string, keep: number) => '#' + [1, 3, 5].map(i => Math.round(255 + (parseInt(hex.slice(i, i + 2), 16) - 255) * keep).toString(16).padStart(2, '0')).join('')
/** Track before it is run: a pale version of its line. The black and grey lines would only look dirty, so they are plain grey. */
export const faint = (l: Line, keep = 0.34) => l.id === 'northern' || l.id === 'liberty' ? tint('#7b808b', keep) : tint(l.color, keep)

export const lineTitle = (l: Line) => /\bline$/i.test(l.name) || l.id === 'dlr' ? l.name : `${l.name} line`
export const longDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
export const names = (g: Guest[]) => [...new Set(g.map(x => x.name.trim()).filter(Boolean))]
export const joinNames = (n: string[]) => n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`

/** Fonts are only fetched when used, so ask before touching a canvas. */
export const fontsReady = () => document.fonts.load('600 16px "Google Sans Flex"').catch(() => []).then(() => document.fonts.ready)

const cache = new Map<string, Promise<HTMLImageElement>>()
export function loadPhoto(p: Photo): Promise<HTMLImageElement> {
  const url = photoUrl(p.src)
  let got = cache.get(url)
  if (!got) {
    got = new Promise<HTMLImageElement>((ok, no) => {
      const i = new Image(); i.crossOrigin = 'anonymous'
      i.onload = () => ok(i); i.onerror = () => { cache.delete(url); no(new Error(url)) }
      i.src = url
    })
    cache.set(url, got)
  }
  return got
}

/** n items spread evenly over a list, ends included. */
export function spread<T>(a: T[], n: number): T[] {
  if (a.length <= n) return [...a]
  if (n === 1) return [a[Math.floor(a.length / 2)]]
  return Array.from({ length: n }, (_, i) => a[Math.round(i * (a.length - 1) / (n - 1))])
}

/** Fill a box with a photo, trimming evenly. */
export function cover(c: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / s, sh = h / s
  c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) * 0.5, sw, sh, x, y, w, h)
}

export const isDone = (p: Progress, line: string, a: string, b: string) => p.edges.get(line)?.has(edgeKey(a, b)) ?? false
export const doneSteps = (...es: Entry[]) => { const s = new Set<number>(); for (const e of es) for (const [a, b] of e.done) for (let i = Math.min(a, b); i < Math.max(a, b); i++) s.add(i); return s }
export const flat = (lat: number, lon: number): Pt => [lon * Math.cos(51.5 * Math.PI / 180), -lat]
export const stationPts = (net: Network) => new Map(net.stations.map(s => [s.id, flat(s.lat, s.lon)]))
