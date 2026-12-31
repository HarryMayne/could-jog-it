// The move between the diagram and the real map. Nothing here draws. It answers three questions for the engine:
// where the camera of the other drawing must be so the middle of the screen stays put at the same size (Warp, Morph.turn),
// how far along each point is at this moment (Morph.step, Morph.k), and where the real Thames lies on the drawn one (alongRiver).
//
// Each point follows a shallow arc between its two screen positions.
// The two cameras agree about one place, the pivot, and about its size, so the pivot never moves and nothing near it grows or shrinks.

export interface Cam { x: number; y: number; z: number }
/** 0 is the diagram, 1 the real map. */
export type View = 0 | 1
interface P { x: number; y: number }

/** Whole move, in ms, and how much of it is the wait before the farthest points set off. */
export const MORPH_MS = 1480, STAGGER = .16
// Bend perpendicular to travel by at most 8.5% of the distance. No per-vertex allocations.
export const arcAxis = (a: number, b: number, perpendicular: number, k: number) =>
  a + (b - a) * k + perpendicular * .34 * k * (1 - k)

function glide(t: number) {
  t = clamp01(t)
  return t * t * (3 - 2 * t) + .65 * t * t * (1 - t) * (1 - t)
}
const TURN_MS = 90   // how quickly the clock changes speed, so starting and turning round have no jolt

const clamp01 = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x
/** Slow start, slow stop, no jolt at either end. */
export const smoother = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10)
/** 0 until k reaches a, 1 from b, smooth between. For fades tied to the move. */
export const ramp = (k: number, a: number, b: number) => { const t = clamp01((k - a) / (b - a)); return t * t * (3 - 2 * t) }
const same = (a: Cam, b: Cam) => a.x === b.x && a.y === b.y && a.z === b.z

/** A smooth map between the two drawings, made from places known in both: stations, samples of track, the river.
 *  Each answer is the best turn-slide-and-scale of the known places, weighted towards the near ones (moving least squares),
 *  so it follows track exactly, changes gently between lines and carries on sensibly past the end of one. */
export class Warp {
  private n: number; private w: Float64Array
  /** x,y pairs, the same places in the same order. */
  constructor(private d: ArrayLike<number>, private g: ArrayLike<number>) { this.n = d.length >> 1; this.w = new Float64Array(this.n) }

  /** From the engine's edges (x, y, then two numbers it does not need, per point), keeping one of every `step` points inside an edge, plus loose pairs. */
  static from(edges: { n: number; d: ArrayLike<number>; g: ArrayLike<number> }[], step = 1, more?: { d: ArrayLike<number>; g: ArrayLike<number> }, moreStep = 1) {
    const d: number[] = [], g: number[] = [], seen = new Set<string>()
    const add = (dx: number, dy: number, gx: number, gy: number) => { const k = Math.round(dx * 50) + ' ' + Math.round(dy * 50) + ' ' + Math.round(gx * 20) + ' ' + Math.round(gy * 20); if (!seen.has(k)) { seen.add(k); d.push(dx, dy); g.push(gx, gy) } }
    for (const e of edges) for (let i = 0; i < e.n; i++) if (i % step === 0 || i === e.n - 1) add(e.d[i * 4], e.d[i * 4 + 1], e.g[i * 4], e.g[i * 4 + 1])
    if (more) for (let i = 0; i < more.d.length; i += 2 * moreStep) add(more.d[i], more.d[i + 1], more.g[i], more.g[i + 1])
    return new Warp(Float64Array.from(d), Float64Array.from(g))
  }

  /** Where a point lies in drawing `to`, given where it is in the other, and how many times bigger its surroundings are there.
   *  `reach`, in units of the drawing it is in, is how far around to judge by: small sticks to the nearest track, large gives the lie of the land. */
  at(x: number, y: number, to: View, reach = .25): { x: number; y: number; scale: number } {
    const p = to ? this.d : this.g, q = to ? this.g : this.d, { n, w } = this, e = reach * reach
    if (!n) return { x, y, scale: 1 }
    let sw = 0, px = 0, py = 0, qx = 0, qy = 0
    for (let i = 0; i < n; i++) { const dx = p[i * 2] - x, dy = p[i * 2 + 1] - y, r = dx * dx + dy * dy + e, v = w[i] = 1 / (r * r); sw += v; px += v * dx; py += v * dy; qx += v * q[i * 2]; qy += v * q[i * 2 + 1] }
    px /= sw; py /= sw; qx /= sw; qy /= sw   // weighted middles; p is measured from the point itself, which keeps the sums exact near a station
    let re = 0, im = 0, mu = 0
    for (let i = 0; i < n; i++) { const ax = p[i * 2] - x - px, ay = p[i * 2 + 1] - y - py, bx = q[i * 2] - qx, by = q[i * 2 + 1] - qy, v = w[i]; re += v * (ax * bx + ay * by); im += v * (ax * by - ay * bx); mu += v * (ax * ax + ay * ay) }
    if (mu < 1e-12 * sw) return { x: qx, y: qy, scale: 1 }
    re /= mu; im /= mu
    return { x: qx - (re * px - im * py), y: qy - (re * py + im * px), scale: Math.hypot(re, im) }
  }
}

