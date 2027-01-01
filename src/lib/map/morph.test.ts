import { expect, test } from 'vitest'
import net from '../../../public/data/network.json'
import sch from '../../../public/data/schematic.json'
import { buildEdges, buildRiver, project, type Schematic } from './geometry'
import { arcAxis, Morph, Warp, alongRiver, densify, smoother, ramp, MORPH_MS, type Cam, type View } from './morph'
import type { Network } from '../types'

const N = net as unknown as Network, S = sch as unknown as Schematic
const edges = buildEdges(S, new Map(N.stations.map(s => [s.id, s]))), warp = Warp.from(edges)
const W = 1440, H = 900, OFF = { x: 190, y: -20 }, RADIUS = 430   // a desktop with the sidebar on the left
/** Where a camera puts a point on screen. */
const see = (c: Cam, x: number, y: number) => [(x - c.x) * c.z + W / 2, (y - c.y) * c.z + H / 2]
/** The place under the pivot, in the camera's own drawing. */
const under = (c: Cam) => [c.x + OFF.x / c.z, c.y + OFF.y / c.z]
const run = (m: Morph, ms: number, dt = 1000 / 60) => { for (let t = 0; t < ms; t += dt) m.step(dt) }
const VIEWS: [string, Cam][] = [['whole map', { x: 85, y: 52, z: 5.2 }], ['central London', { x: 92, y: 55, z: 14 }], ['Amersham', { x: 10, y: 12, z: 11 }], ['Reading', { x: -22, y: 62, z: 9 }], ['Upminster', { x: 196, y: 48, z: 8 }], ['off the map', { x: 150, y: 110, z: 6 }]]

