// The share image. One template: line colour above, white footer below, only the content changes.
import type { World } from '../data'
import type { Entry, Run } from '../types'
import { progress } from '../progress'
import { ADDRESS, BODY, DISPLAY, HAND, INK, MUTED, PAPER, TAPE, UNRUN, cover, doneSteps, flat, isDone, joinNames, lineTitle, longDate, names, stationPts, textOn, type Pt } from './shared'
import { SITE } from '../config'
import { miniMap } from './minimap'
import type { Schematic } from '../map/geometry'

export const SIZES = {
  portrait: { w: 1080, h: 1350, label: 'Portrait', use: 'Instagram and Strava' },
  square: { w: 1080, h: 1080, label: 'Square', use: 'WhatsApp and anywhere' },
  story: { w: 1080, h: 1920, label: 'Story', use: 'Instagram and WhatsApp stories' },
} as const
export type SizeId = keyof typeof SIZES
export type Hero = 'route' | 'stations'
export interface CardData { world: World; run: Run; entry?: Entry; geo?: Pt[]; geoKm?: number; schematic?: Schematic; images: HTMLImageElement[]; caption?: string }

interface Box { x: number; y: number; w: number; h: number }
type C = CanvasRenderingContext2D
const M = 72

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

  c.fillStyle = bg; c.fillRect(0, 0, W, H)
  c.textBaseline = 'alphabetic'

  // Title block
  let y = story ? 262 : square ? 92 : 108
  text(c, lineTitle(line), M, y, `${square ? 36 : 40}px ${DISPLAY}`, fg)
  text(c, entry ? `Run ${num.get(entry.id)} of ${world.net.runs.length}` : 'Next up', W - M, y, `${square ? 36 : 40}px ${DISPLAY}`, fg, 'right')
  const l1 = name(a), l2 = `to ${name(b)}`
  let t = story ? 128 : square ? 92 : 118
  for (; t > 40; t -= 2) { c.font = `${t}px ${DISPLAY}`; if (Math.max(c.measureText(l1).width, c.measureText(l2).width) <= W - 2 * M) break }
  y += t * 0.95 + (square ? 14 : 26); text(c, l1, M - t * 0.04, y, `${t}px ${DISPLAY}`, fg)
  y += t * 1.04; text(c, l2, M - t * 0.04, y, `${t}px ${DISPLAY}`, fg)

  const sub: string[] = []
  const guests = entry ? names(entry.guests) : []
  const sf = `${square ? 32 : 36}px ${BODY}`
  c.font = sf
  if (entry) {
    let who = guests.length ? `${longDate(entry.date)}, with ${joinNames(guests)}` : longDate(entry.date)
    for (let n = guests.length - 1; n > 0 && wrap(c, who, W - 2 * M).length > 2; n--) who = `${longDate(entry.date)}, with ${guests.slice(0, n).join(', ')} and ${guests.length - n} more`
    sub.push(...wrap(c, who, W - 2 * M))
    if (part) sub.push(...wrap(c, one ? `Part of ${name(0)} to ${name(last)}` : 'Some of it, with the rest to come', W - 2 * M))
  } else {
    const plan = world.log.planned.find(p => p.runId === run.id)
    sub.push(plan ? `Planned for ${longDate(plan.date)}` : 'Not run yet')
  }
  y += t * 0.16 + (square ? 8 : 12) // clear of a descending g
  for (const s of sub) { y += square ? 40 : 46; text(c, s, M, y, sf, fg) }
  const top = y + (square ? 42 : 48)

  // Photos take a column on the right and hang over the footer a little
  const n = d.images.length
  let right = W - M
  let strips: { box: Box; imgs: HTMLImageElement[]; tilt: number }[] = []
  if (n) {
    const end = footY + (story ? -70 : square ? -20 : 34), h = end - top - 10
    if (square && n > 2) {
      const cw = 212; right = W - M - 2 * cw - 20 - 44
      strips = [{ box: { x: W - M - 2 * cw - 20, y: top + 10, w: cw, h: h - 14 }, imgs: d.images.slice(0, 2), tilt: -1.8 }, { box: { x: W - M - cw, y: top + 24, w: cw, h: (h - 14) * (n === 3 ? 0.56 : 1) }, imgs: d.images.slice(2), tilt: 2 }]
    } else {
      const most = n === 1 ? (square ? 370 : 430) : n === 2 ? (square ? 300 : 380) : 340
      const room = (h - 20 * (n + 1)) / n, cw = Math.round(Math.min(most, Math.max(210, room * 1.2 + 40))), ph = Math.min(room, (cw - 40) * 1.3)
      right = W - M - cw - 48
      strips = [{ box: { x: W - M - cw, y: top + 10, w: cw, h: ph * n + 20 * (n + 1) + (d.caption && n === 1 ? 44 : 0) }, imgs: d.images, tilt: 2 }]
    }
  }

  // Stats sit on the bottom of the colour. Each figure carries its own unit, so no labels.
  const stats: [string, string][] = []
  const mins = entry?.minutes, dist = entry ? entry.km : world.routes[run.id]?.km ?? d.geoKm
  if (dist) stats.push([dist.toFixed(1), 'km'])
  if (mins) { const m = Math.round(mins); stats.push(m < 60 ? [String(m), 'min'] : [`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, 'hours']) }
  if (mins && dist) { const s = Math.round(mins * 60 / dist); stats.push([`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, 'per km']) }
  stats.push([String(visited.size), visited.size === 1 ? 'station' : 'stations'])
  const rows = n && stats.length > 2 ? 2 : 1, cols = Math.ceil(stats.length / rows)
  const sw = right - M, rowH = square ? 66 : 84
  let size = square ? 58 : 72
  const wide = ([v, u]: [string, string]) => { c.font = `${size}px ${DISPLAY}`; const v1 = c.measureText(v).width; c.font = `${size * 0.5}px ${BODY}`; return v1 + size * 0.16 + c.measureText(u).width }
  const colW = () => Array.from({ length: cols }, (_, i) => Math.max(...stats.filter((_, k) => k % cols === i).map(wide)))
  while (size > 24 && colW().reduce((p, q) => p + q, 0) + (cols - 1) * 36 > sw) size -= 2
  const ws = colW(), gap = cols > 1 ? Math.min(76, (sw - ws.reduce((p, q) => p + q, 0)) / (cols - 1)) : 0
  const statY = footY - (square ? 40 : 56) - (rows - 1) * rowH
  stats.forEach(([v, u], i) => {
    const k = i % cols, sx = M + ws.slice(0, k).reduce((p, q) => p + q + gap, 0), sy = statY + Math.floor(i / cols) * rowH
    c.font = `${size}px ${DISPLAY}`; const vw = c.measureText(v).width
    text(c, v, sx, sy, c.font, fg); text(c, u, sx + vw + size * 0.16, sy, `${size * 0.5}px ${BODY}`, fg)
  })

  const box: Box = { x: M, y: top, w: right - M, h: statY - size - (square ? 26 : 44) - top }
  if (hero === 'route') drawRoute(c, d, done, box, fg, bg, { x: 0, y: 0, w: W, h: footY })
  else drawStations(c, d, done, box, fg, bg)

  // Footer: the part that never changes
  c.fillStyle = PAPER; c.fillRect(0, footY, W, footH)
  if (story) {
    miniMap(c, d, prog, { x: M, y: footY + 40, w: 430, h: 260 })
    text(c, SITE.name, W - M, footY + 172, `60px ${DISPLAY}`, INK, 'right')
    text(c, ADDRESS, W - M, footY + 222, `28px ${BODY}`, MUTED, 'right')
  } else {
    const tx = n && !square ? right : W - M
    miniMap(c, d, prog, { x: M, y: footY + 22, w: square ? 250 : 320, h: footH - 44 })
    if (n && !square) { // the strip hangs over the right edge, so the name moves in and sits lower
      text(c, SITE.name, W - M, footY + 118, `50px ${DISPLAY}`, INK, 'right'); text(c, ADDRESS, W - M, footY + 162, `27px ${BODY}`, MUTED, 'right')
    } else {
      text(c, SITE.name, tx, footY + footH / 2 + (square ? 2 : 4), `${square ? 48 : 56}px ${DISPLAY}`, INK, 'right'); text(c, ADDRESS, tx, footY + footH / 2 + (square ? 44 : 50), `28px ${BODY}`, MUTED, 'right')
    }
  }
  for (const s of strips) strip(c, s.box, s.imgs, s.tilt, n === 1 ? d.caption : undefined)
}

