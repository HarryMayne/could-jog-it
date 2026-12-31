// Draws the map on a canvas and handles touch. All geometry is ready before the first frame: a frame only blends two sets of points.
import type { World } from '../data'
import { edgeKey, type Progress } from '../progress'
import { buildEdges, buildRiver, labelLayout, parseSide, project, KM, type Edge, type Schematic } from './geometry'

export interface State {
  progress: Progress; view: 'diagram' | 'geographic'; selectedRun: string | null; selectedStation: string | null; planned: string[]
  inset: { top: number; right: number; bottom: number; left: number }; interactive: boolean; animateRun: string | null
  /** Station indices of the stretch of the selected run to colour. The rest of it stays as faint as other track. */
  part: [number, number] | null
}
interface Cam { x: number; y: number; z: number }
interface MapEdge extends Edge { key: string; run: string; twin: boolean; at: Float32Array; w: number }
interface Stop { id: string; name: string; d: number[]; g: [number, number]; side: [string, string]; pin: [number, number]; big: boolean; rank: number; tick: [number, number]; at: number[]; line: string; ends: { e: MapEdge; i: number; pin: number }[]; rings: Seg[]; ring: Seg }
type Box = [number, number, number, number]
type Seg = [number, number, number, number]
/** A name's place as sums of three parts: nudge x zoom, gap, and text size. Order: x, box (x, y, w, h), then a baseline per line. */
interface Shape { lines: string[]; align: CanvasTextAlign; nudge: number[]; gap: number[]; size: number[] }
/** A name on the map. `zoom` is where it was chosen; ds and dg are what is left of a change of size and gap, melting away. */
interface Name { q: Stop; side: string; solved: boolean; on: boolean; wanted: boolean; alpha: number; zoom: number; ds: number; dg: number }

/** Real London, already projected to map units. Widths are in map units too. */
interface Backdrop { park: Path2D; water: Path2D; boundary: Path2D; rivers: { w: number; p: Path2D }[] }
interface Geo { features: { properties: { kind: string; width?: number }; geometry: { type: string; coordinates: any } }[] }