test('the warp puts every station where it really is, both ways', () => {
  const all: number[] = []
  for (const s of N.stations) {
    const g = project(s.lon, s.lat), p = S.stations[s.id].p
    if (p.length > 2) continue   // an interchange drawn as a capsule has several places on the diagram
    const a = warp.at(p[0], p[1], 1), b = warp.at(g[0], g[1], 0), miss = Math.max(Math.hypot(a.x - g[0], a.y - g[1]), Math.hypot(b.x - p[0], b.y - p[1]))
    expect(miss, s.id).toBeLessThan(4); all.push(miss)   // a map unit is 200 m; the few worst are interchanges whose lines stop at different spots on the diagram
  }
  all.sort((a, b) => a - b); expect(all[Math.floor(all.length * .5)]).toBeLessThan(.05); expect(all[Math.floor(all.length * .95)]).toBeLessThan(.6)
})
test('the warp recovers a plain turn, slide and scale exactly, also far from any known place', () => {
  const d: number[] = [], g: number[] = []; for (let i = 0; i < 40; i++) { const x = Math.sin(i * 7.1) * 50, y = Math.cos(i * 3.3) * 30; d.push(x, y); g.push(10 + 2 * (x * .8 - y * .6), -5 + 2 * (x * .6 + y * .8)) }
  const w = new Warp(d, g)
  for (const [x, y] of [[0, 0], [12.5, -7], [300, 200], [d[0], d[1]]]) for (const reach of [.25, 5, 50]) {
    const r = w.at(x, y, 1, reach); expect(r.x).toBeCloseTo(10 + 2 * (x * .8 - y * .6), 6); expect(r.y).toBeCloseTo(-5 + 2 * (x * .6 + y * .8), 6); expect(r.scale).toBeCloseTo(2, 6)
    const back = w.at(r.x, r.y, 0, reach); expect(back.x).toBeCloseTo(x, 6); expect(back.y).toBeCloseTo(y, 6); expect(back.scale).toBeCloseTo(.5, 6)
  }
})
test('the warp has no wild jumps: a small step on one drawing is a small step on the other', () => {
  for (let x = -30; x <= 210; x += 3) for (let y = -5; y <= 115; y += 3) {
    const a = warp.at(x, y, 1), b = warp.at(x + .05, y, 1), c = warp.at(x, y + .05, 1)
    expect(Math.hypot(b.x - a.x, b.y - a.y) / .05).toBeLessThan(40); expect(Math.hypot(c.x - a.x, c.y - a.y) / .05).toBeLessThan(40)
    for (const v of [a.x, a.y, a.scale]) expect(Number.isFinite(v)).toBe(true)
    // the size it reports changes gently too
    const s = warp.at(x, y, 1, 3).scale, s2 = warp.at(x + .5, y, 1, 3).scale; expect(s).toBeGreaterThan(.2); expect(s).toBeLessThan(12); expect(Math.abs(Math.log(s2 / s))).toBeLessThan(.25)
  }
})
test('the pivot does not move and nothing near it changes size, at any moment, either way', () => {
  for (const [name, cam] of VIEWS) for (const from of [0, 1] as View[]) {
    const m = new Morph(warp, from), other = m.turn((1 - from) as View, cam, OFF, RADIUS)
    const [cd, cg] = m.cams(other), pd = under(cd), pg = under(cg)
    // both cameras put the pivot at the same spot, so every blend of them does
    const a = see(cd, pd[0], pd[1]), b = see(cg, pg[0], pg[1]); expect(Math.hypot(a[0] - b[0], a[1] - b[1]), name).toBeLessThan(1e-6)
    expect(a[0]).toBeCloseTo(W / 2 + OFF.x, 6); expect(a[1]).toBeCloseTo(H / 2 + OFF.y, 6)
    // the two places are the same place
    const q = warp.at(pd[0], pd[1], 1), w = warp.at(pg[0], pg[1], 0)
    expect(Math.hypot(from ? w.x - pd[0] : q.x - pg[0], from ? w.y - pd[1] : q.y - pg[1]), name).toBeLessThan(1e-6)
    // and a small circle of ground round it is the same size on screen before and after
    const s = from ? 1 / warp.at(pg[0], pg[1], 0, Math.max(3, RADIUS / cg.z * .12)).scale : warp.at(pd[0], pd[1], 1, Math.max(3, RADIUS / cd.z * .12)).scale
    expect(cd.z / cg.z, name).toBeCloseTo(s, 6)
    m.frame(other, W, H)
    for (let i = 0; i < 200 && m.moving; i++) { m.step(1000 / 60); m.frame(other, W, H); const k = m.k(a[0], a[1], b[0], b[1]); expect(k).toBeGreaterThanOrEqual(0); expect(k).toBeLessThanOrEqual(1); expect(m.pivot.x).toBeCloseTo(a[0], 6) }
    expect(m.moving).toBe(false)
  }
})
test('there and back is exactly the same view', () => {
  for (const [, cam] of VIEWS) {
    const m = new Morph(warp, 0), g = m.turn(1, cam, OFF, RADIUS); run(m, 2000); const d = m.turn(0, g, OFF, RADIUS); run(m, 2000)
    expect(d).toEqual(cam); expect(m.p).toBe(0)
    // and again, and from the other side
    const g2 = m.turn(1, d, OFF, RADIUS); expect(g2).toEqual(g)
  }
})
test('moved a little on the other drawing, coming back lands near where it started rather than exactly there', () => {
  const cam = VIEWS[1][1], m = new Morph(warp, 0), g = m.turn(1, cam, OFF, RADIUS); run(m, 2000)
  const d = m.turn(0, { ...g, x: g.x + 2 }, OFF, RADIUS); expect(d).not.toEqual(cam); expect(Math.hypot(d.x - cam.x, d.y - cam.y)).toBeLessThan(6)
})
test('turning round part way comes back smoothly to exactly where it began', () => {
  const cam = VIEWS[1][1], m = new Morph(warp, 0), g = m.turn(1, cam, OFF, RADIUS); run(m, 450)
  const mid = m.p; expect(mid).toBeGreaterThan(.2); expect(mid).toBeLessThan(.6)
  const d = m.turn(0, g, OFF, RADIUS); expect(d).toEqual(cam); expect(m.cams(d)).toEqual([cam, g])
  // it carries on a moment, slows, and returns: no jump in place or in speed
  let last = m.p, speed = (m.p - (mid - 1 / MORPH_MS * 16.7)) / 16.7, peak = mid
  for (let i = 0; i < 300 && m.moving; i++) { m.step(1000 / 60); const v = (m.p - last) / (1000 / 60); if (m.moving) expect(Math.abs(v - speed)).toBeLessThan(.4 / MORPH_MS);   // it arrives at full speed: each point has eased itself to rest by then
    speed = v; last = m.p; peak = Math.max(peak, m.p) }
  expect(m.p).toBe(0); expect(peak - mid).toBeLessThan(.1)
})
test('a pan or zoom during the move carries both cameras, so the picture moves as one', () => {
  const cam = VIEWS[1][1], m = new Morph(warp, 0), g = m.turn(1, cam, OFF, RADIUS); run(m, 300)
  const [d0, g0] = m.cams(g), pts = [[80, 50], [95, 60], [120, 40]]
  // drag by 37, -12 px, then zoom by 1.3 about a point on screen
  const dragged = { ...g, x: g.x - 37 / g.z, y: g.y + 12 / g.z }, [d1, g1] = m.cams(dragged)
  for (const [x, y] of pts) for (const [a, b] of [[d0, d1], [g0, g1]]) { const p = see(a, x, y), q = see(b, x, y); expect(q[0] - p[0]).toBeCloseTo(37, 6); expect(q[1] - p[1]).toBeCloseTo(-12, 6) }
  const f = 1.3, at = [900, 300], z = dragged.z * f, zoomed = { z, x: dragged.x + (at[0] - W / 2) / dragged.z - (at[0] - W / 2) / z, y: dragged.y + (at[1] - H / 2) / dragged.z - (at[1] - H / 2) / z }, [d2, g2] = m.cams(zoomed)
  for (const [x, y] of pts) for (const [a, b] of [[d1, d2], [g1, g2]]) { const p = see(a, x, y), q = see(b, x, y); expect(q[0] - at[0]).toBeCloseTo((p[0] - at[0]) * f, 6); expect(q[1] - at[1]).toBeCloseTo((p[1] - at[1]) * f, 6) }
  run(m, 2000); expect(m.p).toBe(1)
})
test('the clock takes about its stated time whatever the frame rate, and stops dead on the end', () => {
  for (const dt of [4, 1000 / 120, 1000 / 60, 33, 40]) { const m = new Morph(warp, 0); m.turn(1, VIEWS[0][1], OFF, RADIUS); let t = 0; while (m.moving && t < 5000) { m.step(dt); t += dt } expect(m.p).toBe(1); expect(t).toBeGreaterThan(MORPH_MS); expect(t).toBeLessThan(MORPH_MS + 150 + dt) }
})
test('points set off in a wave from the pivot, each moving smoothly and only forwards', () => {
  for (const to of [1, 0] as View[]) {
    const m = new Morph(warp, (1 - to) as View), cam = m.turn(to, VIEWS[0][1], OFF, RADIUS), c = [W / 2 + OFF.x, H / 2 + OFF.y]
    const at = (r: number) => m.k(c[0] + r, c[1], c[0] + r, c[1]), done = (k: number) => to ? k : 1 - k
    let last = [0, 0, 0]
    for (let i = 0; i < 200 && m.moving; i++) {
      m.step(1000 / 60); m.frame(cam, W, H); const k = [0, 300, 3000].map(r => done(at(r)))
      expect(k[0]).toBeGreaterThanOrEqual(k[1]); expect(k[1]).toBeGreaterThanOrEqual(k[2])      // near before far
      k.forEach((v, j) => { expect(v).toBeGreaterThanOrEqual(last[j] - 1e-12); expect(v - last[j]).toBeLessThan(.05) }); last = k
      expect(done(m.centre)).toBeCloseTo(k[0], 12)
    }
    expect(last).toEqual([1, 1, 1])
  }
})
test('easing helpers', () => {
  expect(smoother(0)).toBe(0); expect(smoother(1)).toBe(1); expect(smoother(.5)).toBeCloseTo(.5); expect(smoother(-1)).toBe(0); expect(smoother(2)).toBe(1)
  expect(ramp(.2, .3, .8)).toBe(0); expect(ramp(.9, .3, .8)).toBe(1); expect(ramp(.55, .3, .8)).toBeCloseTo(.5)
})
test('the real Thames lies exactly on the drawn river at the diagram end', () => {
  const river = buildRiver(S), { d, g } = river
  // points of the traced course go to their own partners
  const on = alongRiver(river, g); for (let i = 0; i < d.length; i++) expect(on[i]).toBeCloseTo(d[i], 3)
  // a point a little off the course still lands on the drawn line; one far away keeps its distance
  const i = 40, near = alongRiver(river, [g[i] + .3, g[i + 1] + .3]), far = alongRiver(river, [g[i], g[i + 1] - 60])
  let best = Infinity; for (let j = 0; j < d.length - 2; j += 2) { const ax = d[j], ay = d[j + 1], dx = d[j + 2] - ax, dy = d[j + 3] - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((near[0] - ax) * dx + (near[1] - ay) * dy) / l)) : 0; best = Math.min(best, Math.hypot(near[0] - ax - dx * t, near[1] - ay - dy * t)) }
  expect(best).toBeLessThan(1e-3); expect(Math.hypot(far[0] - d[i], far[1] - d[i + 1])).toBeGreaterThan(30)
})
test('densify keeps every point and leaves no long gaps', () => {
  const out = densify([0, 0, 10, 0, 10, 1], 3); expect(out.slice(0, 2)).toEqual([0, 0]); expect(out.slice(-2)).toEqual([10, 1]); expect(out).toContain(10)
  for (let i = 2; i < out.length; i += 2) expect(Math.hypot(out[i] - out[i - 2], out[i + 1] - out[i - 1])).toBeLessThanOrEqual(3)
})