/** The state of the move: a clock from 0 (diagram) to 1 (real map), and the pair of cameras that hold the pivot still. */
export class Morph {
  /** 0 the diagram, 1 the real map, anything between while moving. */
  p: number
  private v = 0; private to: View; private dir = 1
  /** `a` is the pivot in the drawing being shown or headed for, `b` the same place in the other; ratio is the other camera's zoom over this one's. */
  private link: { a: P; b: P; ratio: number } | null = null
  /** The cameras as they were when linked. While the current one has not been touched, the other is handed back exactly. */
  private pair: { cam: Cam; other: Cam } | null = null
  // this frame's pivot on screen, spread and progress
  private cx = 0; private cy = 0; private R = 1; private q = 0

  constructor(private warp: Warp, view: View) { this.p = this.to = view }
  get moving() { return this.p !== this.to }
  get target() { return this.to }

  /** The view has been switched to `to`. Takes the camera as it is and returns the camera for the new drawing.
   *  `off` is the centre of the clear part of the map, measured from the middle of the canvas, in px. That place stays where it is.
   *  `radius` is roughly how far the clear part reaches from there, in px. Sizes are matched over the stations near the middle (about an eighth of that reach,
   *  and never fewer than a handful), so one odd gap between two stations cannot throw the zoom.
   *  `fit` keeps a zoom within what the new drawing allows. Turning round part way just swaps the two cameras. */
  turn(to: View, cam: Cam, off: P, radius: number, fit: (z: number) => number = z => z): Cam {
    if (to === this.to) return cam
    if (!this.moving) { if (!this.link || !this.pair || !same(cam, this.pair.cam)) this.relink(cam, off, radius, fit); this.dir = to ? 1 : -1 }
    const other = this.other(cam), l = this.link!
    this.link = { a: l.b, b: l.a, ratio: 1 / l.ratio }; this.pair = { cam: other, other: { ...cam } }; this.to = to
    return { ...other }
  }
  private relink(cam: Cam, off: P, radius: number, fit: (z: number) => number) {
    this.link = this.tie(cam, (1 - this.to) as View, off, radius, fit); this.pair = { cam: { ...cam }, other: this.follow(cam) }
  }
  private tie(cam: Cam, to: View, off: P, radius: number, fit: (z: number) => number) {
    const a = { x: cam.x + off.x / cam.z, y: cam.y + off.y / cam.z }
    const b = this.warp.at(a.x, a.y, to), s = this.warp.at(a.x, a.y, to, Math.max(3, radius / cam.z * .12)).scale || 1
    return { a, b: { x: b.x, y: b.y }, ratio: fit(cam.z / s) / cam.z }
  }
  /** The camera in drawing `to` that shows what `cam` shows in the other: same place in the middle, same size. Changes nothing here. */
  across(cam: Cam, to: View, off: P, radius: number, fit: (z: number) => number = z => z): Cam {
    const { a, b, ratio } = this.tie(cam, to, off, radius, fit); return { z: cam.z * ratio, x: b.x - (a.x - cam.x) / ratio, y: b.y - (a.y - cam.y) / ratio }
  }
  private follow(cam: Cam): Cam { const { a, b, ratio } = this.link!; return { z: cam.z * ratio, x: b.x - (a.x - cam.x) / ratio, y: b.y - (a.y - cam.y) / ratio } }
  /** The camera of the other drawing. It follows every pan and zoom of this one, so the two always agree about the pivot. Before any switch there is only one. */
  other(cam: Cam): Cam { return !this.link ? cam : this.pair && same(cam, this.pair.cam) ? this.pair.other : this.follow(cam) }
  /** The two cameras in a fixed order: [diagram, real map]. */
  cams(cam: Cam): [Cam, Cam] { const o = this.other(cam); return this.to ? [o, cam] : [cam, o] }