function text(c: C, s: string, x: number, y: number, font: string, fill: string, align: CanvasTextAlign = 'left') { c.font = font; c.fillStyle = fill; c.textAlign = align; c.fillText(s, x, y); c.textAlign = 'left' }

function wrap(c: C, s: string, w: number) {
  const out: string[] = []; let cur = ''
  for (const word of s.split(' ')) { const t = cur ? `${cur} ${word}` : word; if (cur && c.measureText(t).width > w) { out.push(cur); cur = word } else cur = t }
  return cur ? [...out, cur] : out
}

function strip(c: C, b: Box, imgs: HTMLImageElement[], tilt: number, caption?: string) {
  const g = 20, foot = caption ? 44 : 0, ph = (b.h - foot - g * (imgs.length + 1)) / imgs.length
  c.save(); c.translate(b.x + b.w / 2, b.y + b.h / 2); c.rotate(tilt * Math.PI / 180); c.translate(-b.w / 2, -b.h / 2)
  c.save(); c.shadowColor = 'rgba(0,0,0,.28)'; c.shadowBlur = 22; c.shadowOffsetY = 8; c.fillStyle = PAPER; c.fillRect(0, 0, b.w, b.h); c.restore()
  imgs.forEach((im, i) => cover(c, im, g, g + i * (ph + g), b.w - 2 * g, ph))
  if (caption) { let s = 46; do c.font = `${s}px ${HAND}`; while (c.measureText(caption).width > b.w - 2 * g && --s > 24); let cap = caption; while (c.measureText(cap).width > b.w - 2 * g) cap = cap.replace(/.…?$/, '') + '…'; text(c, cap, b.w / 2, b.h - 18, c.font, INK, 'center') }
  c.translate(b.w / 2, 0); c.rotate(-0.05); c.globalAlpha = 0.9; c.fillStyle = TAPE; c.fillRect(-62, -20, 124, 40)
  c.restore()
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

function drawRoute(c: C, d: CardData, done: Set<number>, b: Box, fg: string, bg: string, clip: Box) {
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
  c.save(); c.beginPath(); c.rect(clip.x, clip.y, clip.w, clip.h); c.clip(); c.globalAlpha = 0.1; c.strokeStyle = fg; c.lineWidth = 5; c.beginPath()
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
    c.font = `600 30px ${BODY}`; const w = c.measureText(label).width, h = 34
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
    c.save(); c.lineWidth = 10; c.strokeStyle = bg; c.strokeText(label, best[0], best[1] + 27); c.restore()
    text(c, label, best[0], best[1] + 27, `600 30px ${BODY}`, fg)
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
    c.font = `600 ${f}px ${BODY}`; const w = Math.max(...all.map(s => c.measureText(s).width))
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
    text(c, all[i], x + lw * 1.25 + size * 0.38, y + size * 0.34, `600 ${size}px ${BODY}`, fg)
    c.globalAlpha = 1
  })
}