test('tracks, stations and water follow one arc with fixed endpoints and pivot', () => {
  const point = (dx: number, dy: number, k: number) => [arcAxis(10, 10 + dx, -dy, k), arcAxis(20, 20 + dy, dx, k)]
  expect(point(100, 0, 0)).toEqual([10, 20])
  expect(point(100, 0, .5)).toEqual([60, 28.5])
  expect(point(100, 0, 1)).toEqual([110, 20])
  for (const k of [0, .2, .5, .9, 1]) expect(point(0, 0, k)).toEqual([10, 20])
})

// Lines given their own lanes on the real map (BESIDE in tools/schematic/layout.mjs), by stretch of track
const LANES = 'central elizabeth oxford-circus,central elizabeth tottenham-court-road,central elizabeth holborn,central elizabeth ealing-broadway,jubilee metropolitan wembley-park,metropolitan piccadilly rayners-lane,district mildmay gunnersbury,suffragette victoria blackhorse-road,piccadilly victoria finsbury-park,mildmay windrush canonbury,dlr elizabeth custom-house,bakerloo lioness queens-park'.split(',').map(s => s.split(' '))
test('a lane leaves the busiest stations of the real map where they were', () => {
  const still = ['paddington', 'baker-street', 'euston', 'euston-square', 'kings-cross-st-pancras', 'farringdon']
  for (const c of Object.values(S.lines).flat()) for (const e of c) if (e.l) for (const v of e.l) { if (still.includes(e.a)) expect(v[0]).toBe(0); if (still.includes(e.b)) expect(v[v.length - 1]).toBe(0) }
})
test('on the real map lines with lanes do not hide each other for long', () => {
  const w = .629, lines = new Map<string, { name: string; p: number[][] }[]>(), long: string[] = []   // a line's width in map units, the same at every zoom but the furthest and closest
  for (const e of edges) { const p = Array.from({ length: e.n }, (_, i) => [e.g[i * 4] + e.g[i * 4 + 2] * w * 1.05, e.g[i * 4 + 1] + e.g[i * 4 + 3] * w * 1.05]); (lines.get(e.line) ?? lines.set(e.line, []).get(e.line)!).push({ name: `${e.a} to ${e.b}`, p }) }
  const pieces = (l: { p: number[][] }[]) => l.flatMap(e => e.p.slice(1).map((b, i) => { const a = e.p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { a, d, x: (b[0] - a[0]) / d, y: (b[1] - a[1]) / d } }))
  const all = [...lines].map(([id, l]) => [id, l, pieces(l)] as const)
  for (const [id, l] of all) for (const [other, , there] of all) if (id < other) for (const e of l) {
    if (!LANES.some(([a, b, at]) => a === id && b === other && e.name.split(' to ').includes(at))) continue
    let hid = 0
    for (const s of pieces([e])) for (let k = 0, m = Math.ceil(s.d / .1); k < m; k++) {
      const t = (k + .5) * s.d / m, x = s.a[0] + s.x * t, y = s.a[1] + s.y * t
      if (there.some(o => { const u = Math.max(0, Math.min(o.d, (x - o.a[0]) * o.x + (y - o.a[1]) * o.y)); return Math.abs(s.x * o.x + s.y * o.y) > .906 && Math.hypot(o.a[0] + o.x * u - x, o.a[1] + o.y * u - y) < w * .55 })) hid += s.d / m
    }
    if (hid * 200 > 320) long.push(`${id} and ${other}, ${e.name}: ${Math.round(hid * 200)} m`)
  }
  expect(long).toEqual([])
}, 30_000)
