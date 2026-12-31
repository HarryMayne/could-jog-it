// Shared scene for the label solver and the audit: the same tracks, rings, ticks and river that src/lib/map/engine.ts draws, and exact ink boxes for the names.
import { buildEdges, buildRiver, labelLayout, parseSide } from '../../src/lib/map/geometry.ts'
import { loadMetrics } from './metrics.mjs'
/** Sizes in map units, from engine.ts (TRACK .74, PITCH 1.05, TEXT 1.12). Names are solved a little larger than drawn. */
export const DEFAULTS = Object.freeze({ size: 1.2, pitch: .777, trackWidth: .74, ring: .74, tick: .9, tickWidth: .46, riverWidth: 2.6, clearance: .1, labelGapX: .3, labelGapY: .12, maxGap: 1, margin: .4, askew: 1.6 })
const distance = (x, y, a, b, c, d) => { const dx = c - a, dy = d - b, t = dx || dy ? Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy))) : 0; return Math.hypot(x - a - t * dx, y - b - t * dy) }
/** Distance from a segment to an upright rectangle [x0,y0,x1,y1]; 0 when they meet. */
export function segmentBox(r, s) {
  const [x0, y0, x1, y1] = r, [ax, ay, bx, by] = s, dx = bx - ax, dy = by - ay
  let lo = 0, hi = 1
  for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) { if (!p) { if (q < 0) { lo = 2; break } } else { const t = q / p; if (p < 0) lo = Math.max(lo, t); else hi = Math.min(hi, t) } }
  if (lo <= hi) return 0
  const pointBox = (x, y) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1))
  return Math.min(pointBox(ax, ay), pointBox(bx, by), distance(x0, y0, ...s), distance(x1, y0, ...s), distance(x0, y1, ...s), distance(x1, y1, ...s))
}
export const segmentHitsBox = (r, s, radius = 0) => segmentBox(r, s) <= radius
export const rowsOverlap = (a, b, gapX = DEFAULTS.labelGapX, gapY = DEFAULTS.labelGapY) => a[0] <= b[2] + gapX && b[0] <= a[2] + gapX && a[1] <= b[3] + gapY && b[1] <= a[3] + gapY
const STEP = 5
function grid(items) {
  const cells = new Map()
  for (const item of items) { const s = item.seg, r = item.radius; for (let x = Math.floor((Math.min(s[0], s[2]) - r) / STEP); x <= Math.floor((Math.max(s[0], s[2]) + r) / STEP); x++) for (let y = Math.floor((Math.min(s[1], s[3]) - r) / STEP); y <= Math.floor((Math.max(s[1], s[3]) + r) / STEP); y++) { const k = x + ',' + y; (cells.get(k) ?? cells.set(k, []).get(k)).push(item) } }
  return (row, pad = 0) => { const out = new Set(); for (let x = Math.floor((row[0] - pad) / STEP); x <= Math.floor((row[2] + pad) / STEP); x++) for (let y = Math.floor((row[1] - pad) / STEP); y <= Math.floor((row[3] + pad) / STEP); y++) for (const q of cells.get(x + ',' + y) ?? []) out.add(q); return out }
}
export async function createScene(net, sch, options = {}) { return createSceneFromMetrics(net, sch, await loadMetrics(net, options), options) }
export function createSceneFromMetrics(net, sch, metrics, options = {}) {
  const cfg = { ...DEFAULTS, ...options }, stations = new Map(net.stations.map(s => [s.id, s])), edges = buildEdges(sch, stations), obstacles = [], cache = new Map(), shape = new Map()
  for (const e of edges) for (let i = 1; i < e.n; i++) { const p = e.d, k = i * 4; obstacles.push({ kind: 'tracks', id: e.line, seg: [p[k - 4] + p[k - 2] * cfg.pitch, p[k - 3] + p[k - 1] * cfg.pitch, p[k] + p[k + 2] * cfg.pitch, p[k + 1] + p[k + 3] * cfg.pitch], radius: cfg.trackWidth / 2 + cfg.clearance }) }
  const degree = new Map(); for (const l of net.lines) for (const id of l.edges.flat()) degree.set(id, (degree.get(id) ?? 0) + 1)
  const ends = new Map(net.stations.map(s => [s.id, []])), first = new Map()
  for (const e of edges) for (const [id, i] of [[e.a, 0], [e.b, e.n - 1]]) {
    ends.get(id).push([e.d[i * 4] + e.d[i * 4 + 2] * cfg.pitch, e.d[i * 4 + 1] + e.d[i * 4 + 3] * cfg.pitch, e.d[i * 4], e.d[i * 4 + 1]])
    if (!first.has(id)) { const j = i ? i - 1 : 1, dx = e.d[j * 4] - e.d[i * 4], dy = e.d[j * 4 + 1] - e.d[i * 4 + 1], l = Math.hypot(dx, dy) || 1; first.set(id, [dx / l, dy / l]) }
  }
  for (const st of net.stations) {
    const p = sch.stations[st.id].p, pts = ends.get(st.id), wide = st.lines.length > 1 || p.length > 2 || (degree.get(st.id) ?? 0) > 2, big = wide && !sch.stations[st.id].plain, s = { id: st.id, big, /* the engine leaves more room round these names */ wide, lanes: pts, dir: first.get(st.id), at: pts[0].slice(0, 2) }
    if (big) { s.rings = rings(p, pts, cfg.trackWidth); const a = s.rings[0], b = s.rings.at(-1); s.ring = [a[0], a[1], b[2], b[3]]; for (const seg of s.rings) obstacles.push({ kind: 'stations', id: st.id, seg, radius: cfg.ring + cfg.clearance }) } else { s.ring = [...s.at, ...s.at]; s.rings = [s.ring] }
    s.box = [Math.min(...s.rings.flatMap(r => [r[0], r[2]])), Math.min(...s.rings.flatMap(r => [r[1], r[3]])), Math.max(...s.rings.flatMap(r => [r[0], r[2]])), Math.max(...s.rings.flatMap(r => [r[1], r[3]]))]
    s.links = s.rings.slice(1).map((g, i) => { const o = s.rings[i]; return [(o[0] + o[2]) / 2, (o[1] + o[3]) / 2, (g[0] + g[2]) / 2, (g[1] + g[3]) / 2] }); for (const seg of s.links) obstacles.push({ kind: 'stations', id: st.id, seg, radius: .16 + cfg.clearance })
    s.reach = big ? cfg.ring : cfg.trackWidth / 2; s.plain = !!sch.stations[st.id].plain; shape.set(st.id, s)
  }
  // Bank and Monument are one station under two names, joined as in engine.ts
  { const a = shape.get('bank')?.rings[0], b = shape.get('monument')?.rings[0]; if (a && b) obstacles.push({ kind: 'stations', id: 'bank-monument link', seg: [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2], radius: .16 + cfg.clearance }) }
  const river = buildRiver(sch).d; for (let i = 2; i < river.length; i += 2) obstacles.push({ kind: 'river', id: 'river', seg: [river[i - 2], river[i - 1], river[i], river[i + 1]], radius: cfg.riverWidth / 2 })
  const nearby = grid(obstacles), nearRing = grid([...shape.values()].flatMap(s => [...s.rings, ...s.links].map(seg => ({ s, seg, radius: s.reach }))))
  const metric = text => { const m = metrics.chunks[text]; if (!m) throw Error(`Missing Chrome metric for ${JSON.stringify(text)}`); return m }, width = text => metric(text).width * cfg.size / metrics.size
  /** The little mark of a plain station, pointing the way its name lies, as in MapEngine. */
  function tick(id, side) {
    const s = shape.get(id); if (s.big) return null
    const want = [side.includes('e') ? 1 : side.includes('w') ? -1 : 0, side.includes('s') ? 1 : side.includes('n') ? -1 : 0]; let nx = -s.dir[1], ny = s.dir[0]; if (nx * want[0] + ny * want[1] < 0) { nx = -nx; ny = -ny }
    // on shared track it grows from the outermost line on the name's side
    const [x, y] = s.plain ? s.lanes.reduce((a, b) => b[0] * nx + b[1] * ny > a[0] * nx + a[1] * ny + 1e-6 ? b : a) : s.at
    return [x + nx * .22, y + ny * .22, x + nx * cfg.tick, y + ny * cfg.tick]
  }
  function candidate(id, side = sch.stations[id].d) {
    const key = id + '|' + side; if (cache.has(key)) return cache.get(key)
    const st = stations.get(id), p = sch.stations[id].p, q = parseSide(side), s = shape.get(id); if (q.pin * 2 + 1 >= p.length) throw Error(`Invalid label pin ${id}: ${side}`)
    const l = labelLayout(st.name, side, p[q.pin * 2], p[q.pin * 2 + 1], cfg.size, s.wide ? 1.25 : 1, width), scale = cfg.size / metrics.size
    const rows = l.lines.map((text, k) => { const m = metric(text), advance = m.width * scale, x = l.x - (l.anchor === 'middle' ? advance / 2 : l.anchor === 'end' ? advance : 0); return [x - m.left * scale, l.ys[k] - m.ascent * scale, x + m.right * scale, l.ys[k] + m.descent * scale] })
    const box = [Math.min(...rows.map(r => r[0])), Math.min(...rows.map(r => r[1])), Math.max(...rows.map(r => r[2])), Math.max(...rows.map(r => r[3]))]
    const t = tick(id, q.side), result = { id, side, dir: q.side, rows, box, layout: l, p, tick: t }
    result.gap = Math.min(...rows.map(r => t ? segmentBox(r, t) - cfg.tickWidth / 2 : Math.min(...s.rings.map(g => segmentBox(r, g) - s.reach), ...s.links.map(g => segmentBox(r, g) - .16))))
    // how far the name has slid from square beside, over or under its station
    const [tx, ty] = t ? [t[2], t[3]] : [(s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2]
    result.slide = q.side === 'n' || q.side === 's' ? Math.abs(l.x - tx) : q.side.length === 1 ? Math.abs((box[1] + box[3]) / 2 - ty) : 0
    cache.set(key, result); return result
  }
  /** Fixed things under a name: track, rings, river. */
  function fixed(label) {
    if (label.fixed) return label.fixed
    const tracks = new Set(), rings = new Set(); let wet = false, rival = Infinity, rivalId = ''
    for (const row of label.rows) {
      for (const o of nearby(row)) if (segmentHitsBox(row, o.seg, o.radius)) { if (o.kind === 'river') wet = true; else (o.kind === 'tracks' ? tracks : rings).add(o.id) }
      for (const { s, seg } of nearRing(row, 3)) if (s.id !== label.id) { const d = segmentBox(row, seg) - (s.plain ? cfg.trackWidth / 2 : s.reach); if (d < rival) { rival = d; rivalId = s.id } }
    }
    // a mark belongs on its own line, so it may not lie across one that runs past
    if (label.tick) for (const o of nearby([label.tick[0], label.tick[1], label.tick[2], label.tick[3]].map((v, i, t) => i < 2 ? Math.min(v, t[i + 2]) : Math.max(v, t[i - 2])))) if (o.kind === 'tracks' && !stations.get(label.id).lines.includes(o.id) && distance(label.tick[2], label.tick[3], ...o.seg) < cfg.trackWidth / 2) tracks.add(o.id)
    return label.fixed = { tracks, rings, wet, rival, rivalId }
  }
  const tickHit = (label, other) => other.tick && label.rows.some(r => segmentHitsBox(r, other.tick, cfg.tickWidth / 2 + cfg.clearance / 2))
  const pairHit = (a, b) => (a.box[0] <= b.box[2] + .5 && b.box[0] <= a.box[2] + .5 && a.box[1] <= b.box[3] + .5 && b.box[1] <= a.box[3] + .5 && a.rows.some(r => b.rows.some(q => rowsOverlap(r, q, cfg.labelGapX, cfg.labelGapY)))) || tickHit(a, b) || tickHit(b, a)
  function collisions(label, labels = []) {
    const f = fixed(label), touching = new Set(), ticks = new Set(f.rings)
    for (const o of labels) if (o.id !== label.id) { if (o.rows.some(q => label.rows.some(r => rowsOverlap(r, q, cfg.labelGapX, cfg.labelGapY)))) touching.add(o.id); if (tickHit(label, o)) ticks.add(o.id) }
    if (tickHit(label, label)) ticks.add(label.id)
    const out = { tracks: [...f.tracks].sort(), stations: [...ticks].sort(), river: f.wet, labels: [...touching].sort(), far: label.gap > cfg.maxGap, nearer: f.rival < label.gap + cfg.margin ? f.rivalId : '', askew: label.slide > cfg.askew }
    return { ...out, count: out.tracks.length + out.stations.length + out.labels.length + Number(out.river) + Number(out.far) + Number(!!out.nearer) + Number(out.askew) }
  }
  const labels = () => net.stations.map(s => candidate(s.id))
  const audit = (all = labels()) => all.map(l => ({ id: l.id, side: l.side, p: l.p, gap: Math.round(l.gap * 100) / 100, slide: Math.round(l.slide * 100) / 100, ...collisions(l, all) })).filter(r => r.count)
  /** Long rings: anything over about three tracks wide. */
  const longRings = () => [...shape.values()].filter(s => s.big).map(s => [s.id, Math.max(...s.rings.map(r => Math.hypot(r[2] - r[0], r[3] - r[1]))) + 2 * cfg.ring]).filter(q => q[1] > 3.2)
  return { config: cfg, metrics, candidate, fixed, pairHit, collisions, labels, audit, edges, obstacles, shape, longRings }
}
/** The rings of an interchange as MapEngine.span draws them: pins close together share one, others are joined by a link. */
function rings(p, pts, W) {
  const groups = [], n = p.length / 2
  for (let i = 0; i < n; i++) { const g = groups.at(-1), k = g?.at(-1); if (g && Math.hypot(p[i * 2] - p[k * 2], p[i * 2 + 1] - p[k * 2 + 1]) <= W * 1.6) g.push(i); else groups.push([i]) }
  const pin = q => { let b = 0, d = Infinity; for (let i = 0; i < n; i++) { const e = Math.hypot(q[2] - p[i * 2], q[3] - p[i * 2 + 1]); if (e < d) { d = e; b = i } } return b }
  return groups.flatMap(g => { const own = pts.filter(q => g.includes(pin(q))); return own.length ? [across(own, W)] : [] })
}
/** Just long enough to cover every lane given; a circle when that is wide enough. */
function across(pts, W) {
  let far = 0, a = pts[0], b = pts[0]; for (const q of pts) for (const o of pts) { const d = Math.hypot(o[0] - q[0], o[1] - q[1]); if (d > far) { far = d; a = q; b = o } }
  if (far < .05) return [a[0], a[1], a[0], a[1]]
  const ux = (b[0] - a[0]) / far, uy = (b[1] - a[1]) / far, along = pts.map(q => (q[0] - a[0]) * ux + (q[1] - a[1]) * uy), off = pts.map(q => (q[1] - a[1]) * ux - (q[0] - a[0]) * uy)
  let lo = Math.min(...along) + W / 2, hi = Math.max(...along) - W / 2; if (lo > hi) lo = hi = (lo + hi) / 2
  const v = (Math.min(...off) + Math.max(...off)) / 2; return [a[0] + ux * lo - uy * v, a[1] + uy * lo + ux * v, a[0] + ux * hi - uy * v, a[1] + uy * hi + ux * v]
}
