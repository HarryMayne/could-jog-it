import { expect, test, vi } from 'vitest'
import net from '../../../public/data/network.json'
import sch from '../../../public/data/schematic.json'
import demo from '../../../public/data/demo-log.json'
import font from '../../../tools/schematic/font-metrics.json'
import type { World } from '../data'
import { progress } from '../progress'
import type { Log, Network } from '../types'
import { MapEngine } from './engine'
import type { Schematic } from './geometry'

// Just enough of a browser to choose names in: nothing is drawn.
const N = net as unknown as Network, wide = font.chunks as Record<string, { width: number } | undefined>
const ctx = new Proxy({ measureText: (t: string) => ({ width: wide[t]?.width ?? t.length * 54 }) } as Record<string, unknown>, { get: (o, k: string) => k in o ? o[k] : () => {}, set: (o, k: string, v) => { o[k] = v; return true } })
const element = () => ({ style: { setProperty() {} }, append() {}, remove() {}, addEventListener() {}, removeEventListener() {} })
class Observer { observe() {} disconnect() {} }
function map(view: 'diagram' | 'geographic', w: number, h: number, log = { version: 1, entries: [], planned: [] } as unknown as Log) {
  for (const [k, v] of Object.entries<unknown>({ window: globalThis, innerWidth: w, devicePixelRatio: 1, document: { ...element(), createElement: element, documentElement: element() }, matchMedia: (): unknown => ({ ...element(), matches: true }), getComputedStyle: () => ({ color: 'rgb(255, 255, 255)' }), requestAnimationFrame: (): number => 1, cancelAnimationFrame() {}, addEventListener() {}, removeEventListener() {}, ResizeObserver: Observer, MutationObserver: Observer, IntersectionObserver: Observer, Path2D: class { moveTo() {} lineTo() {} arc() {} closePath() {} } })) vi.stubGlobal(k, v)
  const world = { net: N, station: new Map(N.stations.map(s => [s.id, s])), line: new Map(N.lines.map(l => [l.id, l])), run: new Map(N.runs.map(r => [r.id, r])), log } as unknown as World
  const state = { animateRun: null, progress: progress(N, log), view, selectedRun: null, selectedStation: null, planned: [], inset: { top: 0, right: 0, bottom: 0, left: 0 }, interactive: false, part: null }
  return new MapEngine({ ...element(), getContext: () => ctx } as never, { ...element(), clientWidth: w, clientHeight: h } as never, world, sch as unknown as Schematic, state as never, { run() {}, station() {}, fit() {} }) as any
}
type Box = [number, number, number, number]
const apart = (b: Box, x: number, y: number) => Math.hypot(Math.max(b[0] - x, 0, x - b[0] - b[2]), Math.max(b[1] - y, 0, y - b[1] - b[3]))

test.each([['geographic', 393, 420], ['geographic', 1440, 900], ['diagram', 393, 420], ['diagram', 1440, 900]] as const)('every name is nearest to its own station: %s, %i wide', (view, w, h) => {
  const m = map(view, w, h), geo = view === 'geographic', b = m.bounds[geo ? 'g' : 'd'], wrong: string[] = []; let names = 0
  for (const z of [3.5, 5, 7, 9, 13, 18]) {
    const W = Math.max(z * .74, 1.7) * (geo ? .85 : 1), size = m.textSize(z), seen = new Set<string>()
    for (let y = b[1]; y < b[3] + h / z / 2; y += h * .8 / z) for (let x = b[0]; x < b[2] + w / z / 2; x += w * .8 / z) {
      m.cam = { x, y, z }; m.fly = null; m.home = 'free'; m.names.clear(); m.choice = null; m.render(0)
      const ringed = (q: any) => q.big && !(q.plain && !geo)
      const far = (q: any, t: Box) => ringed(q) ? Math.min(...q.rings.flatMap(([x0, y0, x1, y1]: Box) => [0, .25, .5, .75, 1].map(k => apart(t, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k)))) - Math.max(1.9, W)
        : geo ? apart(t, q.ring[0], q.ring[1]) - W * .27 : Math.min(...(q.plain ? q.lanes : [q.ring]).map((p: number[]) => apart(t, p[0] + q.tick[0] * W * .8, p[1] + q.tick[1] * W * .8))) - W * .4
      for (const { id, box } of m.shown as { id: string; box: Box }[]) {
        if (seen.has(id) || box[0] < 0 || box[1] < 0 || box[0] + box[2] > w || box[1] + box[3] > h) continue
        seen.add(id); names++
        const t: Box = [box[0], box[1] + size * .1, box[2], box[3] - size * .2], own = far(m.stop.get(id), t)
        // Small stops have no mark to speak of below 6. Bank and Monument are one station.
        const other = m.stops.find((q: any) => q.id !== id && (z >= 6 || ringed(q)) && !(id === 'bank' && q.id === 'monument') && far(q, t) < own + .5); if (other) wrong.push(`${id} is nearer ${other.id} at ${z}`)
      }
    }
  }
  expect(wrong).toEqual([]); expect(names).toBeGreaterThan(900)
}, 20000)

