// Pure geometry shared by TubeMap.svelte and tools/schematic/build.mjs (which imports it to place labels and validate).
import type { Station } from '../types.ts'

/** One piece of a chain between two stops. `p` is the octilinear centre line, x,y,slot triples: the slot applies from that vertex on.
 *  A slot is a sideways shift in line widths, right of travel positive, so shared track sits side by side. */
export interface SchematicEdge { a: string; b: string; p: number[]; via?: string[]; g?: number[] }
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

/** Rounds the corners of a polyline. Returns points with the arc length of the original polyline at each, so stations can be found on it. */
export function fillet(v: P[], radius = RADIUS): { x: number; y: number; s: number }[] {
  // A repeated control point has no direction and must not take part in a corner.
  v = v.filter((q, i) => !i || q[0] !== v[i - 1][0] || q[1] !== v[i - 1][1])
  const out: { x: number; y: number; s: number }[] = []; let s = 0
  const len = v.slice(1).map((q, i) => Math.hypot(q[0] - v[i][0], q[1] - v[i][1]))
  v.forEach((c, i) => {
    if (i) s += len[i - 1]
    if (i === 0 || i === v.length - 1) { out.push({ x: c[0], y: c[1], s }); return }
    const a = v[i - 1], b = v[i + 1], ux = (c[0] - a[0]) / len[i - 1], uy = (c[1] - a[1]) / len[i - 1], wx = (b[0] - c[0]) / len[i], wy = (b[1] - c[1]) / len[i]
    const turn = Math.acos(Math.max(-1, Math.min(1, ux * wx + uy * wy)))
    if (turn < 0.01) { out.push({ x: c[0], y: c[1], s }); return }
    const cut = Math.min(radius * Math.tan(turn / 2), len[i - 1] * (i === 1 ? .95 : .5), len[i] * (i === v.length - 2 ? .95 : .5))
    const r = cut / Math.tan(turn / 2), side = Math.sign(ux * wy - uy * wx)
    const sx = c[0] - ux * cut, sy = c[1] - uy * cut, ox = sx - uy * side * r, oy = sy + ux * side * r
    const n = turn > 1 ? 8 : 5
    for (let k = 0; k <= n; k++) {
      const q = side * turn * k / n, dx = sx - ox, dy = sy - oy
      out.push({ x: ox + dx * Math.cos(q) - dy * Math.sin(q), y: oy + dx * Math.sin(q) + dy * Math.cos(q), s: s - cut + 2 * cut * k / n })
    }
  })
  return out
}
function at(pts: { x: number; y: number; s: number }[], s: number): P {
  if (pts.length === 1) return [pts[0].x, pts[0].y]
  let i = 1; while (i < pts.length - 1 && pts[i].s < s) i++
  const a = pts[i - 1], b = pts[i], t = b.s > a.s ? Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s))) : 0
  return [lerp(a.x, b.x, t), lerp(a.y, b.y, t)]
}
/** Slot along a chain: steps between track positions are eased over a short length. */
function slotAt(steps: [number, number][], s: number, ease: number) {
  let v = steps[0][1]
  for (let i = 1; i < steps.length; i++) v += (steps[i][1] - steps[i - 1][1]) * smooth((s - steps[i][0]) / ease + .5)
  return v
}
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
  const out: Edge[] = []
  for (const [line, chains] of Object.entries(sch.lines)) for (const chain of chains) {
    const v: P[] = [], steps: [number, number][] = [], stops = [0]; let s = 0
    const geo: P[] = [], geoSlot: number[] = [], geoStart: number[] = []
    const pos = (id: string) => { const q = station.get(id)!; return project(q.lon, q.lat) }
    chain.forEach((e, k) => {
      for (let i = 0; i < e.p.length; i += 3) {
        if (i === 0 && k) { steps.push([s, e.p[2]]); continue }
        const q: P = [e.p[i], e.p[i + 1]]; if (v.length) s += Math.hypot(q[0] - v[v.length - 1][0], q[1] - v[v.length - 1][1])
        v.push(q); if (i < e.p.length - 3) steps.push([s, e.p[i + 2]])
      }
      stops.push(s); geoStart.push(geo.length)
      ;[e.a, ...(e.via ?? [])].forEach((id, i) => { geo.push(pos(id)); geoSlot.push(e.g?.[i] ?? 0) })
    })
    geo.push(pos(chain[chain.length - 1].b)); geoStart.push(geo.length - 1)
    const tidy = steps.filter((q, i) => !i || q[1] !== steps[i - 1][1]), round = fillet(v), total = s
    const normal = (f: (s: number) => P, x: number, lo: number, hi: number, h: number): P => {
      const a = f(Math.max(lo, x - h)), b = f(Math.min(hi, x + h)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    }
    chain.forEach((e, k) => {
      const s0 = stops[k], s1 = stops[k + 1], L = s1 - s0
      // sample where the diagram needs it (corners, slot changes), then fill gaps for the geographic curve
      const ts = new Set([0, 1]); for (const q of round) if (q.s > s0 + .05 && q.s < s1 - .05) ts.add((q.s - s0) / L)
      for (const q of tidy.slice(1)) for (const o of [-.6, -.3, 0, .3, .6]) { const t = (q[0] + o - s0) / L; if (t > 0 && t < 1) ts.add(t) }
      const gap = 1 / (7 * ((e.via?.length ?? 0) + 1)), list = [...ts].sort((a, b) => a - b), all = [0]
      for (let i = 1; i < list.length; i++) { const m = Math.ceil((list[i] - list[i - 1]) / gap - .01); for (let j = 1; j <= m; j++) all.push(lerp(list[i - 1], list[i], j / m)) }
      const n = all.length, d = new Float32Array(n * 4), g = new Float32Array(n * 4), g0 = geoStart[k], g1 = geoStart[k + 1]
      const curve = (u: number): P => { const i = Math.min(geo.length - 2, Math.floor(u)); return spline(geo, i, u - i) }
      const gs = geoSlot.map((q, i): [number, number] => [i, q])
      all.forEach((t, i) => {
        const x = s0 + t * L, f = (q: number) => at(round, q), q = f(x), nn = normal(f, x, 0, total, .12), o = slotAt(tidy, x, 1.2)
        d.set([q[0], q[1], nn[0] * o, nn[1] * o], i * 4)
        const u = lerp(g0, g1, t), r = curve(u), gn = normal(curve, u, 0, geo.length - 1, .02), go = slotAt(gs, u, .3)
        g.set([r[0], r[1], gn[0] * go, gn[1] * go], i * 4)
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
      d.push(...at(line, t * total)); g.push(...spline(geo, i, u - i))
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
/** Where a label sits. x,y: station centre; size: font size; gap: clear space from the centre. Returns the anchor x, the baseline of each line and the box. */
export function labelLayout(name: string, side: string, x: number, y: number, size: number, gap: number, width: (s: string) => number = s => s.length * size * .52) {
  const parsed = parseSide(side); side = parsed.side; x += parsed.dx; y += parsed.dy
  const lines = wrap(name, side === 'n' || side === 's' ? 9 : 13), w = Math.max(...lines.map(width)), h = lines.length * size * LABEL_LINE
  const dx = side.includes('e') ? 1 : side.includes('w') ? -1 : 0, dy = side.includes('s') ? 1 : side.includes('n') ? -1 : 0
  const g = dx && dy ? gap * .72 : gap, ax = x + dx * g, top = dy > 0 ? y + g - size * .12 : dy < 0 ? y - g - h + size * .12 : y - h / 2
  return { lines, anchor: (dx > 0 ? 'start' : dx < 0 ? 'end' : 'middle') as 'start' | 'end' | 'middle', x: ax, ys: lines.map((_, i) => top + size * (.86 + i * LABEL_LINE)), box: [dx > 0 ? ax : dx < 0 ? ax - w : ax - w / 2, top, w, h] as [number, number, number, number] }
}
