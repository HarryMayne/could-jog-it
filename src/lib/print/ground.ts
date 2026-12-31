// The map under a card's route: river, parks and streets, all in shades of the line's own colour.
import { CELL, loadCell, loadMain, loadWide, type Area, type Box, type Streets, type Way, type Wide } from '../route/streets'
import { wx, wy } from '../route/geo'
import { flat, INK, textOn, type Pt } from './shared'

export interface Ground { wide?: Wide; ways: Way[]; areas: Area[]; near: boolean }
/** What the card shows: from flat to pixels, and the corners as the street files count them. */
export interface View { s: number; ox: number; oy: number; world: Box }

const DEG = 180 / Math.PI, unflat = (x: number, y: number): Pt => [-y, x / Math.cos(51.5 / DEG)]
export function viewOf(s: number, ox: number, oy: number, w: number, h: number): View {
  const [a, l] = unflat(-ox / s, -oy / s), [b, r] = unflat((w - ox) / s, (h - oy) / s)
  return { s, ox, oy, world: [wx(l), wy(a), wx(r), wy(b)] }
}
/** Small streets for a short run, only the main roads for a long one. Whatever does not load is left out. */
export async function loadGround(v: View): Promise<Ground> {
  const got = <T,>(p: Promise<T>) => p.catch(() => undefined), [wide, main] = await Promise.all([got(loadWide()), got(loadMain())])
  const n = 2 ** CELL, [x0, y0, x1, y1] = v.world.map(q => Math.floor(q * n)), ids: string[] = []
  if ((x1 - x0 + 1) * (y1 - y0 + 1) <= 56) for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (main?.cells.has(`${x}-${y}`)) ids.push(`${x}-${y}`)
  const cells = (await Promise.all(ids.map(id => got(loadCell(id))))).filter((c): c is Streets => !!c)
  return { wide, ways: [...main?.ways ?? [], ...cells.flatMap(c => c.ways.filter(w => w.c === 2))], areas: cells.flatMap(c => c.areas), near: ids.length > 0 }
}

const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')
const hit = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]

/** `clear` is where the words are: the map is quiet above the first and below the second. */
export function drawGround(c: CanvasRenderingContext2D, g: Ground | undefined, v: View, bg: string, clear: [number, number]) {
  const { width: W, height: H } = c.canvas
  c.fillStyle = bg; c.fillRect(0, 0, W, H)
  if (!g) return
  // Under dark words everything is lighter than the colour, under white words darker, so the words and the route always stand out.
  const light = textOn(bg) === INK, black = bg.toLowerCase() === '#000000', to = light || black ? '#ffffff' : '#000000'
  const water = mix(bg, to, light ? .55 : black ? .34 : .4), park = mix(bg, light ? '#000000' : to, light ? .055 : .1), road = mix(bg, '#ffffff', light ? .27 : black ? .17 : .15)
  const put = (p: Float64Array) => { for (let i = 0; i < p.length; i += 2) { const [x, y] = flat(Math.atan(Math.sinh((.5 - p[i + 1]) * 2 * Math.PI)) * DEG, (p[i] - .5) * 360); c[i ? 'lineTo' : 'moveTo'](v.ox + v.s * x, v.oy + v.s * y) } }
  const areas = (l: Area[], wet: boolean) => { c.fillStyle = wet ? water : park; for (const a of l) if (a.water === wet && hit(a.box, v.world)) { c.beginPath(); for (const r of a.rings) { put(r); c.closePath() } c.fill('evenodd') } }
  // The further out, the fewer and finer the roads.
  const metre = v.s / 111_320, far = c.canvas.width / metre > 26_000
  c.lineJoin = c.lineCap = 'round'
  areas(g.wide?.areas ?? [], false); areas(g.areas, false)
  c.strokeStyle = road
  for (const k of far ? [0] : [2, 1, 0]) { c.lineWidth = [g.near ? 6 : far ? 2.6 : 3.6, g.near ? 4.5 : 2, 2.2][k]; c.beginPath(); for (const w of g.ways) if (w.c === k && hit(w.box, v.world)) put(w.p); c.stroke() }
  areas(g.wide?.areas ?? [], true); areas(g.areas, true)
  c.strokeStyle = water
  for (const r of g.wide?.rivers ?? []) if (hit(r.box, v.world)) { c.lineWidth = Math.max(3, r.width * metre); c.beginPath(); put(r.p); c.stroke() }
  const fade = (y0: number, y1: number, on: number) => { const f = c.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, bg + on.toString(16).padStart(2, '0')); f.addColorStop(1, bg + '00'); c.fillStyle = f }
  fade(clear[0] - 40, clear[0] + 90, 200); c.fillRect(0, 0, W, clear[0] + 90)
  fade(clear[1] + 30, clear[1] - 70, 200); c.fillRect(0, clear[1] - 70, W, H)
}
