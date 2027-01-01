// Pure geometry shared by TubeMap.svelte and tools/schematic/build.mjs (which imports it to place labels and validate).
import type { Station } from '../types.ts'

/** One piece of a chain between two stops. `p` is the octilinear centre line, x,y,slot triples: the slot applies from that vertex on.
 *  A slot is a sideways shift in line widths, right of travel positive, so shared track sits side by side. */
export interface SchematicEdge { a: string; b: string; p: number[]; via?: string[]; g?: number[]; /** On the real map, where the line would lie on another: how far it gives way sideways, evenly spaced along the edge. First in line widths, then in map units. */ l?: number[][] }
export interface Schematic {
  stations: Record<string, { p: number[]; d: string; g: string; plain?: boolean }>   // p: x,y pairs (more than one means a capsule); d, g: label side in each view, then the index of the pair it hangs on if not the first ("ne1")
  lines: Record<string, SchematicEdge[][]>                          // line -> chains -> edges in order
  river: { d: number[][][]; g: number[][][] }                       // matching reaches in each view, geographic ones as lon,lat
}
/** An edge as drawn: n points, each with a base position and a sideways vector (in line widths) in both views. */
export interface Edge { line: string; a: string; b: string; n: number; d: Float32Array; g: Float32Array }

export const KM = 5, LON0 = -0.125, LAT0 = 51.5135, X0 = 86, Y0 = 52
const COS = Math.cos(LAT0 * Math.PI / 180)
export const project = (lon: number, lat: number): [number, number] => [X0 + (lon - LON0) * COS * 111.2 * KM, Y0 - (lat - LAT0) * 111.2 * KM]

type P = [number, number]
const RADIUS = 2.2
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }

interface Bend { x: number; y: number; s: number; /** The sideways vector here, in line widths. */ u: number; v: number }
/** How close to its middle a circle hides a line changing place. */
const UNDER = .15
/** Rounds the corners of a polyline. Returns points with the arc length of the original polyline at each, so stations can be found on it.
 *  `slot` is the sideways place of each piece, by its first point. A line that changes place does it in a corner, where nothing shows; side by side, lines turn round one centre.
 *  `ring` marks interchange circles. A line runs straight into one and out again, so the circle sits exactly on it. Where a line changes place inside one (2), a pair of lines meets in its middle. */
