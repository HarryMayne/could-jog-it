// The sums behind the big route view. World units are web Mercator, 0 to 1 across the globe.
export type LatLon = [number, number]
export const wx = (lon: number) => lon / 360 + .5
export const wy = (lat: number) => .5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI)
/** Metres to one world unit at this latitude. */
export const worldMetres = (lat: number) => 40075017 * Math.cos(lat * Math.PI / 180)
export const metres = (a: LatLon, b: LatLon) => Math.hypot((b[0] - a[0]) * 111195, (b[1] - a[1]) * 111195 * Math.cos((a[0] + b[0]) * Math.PI / 360))

/** An encoded line (see tools/route-streets) as world x, y pairs. */
export function decode(s: string): Float64Array {
  const out: number[] = []; let i = 0, lat = 0, lon = 0
  const next = () => { let v = 0, shift = 0, b; do { b = s.charCodeAt(i++) - 63; v |= (b & 31) << shift; shift += 5 } while (b >= 32); return v & 1 ? ~(v >> 1) : v >> 1 }
  while (i < s.length) { lat += next(); lon += next(); out.push(wx(lon / 1e5), wy(lat / 1e5)) }
  return Float64Array.from(out)
}

/** How far each point sticks out from the line without it, in world units (Douglas-Peucker). Keep the ones over a pixel. */
export function weights(p: Float64Array): Float64Array {
  const n = p.length / 2, w = new Float64Array(n), todo: [number, number, number][] = [[0, n - 1, Infinity]]; w[0] = w[n - 1] = Infinity
  while (todo.length) {
    const [a, b, cap] = todo.pop()!; if (b - a < 2) continue
    const ax = p[a * 2], ay = p[a * 2 + 1], dx = p[b * 2] - ax, dy = p[b * 2 + 1] - ay, l2 = dx * dx + dy * dy; let far = -1, at = a + 1
    for (let i = a + 1; i < b; i++) { const x = p[i * 2] - ax, y = p[i * 2 + 1] - ay, t = l2 ? Math.max(0, Math.min(1, (x * dx + y * dy) / l2)) : 0, d = Math.hypot(x - t * dx, y - t * dy); if (d > far) { far = d; at = i } }
    w[at] = Math.min(far, cap); todo.push([a, at, w[at]], [at, b, w[at]])
  }
  return w
}