// The places people steer by. A big one waits only where every spot in sight would read as another station's.
const BIG = ['bank', 'waterloo', 'euston', 'westminster', 'embankment', 'liverpool-street', 'kings-cross-st-pancras', 'oxford-circus', 'victoria', 'paddington', 'london-bridge']
const PHONE = { top: 64, right: 0, bottom: 430, left: 0 }, LAPTOP = { top: 20, right: 20, bottom: 20, left: 486 }
test.each([
  ['diagram', 393, 716, 5.2, PHONE], ['geographic', 393, 716, 14.2, PHONE], ['diagram', 1440, 900, 5.2, LAPTOP], ['geographic', 1440, 900, 12.4, LAPTOP],
] as const)('the big stations are named when the map opens: %s, %i wide', (view, w, h, z, inset) => {
  for (const log of [undefined, demo as unknown as Log]) {
    const m = map(view, w, h, log), geo = view === 'geographic'; m.s.inset = inset; const a = m.area(), [x, y] = m.core[geo ? 'g' : 'd']
    m.cam = { x: x - (a.cx - w / 2) / z, y: y - (a.cy - h / 2) / z, z }; m.fly = null; m.home = 'free'; m.names.clear(); m.choice = null; m.render(0)
    const seen = BIG.filter(id => m.room([...m.stop.get(id).at.slice(0, 2), 0, 0]) >= 30), named = m.shown.filter((n: any) => m.room(n.box) >= 0).map((n: any) => n.id)
    expect(seen.length).toBeGreaterThan(2); // Bank opens at the very edge of the phone's real map, where its only spots are off the screen or under a button
    expect(seen.filter(id => !named.includes(id) && !(id === 'bank' && geo && w < 500))).toEqual([])
  }
})
// Each from its own zoom: closer together than this there is no spot nearer to it than to its neighbours.
test.each([['nothing run', undefined], ['the demo’s runs', demo as unknown as Log]] as const)('the big stations keep their names on the real map from the middle zooms in: %s', (_, log) => {
  const m = map('geographic', 1440, 900, log), from: Record<string, number> = { bank: 9, 'liverpool-street': 8, westminster: 8 }, lost: string[] = []
  for (const id of BIG) for (const z of [7, 8, 9, 12, 18]) if (z >= (from[id] ?? 7)) {
    const [x, y] = m.stop.get(id).g; m.cam = { x, y, z }; m.fly = null; m.home = 'free'; m.names.clear(); m.choice = null; m.render(0)
    if (!m.shown.some((n: any) => n.id === id)) lost.push(`${id} at ${z}`)
  }
  expect(lost).toEqual([])
}, 40_000)   // GitHub's machine is several times slower than a laptop

test.each([['diagram', 393, 716, PHONE], ['geographic', 393, 716, PHONE], ['diagram', 1440, 900, LAPTOP], ['geographic', 1440, 900, LAPTOP]] as const)('the same view has the same names, whatever was open before: %s, %i wide', (view, w, h, inset) => {
  const m = map(view, w, h, demo as unknown as Log); m.reduced = { matches: false }; m.home = 'centre'; m.s.interactive = true; m.s.planned = ['district-earls-court-kensington-olympia', 'northern-battersea-power-station-edgware']; let clock = 1e6; vi.spyOn(performance, 'now').mockImplementation(() => clock)
  // glides and all, to where the map comes to rest
  const rest = () => { for (let i = 0; i < 40; i++) m.frame(clock += 50) }
  const set = (o: object) => { m.update({ ...m.s, ...o }); rest() }
  const names = () => Object.fromEntries((m.shown as { id: string; box: Box }[]).map(n => [n.id, n.box.map(v => Math.round(v * 10) / 10).join()]).sort())
  const through = (first: object, runs: number) => {
    for (let i = 0; i < runs; i++) { const r = N.runs[(i * 4 + 1) % N.runs.length].id; set({ selectedRun: r }); set({ selectedRun: null }); expect(names(), r).toEqual(first) }
    set({ planned: [...m.s.planned].reverse() }); expect(names(), 'planned runs in another order').toEqual(first)
    set({ selectedStation: 'bank' }); set({ selectedStation: null }); expect(names(), 'a station').toEqual(first)
    set({ view: view === 'diagram' ? 'geographic' : 'diagram' }); set({ view }); expect(names(), 'the other map').toEqual(first)
  }
  set({ inset }); const first = names(); expect(Object.keys(first).length).toBeGreaterThan(10); through(first, 10)
  m.toggleFit(); rest(); const all = names(); m.toggleFit(); rest(); expect(names()).toEqual(first); m.toggleFit(); rest(); expect(names()).toEqual(all); m.toggleFit(); rest()
  // somebody's own pan may leave names where they were carried, and there they stay
  m.panBy(90, 40); rest(); m.zoomBy(1.15); rest(); const panned = names(); through(panned, 3)
  m.toggleFit(); rest(); m.toggleFit(); rest(); expect(names()).toEqual(first)
  vi.restoreAllMocks()
}, 20000)