export function fillet(v: P[], radius = RADIUS, slot: number[] = [], ring: number[] = []): Bend[] {
  // A repeated control point has no direction and must not take part in a corner. Its last slot is the one that counts.
  const keep: P[] = [], slots: number[] = [], rings: number[] = []
  v.forEach((q, i) => { const o = keep.at(-1), k = o && q[0] === o[0] && q[1] === o[1] ? keep.length - 1 : keep.length; keep[k] = q; slots[k] = slot[i] ?? 0; rings[k] = Math.max(ring[i] ?? 0, rings[k] ?? 0) })
  v = keep; const last = v.length - 1; if (!last) return [{ x: v[0][0], y: v[0][1], s: 0, u: 0, v: 0 }]
  const len = v.slice(1).map((q, i) => Math.hypot(q[0] - v[i][0], q[1] - v[i][1])), way = len.map((l, i): P => [(v[i + 1][0] - v[i][0]) / l, (v[i + 1][1] - v[i][1]) / l]), run = [0]; for (const l of len) run.push(run.at(-1)! + l)
  const turn = v.map((_, i) => i && i < last ? Math.acos(Math.max(-1, Math.min(1, way[i - 1][0] * way[i][0] + way[i - 1][1] * way[i][1]))) : 0), bends = v.map((_, i) => turn[i] >= .01 && !rings[i])
  // room for a corner: half way to the next one, or nearly all the way to an end or a circle
  const room = (i: number, d: number) => { let j = i + d; while (j > 0 && j < last && !bends[j] && !rings[j]) j += d; return Math.abs(run[j] - run[i]) * (bends[j] ? .5 : .95) }
  const out: Bend[] = [], put = (i: number, s: number, x: number, y: number) => out.push({ x: v[i][0] + (s - run[i]) * way[Math.max(0, s < run[i] ? i - 1 : Math.min(i, last - 1))][0], y: v[i][1] + (s - run[i]) * way[Math.max(0, s < run[i] ? i - 1 : Math.min(i, last - 1))][1], s, u: x, v: y })
  v.forEach((c, i) => {
    const w1 = way[Math.max(0, i - 1)], w2 = way[Math.min(i, last - 1)], s1 = slots[Math.max(0, i - 1)], s2 = slots[Math.min(i, last - 1)], s = run[i]
    if (rings[i]) {
      const [w, q] = Math.abs(s1) > Math.abs(s2) ? [w1, s1] : [w2, s2], o = s1 === s2 && (rings[i] < 2 || Math.abs(s1) > .5) ? s1 / (1 + Math.cos(turn[i])) : 0
      if (i) put(i, s - Math.min(UNDER, len[i - 1] / 3), -w1[1] * s1, w1[0] * s1)
      out.push(Math.abs(q) > .5 && s1 !== s2 ? { x: c[0], y: c[1], s, u: -w[1] * q, v: w[0] * q } : { x: c[0], y: c[1], s, u: -(w1[1] + w2[1]) * o, v: (w1[0] + w2[0]) * o })
      if (i < last) put(i, s + Math.min(UNDER, len[i] / 3), -w2[1] * s2, w2[0] * s2)
      return
    }
    if (!bends[i]) {
      if (s1 === s2) out.push({ x: c[0], y: c[1], s, u: -w2[1] * s2, v: w2[0] * s2 })
      else for (const o of [-.6, -.3, 0, .3, .6]) { const q = lerp(s1, s2, smooth(o / 1.2 + .5)); put(i, s + o, -w2[1] * q, w2[0] * q) }
      return
    }
    const cut = Math.min(radius * Math.tan(turn[i] / 2), room(i, -1), room(i, 1)), r = cut / Math.tan(turn[i] / 2), cross = w1[0] * w2[1] - w1[1] * w2[0], side = Math.sign(cross)
    const sx = c[0] - w1[0] * cut, sy = c[1] - w1[1] * cut, ox = sx - w1[1] * side * r, oy = sy + w1[0] * side * r
    // the centre this line turns round, moved so that the arc meets it both before and after a change of place
    const mid = (s1 + s2) / 2, d1 = s1 - mid, d2 = s2 - mid, cu = (d1 * w2[0] - d2 * w1[0]) / cross, cv = (d1 * w2[1] - d2 * w1[1]) / cross
    const n = turn[i] > 1 ? 8 : 5
    for (let k = 0; k <= n; k++) {
      const q = side * turn[i] * k / n, cos = Math.cos(q), sin = Math.sin(q), dx = sx - ox, dy = sy - oy, wx = w1[0] * cos - w1[1] * sin, wy = w1[0] * sin + w1[1] * cos
      out.push({ x: ox + dx * cos - dy * sin, y: oy + dx * sin + dy * cos, s: s - cut + 2 * cut * k / n, u: cu - wy * mid, v: cv + wx * mid })
    }
  })
  return out
}
function at(pts: Bend[], s: number): [number, number, number, number] {
  if (pts.length === 1) return [pts[0].x, pts[0].y, pts[0].u, pts[0].v]
  let i = 1; while (i < pts.length - 1 && pts[i].s < s) i++
  const a = pts[i - 1], b = pts[i], t = b.s > a.s ? Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s))) : 0
  return [lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.u, b.u, t), lerp(a.v, b.v, t)]
}
/** Slot along a chain: steps between track positions are eased over a short length. */
function slotAt(steps: [number, number][], s: number, ease: number) {
  let v = steps[0][1]
  for (let i = 1; i < steps.length; i++) v += (steps[i][1] - steps[i - 1][1]) * smooth((s - steps[i][0]) / ease + .5)
  return v
}
/** A value given at even steps, at t from 0 to 1. */
function along(v: number[] | undefined, t: number) { if (!v) return 0; if (t === 1) return v[v.length - 1]; const i = Math.min(v.length - 2, Math.floor(t * (v.length - 1))), u = t * (v.length - 1) - i, a = v[i], b = v[i + 1], m = (b - (v[i - 1] ?? 2 * a - b)) / 2, n = ((v[i + 2] ?? 2 * b - a) - a) / 2, d = b - a; return a + u * (m + u * (3 * d - 2 * m - n + u * (m + n - 2 * d))) }
/** Centripetal Catmull-Rom through geographic positions. */
function spline(p: P[], i: number, t: number): P {
  const p1 = p[i], p2 = p[i + 1], p0 = p[i - 1] ?? [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]], p3 = p[i + 2] ?? [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]]
  const d = (a: P, b: P) => Math.max(1e-4, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])))
  const a = d(p0, p1), b = d(p1, p2), c = d(p2, p3)
  const f = (k: 0 | 1) => {
    const m1 = (p2[k] - p1[k]) + b * ((p1[k] - p0[k]) / a - (p2[k] - p0[k]) / (a + b)), m2 = (p2[k] - p1[k]) + b * ((p3[k] - p2[k]) / c - (p3[k] - p1[k]) / (b + c))
    const t2 = t * t, t3 = t2 * t
    return p1[k] * (2 * t3 - 3 * t2 + 1) + m1 * (t3 - 2 * t2 + t) + p2[k] * (3 * t2 - 2 * t3) + m2 * (t3 - t2)
  }
  return [f(0), f(1)]
}