export interface Track { n: number; p: Float64Array; at: Float64Array /* metres from the start */; w: Float64Array; twice: Uint8Array /* segment i to i+1 is also run the other way */ }
export function track(route: LatLon[], km?: number): Track {
  const pts = route.filter((q, i) => !i || q[0] !== route[i - 1][0] || q[1] !== route[i - 1][1]), n = pts.length
  const p = new Float64Array(n * 2), at = new Float64Array(n), twice = new Uint8Array(n)
  pts.forEach(([a, o], i) => { p[i * 2] = wx(o); p[i * 2 + 1] = wy(a); if (i) at[i] = at[i - 1] + metres(pts[i - 1], pts[i]) })
  // The marks should add up to the distance on the page.
  if (km && at[n - 1]) { const k = km * 1000 / at[n - 1]; if (Math.abs(k - 1) < .05) for (let i = 0; i < n; i++) at[i] *= k }
  const key = pts.map(q => q.join()), seen = new Set<string>(); for (let i = 1; i < n; i++) seen.add(key[i - 1] + ' ' + key[i])
  for (let i = 1; i < n; i++) if (seen.has(key[i] + ' ' + key[i - 1])) twice[i - 1] = 1
  const w = weights(p); for (let i = 1; i < n; i++) if (twice[i] !== twice[i - 1]) w[i] = Infinity
  return { n, p, at, w, twice }
}
/** The place on the track nearest to a point. */
export function nearest(t: Track, x: number, y: number) {
  let best = Infinity, bx = 0, by = 0, at = 0
  for (let i = 0; i < t.n - 1; i++) {
    const ax = t.p[i * 2], ay = t.p[i * 2 + 1], dx = t.p[i * 2 + 2] - ax, dy = t.p[i * 2 + 3] - ay, l2 = dx * dx + dy * dy
    const k = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0, d = Math.hypot(ax + k * dx - x, ay + k * dy - y)
    if (d < best) { best = d; bx = ax + k * dx; by = ay + k * dy; at = t.at[i] + k * (t.at[i + 1] - t.at[i]) }
  }
  return { x: bx, y: by, d: best, at }
}
/** Metres along the track where it passes each stop. A route can pass a stop twice, so they are placed together, in order, as near as they can all be. */
export function passes(t: Track, stops: [number, number][]): number[] {
  const m = t.n - 1, spot = (x: number, y: number, i: number) => {
    const ax = t.p[i * 2], ay = t.p[i * 2 + 1], dx = t.p[i * 2 + 2] - ax, dy = t.p[i * 2 + 3] - ay, l2 = dx * dx + dy * dy, k = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0
    return [Math.hypot(ax + k * dx - x, ay + k * dy - y), t.at[i] + k * (t.at[i + 1] - t.at[i])]
  }
  /** `sum` is the least total so far with this stop on bit i, `from` the bit the stop before it is on. */
  let sum = new Float64Array(m), was = new Float64Array(m).fill(-1); const from: Int32Array[] = []
  for (const [x, y] of stops) {
    const next = new Float64Array(m), here = new Float64Array(m), prev = new Int32Array(m); let low = -1
    for (let i = 0; i < m; i++) {
      const [d, at] = spot(x, y, i); if (at >= was[i] - 1e-6 && (low < 0 || sum[i] < sum[low])) low = i
      next[i] = low < 0 ? Infinity : d + sum[low]; prev[i] = low; here[i] = at
      if (low < 0 || sum[i] < sum[low]) low = i
    }
    sum = next; was = here; from.push(prev)
  }
  const out: number[] = []; let i = sum.reduce((b, v, k) => v < sum[b] ? k : b, 0)
  for (let j = stops.length - 1; j >= 0; j--) { out[j] = spot(...stops[j], i)[1]; i = from[j][i] }
  return out
}
export interface Spot { x: number; y: number; a: number }
/** Straight enough places along a line for a name `len` long, one every `gap` or so. Same units in and out. */
export function spots(p: ArrayLike<number>, len: number, gap: number): Spot[] {
  const n = p.length / 2, at = [0], out: Spot[] = []; for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]))
  const all = at[n - 1]; if (all < len) return out
  let seg = 0
  const point = (d: number) => { while (seg > 0 && at[seg] > d) seg--; while (seg < n - 2 && at[seg + 1] < d) seg++; const k = (d - at[seg]) / (at[seg + 1] - at[seg] || 1); return [p[seg * 2] + k * (p[seg * 2 + 2] - p[seg * 2]), p[seg * 2 + 1] + k * (p[seg * 2 + 3] - p[seg * 2 + 1])] }
  const count = Math.max(1, Math.round(all / gap)), part = all / count
  for (let i = 0; i < count; i++) {
    let best: Spot | null = null, score = .955
    for (const f of [.5, .35, .65, .2, .8]) {
      const mid = Math.max(len / 2, Math.min(all - len / 2, (i + f) * part)), a = point(mid - len / 2), b = point(mid + len / 2), m = point(mid), straight = Math.hypot(b[0] - a[0], b[1] - a[1]) / len
      if (straight > score + .01) { score = straight; let an = Math.atan2(b[1] - a[1], b[0] - a[0]); if (an > Math.PI / 2) an -= Math.PI; if (an <= -Math.PI / 2) an += Math.PI; best = { x: (a[0] + b[0] + 2 * m[0]) / 4, y: (a[1] + b[1] + 2 * m[1]) / 4, a: an } }
    }
    if (best) out.push(best)
  }
  return out
}

/** Where a run's first or last circle goes. A run starts and ends at a station's door, which can be a street away from its pin: then the circle is at the end of the line. */
export function door(t: Track, x: number, y: number, last: boolean, reach: number): { x: number; y: number } {
  const i = last ? t.n - 1 : 0, ex = t.p[i * 2], ey = t.p[i * 2 + 1]
  return Math.hypot(ex - x, ey - y) < reach ? { x: ex, y: ey } : { x, y }
}
