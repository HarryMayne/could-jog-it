// The share image. One template: line colour above, white below, only the content changes.
import type { World } from '../data'
import type { Entry, Run } from '../types'
import { progress } from '../progress'
import { ADDRESS, FACE, INK, PAPER, cover, doneSteps, flat, isDone, joinNames, lineTitle, longDate, names, stationPts, textOn, type Pt } from './shared'
import { SITE } from '../config'
import { miniMap } from './minimap'
import type { Schematic } from '../map/geometry'

export const SIZES = {
  portrait: { w: 1080, h: 1350, label: 'Portrait' },
  square: { w: 1080, h: 1080, label: 'Square' },
  story: { w: 1080, h: 1920, label: 'Story' },
} as const
export type SizeId = keyof typeof SIZES
export type Hero = 'route' | 'stations'
export interface CardData { world: World; run: Run; entry?: Entry; geo?: Pt[]; geoKm?: number; schematic?: Schematic; images: HTMLImageElement[]; caption?: string }

interface Box { x: number; y: number; w: number; h: number }
type C = CanvasRenderingContext2D
const M = 72, GAP = 6, ROUND = 44

export function drawCard(canvas: HTMLCanvasElement, d: CardData, sizeId: SizeId, hero: Hero) {
  const { w: W, h: H } = SIZES[sizeId]
  canvas.width = W; canvas.height = H
  const c = canvas.getContext('2d')!
  const { world, run, entry } = d, line = world.line.get(run.line)!
  const bg = line.color, fg = textOn(bg), name = (i: number) => world.station.get(run.stations[i])!.name
  const story = sizeId === 'story', square = sizeId === 'square'
  const footH = story ? 440 : square ? 168 : 208, footY = H - footH
  const last = run.stations.length - 1

  // What was run. One unbroken stretch names the title; anything patchier takes the whole run's ends.
  const done = entry ? doneSteps(entry) : new Set(Array.from({ length: last }, (_, i) => i))
  const one = entry?.done.length === 1 ? entry.done[0] : null
  const [a, b] = one ?? [0, last]
  const part = !!entry && done.size < last
  const visited = new Set<string>(); for (const i of done) { visited.add(run.stations[i]); visited.add(run.stations[i + 1]) }

  // Everyone's progress as it stood after this run, not as it stands today.
  const num = progress(world.net, world.log).number
  const then = entry ? { ...world.log, entries: world.log.entries.filter(e => (num.get(e.id) ?? 0) <= num.get(entry.id)!) } : world.log
  const prog = progress(world.net, then)

  c.fillStyle = PAPER; c.fillRect(0, 0, W, H)
  const field = new Path2D(); field.roundRect(0, -ROUND, W, footY + ROUND, [0, 0, ROUND * 1.3, ROUND * 1.3])
  c.fillStyle = bg; c.fill(field)
  c.textBaseline = 'alphabetic'

  // Title block
  let y = story ? 262 : square ? 96 : 112
  const small = square ? 36 : 40
  text(c, lineTitle(line), M, y, 600, small, fg)
  text(c, `Run ${run.order} of ${world.net.runs.length}`, W - M, y, 600, small, fg, 'right')
  const l1 = name(a), l2 = `to ${name(b)}`
  let t = story ? 132 : square ? 98 : 124
  for (; t > 40; t -= 2) { face(c, 680, t); if (Math.max(c.measureText(l1).width, c.measureText(l2).width) <= W - 2 * M) break }
  y += t * 0.98 + (square ? 14 : 28); text(c, l1, M - t * 0.04, y, 680, t, fg)
  y += t; text(c, l2, M - t * 0.04, y, 680, t, fg)

  const sub: string[] = []
  const guests = entry ? names(entry.guests) : []
  const ss = square ? 34 : 38
  face(c, 500, ss)
  if (entry) {
    let who = guests.length ? `${longDate(entry.date)}, with ${joinNames(guests)}` : longDate(entry.date)
    for (let n = guests.length - 1; n > 0 && wrap(c, who, W - 2 * M).length > 2; n--) who = `${longDate(entry.date)}, with ${guests.slice(0, n).join(', ')} and ${guests.length - n} more`
    sub.push(...wrap(c, who, W - 2 * M))
    if (part) sub.push(...wrap(c, one ? `Part of ${name(0)} to ${name(last)}` : 'Some of it, with the rest to come', W - 2 * M))
  } else {
    const plan = world.log.planned.find(p => p.runId === run.id)
    if (plan) sub.push(longDate(plan.date))
  }
  y += t * 0.16 + (square ? 8 : 12) // clear of a descending g
  for (const s of sub) { y += square ? 42 : 48; text(c, s, M, y, 500, ss, fg) }
  const top = y + (square ? 42 : 48)

  // Photos sit on the right, joined into one block that ends level with the figures
  const n = d.images.length, end = footY - (square ? 40 : 56)
  let block: Box | undefined, cells: Box[] = [], words: string[] = []
  if (n) {
    let w = n === 1 ? (square ? 370 : 430) : n === 2 ? (square ? 300 : 370) : square ? 270 : 350
    const long = hero === 'stations' && run.stations.length > 22 // forty names need the width more than the photos do
    if (long) w = square ? 200 : 236
    face(c, 600, 30); if (n === 1 && d.caption) { words = wrap(c, d.caption, w); if (words.length > 3) words = [...words.slice(0, 2), `${words[2].replace(/[.,]?$/, '')}…`] }
    const room = end - top - words.length * 38 - (words.length ? 10 : 0), tall = (room - GAP * (n - 1)) / n
    if (long || n < 3 || tall >= w * 0.62) {
      const ph = Math.min(tall, w * (n === 1 ? 1.3 : 1.15)); cells = d.images.map((_, i) => ({ x: 0, y: i * (ph + GAP), w, h: ph }))
    } else { // no room to stack them: pairs, with an odd one across the top
      w = square ? 390 : 430; const half = (w - GAP) / 2, ph = Math.min((room - GAP) / 2, half * 1.5)
      cells = n === 3 ? [{ x: 0, y: 0, w, h: ph }, { x: 0, y: ph + GAP, w: half, h: ph }, { x: half + GAP, y: ph + GAP, w: half, h: ph }]
        : d.images.map((_, i) => ({ x: (i % 2) * (half + GAP), y: Math.floor(i / 2) * (ph + GAP), w: half, h: ph }))
    }
    const h = Math.max(...cells.map(q => q.y + q.h)); block = { x: W - M - w, y: top + room - h, w, h }
  }
  const right = block ? block.x - 48 : W - M

  // Stats sit on the bottom of the colour. Each figure carries its own unit, so no labels.
  const stats: [string, string][] = []
  const mins = entry?.minutes, dist = entry ? entry.km : world.routes[run.id]?.km ?? d.geoKm
  if (dist) stats.push([dist.toFixed(1), 'km'])
  if (mins) { const m = Math.round(mins); stats.push(m < 60 ? [String(m), 'min'] : [`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, 'hours']) }
  if (mins && dist) { const s = Math.round(mins * 60 / dist); stats.push([`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, 'per km']) }
  stats.push([String(visited.size), visited.size === 1 ? 'station' : 'stations'])
  const climb = entry ? 0 : Math.round(world.routes[run.id]?.ascent ?? 0)
  if (climb) stats.push([String(climb), 'm up'])
  const rows = n && stats.length > 2 ? 2 : 1, cols = Math.ceil(stats.length / rows)
  const sw = right - M, rowH = square ? 66 : 84
  let size = square ? 58 : 72
  const wide = ([v, u]: [string, string]) => { face(c, 680, size); const v1 = c.measureText(v).width; face(c, 500, size * 0.5); return v1 + size * 0.16 + c.measureText(u).width }
  const colW = () => Array.from({ length: cols }, (_, i) => Math.max(...stats.filter((_, k) => k % cols === i).map(wide)))
  while (size > 24 && colW().reduce((p, q) => p + q, 0) + (cols - 1) * 36 > sw) size -= 2
  const ws = colW(), gap = cols > 1 ? Math.min(76, (sw - ws.reduce((p, q) => p + q, 0)) / (cols - 1)) : 0
  const statY = end - (rows - 1) * rowH
  stats.forEach(([v, u], i) => {
    const k = i % cols, sx = M + ws.slice(0, k).reduce((p, q) => p + q + gap, 0), sy = statY + Math.floor(i / cols) * rowH
    face(c, 680, size); const vw = c.measureText(v).width
    text(c, v, sx, sy, 680, size, fg); text(c, u, sx + vw + size * 0.16, sy, 500, size * 0.5, fg)
  })

  const box: Box = { x: M, y: top, w: right - M, h: statY - size - (square ? 26 : 44) - top }
  if (hero === 'route') drawRoute(c, d, done, box, fg, bg, field)
  else drawStations(c, d, done, box, fg, bg)

  // The part that never changes
  const map = story ? { x: M, y: footY + 44, w: 430, h: 260 } : { x: M, y: footY + 26, w: square ? 260 : 340, h: footH - 52 }
  miniMap(c, d, prog, map)
  const mid = map.y + map.h / 2
  text(c, SITE.name, W - M, mid + (square ? -2 : 0), 680, square ? 48 : 60, INK, 'right')
  text(c, ADDRESS, W - M, mid + (square ? 42 : 50), 500, square ? 28 : 30, INK, 'right')

  if (block) {
    const { x, y, w, h } = block
    c.save(); c.beginPath(); c.roundRect(x, y, w, h, ROUND * 0.8); c.clip()
    d.images.forEach((im, i) => cover(c, im, x + cells[i].x, y + cells[i].y, cells[i].w, cells[i].h)); c.restore()
    words.forEach((s, i) => text(c, s, x, y + h + 44 + i * 38, 600, 30, fg))
  }
}