export function buildEdges(sch: Schematic, station: Map<string, Station>): Edge[] {
  const out: Edge[] = [], ends = new Map<string, number>(), lines = new Map<string, Set<string>>()
  for (const [line, chains] of Object.entries(sch.lines)) for (const e of chains.flat()) for (const id of [e.a, e.b]) { ends.set(id, (ends.get(id) ?? 0) + 1); (lines.get(id) ?? lines.set(id, new Set()).get(id)!).add(line) }
  // interchanges where a line changes place under the circle
  const shift = new Set<string>(); for (const chains of Object.values(sch.lines)) for (const c of chains) c.forEach((e, k) => { if (k && c[k - 1].p.at(-4) !== e.p[2]) shift.add(e.a) })
  /** 0 for a tick, 1 for a circle, 2 for a circle its lines meet in. */
  const ringed = (id: string) => { const q = sch.stations[id]; return q?.plain || !(lines.get(id)!.size > 1 || ends.get(id)! > 2 || (q?.p.length ?? 0) > 2) ? 0 : shift.has(id) ? 2 : 1 }
  for (const [line, chains] of Object.entries(sch.lines)) for (const chain of chains) {
    const v: P[] = [], slots: number[] = [], rings: number[] = [], stops = [0]; let s = 0
    const geo: P[] = [], geoSlot: number[] = [], geoStart: number[] = []
    const pos = (id: string) => { const q = station.get(id)!; return project(q.lon, q.lat) }
    chain.forEach((e, k) => {
      for (let i = 0; i < e.p.length; i += 3) {
        if (i === 0 && k) { slots[slots.length - 1] = e.p[2]; continue }
        const q: P = [e.p[i], e.p[i + 1]]; if (v.length) s += Math.hypot(q[0] - v[v.length - 1][0], q[1] - v[v.length - 1][1])
        v.push(q); slots.push(e.p[i + 2]); rings.push(i === 0 ? ringed(e.a) : i === e.p.length - 3 ? ringed(e.b) : 0)
      }
      stops.push(s); geoStart.push(geo.length)
      ;[e.a, ...(e.via ?? [])].forEach((id, i) => { geo.push(pos(id)); geoSlot.push(e.g?.[i] ?? 0) })
    })
    geo.push(pos(chain[chain.length - 1].b)); geoStart.push(geo.length - 1)
    const round = fillet(v, RADIUS, slots, rings)
    const normal = (f: (s: number) => P, x: number, lo: number, hi: number, h: number): P => {
      const a = f(Math.max(lo, x - h)), b = f(Math.min(hi, x + h)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    }
    chain.forEach((e, k) => {
      const s0 = stops[k], s1 = stops[k + 1], L = s1 - s0
      // sample where the diagram needs it (corners, changes of place), then fill gaps for the geographic curve
      const ts = new Set([0, 1]); for (const q of round) if (q.s > s0 + .05 && q.s < s1 - .05) ts.add((q.s - s0) / L)
      const gap = 1 / (7 * ((e.via?.length ?? 0) + 1)), list = [...ts].sort((a, b) => a - b), all = [0]
      for (let i = 1; i < list.length; i++) { const m = Math.ceil((list[i] - list[i - 1]) / gap - .01); for (let j = 1; j <= m; j++) all.push(lerp(list[i - 1], list[i], j / m)) }
      const n = all.length, d = new Float32Array(n * 4), g = new Float32Array(n * 4), g0 = geoStart[k], g1 = geoStart[k + 1]
      const curve = (u: number): P => { const i = Math.min(geo.length - 2, Math.floor(u)); return spline(geo, i, u - i) }
      const gs = geoSlot.map((q, i): [number, number] => [i, q])
      all.forEach((t, i) => {
        d.set(at(round, s0 + t * L), i * 4)
        const u = lerp(g0, g1, t), r = curve(u), gn = normal(curve, u, 0, geo.length - 1, .02), go = slotAt(gs, u, .3) + along(e.l?.[0], t), by = along(e.l?.[1], t)
        g.set([r[0] + gn[0] * by, r[1] + gn[1] * by, gn[0] * go, gn[1] * go], i * 4)
      })
      out.push({ line, a: e.a, b: e.b, n, d, g })
    })
  }
  return out
}

/** River as matching point lists in both views. */
export function buildRiver(sch: Schematic) {
  const d: number[] = [], g: number[] = []
  sch.river.d.forEach((reach, r) => {
    const geo = sch.river.g[r].map(q => project(q[0], q[1])), n = 7 * (geo.length - 1)
    // arc length for the diagram, one span per known point for the real river
    const line = fillet(reach as P[], 3), total = line[line.length - 1].s
    const ts = new Set<number>(total ? line.map(q => q.s / total) : [0]); for (let i = 0; i <= n; i++) ts.add(i / n)
    for (const t of [...ts].sort((a, b) => a - b)) {
      if (r && t === 0) continue
      const u = t * (geo.length - 1), i = Math.min(geo.length - 2, Math.floor(u))
      d.push(...at(line, t * total).slice(0, 2)); g.push(...spline(geo, i, u - i))
    }
  })
  return { d: new Float32Array(d), g: new Float32Array(g) }
}

export const LABEL_LINE = 1.12   // line height, in font sizes
/** A label direction, optional station-pin index and optional nudge in map units. */
export function parseSide(value: string): { side: string; pin: number; dx: number; dy: number } {
  const number = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?'
  const match = new RegExp(`^(ne|nw|se|sw|n|e|s|w)(\\d+)?(?::(${number}),(${number}))?$`).exec(value)
  if (!match) throw new Error(`Invalid label side: ${value}`)
  const pin = Number(match[2] ?? 0), dx = Number(match[3] ?? 0), dy = Number(match[4] ?? 0)
  if (!Number.isSafeInteger(pin) || !Number.isFinite(dx) || !Number.isFinite(dy)) throw new Error(`Invalid label side: ${value}`)
  return { side: match[1], pin, dx, dy }
}
/** Splits a name over up to three lines, as evenly as it can. */
export function wrap(name: string, max = 13): string[] {
  const w = name.split(' '); if (name.length <= max || w.length === 1) return [name]
  let best = [name], cost = Infinity
  const go = (i: number, lines: string[]) => {
    if (i === w.length) { const c = Math.max(...lines.map(l => l.length)) + lines.length * 3.2; if (c < cost) { cost = c; best = lines } return }
    if (lines.length < 3) for (let j = i + 1; j <= w.length; j++) go(j, [...lines, w.slice(i, j).join(' ')])
  }
  go(0, []); return best
}
/** Where a label sits. x,y: station centre; size: font size; gap: clear space from the centre; max: letters in a line before the name is split. Returns the anchor x, the baseline of each line and the box. */
export function labelLayout(name: string, side: string, x: number, y: number, size: number, gap: number, width: (s: string) => number = s => s.length * size * .52, max = parseSide(side).side === 'n' || parseSide(side).side === 's' ? 9 : 13) {
  const parsed = parseSide(side); side = parsed.side; x += parsed.dx; y += parsed.dy
  const lines = wrap(name, max), w = Math.max(...lines.map(width)), h = lines.length * size * LABEL_LINE
  const dx = side.includes('e') ? 1 : side.includes('w') ? -1 : 0, dy = side.includes('s') ? 1 : side.includes('n') ? -1 : 0
  const g = dx && dy ? gap * .72 : gap, ax = x + dx * g, top = dy > 0 ? y + g - size * .12 : dy < 0 ? y - g - h + size * .12 : y - h / 2
  return { lines, anchor: (dx > 0 ? 'start' : dx < 0 ? 'end' : 'middle') as 'start' | 'end' | 'middle', x: ax, ys: lines.map((_, i) => top + size * (.86 + i * LABEL_LINE)), box: [dx > 0 ? ax : dx < 0 ? ax - w : ax - w / 2, top, w, h] as [number, number, number, number] }
}