const quiet = { selectedRun: null, planned: [], animateRun: null }
test.each([[393, 716, PHONE], [1440, 900, LAPTOP]] as const)('every station has its name on the real map as close as it goes: %i wide', (w, h, inset) => {
  const m = map('geographic', w, h), z = m.clampZ(1e9), lost: string[] = []; m.s.inset = inset; const a = m.area()
  for (const q of m.stops) { m.cam = { x: q.g[0] - (a.cx - w / 2) / z, y: q.g[1] - (a.cy - h / 2) / z, z }; m.names.clear(); m.choice = null; do m.render(0); while (m.later); m.render(0); if (!m.shown.some((n: any) => n.id === q.id)) lost.push(q.id) }
  expect(lost).toEqual([])
}, 60_000)

test.each(['diagram', 'geographic'] as const)('a name is never there twice while the map is zoomed: %s', view => {
  const m = map(view, 393, 716); m.s.inset = PHONE; m.s.interactive = true; m.reduced = { matches: false }; let clock = 1e6, moved = 0, faint = 0; vi.spyOn(performance, 'now').mockImplementation(() => clock)
  const a = m.area(); m.cam = { x: m.core[view === 'diagram' ? 'd' : 'g'][0], y: m.core[view === 'diagram' ? 'd' : 'g'][1], z: 5.2 }; m.home = 'free'; for (let i = 0; i < 20; i++) m.frame(clock += 16)
  for (const k of [1, -1]) for (let i = 0; i < 120; i++) {
    if (i < 100) { m.zoomAt(a.cx, a.cy, 1.015 ** k); m.wheelEnd = clock + 40 }
    m.frame(clock += 16); const seen = [...m.names.values()].filter((n: any) => n.alpha > 0).map((n: any) => n.q.id)
    expect(seen.length).toBe(new Set(seen).size); for (const n of m.names.values()) { if (n.dx || n.dy) moved++; if (n.wanted && !n.alpha) faint++ }
  }
  expect(moved).toBeGreaterThan(0)
  for (let i = 0; i < 60; i++) m.frame(clock += 16)
  for (const n of m.names.values()) if (n.wanted && m.room(m.shown.find((s: any) => s.id === n.q.id)?.box ?? [-99, -99, 0, 0]) >= 4) expect([n.alpha, n.dx, n.dy]).toEqual([1, 0, 0])
  vi.restoreAllMocks()
}, 20_000)

test.each([['diagram', 393, 716, PHONE], ['geographic', 393, 716, PHONE], ['diagram', 1440, 900, LAPTOP], ['geographic', 1440, 900, LAPTOP]] as const)('an open run has a circle at each end, and its names stand apart: %s, %i wide', (view, w, h, inset) => {
  const m = map(view, w, h), close: string[] = []; m.s.inset = inset
  for (const r of N.runs) {
    m.s = { ...m.s, ...quiet, selectedRun: r.id }; m.cam = m.runCam(r.id); m.home = 'free'; m.names.clear(); m.choice = null; m.render(0)
    expect(m.stops.filter((q: any) => q.end).map((q: any) => q.id).sort(), r.id).toEqual([...new Set([r.stations[0], r.stations.at(-1)!])].sort())
    const edge = m.byRun.get(r.id)![0], i = edge.back ? edge.e.n - 1 : 0, end = m.stop.get(r.stations[0])
    expect(Math.min(...end.rings.flatMap(([x0, y0, x1, y1]: Box) => [0, .5, 1].map(k => Math.hypot(x0 + (x1 - x0) * k - edge.e.at[i * 2], y0 + (y1 - y0) * k - edge.e.at[i * 2 + 1])))), `${r.id} starts in its circle`).toBeLessThan(Math.max(1.9, m.cam.z * .74))
    const size = m.textSize(m.cam.z), on = m.shown.filter((n: any) => r.stations.slice(1, -1).includes(n.id)) as { id: string; box: Box }[]
    on.forEach((p, k) => on.slice(k + 1).forEach(q => { const a = p.box, b = q.box; if (a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && Math.max(a[1], b[1]) - Math.min(a[1] + a[3], b[1] + b[3]) < size * (Math.max(a[3], b[3]) > size * 1.6 ? .55 : .2)) close.push(`${r.id}: ${p.id} and ${q.id}`) }))
  }
  expect(close).toEqual([])
}, 40_000)

test('the switch keeps the place and the zoom from closer in than the diagram goes', () => {
  const m = map('geographic', 393, 716); m.s.inset = PHONE; for (const id of ['covent-garden', 'epping', 'bank']) {
    const [x, y] = m.stop.get(id).g; m.s = { ...m.s, view: 'geographic' }; m.mo.finish(); m.fly = null; m.cam = { x, y, z: 44 }; const was = { ...m.cam }
    m.update({ ...m.s, view: 'diagram' }); expect(m.cam.z).toBeLessThanOrEqual(24); m.mo.finish(); m.update({ ...m.s, view: 'geographic' }); m.mo.finish()
    for (const k of ['x', 'y', 'z'] as const) expect(m.cam[k]).toBeCloseTo(was[k], 6)
  }
})