/** Big type is set a little tighter. */
function face(c: C, weight: number, size: number) { c.font = `${weight} ${size}px ${FACE}`; c.letterSpacing = `${size > 44 ? -size * 0.03 : 0}px` }
function text(c: C, s: string, x: number, y: number, weight: number, size: number, fill: string, align: CanvasTextAlign = 'left') { face(c, weight, size); c.fillStyle = fill; c.textAlign = align; c.fillText(s, x, y); c.textAlign = 'left' }

function wrap(c: C, s: string, w: number) {
  const out: string[] = []; let cur = ''
  for (const word of s.split(' ')) { const t = cur ? `${cur} ${word}` : word; if (cur && c.measureText(t).width > w) { out.push(cur); cur = word } else cur = t }
  return cur ? [...out, cur] : out
}

/** Match each station, in order, to a point on the drawn route. */
function locate(route: Pt[], st: Pt[]): number[] {
  const N = route.length, back: Int32Array[] = []
  let cost = new Float64Array(N)
  for (const s of st) {
    const next = new Float64Array(N), from = new Int32Array(N); let best = Infinity, at = 0
    for (let j = 0; j < N; j++) { if (cost[j] < best) { best = cost[j]; at = j } from[j] = at; next[j] = best + (route[j][0] - s[0]) ** 2 + (route[j][1] - s[1]) ** 2 }
    back.push(from); cost = next
  }
  let j = cost.indexOf(Math.min(...cost)); const out: number[] = []
  for (let i = st.length - 1; i >= 0; i--) { out[i] = j; j = back[i][j] }
  return out
}