const MORPH = 1250, DRAW = 2400, MAX_Z = 24
// Sizes in map units, the ones the label solver in tools/schematic works with.
const TRACK = .74, PITCH = 1.05, TEXT = 1.12
const FONT = '"Google Sans Flex", system-ui, sans-serif'
const LOOK = {
  light: { text: '#1b2350', ring: '#16181d', park: '#e2f1dd', edge: '#dcdfe5', faint: .34 },
  dark: { text: '#e9ecf4', ring: '#f3f4f6', park: '#1c2b22', edge: '#2c3039', faint: .42 },
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const ease = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
// Named first when there is little room: the places people steer by.
const LANDMARKS = new Set('kings-cross-st-pancras waterloo bank oxford-circus stratford paddington victoria london-bridge liverpool-street canary-wharf hammersmith brixton wimbledon richmond clapham-junction heathrow-terminals-2-and-3 epping reading shenfield morden stanmore edgware high-barnet cockfosters uxbridge amersham chesham watford-junction cheshunt chingford walthamstow-central upminster barking lewisham abbey-wood west-croydon crystal-palace ealing-broadway harrow-on-the-hill west-ruislip romford finsbury-park highbury-and-islington camden-town baker-street green-park earls-court willesden-junction canada-water whitechapel euston westminster'.split(' '))

export class MapEngine {
  private ctx: CanvasRenderingContext2D; private edges: MapEdge[]; private byRun = new Map<string, { e: MapEdge; back: boolean }[]>(); private stops: Stop[]; private stop = new Map<string, Stop>()
  private river: { d: Float32Array; g: Float32Array }; private backdrop: Backdrop | null = null; private backdropFade = 0; private bounds: { d: Box; g: Box }; private core: { d: number[]; g: number[] }
  private cam: Cam = { x: 85, y: 52, z: 5 }; private w = 0; private h = 0; private dpr = 1
  private t = 0; private morph: { from: number; to: number; t0: number; cam0: Cam; cam1: Cam } | null = null
  private fly: { t0: number; ms: number; a: Cam; b: Cam } | null = null; private vel = { x: 0, y: 0 }; private draw0 = 0; private labelFade = 1
  private raf = 0; private dirty = true; private dead = false; private off: (() => void)[] = []
  private css = {} as Record<'page' | 'ink' | 'unrun' | 'river' | 'northern' | 'focus', string>; private dark = false; private tint = new Map<string, string>()
  private widths = new Map<string, number>(); private shown: { id: string; box: Box }[] = []; private shapes = new Map<string, Shape>(); private names = new Map<string, Name>(); private choice: (Cam & { rest: boolean; geo: number }) | null = null; private busy = false; private dt = 16
  private ghost: { c: HTMLCanvasElement; t0: number } | null = null; private before: { cam: Cam; home: 'centre' | 'fit' | 'free'; view: State['view'] } | null = null; private moving = false; private wheelEnd = 0; private wheelTimer = 0
  private ptr = new Map<number, { x: number; y: number }>(); private press: { x: number; y: number; t: number; moved: boolean; multi: boolean } | null = null; private lastTap = { t: 0, x: 0, y: 0 }; private tapTimer = 0
  private home: 'centre' | 'fit' | 'free' = 'centre'
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(private canvas: HTMLCanvasElement, private box: HTMLElement, private world: World, sch: Schematic, private s: State, private on: { run(id: string): void; station(id: string): void; fit(atFit: boolean): void }) {
    this.ctx = canvas.getContext('2d')!
    const runOf = new Map<string, string>()
    for (const r of world.net.runs) for (let i = 1; i < r.stations.length; i++) runOf.set(r.line + ' ' + edgeKey(r.stations[i - 1], r.stations[i]), r.id)
    this.edges = buildEdges(sch, world.station).map(e => { const key = edgeKey(e.a, e.b); return { ...e, key, run: runOf.get(e.line + ' ' + key) ?? '', twin: world.line.get(e.line)!.mode !== 'tube', at: new Float32Array(e.n * 2), w: 0 } })
    const find = new Map(this.edges.map(e => [e.line + ' ' + e.key, e]))
    for (const r of world.net.runs) this.byRun.set(r.id, r.stations.slice(1).flatMap((b, i) => { const e = find.get(r.line + ' ' + edgeKey(r.stations[i], b)); return e ? [{ e, back: e.a !== r.stations[i] }] : [] }))
    const ends = new Set(world.net.runs.flatMap(r => [r.from, r.to]))
    const degree = new Map<string, number>(); for (const l of world.net.lines) for (const x of l.edges.flat()) degree.set(x, (degree.get(x) ?? 0) + 1)
    // which ring of a station with several each piece of track stops at
    const near = (p: number[], e: MapEdge, i: number) => { let best = 0, far = Infinity; for (let k = 0; k < p.length; k += 2) { const d = Math.hypot(p[k] - e.d[i * 4], p[k + 1] - e.d[i * 4 + 1]); if (d < far) { far = d; best = k / 2 } } return best }
    this.stops = world.net.stations.map(st => {
      const m = sch.stations[st.id], a = parseSide(m.d), b = parseSide(m.g)
      const e = this.edges.find(e => e.a === st.id || e.b === st.id)!, i = e.a === st.id ? 0 : e.n - 1, j = i ? i - 1 : 1, dx = e.d[j * 4] - e.d[i * 4], dy = e.d[j * 4 + 1] - e.d[i * 4 + 1], l = Math.hypot(dx, dy) || 1
      let tick: [number, number] = [-dy / l, dx / l]; const want = [a.side.includes('e') ? 1 : a.side.includes('w') ? -1 : 0, a.side.includes('s') ? 1 : a.side.includes('n') ? -1 : 0]
      if (tick[0] * want[0] + tick[1] * want[1] < 0) tick = [-tick[0], -tick[1]]
      const rank = (LANDMARKS.has(st.id) ? 20 : 0) + st.lines.length * 2 + (ends.has(st.id) ? 4 : 0)
      return { id: st.id, name: st.name, d: m.p, g: project(st.lon, st.lat), side: [m.d, m.g], pin: [a.pin, 0], big: st.lines.length > 1 || m.p.length > 2 || (degree.get(st.id) ?? 0) > 2, rank, tick, at: m.p.map(() => 0), line: e.line, ends: this.edges.flatMap(e => e.a === st.id ? [{ e, i: 0, pin: near(m.p, e, 0) }] : e.b === st.id ? [{ e, i: e.n - 1, pin: near(m.p, e, e.n - 1) }] : []), rings: [], ring: [0, 0, 0, 0] }
    })
    for (const q of this.stops) this.stop.set(q.id, q)
    this.river = buildRiver(sch)
    const span = (f: (q: Stop) => number[]): Box => { const p = this.stops.flatMap(f), x = p.filter((_, i) => i % 2 === 0), y = p.filter((_, i) => i % 2); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] }
    this.bounds = { d: span(q => q.d), g: span(q => q.g) }
    const hubs = this.stops.filter(q => world.station.get(q.id)!.lines.length > 2), middle = (f: (q: Stop) => number[]) => [0, 1].map(k => hubs.reduce((n, q) => n + f(q)[k], 0) / hubs.length); this.core = { d: middle(q => q.d), g: middle(q => q.g) }
    this.t = s.view === 'diagram' ? 0 : 1; if (s.animateRun) this.draw0 = performance.now() + 350
    this.theme(); this.listen(); this.resize(); document.fonts?.load(`500 12px ${FONT}`).then(() => { this.widths.clear(); this.shapes.clear(); this.names.clear(); this.choice = null; this.wake() })
  }
  /** Hand over public/data/london.json once it has loaded. Projected once; after that each frame only strokes ready-made paths. */
  setBackdrop(data: Geo) {
    if (this.backdrop) return
    const b: Backdrop = { park: new Path2D(), water: new Path2D(), boundary: new Path2D(), rivers: [] }, rivers = new Map<number, Path2D>()
    const add = (p: Path2D, c: any, closed: boolean) => {
      if (typeof c[0][0] !== 'number') { for (const q of c) add(p, q, closed); return }
      c.forEach((q: number[], i: number) => { const [x, y] = project(q[0], q[1]); i ? p.lineTo(x, y) : p.moveTo(x, y) }); if (closed) p.closePath()
    }
    for (const { properties: { kind, width }, geometry: g } of data.features) {
      if (kind === 'park' || kind === 'water' || kind === 'boundary') add(b[kind], g.coordinates, true)
      else { const w = width ?? 10; if (!rivers.has(w)) rivers.set(w, new Path2D()); add(rivers.get(w)!, g.coordinates, false) }
    }
    b.rivers = [...rivers].map(([w, p]) => ({ w: w / 1000 * KM, p })); this.backdrop = b; this.wake()
  }
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); clearTimeout(this.tapTimer); clearTimeout(this.wheelTimer); this.off.forEach(f => f()) }

  update(s: State) {
    const o = this.s, open = s.selectedRun ?? s.selectedStation, was = o.selectedRun ?? o.selectedStation; this.s = s; this.choice = null
    if (open && !was) this.before = { cam: { ...(this.morph?.cam1 ?? this.fly?.b ?? this.cam) }, home: this.home, view: o.view }
    const inset = (['top', 'right', 'bottom', 'left'] as const).some(k => o.inset[k] !== s.inset[k])
    if (s.animateRun !== o.animateRun && s.animateRun) this.draw0 = performance.now() + 350
    if (s.view !== o.view) {
      const to = s.view === 'diagram' ? 0 : 1, cam1 = s.selectedRun ? this.runCam(this.s.selectedRun!) : this.home === 'free' ? this.carry(o.view === 'diagram' ? 0 : 1, to) : this.homeCam()
      this.fly = null; this.vel = { x: 0, y: 0 }
      if (this.reduced.matches || !this.w) { this.t = to; this.morph = null; this.cam = cam1; this.labelFade = 1 } else this.morph = { from: this.t, to, t0: performance.now(), cam0: { ...this.cam }, cam1 }
    } else if (was && !open) this.restore()
    else if (s.selectedStation && (s.selectedStation !== o.selectedStation || inset)) this.reveal(s.selectedStation)
    else if (s.selectedRun !== o.selectedRun || (s.selectedRun && inset)) { if (s.selectedRun) this.go(this.runCam(this.s.selectedRun!)); else if (this.home !== 'free') this.go(this.homeCam()) }
    else if (inset && this.home !== 'free') this.go(this.homeCam())
    this.wake()
  }

  /** Closing a run or a station puts the map back as it was before, wherever it has been moved since. */
  private restore() {
    const b = this.before, v = this.s.view; this.before = null
    if (!b) { this.setHome('centre'); this.go(this.homeCam()) }
    else if (b.view !== v) { this.setHome('free'); this.go(this.carry(b.view === 'diagram' ? 0 : 1, v === 'diagram' ? 0 : 1, b.cam)) }
    else { this.setHome(b.home); this.go(b.home === 'free' ? b.cam : this.homeCam()) }
  }
  /** For people who ask for less motion: the old picture fades out over the new one, in place of a glide. */
  private crossfade() {
    const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height; if (!c.width || !c.height) return
    c.getContext('2d')!.drawImage(this.canvas, 0, 0); this.ghost = { c, t0: performance.now() }
  }

  // ---- camera
  private area() { const i = this.s.inset, w = Math.max(80, this.w - i.left - i.right), h = Math.max(80, this.h - i.top - i.bottom); return { w, h, cx: i.left + w / 2, cy: i.top + h / 2 } }
  /** Camera that puts a world box inside the clear part of the map. */
  private fitBox(b: Box, pad: number, max = 14): Cam {
    const a = this.area(), z = Math.min((a.w - pad * 2) / Math.max(1, b[2] - b[0]), (a.h - pad * 2) / Math.max(1, b[3] - b[1]), max), zz = Math.max(z, .3)
    return { z: zz, x: (b[0] + b[2]) / 2 - (a.cx - this.w / 2) / zz, y: (b[1] + b[3]) / 2 - (a.cy - this.h / 2) / zz }
  }
  private fitCam() { return this.fitBox(this.bounds[this.s.view === 'diagram' ? 'd' : 'g'], Math.min(56, this.w * .06)) }
  private homeCam(): Cam {
    const all = this.fitCam(); if (this.home === 'fit' || !this.s.interactive) return all
    // As tall as the space allows, but no smaller than names can be read. What fits is centred; what does not is centred on the busy interchanges, without showing empty map past the ends.
    const v = this.s.view === 'geographic' ? 'g' : 'd', a = this.area(), b = this.bounds[v], z = Math.max(all.z, clamp((a.h - 24) / (this.bounds.d[3] - this.bounds.d[1]), 5.2, 13))
    const middle = (k: 0 | 1, room: number) => { const half = room / z / 2, lo = b[k], hi = b[k + 2]; return hi - lo <= half * 2 ? (lo + hi) / 2 : clamp(this.core[v][k], lo + half, hi - half) }
    return { z, x: middle(0, a.w) - (a.cx - this.w / 2) / z, y: middle(1, a.h) - (a.cy - this.h / 2) / z }
  }
  private runCam(id: string): Cam {
    const b: Box = [1e9, 1e9, -1e9, -1e9], v = this.s.view === 'diagram' ? 'd' : 'g'
    for (const { e } of this.byRun.get(id) ?? []) for (let i = 0; i < e.n; i++) { const x = e[v][i * 4], y = e[v][i * 4 + 1]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y) }
    if (b[0] > b[2]) return this.homeCam()
    const a = this.area(); return this.fitBox(b, Math.min(64, a.w * .13, a.h * .16))
  }
  /** The stations and track of the selected run that are drawn at full strength. */
  private lit(): Set<string> | null { const run = this.world.run.get(this.s.selectedRun ?? ''), p = this.s.part; return !this.s.selectedRun ? null : new Set(p ? run?.stations.slice(Math.min(...p), Math.max(...p) + 1) : run?.stations) }
  private strong() {
    const run = this.world.run.get(this.s.selectedRun ?? ''), es = this.byRun.get(this.s.selectedRun ?? '') ?? [], p = this.s.part; if (!run || !p) return es
    const keys = new Set<string>(); for (let i = Math.min(...p); i < Math.max(...p) && i + 1 < run.stations.length; i++) keys.add(edgeKey(run.stations[i], run.stations[i + 1]))
    return es.filter(q => keys.has(q.e.key))
  }
  /** Same place in the other view, judged by the nearest stations. */
  private carry(from: number, to: number, c = this.cam): Cam {
    const a = this.area(), px = c.x + (a.cx - this.w / 2) / c.z, py = c.y + (a.cy - this.h / 2) / c.z; let sx = 0, sy = 0, sw = 0
    for (const q of this.stops) { const f = from ? q.g : q.d, g = to ? q.g : q.d, w = 1 / ((f[0] - px) ** 2 + (f[1] - py) ** 2 + 4) ** 2; sx += (px + (g[0] - f[0])) * w; sy += (py + (g[1] - f[1])) * w; sw += w }
    const z = this.clampZ(c.z * (to ? 1.15 : 1 / 1.15)); return { z, x: sx / sw - (a.cx - this.w / 2) / z, y: sy / sw - (a.cy - this.h / 2) / z }
  }
  private clampZ(z: number) { return clamp(z, Math.min(this.fitCam().z * .8, 4), MAX_Z) }
  private go(b: Cam, ms = 700) { this.vel = { x: 0, y: 0 }; if (this.morph) { this.morph.cam1 = b; return } if (this.reduced.matches || !this.w) { if (ms > 250) this.crossfade(); this.cam = { ...b }; this.fly = null } else this.fly = { t0: performance.now(), ms, a: { ...this.cam }, b }; this.wake() }
  private static between(a: Cam, b: Cam, t: number): Cam { const z = a.z * (b.z / a.z) ** t, k = Math.abs(b.z - a.z) < 1e-6 ? t : (1 / a.z - 1 / z) / (1 / a.z - 1 / b.z); return { z, x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) } }
  private setHome(h: typeof this.home) { this.home = h; this.on.fit(h === 'fit') }
  toggleFit() { this.setHome(this.home === 'fit' ? 'centre' : 'fit'); this.go(this.homeCam()) }
  zoomBy(f: number) { const a = this.area(); this.setHome('free'); const from = this.fly?.b ?? this.cam, z = this.clampZ(from.z * f), ox = a.cx - this.w / 2, oy = a.cy - this.h / 2; this.go({ z, x: from.x + ox / from.z - ox / z, y: from.y + oy / from.z - oy / z }, 260) }
  panBy(dx: number, dy: number) { this.setHome('free'); const c = this.fly?.b ?? this.cam; this.go({ z: c.z, x: c.x - dx / c.z, y: c.y - dy / c.z }, 200) }
  private zoomAt(px: number, py: number, f: number) { this.setHome('free'); this.fly = null; const c = this.cam, z = this.clampZ(c.z * f), ox = px - this.w / 2, oy = py - this.h / 2; c.x += ox / c.z - ox / z; c.y += oy / c.z - oy / z; c.z = z; this.wake() }
  private limit() { const b = this.bounds[this.s.view === 'diagram' ? 'd' : 'g']; this.cam.x = clamp(this.cam.x, b[0], b[2]); this.cam.y = clamp(this.cam.y, b[1], b[3]) }
  focusStation(id: string) { const q = this.stop.get(id); if (!q) return; this.setHome('free'); const p = this.s.view === 'diagram' ? q.d : q.g, a = this.area(), z = Math.max(this.cam.z, 9); this.go({ z, x: p[0] - (a.cx - this.w / 2) / z, y: p[1] - (a.cy - this.h / 2) / z }) }
  private reveal(id: string) {
    const q = this.stop.get(id); if (!q || !this.w) return; const p = this.s.view === 'diagram' ? q.d : q.g, c = this.fly?.b ?? this.cam, i = this.s.inset, x = (p[0] - c.x) * c.z + this.w / 2, y = (p[1] - c.y) * c.z + this.h / 2
    if (c.z < 5 || x < i.left + 50 || x > this.w - i.right - 50 || y < i.top + 50 || y > this.h - i.bottom - 50) this.focusStation(id)
  }

  // ---- input
  private listen() {
    const add = (t: EventTarget, k: string, f: (e: any) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f, o); this.off.push(() => t.removeEventListener(k, f, o)) }
    const ro = new ResizeObserver(() => this.resize()); ro.observe(this.box); this.off.push(() => ro.disconnect())
    const mo = new MutationObserver(() => { this.theme(); this.wake() }); mo.observe(document.documentElement, { attributes: true }); this.off.push(() => mo.disconnect())
    add(matchMedia('(prefers-color-scheme: dark)'), 'change', () => { this.theme(); this.wake() })
    if (!this.s.interactive) return
    const c = this.canvas, pos = (e: PointerEvent | WheelEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    add(c, 'wheel', (e: WheelEvent) => { e.preventDefault(); if (this.morph) return; const p = pos(e), k = e.deltaMode ? 16 : 1; this.wheelEnd = performance.now() + 200; clearTimeout(this.wheelTimer); this.wheelTimer = window.setTimeout(() => this.wake(), 220); this.vel = { x: 0, y: 0 }; this.zoomAt(p.x, p.y, Math.exp(-clamp(e.deltaY * k, -120, 120) * (e.ctrlKey ? .012 : .0028))) }, { passive: false })
    add(c, 'pointerdown', (e: PointerEvent) => {
      if (e.button) return; c.setPointerCapture(e.pointerId); const p = pos(e); this.ptr.set(e.pointerId, p); this.vel = { x: 0, y: 0 }; if (!this.morph) this.fly = null
      if (this.ptr.size === 1) this.press = { ...p, t: performance.now(), moved: false, multi: false }; else if (this.press) this.press.multi = this.press.moved = true
    })
    let last = 0
    add(c, 'pointermove', (e: PointerEvent) => {
      const p = pos(e), old = this.ptr.get(e.pointerId)
      if (!old) { if (e.pointerType === 'mouse') c.classList.toggle('over', !!this.hit(p.x, p.y, 9)); return }
      if (this.morph) { this.ptr.set(e.pointerId, p); return }
      const all = [...this.ptr.values()]
      if (all.length >= 2) {
        const other = all.find(q => q !== old)!, d0 = Math.hypot(old.x - other.x, old.y - other.y), d1 = Math.hypot(p.x - other.x, p.y - other.y)
        this.cam.x -= (p.x - old.x) / 2 / this.cam.z; this.cam.y -= (p.y - old.y) / 2 / this.cam.z; if (d0 > 8 && d1 > 8) this.zoomAt((p.x + other.x) / 2, (p.y + other.y) / 2, d1 / d0)
      } else if (this.press) {
        if (!this.press.moved && Math.hypot(p.x - this.press.x, p.y - this.press.y) < 7) return
        this.press.moved = true; this.setHome('free'); const dx = p.x - old.x, dy = p.y - old.y, now = performance.now(), dt = Math.max(4, now - last); last = now
        this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; this.vel = { x: mix(this.vel.x, dx / dt, .5), y: mix(this.vel.y, dy / dt, .5) }
      }
      this.limit(); this.ptr.set(e.pointerId, p); this.wake()
    })
    const up = (e: PointerEvent) => {
      if (!this.ptr.delete(e.pointerId)) return
      if (this.ptr.size) { this.vel = { x: 0, y: 0 }; return }
      const q = this.press; this.press = null; if (!q || e.type === 'pointercancel') { this.vel = { x: 0, y: 0 }; return }
      if (q.moved) { if (q.multi || performance.now() - last > 70 || this.reduced.matches) this.vel = { x: 0, y: 0 }; this.wake(); return }
      const now = performance.now(), touch = e.pointerType !== 'mouse'
      if (now - this.lastTap.t < 320 && Math.hypot(q.x - this.lastTap.x, q.y - this.lastTap.y) < 30) { clearTimeout(this.tapTimer); this.lastTap.t = 0; const c = this.cam, z = this.clampZ(c.z * 2), ox = q.x - this.w / 2, oy = q.y - this.h / 2; this.setHome('free'); this.go({ z, x: c.x + ox / c.z - ox / z, y: c.y + oy / c.z - oy / z }, 300); return }
      this.lastTap = { t: now, x: q.x, y: q.y }; const h = this.hit(q.x, q.y, touch ? 24 : 12)
      // wait to see whether a second tap follows
      if (h) this.tapTimer = window.setTimeout(() => h.station ? this.on.station(h.station) : this.on.run(h.run!), 260)
    }
    add(c, 'pointerup', up); add(c, 'pointercancel', up)
  }
  /** What is under a point: a station if it is close, else the nearest track. */
  private hit(x: number, y: number, reach: number): { station?: string; run?: string } | null {
    if (this.morph) return null
    let bs = '', ds = Infinity
    for (const q of this.stops) { const d = segment(x, y, ...q.ring); if (d < ds) { ds = d; bs = q.id } }
    if (ds < Math.min(reach * .7, Math.max(6, this.cam.z * 1.1))) return { station: bs }
    let br = '', de = Infinity
    for (const e of this.edges) if (e.run) { const a = e.at; for (let i = 2; i < a.length; i += 2) { if (Math.min(a[i - 2], a[i]) - reach > x || Math.max(a[i - 2], a[i]) + reach < x) continue; let d = segment(x, y, a[i - 2], a[i - 1], a[i], a[i + 1]); if (e.run === this.s.selectedRun) d -= 3; if (d < de) { de = d; br = e.run } } }
    if (de < 6) return { run: br }
    for (const l of this.shown) if (x > l.box[0] - 3 && x < l.box[0] + l.box[2] + 3 && y > l.box[1] - 3 && y < l.box[1] + l.box[3] + 3) return { station: l.id }
    if (de < reach) return { run: br }
    return ds < reach ? { station: bs } : null
  }

  // ---- drawing
  private theme() {
    const probe = document.createElement('span'); probe.style.display = 'none'; this.box.append(probe)
    const read = (v: string) => { probe.style.color = `var(--${v})`; return getComputedStyle(probe).color }
    for (const k of ['page', 'ink', 'unrun', 'river', 'northern', 'focus'] as const) this.css[k] = read(k)
    probe.remove(); this.dark = lum(rgb(this.css.page)) < .3; this.tint.clear()
  }
  private color(line: string) {
    let c = this.tint.get(line); if (c) return c
    c = line === 'northern' ? this.css.northern : this.world.line.get(line)!.color
    // The darkest lines vanish on the dark page, so lift them a little there.
    const p = rgb(c); if (this.dark && lum(p) < .4) c = `rgb(${p.map(v => Math.round(mix(v, 255, .3))).join()})`
    this.tint.set(line, c); return c
  }
  /** Track nobody has run: the line's own colour, faded into the page. Black and grey lines use the plain grey instead. */
  private faded(line: string) { return line === 'northern' || line === 'liberty' ? this.css.unrun : blend(this.color(line), this.css.page, this.look.faint) }
  private get look() { return LOOK[this.dark ? 'dark' : 'light'] }
  private resize() {
    const w = this.box.clientWidth, h = this.box.clientHeight; if (!w || !h) return
    const first = !this.w; this.w = w; this.h = h; this.dpr = Math.min(devicePixelRatio || 1, this.s.interactive ? 2.5 : 3); this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr)
    if (first || this.home !== 'free' || this.s.selectedRun) { this.fly = null; const c = this.s.selectedRun ? this.runCam(this.s.selectedRun!) : this.homeCam(); if (this.morph) this.morph.cam1 = c; else this.cam = c }
    if (first && this.s.selectedStation && !this.s.selectedRun) { this.reveal(this.s.selectedStation); if (this.fly) { this.cam = (this.fly as { b: Cam }).b; this.fly = null } }
    this.choice = null; this.dirty = true; cancelAnimationFrame(this.raf); this.raf = 0; this.frame(performance.now())
  }
  private wake() { this.dirty = true; if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.frame) }
  private lastT = 0
  private frame = (now: number) => {
    this.raf = 0; if (this.dead || !this.w) return
    const dt = Math.min(40, now - this.lastT); this.lastT = now; this.dt = dt; let more = false
    if (this.morph) {
      const m = this.morph, p = clamp((now - m.t0) / MORPH, 0, 1), k = ease(p); this.t = mix(m.from, m.to, k); this.cam = MapEngine.between(m.cam0, m.cam1, k)
      if (p >= 1) { this.t = m.to; this.cam = { ...m.cam1 }; this.morph = null } more = true
    } else if (this.fly) { const f = this.fly, p = clamp((now - f.t0) / f.ms, 0, 1); this.cam = MapEngine.between(f.a, f.b, 1 - (1 - p) ** 3); if (p >= 1) { this.cam = { ...f.b }; this.fly = null } more = true }
    else if (!this.ptr.size && Math.hypot(this.vel.x, this.vel.y) > .02) { this.cam.x -= this.vel.x * dt / this.cam.z; this.cam.y -= this.vel.y * dt / this.cam.z; const f = Math.exp(-dt / 190); this.vel.x *= f; this.vel.y *= f; this.limit(); more = true }
    // Names are chosen afresh once the map is still, so where they rest depends only on the camera.
    const moving = more || this.ptr.size > 0 || now < this.wheelEnd; if (moving !== this.moving) { this.moving = moving; this.dirty = true }
    const want = this.morph ? 0 : 1; if (this.labelFade !== want) { this.labelFade = this.reduced.matches ? want : clamp(this.labelFade + (want ? dt / 260 : -dt / 140), 0, 1); more = true }
    if (this.draw0 && now < this.draw0 + DRAW) more = true
    if (this.backdrop && this.backdropFade < 1 && this.t > 0) { this.backdropFade = this.reduced.matches ? 1 : Math.min(1, this.backdropFade + dt / 400); more = true }
    if (this.dirty || more) { this.dirty = this.busy = false; this.render(now) }
    if (more || this.busy) this.wake()
  }
  private line(z: number) { return Math.max(z * TRACK, 1.7) * mix(1, .85, this.t) }

  private render(now: number) {
    const { ctx, cam, w, h, t, s } = this, z = cam.z, W = this.line(z), pitch = W * PITCH, ox = w / 2 - cam.x * z, oy = h / 2 - cam.y * z
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.fillStyle = this.css.page; ctx.fillRect(0, 0, w, h); ctx.lineJoin = 'round'; ctx.lineCap = 'round'
    // The drawn river gives way to the real one, with the parks, as the map turns geographic.
    const real = this.backdrop ? this.backdropFade * clamp((t - .35) / .65, 0, 1) : 0
    if (real > 0) this.drawBackdrop(real, z, ox, oy)
    if (real < 1) {
      const { d, g } = this.river; ctx.beginPath(); for (let i = 0; i < d.length; i += 2) { const x = mix(d[i], g[i], t) * z + ox, y = mix(d[i + 1], g[i + 1], t) * z + oy; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }
      ctx.globalAlpha = 1 - real; ctx.strokeStyle = this.css.river; ctx.lineWidth = Math.max(3, mix(2.6, 1, t) * z); ctx.stroke(); ctx.globalAlpha = 1
    }
    // track
    for (const e of this.edges) {
      const a = e.at, d = e.d, g = e.g; let vis = 0
      for (let i = 0, j = 0; j < a.length; i += 4, j += 2) {
        const x = a[j] = mix(d[i], g[i], t) * z + mix(d[i + 2], g[i + 2], t) * pitch + ox, y = a[j + 1] = mix(d[i + 1], g[i + 1], t) * z + mix(d[i + 3], g[i + 3], t) * pitch + oy
        vis |= (x > -20 ? 1 : 0) | (x < w + 20 ? 2 : 0) | (y > -20 ? 4 : 0) | (y < h + 20 ? 8 : 0)
      }
      e.w = vis === 15 ? 1 : 0
    }
    const sel = s.selectedRun, plan = new Set(s.planned), animating = s.animateRun, grow = animating ? (this.reduced.matches || !this.draw0 ? 1 : clamp((now - this.draw0) / DRAW, 0, 1)) : 1
    const path = (es: MapEdge[]) => { ctx.beginPath(); for (const e of es) { const a = e.at; ctx.moveTo(a[0], a[1]); for (let j = 2; j < a.length; j += 2) ctx.lineTo(a[j], a[j + 1]) } }
    const stroke = (es: MapEdge[], c: string, wide: number, twin: boolean, casing = 0) => {
      if (!es.length) return; path(es)
      if (casing) { ctx.strokeStyle = this.css.page; ctx.lineWidth = wide + casing; ctx.stroke() }
      ctx.strokeStyle = c; ctx.lineWidth = wide; ctx.stroke(); if (twin && wide > 2.2) { ctx.strokeStyle = this.css.page; ctx.lineWidth = wide * .34; ctx.stroke() }
    }
    const strong = new Set(this.strong().map(q => q.e))
    const lines = this.world.net.lines, groups = lines.map(l => ({ l, off: [] as MapEdge[], on: [] as MapEdge[] })), at = new Map(groups.map(q => [q.l.id, q])), back = (c: string, keep: number) => sel ? blend(c, this.css.page, keep) : c
    for (const e of this.edges) if (e.w && !strong.has(e)) { const q = at.get(e.line)!; (s.progress.edges.get(e.line)?.has(e.key) && e.run !== animating ? q.on : q.off).push(e) }
    for (const q of groups) stroke(q.off, back(this.faded(q.l.id), .72), W, q.l.mode !== 'tube')
    for (const q of groups) stroke(q.on, back(this.color(q.l.id), .6), W, q.l.mode !== 'tube')
    for (const id of plan) if (id !== sel) { // dashed outline in the line's colour, open in the middle
      const es = (this.byRun.get(id) ?? []).map(q => q.e).filter(e => e.w && !s.progress.edges.get(e.line)?.has(e.key)); if (!es.length) continue
      const c = this.color(es[0].line); path(es); ctx.lineCap = 'butt'; ctx.setLineDash([W * 1.5, W * .9]); ctx.strokeStyle = sel ? blend(c, this.css.page, .3) : c; ctx.lineWidth = W * 1.35; ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = this.css.page; ctx.lineWidth = W * .6; ctx.stroke(); ctx.lineCap = 'round'
    }
    if (strong.size && sel !== animating) { const es = [...strong]; stroke(es, this.color(es[0].line), W * 1.2, es[0].twin, 2) }
    if (animating) this.grow(animating, ease(grow), W * (sel === animating ? 1.2 : 1))
    this.stations(z, W, t, sel); this.labels(z, W)
    if (this.ghost) { const k = (now - this.ghost.t0) / 260; if (k >= 1) this.ghost = null; else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 - clamp(k, 0, 1); ctx.drawImage(this.ghost.c, 0, 0); ctx.globalAlpha = 1; this.busy = true } }
  }
  private drawBackdrop(alpha: number, z: number, ox: number, oy: number) {
    const { ctx, dpr } = this, b = this.backdrop!; ctx.save(); ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy); ctx.globalAlpha = alpha
    ctx.fillStyle = this.look.park; ctx.fill(b.park, 'evenodd'); ctx.strokeStyle = this.look.edge; ctx.lineWidth = 1.2 / z; ctx.stroke(b.boundary)
    ctx.fillStyle = ctx.strokeStyle = this.css.river; ctx.fill(b.water, 'evenodd')
    // Small rivers and canals would vanish at true width, so none is thinner than a hairline; the Thames keeps a little more.
    for (const { w, p } of b.rivers) { ctx.lineWidth = Math.max(w, (w > .4 ? 3 : 1) / z); ctx.stroke(p) }
    ctx.restore()
  }
  /** The run drawn up to a fraction of its length. */
  private grow(id: string, f: number, wide: number) {
    const { ctx } = this, es = this.byRun.get(id) ?? []; if (!es.length || f <= 0) return
    const len = es.map(({ e }) => { let n = 0; for (let j = 2; j < e.at.length; j += 2) n += Math.hypot(e.at[j] - e.at[j - 2], e.at[j + 1] - e.at[j - 1]); return n }); let left = f * len.reduce((a, b) => a + b, 0), x = 0, y = 0
    ctx.beginPath()
    for (let k = 0; k < es.length && left > 0; k++) {
      const { e, back } = es[k], n = e.n, p = (i: number) => (back ? n - 1 - i : i) * 2; x = e.at[p(0)]; y = e.at[p(0) + 1]; ctx.moveTo(x, y)
      for (let i = 1; i < n && left > 0; i++) { const X = e.at[p(i)], Y = e.at[p(i) + 1], l = Math.hypot(X - x, Y - y), u = l > left ? left / l : 1; x += (X - x) * u; y += (Y - y) * u; ctx.lineTo(x, y); left -= l }
    }
    const c = this.color(es[0].e.line); ctx.strokeStyle = this.css.page; ctx.lineWidth = wide + 3; ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = wide; ctx.stroke()
    if (es[0].e.twin && wide > 2.2) { ctx.strokeStyle = this.css.page; ctx.lineWidth = wide * .34; ctx.stroke() }
    if (f < 1) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, wide * 1.3, 0, 7); ctx.fill() }
  }
  private stations(z: number, W: number, t: number, sel: string | null) {
    const { ctx, cam, w, h, s } = this, ox = w / 2 - cam.x * z, oy = h / 2 - cam.y * z, on = this.lit(), small = clamp((z - 2.2) / 1.2, 0, 1)
    const { ring: ink } = this.look, page = this.css.page, soft = blend(ink, page, .5), link = [new Path2D(), new Path2D()], ring = [new Path2D(), new Path2D()], core = [new Path2D(), new Path2D()], ticks = new Map<string, Path2D>()
    const r = Math.max(1.9, W), rim = Math.max(1.3, W * .34), tick = clamp(1 - t * 2, 0, 1), dot = 1 - tick, dots = new Path2D(), pitch = W * PITCH
    for (const q of this.stops) {
      for (let i = 0; i < q.d.length; i += 2) { q.at[i] = mix(q.d[i], q.g[0], t) * z + ox; q.at[i + 1] = mix(q.d[i + 1], q.g[1], t) * z + oy }
      this.span(q, W); const [x0, y0, x1, y1] = q.ring, k = on && !on.has(q.id) ? 1 : 0; if (Math.max(x0, x1) < -40 || Math.min(x0, x1) > w + 40 || Math.max(y0, y1) < -40 || Math.min(y0, y1) > h + 40) continue
      if (q.big) q.rings.forEach((g, i) => {
        for (const p of [ring[k], core[k]]) { p.moveTo(g[0], g[1]); p.lineTo(g[2] + .01, g[3]) }
        if (i) { const o = q.rings[i - 1]; link[k].moveTo((o[0] + o[2]) / 2, (o[1] + o[3]) / 2); link[k].lineTo((g[0] + g[2]) / 2, (g[1] + g[3]) / 2) }
      })
      else if (small > 0) {
        const X = x0, Y = y0
        if (tick > 0) {
          const run = s.progress.stations.has(q.id) || !!on?.has(q.id), full = this.color(q.line), c = run ? full : blend(full, page, k ? .42 : .6), a = W * .3, l = W * (.5 + .72 * tick)
          let p = ticks.get(k && run ? blend(full, page, .6) : c); if (!p) ticks.set(k && run ? blend(full, page, .6) : c, p = new Path2D())
          p.moveTo(X + q.tick[0] * a, Y + q.tick[1] * a); p.lineTo(X + q.tick[0] * l, Y + q.tick[1] * l)
        }
        if (dot > 0) { const a = W * .27 * dot; dots.moveTo(X + a, Y); dots.arc(X, Y, a, 0, 7) }
      }
    }
    ctx.globalAlpha = small; ctx.lineCap = 'butt'; ctx.lineWidth = Math.max(1.2, W * .62); for (const [c, p] of ticks) { ctx.strokeStyle = c; ctx.stroke(p) }
    if (dot > 0) { ctx.fillStyle = page; ctx.fill(dots) } ctx.globalAlpha = 1; ctx.lineCap = 'round'
    for (const k of [1, 0]) { ctx.strokeStyle = k ? soft : ink; ctx.lineWidth = rim * 1.25; ctx.stroke(link[k]); ctx.lineWidth = r * 2; ctx.stroke(ring[k]); ctx.strokeStyle = page; ctx.lineWidth = r * 2 - rim * 2; ctx.stroke(core[k]) }
    const q = s.selectedStation && this.stop.get(s.selectedStation)
    if (q) { ctx.beginPath(); for (const g of q.rings) { ctx.moveTo(g[0], g[1]); ctx.lineTo(g[2] + .01, g[3]) } for (const [wide, c] of [[r * 2 + 10, ink], [r * 2 + 6, this.css.focus], [r * 2 - 2, ink]] as const) { ctx.lineWidth = Math.max(2, wide); ctx.strokeStyle = c; ctx.stroke() } }
  }
  /** Where a station's rings lie on screen: one, or several joined by a link if it stops at places well apart. */
  private span(q: Stop, W: number) {
    const lanes = q.ends.map(({ e, i, pin }) => ({ pin, p: [e.at[i * 2], e.at[i * 2 + 1]] })); if (!q.big) { const [x, y] = lanes[0].p; q.ring = [x, y, x, y]; q.rings = [q.ring]; return }
    const groups: number[][] = []
    for (let i = 0; i < q.at.length; i += 2) { const last = groups.at(-1), k = last && last[last.length - 1] * 2; if (last && k !== undefined && Math.hypot(q.at[i] - q.at[k], q.at[i + 1] - q.at[k + 1]) <= W * 1.6) last.push(i / 2); else groups.push([i / 2]) }
    q.rings = groups.flatMap(g => { const pts = lanes.filter(l => g.includes(l.pin)).map(l => l.p); return pts.length ? [across(pts, W)] : [] })
    const a = q.rings[0], b = q.rings[q.rings.length - 1]; q.ring = [a[0], a[1], b[2], b[3]]
  }
  private width = (t: string) => { let v = this.widths.get(t); if (v === undefined) { this.ctx.font = `500 100px ${FONT}`; v = this.ctx.measureText(t).width / 100; this.widths.set(t, v) } return v }
  private shape(name: string, side: string): Shape {
    const k = name + '|' + side; let f = this.shapes.get(k); if (f) return f
    const at = (size: number, gap: number) => { const l = labelLayout(name, side, 0, 0, size, gap, t => this.width(t) * size); return { l, v: [l.x, ...l.box, ...l.ys] } }
    const o = at(0, 0), g = at(0, 1), z = at(1, 0), less = (v: number[]) => v.map((q, i) => q - o.v[i])
    f = { lines: o.l.lines, align: o.l.anchor === 'middle' ? 'center' : o.l.anchor === 'end' ? 'right' : 'left', nudge: o.v, gap: less(g.v), size: less(z.v) }; this.shapes.set(k, f); return f
  }
  /** x, box and baselines on screen. */
  private put(q: Stop, f: Shape, size: number, gap: number, geo: number): number[] {
    const z = this.cam.z, i = q.pin[geo] * 2, X = q.at[i], Y = q.at[i + 1]
    return f.nudge.map((n, k) => n * z + f.gap[k] * gap + f.size[k] * size + (k < 2 ? X : k === 2 || k > 4 ? Y : 0))
  }
  private textSize(z: number) { return clamp(z * TEXT, 10.5, 19) }
  private gap(q: Stop, z: number, W: number, solved: boolean, geo: number) { const g = (q.big ? 1.25 : 1) * z; return solved ? g : Math.max(q.big ? W * .95 + 3 : (geo ? W * .5 : W * 1.15) + 3, Math.min(g, 20) * (geo ? .9 : 1)) }
  /** How far inside the clear part of the map a box is. Negative if the panel, the screen edge or the buttons would cut it. */
  private room(b: Box) {
    const i = this.s.inset, right = b[0] + b[2], low = b[1] + b[3], d = Math.min(b[0] - i.left, this.w - right, b[1], this.h - (i.bottom > 60 ? i.bottom : 0) - low); if (!this.s.interactive) return d
    const x = this.w - i.right - 56, y = this.h - i.bottom - 12 - (innerWidth < 760 ? 44 : 132); return Math.min(d, Math.max(x - right, b[0] - x - 44, y - low, b[1] - (this.h - i.bottom - 12)))
  }
  /** Draws the names. Which ones, and on which side, is settled in choose(); between choices they only follow their stations, so nothing pops while the map moves. */
  private labels(z: number, W: number) {
    this.shown = []; const { ctx, cam, dpr } = this, geo = this.t > .5 ? 1 : 0, c = this.choice
    if (!this.morph) {
      if (this.names.size && c?.geo !== geo && this.labelFade === 0) this.names.clear()
      const far = !c || c.geo !== geo || (this.moving ? Math.abs(Math.log(z / c.z)) > .3 || Math.abs(cam.x - c.x) * z > this.w * .3 || Math.abs(cam.y - c.y) * z > this.h * .3 : !c.rest || c.x !== cam.x || c.y !== cam.y || c.z !== z)
      if (far) this.choose(z, W, geo)
    }
    if (this.labelFade <= 0) return
    const melt = Math.exp(-this.dt / 70), step = this.reduced.matches ? 1 : this.dt / 170, full = this.textSize(z)
    ctx.font = `500 16px ${FONT}`; ctx.textRendering = 'geometricPrecision'; ctx.fillStyle = this.look.text
    for (const [key, n] of this.names) {
      n.ds = Math.abs(n.ds) < .02 ? 0 : n.ds * melt; n.dg = Math.abs(n.dg) < .05 ? 0 : n.dg * melt
      // zooming out, text shrinks with the map until names are chosen again, so they never run into each other
      const base = Math.min(full, this.textSize(n.zoom) * z / n.zoom), size = base + n.ds, f = this.shape(n.q.name, n.side), v = this.put(n.q, f, size, this.gap(n.q, z, W, n.solved, geo) * (n.solved ? 1 : base / full) + n.dg, geo)
      const box = v.slice(1, 5) as Box, room = this.room(box), goal = n.wanted && room >= 4 ? n.on ? 1 : .5 : 0
      n.alpha = n.alpha < goal ? Math.min(goal, n.alpha + step) : Math.max(goal, n.alpha - step)
      if (n.alpha !== goal || n.ds || n.dg) this.busy = true
      if (!n.wanted && n.alpha === 0) { this.names.delete(key); continue }
      const alpha = n.alpha * this.labelFade * clamp(1 + room / 12, 0, 1); if (alpha <= 0) continue
      if (n.wanted) this.shown.push({ id: n.q.id, box })
      ctx.globalAlpha = alpha; ctx.textAlign = f.align; const k = size / 16 * dpr
      f.lines.forEach((t, i) => { const y = v[5 + i] * dpr; ctx.setTransform(k, 0, 0, k, v[0] * dpr, this.moving || n.ds ? y : Math.round(y)); ctx.fillText(t, 0, 0) })
    }
    ctx.globalAlpha = 1; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  private choose(z: number, W: number, geo: number) {
    const { w, h, s } = this, on = this.lit(), size = this.textSize(z), grid = new Map<number, Box[]>(), next = new Set<string>(), first = !this.names.size
    const hit = (b: Box, add: boolean, pad = 1) => { for (let x = Math.floor((b[0] - pad) / 64); x <= Math.floor((b[0] + b[2] + pad) / 64); x++) for (let y = Math.floor((b[1] - pad) / 64); y <= Math.floor((b[1] + b[3] + pad) / 64); y++) { const k = x * 4096 + y, c = grid.get(k); if (add) c ? c.push(b) : grid.set(k, [b]); else if (c?.some(q => b[0] < q[0] + q[2] + pad && b[0] + b[2] + pad > q[0] && b[1] < q[1] + q[3] && b[1] + b[3] > q[1])) return true } return false }
    // a label may not cover another interchange
    for (const q of this.stops) if (q.big) for (const [x0, y0, x1, y1] of q.rings) { if (Math.max(x0, x1) < -w || Math.min(x0, x1) > w * 2 || Math.max(y0, y1) < -h || Math.min(y0, y1) > h * 2) continue; const r = W * .85, m = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / r) || 1; for (let i = 0; i <= m; i++) hit([mix(x0, x1, i / m) - r, mix(y0, y1, i / m) - r, r * 2, r * 2], true) }
    // The drawn positions are solved for the diagram at reading size. Elsewhere text looks for the side with least track under it.
    const free = geo === 1 || z < 9, track = free ? this.trackCells(z) : null, ox = w / 2 - this.cam.x * z, oy = h / 2 - this.cam.y * z
    const cover = (b: Box) => { let n = 0, all = 0; for (let x = Math.floor((b[0] - ox) / CELL); x <= Math.floor((b[0] + b[2] - ox) / CELL); x++) for (let y = Math.floor((b[1] - oy) / CELL); y <= Math.floor((b[1] + b[3] - oy) / CELL); y++) { all++; if (track!.has((x + 8192) * 16384 + y + 8192)) n++ } return n / all }
    const held = new Map<string, string>(); if (this.moving) for (const n of this.names.values()) if (n.wanted) held.set(n.q.id, n.side)
    const score = (q: Stop) => q.rank + (q.id === s.selectedStation ? 1000 : 0) + (on?.has(q.id) ? 200 : 0) + (held.has(q.id) ? 1.5 : 0)
    // a margin all round, so names are ready before a pan brings them in
    const list = this.stops.filter(q => q.at[0] > -w * .3 && q.at[0] < w * 1.3 && q.at[1] > -h * .3 && q.at[1] < h * 1.3 && (!on || on.has(q.id) || z > 7)).map(q => [score(q), q] as const).sort((a, b) => b[0] - a[0])
    const most = z < 2.4 ? 14 : z < 3.6 ? 26 : 420
    for (const [, q] of list) {
      const must = !!on?.has(q.id) || q.id === s.selectedStation; if (next.size >= most && !must) break
      if (z < 7.6 && !must && !q.big && q.rank < 15) continue
      const gap = this.gap(q, z, W, !free, geo), own = q.side[geo]; let side = own
      if (free) {
        let best: Box | null = null, cost = Infinity, under = 0
        for (const a of [own, ...SIDES]) {
          const v = this.put(q, this.shape(q.name, a), size, gap, geo), b: Box = [v[1], v[2] + size * .1, v[3], v[4] - size * .2]; if (hit(b, false)) continue
          const u = cover(b), c = u + (a === own ? 0 : .15) - (held.get(q.id) === a ? .15 : 0) + (this.room(b) < 4 ? .5 : 0)
          if (c < cost) { cost = c; under = u; best = b; side = a }
        }
        if (!best || under > (must ? 1 : q.rank > 15 ? .5 : .25)) continue
        hit(best, true)
      }
      const key = q.id + '|' + side, old = this.names.get(key); next.add(key)
      if (old) {
        // carry on from the size and gap it has now
        const full = this.textSize(z), was = Math.min(full, this.textSize(old.zoom) * z / old.zoom), g = this.gap(q, z, W, old.solved, geo) * (old.solved ? 1 : was / full)
        old.ds += was - size; old.dg += g - gap; old.zoom = z; old.solved = !free; old.on = !on || on.has(q.id); old.wanted = true
      } else this.names.set(key, { q, side, solved: !free, on: !on || on.has(q.id), wanted: true, alpha: first ? 1 : 0, zoom: z, ds: 0, dg: 0 })
    }
    for (const [k, n] of this.names) if (!next.has(k)) n.wanted = false
    this.choice = { ...this.cam, rest: !this.moving, geo }
  }
  /** Cells of a coarse grid with track in them. The grid is fixed to the map, so panning does not move labels from side to side. */
  private trackCells(z: number) {
    const cells = new Set<number>(), ox = this.w / 2 - this.cam.x * z, oy = this.h / 2 - this.cam.y * z
    for (const e of this.edges) if (e.w) for (let j = 2, a = e.at; j < a.length; j += 2) {
      const x0 = a[j - 2] - ox, y0 = a[j - 1] - oy, dx = a[j] - ox - x0, dy = a[j + 1] - oy - y0, m = Math.min(400, Math.ceil(Math.hypot(dx, dy) / (CELL * .7))) || 1
      for (let k = 0; k <= m; k++) cells.add((Math.floor((x0 + dx * k / m) / CELL) + 8192) * 16384 + Math.floor((y0 + dy * k / m) / CELL) + 8192)
    }
    return cells
  }
}