  /** Moves the clock on by dt ms. True while there is more to come. The speed is eased, so a switch part way slows, stops and comes back. */
  step(dt: number): boolean {
    if (!this.moving) { this.v = 0; return false }
    const want = (this.to ? 1 : -1) / MORPH_MS, f = Math.exp(-dt / TURN_MS)
    this.p += want * dt + (this.v - want) * TURN_MS * (1 - f); this.v = want + (this.v - want) * f
    if (this.to ? this.p >= 1 : this.p <= 0) { this.p = this.to; this.v = 0 } else this.p = clamp01(this.p)
    return this.moving
  }
  /** Settle immediately if the canvas has no size. */
  finish() { this.p = this.to; this.v = 0 }

  /** Call once a frame before k(): works out where the pivot is on screen. w, h: canvas size in px. */
  frame(cam: Cam, w: number, h: number) {
    const a = this.link?.a; this.cx = a ? (a.x - cam.x) * cam.z + w / 2 : w / 2; this.cy = a ? (a.y - cam.y) * cam.z + h / 2 : h / 2
    this.R = Math.hypot(w, h) * .35; this.q = this.dir > 0 ? this.p : 1 - this.p
  }
  /** How far towards the real map a point is, 0 to 1, given where each camera puts it on screen.
   *  Points near the pivot set off first and the rest follow in a wave; going back plays the same film backwards. */
  k(xd: number, yd: number, xg: number, yg: number): number {
    if (this.p === this.to) return this.p
    const r = (Math.hypot(xd - this.cx, yd - this.cy) + Math.hypot(xg - this.cx, yg - this.cy)) / 2
    const l = glide(this.q * (1 + STAGGER) - STAGGER * r / (r + this.R))
    return this.dir > 0 ? l : 1 - l
  }
  /** k at the pivot itself: for things that have one value for the whole picture, such as line width. */
  get centre() { if (this.p === this.to) return this.p; const l = glide(this.q * (1 + STAGGER)); return this.dir > 0 ? l : 1 - l }
  get pivot(): P { return { x: this.cx, y: this.cy } }
}

/** Lays a real river along the drawn one. `river` is the drawn river as matching point lists in both drawings (buildRiver);
 *  `pts` is a real course in map units, x,y pairs. Each point goes to the place on the drawn river that matches the nearest point of the traced course,
 *  so at the diagram end the real river is exactly the drawn line, and it unbends into its true shape. Water far from the traced course keeps its distance. */
export function alongRiver(river: { d: ArrayLike<number>; g: ArrayLike<number> }, pts: ArrayLike<number>): Float32Array {
  const { d, g } = river, n = g.length >> 1, out = new Float32Array(pts.length)
  for (let k = 0; k < pts.length; k += 2) {
    const x = pts[k], y = pts[k + 1]; let best = Infinity, bi = 0, bt = 0
    for (let i = 0; i < n - 1; i++) {
      const ax = g[i * 2], ay = g[i * 2 + 1], dx = g[i * 2 + 2] - ax, dy = g[i * 2 + 3] - ay, l = dx * dx + dy * dy, t = l ? clamp01(((x - ax) * dx + (y - ay) * dy) / l) : 0
      const ex = x - ax - dx * t, ey = y - ay - dy * t, r = ex * ex + ey * ey; if (r < best) { best = r; bi = i; bt = t }
    }
    const i = bi * 2, gx = g[i] + (g[i + 2] - g[i]) * bt, gy = g[i + 1] + (g[i + 3] - g[i + 1]) * bt, far = ramp(Math.sqrt(best), 2, 8)
    out[k] = d[i] + (d[i + 2] - d[i]) * bt + (x - gx) * far; out[k + 1] = d[i + 1] + (d[i + 3] - d[i + 1]) * bt + (y - gy) * far
  }
  return out
}

/** Adds points to a line of x,y pairs so no two neighbours are more than `gap` apart. A warped line needs them to bend where the drawing bends. */
export function densify(pts: ArrayLike<number>, gap: number): number[] {
  const out: number[] = []
  for (let i = 0; i < pts.length; i += 2) {
    if (i) { const ax = pts[i - 2], ay = pts[i - 1], m = Math.ceil(Math.hypot(pts[i] - ax, pts[i + 1] - ay) / gap); for (let j = 1; j < m; j++) out.push(ax + (pts[i] - ax) * j / m, ay + (pts[i + 1] - ay) * j / m) }
    out.push(pts[i], pts[i + 1])
  }
  return out
}