function simplify(p: Pt[], tol: number): Pt[] {
  if (p.length < 3 || !tol) return p
  const [a, b] = [p[0], p[p.length - 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let far = 0, at = 0
  p.forEach((q, i) => { const d = l < 1 ? Math.hypot(q[0] - a[0], q[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / l; if (d > far) { far = d; at = i } })
  return far <= tol || !at ? [a, b] : [...simplify(p.slice(0, at + 1), tol).slice(0, -1), ...simplify(p.slice(at), tol)]
}
/** Largest corner radius whose tangent points stay within r of the corner. */
function arcFor(a: Pt, b: Pt, c: Pt, r: number) {
  const t = Math.abs(Math.atan2(a[1] - b[1], a[0] - b[0]) - Math.atan2(c[1] - b[1], c[0] - b[0]))
  return Math.max(0, r * Math.tan(Math.min(t, 2 * Math.PI - t) / 2))
}

/** Points about 6px apart, so labels can feel for the line. */
function dense(ps: Pt[]): Pt[] {
  const out: Pt[] = [ps[0]]
  for (const p of ps) for (let q = out[out.length - 1], l = Math.hypot(p[0] - q[0], p[1] - q[1]); l >= 6; l -= 6) { const t = 6 / l; q = [q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t]; out.push(q) }
  return out
}

function drawRoute(c: C, d: CardData, done: Set<number>, b: Box, fg: string, bg: string, clip: Path2D) {
  const pts = stationPts(d.world.net), st = d.run.stations.map(s => pts.get(s)!)
  const route = d.geo && d.geo.length > 1 ? d.geo.map(([la, lo]) => flat(la, lo)) : st
  const at = route === st ? st.map((_, i) => i) : locate(route, st)
  const xs = route.map(p => p[0]), ys = route.map(p => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const padX = 34, padY = 52 // room for the end labels
  const s = Math.min((b.w - 2 * padX) / (x1 - x0 || 1e-9), (b.h - 2 * padY) / (y1 - y0 || 1e-9))
  const ox = b.x + b.w / 2 - s * (x0 + x1) / 2, oy = b.y + b.h / 2 - s * (y0 + y1) / 2
  const P = ([x, y]: Pt): Pt => [ox + s * x, oy + s * y]
  // Pavement-level wiggles only make a thick line look furry, so tidy it to what the eye can use
  const path = (ps: Pt[]) => {
    const q = simplify(ps.map(P), route === st ? 0 : 3.5); c.beginPath(); c.moveTo(...q[0])
    for (let i = 1; i < q.length - 1; i++) { const [p, n] = [q[i], q[i + 1]], prev = q[i - 1], r = Math.min(14, Math.hypot(p[0] - prev[0], p[1] - prev[1]) / 2, Math.hypot(p[0] - n[0], p[1] - n[1]) / 2); c.arcTo(p[0], p[1], n[0], n[1], arcFor(prev, p, n, r)) }
    c.lineTo(...q[q.length - 1])
  }
  c.lineJoin = c.lineCap = 'round'
  // The rest of the network, just visible, so the shape has somewhere to be
  c.save(); c.clip(clip); c.globalAlpha = 0.1; c.strokeStyle = fg; c.lineWidth = 5; c.beginPath()
  const seen = new Set<string>()
  for (const l of d.world.net.lines) for (const [p, q] of l.edges) { const k = p < q ? p + q : q + p; if (seen.has(k)) continue; seen.add(k); c.moveTo(...P(pts.get(p)!)); c.lineTo(...P(pts.get(q)!)) }
  c.stroke(); c.restore()

  const screen = dense(route.map(P))
  const apart = screen.length * 6 / (st.length - 1), lw = Math.max(11, Math.min(route === st ? 18 : b.w < 700 ? 13 : 16, apart * 0.6)), dots = apart > 15
  c.strokeStyle = fg
  if (done.size < st.length - 1) { c.save(); c.globalAlpha = 0.45; c.lineWidth = 6; path(route); c.stroke(); c.restore() }
  c.lineWidth = lw
  if (done.size === st.length - 1) { path(route); c.stroke() }
  else for (const i of done) { path(route.slice(at[i], at[i + 1] + 1)); c.stroke() }
  const on = (i: number) => done.has(i) || done.has(i - 1)
  // A part run is ringed and named where it stopped, with the rest of the line trailing off
  const stops = d.entry?.done.length === 1 ? [...d.entry.done[0]] : [0, at.length - 1], ends = stops.map(i => P(route[at[i]]))
  at.forEach((j, i) => { if (!dots || !on(i) || i === 0 || i === at.length - 1 || stops.includes(i)) return; const [x, y] = P(route[j]); c.fillStyle = bg; c.beginPath(); c.arc(x, y, lw * 0.27, 0, 7); c.fill() })
  for (const [x, y] of ends) { c.fillStyle = bg; c.lineWidth = 9; c.beginPath(); c.arc(x, y, 19, 0, 7); c.fill(); c.stroke() }

  // Name the ends, wherever there is least route underneath
  const taken: Box[] = []
  ends.forEach(([x, y], i) => {
    const label = d.world.station.get(d.run.stations[stops[i]])!.name
    face(c, 600, 32); const w = c.measureText(label).width, h = 34
    const spots: Pt[] = [[x + 36, y - h / 2], [x - 36 - w, y - h / 2], [x - w / 2, y + 32], [x - w / 2, y - 32 - h], [x - 20, y + 32], [x - w + 20, y + 32], [x - 20, y - 32 - h], [x - w + 20, y - 32 - h]]
    let best = spots[0], low = Infinity
    spots.forEach(([lx, ly], k) => {
      const cx = Math.max(b.x, Math.min(b.x + b.w - w, lx)); let bad = Math.abs(cx - lx) * 3 + k
      bad += Math.max(0, b.y - ly, ly + h - b.y - b.h) * 5
      for (const [px, py] of screen) if (px > cx - 12 && px < cx + w + 12 && py > ly - 10 && py < ly + h + 10) bad += 20
      for (const [ex, ey] of ends) if (ex > cx - 28 && ex < cx + w + 28 && ey > ly - 28 && ey < ly + h + 28) bad += 1500
      for (const o of taken) if (cx < o.x + o.w + 10 && cx + w + 10 > o.x && ly < o.y + o.h && ly + h > o.y) bad += 3000
      if (bad < low) { low = bad; best = [cx, ly] }
    })
    taken.push({ x: best[0], y: best[1], w, h })
    text(c, label, best[0], best[1] + 28, 600, 32, fg)
  })
}

/** The run as the strip map above a carriage door: every station named, snaking down and up. */
function drawStations(c: C, d: CardData, done: Set<number>, b: Box, fg: string, bg: string) {
  const all = d.run.stations.map(s => d.world.station.get(s)!.name), n = all.length
  // Fewest columns that keep the names readable
  let cols = 1, size = 0, rows = n
  for (let k = 1; k <= 4; k++) {
    const r = Math.ceil(n / k), cw = b.w / k
    let f = Math.min(60, (b.h - (k > 1 ? 40 : 10)) / Math.max(1.6, r) * 0.72)
    c.letterSpacing = '0px'; c.font = `600 ${f}px ${FACE}`; const w = Math.max(...all.map(s => c.measureText(s).width))
    f = Math.min(f, f * (cw - f * 1.5 - (k > 1 ? 14 : 0)) / w)
    if (f > size * 1.08) { size = f; cols = k; rows = r }
  }
  const cw = b.w / cols, lw = Math.max(8, size * 0.42), turn = cols > 1 ? 24 : 0
  const gap = Math.min((b.h - 2 * turn - size) / Math.max(1, rows - 1), size * 3.4), h = gap * (rows - 1)
  const y0 = b.y + (b.h - h) / 2, x0 = b.x + Math.max(lw, size * 0.4)
  const at = all.map((_, i): Pt => { const k = Math.floor(i / rows), r = i % rows; return [x0 + k * cw, y0 + (k % 2 ? rows - 1 - r : r) * gap] })
  c.strokeStyle = fg; c.lineJoin = 'round'; c.lineCap = 'butt'
  for (let i = 0; i < n - 1; i++) {
    const [p, q] = [at[i], at[i + 1]], yes = done.has(i)
    c.globalAlpha = yes ? 1 : 0.4; c.lineWidth = yes ? lw : lw * 0.4; c.beginPath(); c.moveTo(...p)
    if (p[0] === q[0]) c.lineTo(...q)
    else { const down = p[1] > b.y + b.h / 2, ty = p[1] + (down ? turn : -turn); c.lineTo(p[0], ty - (down ? 12 : -12)); c.arcTo(p[0], ty, p[0] + 12, ty, 12); c.lineTo(q[0] - 12, ty); c.arcTo(q[0], ty, q[0], q[1], 12); c.lineTo(...q) }
    c.stroke()
  }
  c.globalAlpha = 1
  at.forEach(([x, y], i) => {
    const end = i === 0 || i === n - 1, yes = done.has(i) || done.has(i - 1)
    c.globalAlpha = yes ? 1 : 0.6
    if (end) { c.fillStyle = bg; c.lineWidth = lw * 0.55; c.beginPath(); c.arc(x, y, lw * 0.85, 0, 7); c.fill(); c.stroke() }
    else { c.fillStyle = fg; c.fillRect(x, y - lw * 0.3, lw * 1.25, lw * 0.6) }
    text(c, all[i], x + lw * 1.25 + size * 0.38, y + size * 0.34, 600, size, fg)
    c.globalAlpha = 1
  })
}