const CELL = 6, SIDES = ['e', 'w', 'n', 's', 'ne', 'se', 'nw', 'sw']
/** A ring just long enough to cover every lane given, a plain circle when that is wide enough. */
function across(pts: number[][], W: number): Seg {
  let a = pts[0], b = a, far = 0; for (const p of pts) for (const o of pts) { const d = Math.hypot(o[0] - p[0], o[1] - p[1]); if (d > far) { far = d; a = p; b = o } }
  if (far < .5) return [a[0], a[1], a[0], a[1]]
  const ux = (b[0] - a[0]) / far, uy = (b[1] - a[1]) / far, off = pts.map(p => (p[1] - a[1]) * ux - (p[0] - a[0]) * uy)
  // the cap is wider than a lane, so it can stop half a lane short and still cover the outermost one
  const lo = Math.min(W / 2, far / 2), hi = far - lo, v = (Math.min(...off) + Math.max(...off)) / 2
  return [a[0] + ux * lo - uy * v, a[1] + uy * lo + ux * v, a[0] + ux * hi - uy * v, a[1] + uy * hi + ux * v]
}
function segment(x: number, y: number, ax: number, ay: number, bx: number, by: number) { const dx = bx - ax, dy = by - ay, t = dx || dy ? clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1) : 0; return Math.hypot(x - ax - dx * t, y - ay - dy * t) }
function rgb(c: string): number[] {
  if (c[0] === '#') { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255] }
  const m = c.match(/[\d.]+/g)!.map(Number); return c.startsWith('color(') ? m.slice(0, 3).map(v => v * 255) : m.slice(0, 3)
}
const lum = (p: number[]) => (p[0] * .299 + p[1] * .587 + p[2] * .114) / 255
/** `a` mixed into `b`: keep is how much of a stays. Solid colours, so overlapping strokes never show. */
const blend = (a: string, b: string, keep: number) => { const p = rgb(a), q = rgb(b); return `rgb(${p.map((v, i) => Math.round(mix(q[i], v, keep))).join()})` }
