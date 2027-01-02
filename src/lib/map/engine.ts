// Draws the map on a canvas and handles touch. All geometry is ready before the first frame: a frame only blends two sets of points.
// Switching between the diagram and the real map is worked out in morph.ts: the middle of the clear part of the map stays put and the rest changes round it.
import type { World } from '../data'
import { edgeKey, type Progress } from '../progress'
import { buildEdges, buildRiver, labelLayout, parseSide, project, KM, type Edge, type Schematic } from './geometry'
import { arcAxis, Morph, Warp, alongRiver, densify, ramp, type Cam, type View } from './morph'

export interface State {
  progress: Progress; view: 'diagram' | 'geographic'; selectedRun: string | null; selectedStation: string | null; planned: string[]
  inset: { top: number; right: number; bottom: number; left: number }; interactive: boolean; animateRun: string | null
  /** Station indices of the stretch of the selected run to colour. The rest of it stays as faint as other track. */
  part: [number, number] | null
}
interface MapEdge extends Edge { key: string; run: string; twin: boolean; at: Float32Array; w: number }
type Hit = { station?: string; run?: string }
/** A finger on the map: where it is, where it was when the fingers on the map last changed (x0, y0), and when it landed. `far` is the furthest it has been from there. */
interface Finger { x: number; y: number; x0: number; y0: number; t: number; far: number; tap: boolean; h: Hit | null }
interface Stop { id: string; name: string; d: number[]; g: [number, number]; side: [string, string]; pin: [number, number]; big: boolean; /** An ordinary stop on track several lines share: a tick on the diagram, not a ring. */ plain: boolean; rank: number; tick: [number, number]; at: number[]; line: string; ends: { e: MapEdge; i: number; pin: number }[]; /** Where a line stops for good at a tick, and where each line lies, on screen. */ stub: { e: MapEdge; i: number }[]; lanes: number[][]; rings: Seg[]; ring: Seg; /** An end of the open run: a circle of its own, whatever it has otherwise. */ end: boolean; /** How far towards the real map it is, 0 to 1. */ k: number }
type Box = [number, number, number, number]
type Seg = [number, number, number, number]
/** A name's place as sums of three parts: nudge x zoom, gap, and text size. Order: x, box (x, y, w, h), then a baseline per line. */
interface Shape { lines: string[]; align: CanvasTextAlign; nudge: number[]; gap: number[]; size: number[]; pin: number }
/** One place a name could go, moved by dx, dy text sizes. The rest is found out when asked for: whether it is good, what it touches, and whether it is at all nearest to its own station. */
type Mark = [number, number, number]
/** Whether a name reads as its own station's, and the marks about a station: its own, and those it must be told from. */
interface Near { (b: Box, q: Stop, just?: boolean, faint?: boolean): boolean; about(q: Stop, r: number): [Mark[], Mark[]] }
interface Left { cam: Cam; geo: number; w: number; h: number; spots: Map<string, string>; /** Some names were still being looked for. */ part: boolean }
/** Finds places for a few more names. */
type Later = () => [Stop, string][]
interface Spot { /** Looked for all round the mark, when no usual place would do. */ fine?: boolean; side: string; dx: number; dy: number; b: Box; c: number; ok?: boolean; clean?: boolean; on?: number; just?: boolean }
/** A name on the map. `zoom` is where it was chosen; ds and dg are what is left of a change of size and gap, melting away. */
interface Name { q: Stop; side: string; solved: boolean; on: boolean; wanted: boolean; alpha: number; /** Its letters lie on track, which gives way to them. */ clear: boolean; /** How far it has given way, 0 to 1. */ halo: number; zoom: number; ds: number; dg: number; /** What is left of a slide to a new place, in px. */ dx: number; dy: number; lean: number; /** Between the two drawings: shown in the one being left, and its size and gap in that one (a) and in the one ahead (b). */ from: boolean; a?: number[]; b?: number[] }

/** A name ready to draw. */
interface Text { /** Its station is still to be run to. */ todo: boolean; alpha: number; size: number; f: Shape; v: number[]; still: boolean; halo: number; lean: number }

/** Real London, already projected to map units. Widths are in map units too. */
interface Backdrop { park: Path2D; water: Path2D; boundary: Path2D; rivers: { w: number; p: Path2D }[]; soft: Soft[] }
/** A shape of the real map with its points in both drawings, so it can be drawn part way between. `c` is its middle: diagram x, y, then real x, y. */
interface Soft { kind: 'park' | 'boundary' | 'water' | 'river'; thames: boolean; w: number; rings: { d: Float32Array; g: Float32Array }[]; c: number[] }
interface Geo { features: { properties: { kind: string; width?: number; name?: string }; geometry: { type: string; coordinates: any } }[] }

/** The real map goes closer than the diagram, as its middle is packed far tighter. Its track stops growing where the diagram stops, so there is ever more room beside it. */
const DRAW = 2400, MAX_Z = 24, REAL_Z = 48
/** From here in, a name on the real map with nowhere else to go may lie on track nobody has run. */
const LAST_Z = 18
/** Real London, ready to draw. It is the same for every map, so it is made once. */
let london: Backdrop | null = null
/** Touch. A drag starts after SLOP px; a quick press that rolls no further than ROLL is still a tap. A tap waits DOUBLE ms for a second one. A flick dies away over GLIDE ms. */
const SLOP = 6, ROLL = 14, DOUBLE = 240, GLIDE = 325
// Sizes in map units, the ones the label solver in tools/schematic works with.
const TRACK = .74, PITCH = 1.05, TEXT = 1.12
// Width of a station's mark, in line widths.
const BAR = .62
// How far the marker on an open station reaches past its circle, in px.
const MARK = 5
/** How much wider track is once it has been run. */
const DONE = 1.3
const FONT = '"Google Sans", system-ui, sans-serif'
const LOOK = {
  light: { text: '#1b2350', ring: '#16181d', park: '#e2f1dd', edge: '#dcdfe5', faint: .26 },
  dark: { text: '#e9ecf4', ring: '#f3f4f6', park: '#1c2b22', edge: '#2c3039', faint: .36 },
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** The width of a line, from the zoom of each drawing and how far towards the real map it is. */
const thick = (zd: number, zg: number, t: number) => mix(Math.max(Math.min(zd, MAX_Z) * TRACK, 1.7), Math.max(Math.min(zg, MAX_Z) * TRACK, 1.7) * .85, t)
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const ease = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
// Named first when there is little room: the places people steer by.
const LANDMARKS = new Set('kings-cross-st-pancras waterloo bank oxford-circus stratford paddington victoria london-bridge liverpool-street canary-wharf hammersmith brixton wimbledon richmond clapham-junction heathrow-terminals-2-and-3 epping reading shenfield morden stanmore edgware high-barnet cockfosters uxbridge amersham chesham watford-junction cheshunt chingford walthamstow-central upminster barking lewisham abbey-wood west-croydon crystal-palace ealing-broadway harrow-on-the-hill west-ruislip romford finsbury-park highbury-and-islington camden-town baker-street green-park earls-court willesden-junction canada-water whitechapel euston westminster'.split(' '))

// The interchanges looked for most, placed before all others.
const FIRST = new Set('oxford-circus kings-cross-st-pancras waterloo bank westminster victoria paddington stratford embankment south-kensington liverpool-street london-bridge euston green-park'.split(' '))

export class MapEngine {
  private ctx: CanvasRenderingContext2D; private edges: MapEdge[]; private byRun = new Map<string, { e: MapEdge; back: boolean }[]>(); private stops: Stop[]; private stop = new Map<string, Stop>()
  private river: { d: Float32Array; g: Float32Array }; private backdrop: Backdrop | null = null; private backdropFade = 0; private making: Generator<void, Backdrop> | null = null; private bounds: { d: Box; g: Box }; private core: { d: number[]; g: number[] }
  private cam: Cam = { x: 85, y: 52, z: 5 }; private w = 0; private h = 0; private dpr = 1
  private t = 0; private mo!: Morph; private retitle = false; private titled = false; private pr = { zd: 1, xd0: 0, yd0: 0, zg: 1, xg0: 0, yg0: 0 }; private lz = 1
  private fly: { t0: number; ms: number; a: Cam; b: Cam } | null = null; private vel = { x: 0, y: 0 }; private draw0 = 0; private labelFade = 1
  private raf = 0; private dirty = true; private dead = false; private off: (() => void)[] = []
  private css = {} as Record<'page' | 'ink' | 'unrun' | 'river' | 'northern', string>; private dark = false; private tint = new Map<string, string>()
  private widths = new Map<string, number>(); private shown: { id: string; box: Box }[] = []; private shapes = new Map<string, Shape>(); private names = new Map<string, Name>(); private choice: (Cam & { rest: boolean; geo: number }) | null = null; private busy = false; private dt = 16
  /** The places looked at for names well inside the screen. They stay true while the map is only moved about. */
  /** Somebody is panning or pinching, or has just stopped: names keep their places where they can. */
  private own = false
  /** Where that left the names. Coming back to the same view finds them there; any other view chooses afresh, so it is always the same. */
  private left: Left | null = null; private later: Later | null = null
  /** The names just settled whose letters lie on track. */
  private crossed = new Set<string>()
  private tried = { key: '', at: new Map<Stop, { x: number; y: number; l: Spot[] }>() }
  private ghost: { c: HTMLCanvasElement; t0: number } | null = null; private before: { cam: Cam; home: 'centre' | 'fit' | 'free'; view: State['view']; left: Left | null } | null = null; private moving = false; private wheelEnd = 0; private wheelTimer = 0
  private ptr = new Map<number, Finger>(); /** The finger the map follows, once it has moved. */ private lead: Finger | null = null; private pinch = false; private trail: { x: number; y: number; t: number }[] = []; private tapped: (Hit & { t: number }) | null = null; private opened = -1e9; private lastTap = { t: 0, x: 0, y: 0 }; private tapTimer = 0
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
      const rank = (FIRST.has(st.id) ? st.id === 'oxford-circus' ? 40 : 30 : LANDMARKS.has(st.id) ? 20 : 0) + st.lines.length * 2 + (ends.has(st.id) ? 4 : 0)
      return { id: st.id, name: st.name, d: m.p, g: project(st.lon, st.lat), side: [m.d, m.g], pin: [a.pin, 0], big: st.lines.length > 1 || m.p.length > 2 || (degree.get(st.id) ?? 0) > 2, plain: !!m.plain, rank, tick, at: m.p.map(() => 0), line: e.line, ends: this.edges.flatMap(e => e.a === st.id ? [{ e, i: 0, pin: near(m.p, e, 0) }] : e.b === st.id ? [{ e, i: e.n - 1, pin: near(m.p, e, e.n - 1) }] : []), stub: [], lanes: [], rings: [], ring: [0, 0, 0, 0], end: false, k: 0 }
    })
    for (const q of this.stops) if (!q.big || q.plain) q.stub = q.ends.filter(({ e }) => q.ends.filter(o => o.e.line === e.line).length === 1)
    for (const q of this.stops) this.stop.set(q.id, q)
    this.river = buildRiver(sch)
    const span = (f: (q: Stop) => number[]): Box => { const p = this.stops.flatMap(f), x = p.filter((_, i) => i % 2 === 0), y = p.filter((_, i) => i % 2); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] }
    this.bounds = { d: span(q => q.d), g: span(q => q.g) }
    const hubs = this.stops.filter(q => world.station.get(q.id)!.lines.length > 2), middle = (f: (q: Stop) => number[]) => [0, 1].map(k => hubs.reduce((n, q) => n + f(q)[k], 0) / hubs.length); this.core = { d: middle(q => q.d), g: middle(q => q.g) }; this.core.d[0] += 3; this.core.d[1] += 17     // a little south, so that Waterloo and the river are in sight on a phone
    this.t = s.view === 'diagram' ? 0 : 1; this.mo = new Morph(Warp.from(this.edges), this.t as View); if (s.animateRun) this.draw0 = performance.now() + 350
    this.theme(); this.listen(); this.resize(); document.fonts?.load(`500 12px ${FONT}`).then(() => { this.widths.clear(); this.shapes.clear(); this.tried.key = ''; this.names.clear(); this.choice = null; this.wake() })
  }
  /** Hand over public/data/london.json once it has loaded. It is made ready a few milliseconds at a time, so a tap never waits for it; after that each frame only strokes ready-made paths. */
  setBackdrop(data: Geo) {
    if (this.backdrop || this.making) return
    const show = (b: Backdrop) => { this.backdrop = b; if (!this.mo.p) this.backdropFade = 1; this.wake() }
    if (london) { show(london); return }
    const work = this.making = this.prepare(data)
    const some = () => {
      if (this.dead) return
      // A finger on the map comes first, unless the real map is what they are waiting for.
      const wanted = this.mo.target === 1, until = performance.now() + (wanted ? 9 : 5)
      if (wanted || !this.ptr.size) do { const r = work.next(); if (r.done) { this.making = null; show(london = r.value); return } } while (performance.now() < until)
      setTimeout(some, 4)
    }
    some()
  }
  /** Pauses often, so the work can be spread out. */
  private *prepare(data: Geo): Generator<void, Backdrop> {
    const b: Backdrop = { park: new Path2D(), water: new Path2D(), boundary: new Path2D(), rivers: [], soft: [] }, rivers = new Map<number, Path2D>()
    const add = (p: Path2D, c: any, closed: boolean) => {
      if (typeof c[0][0] !== 'number') { for (const q of c) add(p, q, closed); return }
      c.forEach((q: number[], i: number) => { const [x, y] = project(q[0], q[1]); i ? p.lineTo(x, y) : p.moveTo(x, y) }); if (closed) p.closePath()
    }
    // For the move between drawings every shape also gets a place on the diagram: the Thames along the drawn river, the rest wherever the stations round it go.
    const warp = Warp.from(this.edges, 1e9, this.river, 4), order = ['park', 'boundary', 'water', 'river']
    const rings = (c: any): number[][] => typeof c[0][0] === 'number' ? [c.flatMap((q: number[]) => project(q[0], q[1]))] : c.flatMap(rings)
    for (const { properties: { kind, width, name }, geometry: g } of data.features) {
      const w = width ?? 10, line = !(kind === 'park' || kind === 'water' || kind === 'boundary'), thames = line && w > 100
      if (!line) add(b[kind], g.coordinates, true); else { if (!rivers.has(w)) rivers.set(w, new Path2D()); add(rivers.get(w)!, g.coordinates, false) }
      const rs: Soft['rings'] = []
      for (const p of rings(g.coordinates)) {
        const q = densify(p, thames ? .6 : 3), d = new Float32Array(q.length)
        for (let i = 0; i < q.length; i += 2) {
          if (thames) { if (i % 64 === 0) { d.set(alongRiver(this.river, q.slice(i, i + 64)), i); yield } }
          else { const r = warp.at(q[i], q[i + 1], 0, 1.5); d[i] = r.x; d[i + 1] = r.y; if (i % 16 === 0) yield }
        }
        rs.push({ d, g: Float32Array.from(q) })
      }
      const mid = (a: Float32Array, o: number) => { let v = 0; for (let i = o; i < a.length; i += 2) v += a[i]; return v / (a.length / 2) }
      b.soft.push({ kind: (line ? 'river' : kind) as Soft['kind'], thames, w: w / 1000 * KM, rings: rs, c: [mid(rs[0].d, 0), mid(rs[0].d, 1), mid(rs[0].g, 0), mid(rs[0].g, 1)] })
    }
    b.soft.sort((p, q) => order.indexOf(p.kind) - order.indexOf(q.kind))
    b.rivers = [...rivers].map(([w, p]) => ({ w: w / 1000 * KM, p })); return b
  }
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); clearTimeout(this.tapTimer); clearTimeout(this.wheelTimer); this.off.forEach(f => f()) }

  update(s: State) {
    const o = this.s, open = s.selectedRun ?? s.selectedStation, was = o.selectedRun ?? o.selectedStation; this.s = s; this.choice = null; this.tried.key = ''
    if (open && !was) this.before = { cam: { ...(this.fly?.b ?? this.cam) }, home: this.home, view: o.view, left: this.left }
    const inset = (['top', 'right', 'bottom', 'left'] as const).some(k => o.inset[k] !== s.inset[k])
    if (s.animateRun !== o.animateRun && s.animateRun) this.draw0 = performance.now() + 350
    if (s.view !== o.view) {
      // The middle of the clear part of the map stays where it is, at the size it is, and the rest changes round it. Nothing is refitted.
      // The explicit map switch shows how the lines correspond, even with Reduce Motion.
      // Automatic camera moves still honour the system preference.
      const still = !this.w, mid = this.mo.moving
      this.fly = null; this.vel = { x: 0, y: 0 }; this.own = false
      this.cam = this.mo.turn(s.view === 'diagram' ? 0 : 1, this.cam, this.pivot(), this.reach(), z => this.clampZ(z))
      if (still) this.mo.finish(); else if (mid) for (const n of this.names.values()) [n.from, n.wanted, n.a, n.b] = [n.wanted, n.from, n.b, n.a]; else this.retitle = true
      if (this.w && this.home !== 'free') this.setHome('free')
    } else if (was && !open) this.restore()
    else if (s.selectedStation && (s.selectedStation !== o.selectedStation || inset)) this.reveal(s.selectedStation)
    else if (s.selectedRun !== o.selectedRun || (s.selectedRun && inset)) { if (s.selectedRun) this.go(this.runCam(this.s.selectedRun!)); else if (this.home !== 'free') this.go(this.homeCam()) }
    else if (inset && this.home !== 'free') this.go(this.homeCam())
    this.wake()
  }

  /** Closing a run or a station puts the map back as it was before, wherever it has been moved since. */
  private restore() {
    const b = this.before, v = this.s.view; this.before = null; if (b) this.left = b.left
    if (!b) { this.setHome('centre'); this.go(this.homeCam()) }
    else if (b.view !== v) { this.setHome('free'); this.go(this.mo.across(b.cam, v === 'diagram' ? 0 : 1, this.pivot(), this.reach(), z => this.clampZ(z))) }
    else { this.setHome(b.home); this.go(b.home === 'free' ? b.cam : this.homeCam()) }
  }
  /** For people who ask for less motion: the old picture fades out over the new one, in place of a glide. */
  private crossfade() {
    const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height; if (!c.width || !c.height) return
    c.getContext('2d')!.drawImage(this.canvas, 0, 0); this.ghost = { c, t0: performance.now() }
  }

  // ---- camera
  /** The middle of the clear part of the map, from the middle of the canvas, and how far the clear part reaches from it. */
  private pivot() { const a = this.area(); return { x: a.cx - this.w / 2, y: a.cy - this.h / 2 } }
  private reach() { const a = this.area(); return Math.min(a.w, a.h) / 2 }
  private area() { const i = this.s.inset, w = Math.max(80, this.w - i.left - i.right), h = Math.max(80, this.h - i.top - i.bottom); return { w, h, cx: i.left + w / 2, cy: i.top + h / 2 } }
  /** Camera that puts a world box inside the clear part of the map. */
  private fitBox(b: Box, pad: number, max = 14, a = this.area()): Cam {
    const z = Math.min((a.w - pad * 2) / Math.max(1, b[2] - b[0]), (a.h - pad * 2) / Math.max(1, b[3] - b[1]), max), zz = Math.max(z, .3)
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
    const a = this.area(), pad = Math.min(64, a.w * .13, a.h * .16), over = this.over(), far = BUTTON + 12
    // As large as it goes without the line passing under a button: the whole clear part of the map, or that less a strip along one or two sides.
    const clear = (c: Cam) => !(this.byRun.get(id) ?? []).some(({ e }) => { for (let i = 1; i < e.n; i++) { const [ax, ay, bx, by] = [e[v][i * 4 - 4], e[v][i * 4 - 3], e[v][i * 4], e[v][i * 4 + 1]], n = Math.ceil(Math.hypot(bx - ax, by - ay) * c.z / 8) || 1; for (let k = 0; k <= n; k++) { const x = (mix(ax, bx, k / n) - c.x) * c.z + this.w / 2, y = (mix(ay, by, k / n) - c.y) * c.z + this.h / 2; if (over.some(o => x > o[0] - 10 && x < o[0] + o[2] + 10 && y > o[1] - 10 && y < o[1] + o[3] + 10)) return true } } return false })
    const cams = [[0, 0, 0], [0, 0, 1], [0, 1, 0], [1, 0, 0], [1, 0, 1], [1, 1, 0], [0, 1, 1]].map(([t, x, y]) => { const w = a.w - x * far, h = a.h - (t + y) * far; return this.fitBox(b, pad, 14, { w, h, cx: a.cx - x * far / 2, cy: a.cy + (t - y) * far / 2 }) })
    return cams.filter(clear).sort((p, q) => q.z - p.z)[0] ?? cams[0]
  }
  /** The buttons that float over the map: the switch between the drawings, and the zoom buttons. */
  private over(): Box[] {
    if (!this.s.interactive) return []; const i = this.s.inset, phone = innerWidth < 760, edge = phone ? 10 : 16, tall = phone ? BUTTON : BUTTON * 3
    return [[this.w - edge - 236, edge, 236, 52], [this.w - i.right - 12 - BUTTON, this.h - i.bottom - 12 - tall, BUTTON, tall]]
  }
  /** The stations and track of the selected run that are drawn at full strength. */
  private lit(): Set<string> | null { const run = this.world.run.get(this.s.selectedRun ?? ''), p = this.s.part; return !this.s.selectedRun ? null : new Set(p ? run?.stations.slice(Math.min(...p), Math.max(...p) + 1) : run?.stations) }
  /** The two ends of the open run, or of the part of it that is lit. */
  private tips(): string[] { const st = this.world.run.get(this.s.selectedRun ?? '')?.stations, p = this.s.part, at = (i: number) => st![clamp(i, 0, st!.length - 1)]; return st ? [at(p ? Math.min(...p) : 0), at(p ? Math.max(...p) : 1e9)] : [] }
  private strong() {
    const run = this.world.run.get(this.s.selectedRun ?? ''), es = this.byRun.get(this.s.selectedRun ?? '') ?? [], p = this.s.part; if (!run || !p) return es
    const keys = new Set<string>(); for (let i = Math.min(...p); i < Math.max(...p) && i + 1 < run.stations.length; i++) keys.add(edgeKey(run.stations[i], run.stations[i + 1]))
    return es.filter(q => keys.has(q.e.key))
  }
  private clampZ(z: number) { return clamp(z, Math.min(this.fitCam().z * .8, 4), this.s.view === 'diagram' ? MAX_Z : REAL_Z) }
  private go(b: Cam, ms = 700) { this.own = false; this.vel = { x: 0, y: 0 }; if (this.reduced.matches || !this.w) { if (ms > 250) this.crossfade(); this.cam = { ...b }; this.fly = null } else this.fly = { t0: performance.now(), ms, a: { ...this.cam }, b }; this.wake() }
  private static between(a: Cam, b: Cam, t: number): Cam { const z = a.z * (b.z / a.z) ** t, k = Math.abs(b.z - a.z) < 1e-6 ? t : (1 / a.z - 1 / z) / (1 / a.z - 1 / b.z); return { z, x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) } }
  private setHome(h: typeof this.home) { this.home = h; this.on.fit(h === 'fit') }
  toggleFit() { this.setHome(this.home === 'fit' ? 'centre' : 'fit'); this.go(this.homeCam()) }
  zoomBy(f: number) { const a = this.area(); this.setHome('free'); const from = this.fly?.b ?? this.cam, z = this.clampZ(from.z * f), ox = a.cx - this.w / 2, oy = a.cy - this.h / 2; this.go({ z, x: from.x + ox / from.z - ox / z, y: from.y + oy / from.z - oy / z }, 260); this.own = true }
  panBy(dx: number, dy: number) { this.setHome('free'); const c = this.fly?.b ?? this.cam; this.go({ z: c.z, x: c.x - dx / c.z, y: c.y - dy / c.z }, 200); this.own = true }
  private zoomAt(px: number, py: number, f: number) { this.own = true; this.setHome('free'); this.fly = null; const c = this.cam, z = this.clampZ(c.z * f), ox = px - this.w / 2, oy = py - this.h / 2; c.x += ox / c.z - ox / z; c.y += oy / c.z - oy / z; c.z = z; this.wake() }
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
    add(c, 'wheel', (e: WheelEvent) => { e.preventDefault(); const p = pos(e), k = e.deltaMode ? 16 : 1; this.wheelEnd = performance.now() + 200; clearTimeout(this.wheelTimer); this.wheelTimer = window.setTimeout(() => this.wake(), 220); this.vel = { x: 0, y: 0 }; this.zoomAt(p.x, p.y, Math.exp(-clamp(e.deltaY * k, -120, 120) * (e.ctrlKey ? .012 : .0028))) }, { passive: false })
    // Safari ignores touch-action over the sheet and zooms the whole page, with no way back from the map. Photos still zoom, and a page that is already zoomed can be pinched back.
    add(document, 'gesturestart', (e: Event) => { if (!(e.target as Element | null)?.closest?.('dialog') && (visualViewport?.scale ?? 1) < 1.02) e.preventDefault() }, { passive: false })
    // A pinch on a laptop's trackpad comes as a wheel with Control down, though nobody is holding the key. Off the map it would zoom the page, for the same reasons. Holding the key and turning a wheel still does.
    let ctrl = false; for (const k of ['keydown', 'keyup']) add(window, k, (e: KeyboardEvent) => { ctrl = e.ctrlKey }); add(window, 'blur', () => { ctrl = false })
    add(document, 'wheel', (e: WheelEvent) => { if (e.ctrlKey && !ctrl && !(e.target as Element | null)?.closest?.('dialog') && (visualViewport?.scale ?? 1) < 1.02) e.preventDefault() }, { passive: false })
    // New starting points for the fingers, each time one lands or lifts.
    let step = 0, judged = false
    const settle = () => { judged = false; for (const q of this.ptr.values()) { q.x0 = q.x; q.y0 = q.y; q.far = 0 } }
    const still = () => { this.vel = { x: 0, y: 0 }; this.trail = [] }
    add(c, 'pointerdown', (e: PointerEvent) => {
      if (e.button) return
      // The first finger down means no other can still be here: forget any whose lift the phone never reported.
      if (e.isPrimary) { this.ptr.clear(); this.lead = null; this.pinch = false }
      c.setPointerCapture(e.pointerId); const p = pos(e), now = performance.now(), caught = Math.hypot(this.vel.x, this.vel.y) > .05; still()
      if (now - this.lastTap.t < DOUBLE) clearTimeout(this.tapTimer)
      for (const q of this.ptr.values()) if (now - q.t < 250) q.tap = false
      // Stopping a glide, landing with another finger, or tapping again as a run opens, picks nothing.
      const tap = !caught && !this.lead && now - this.opened > 400 && ![...this.ptr.values()].some(q => now - q.t < 250)
      this.ptr.set(e.pointerId, { ...p, x0: p.x, y0: p.y, t: now, far: 0, tap, h: this.hit(p.x, p.y, e.pointerType === 'mouse' ? 12 : 24) })
      if (this.ptr.size > 1) settle(); this.wake()
    })
    add(c, 'pointermove', (e: PointerEvent) => {
      const p = pos(e), f = this.ptr.get(e.pointerId)
      if (!f) { if (e.pointerType === 'mouse') c.classList.toggle('over', !!this.hit(p.x, p.y, 9)); return }
      const ox = f.x, oy = f.y, other = [...this.ptr.values()].find(q => q !== f), together = !!other && !this.lead && Math.abs(f.t - other.t) < 250
      // Two fingers report one after the other, so they are judged between steps, when both are up to date.
      if (other && !this.pinch && e.timeStamp !== step) {
        // A pinch changes the space between the fingers by more than it moves them along. Unless they landed together, both have to move: a resting thumb is not a pinch.
        const grown = Math.abs(Math.hypot(f.x - other.x, f.y - other.y) - Math.hypot(f.x0 - other.x0, f.y0 - other.y0)), along = Math.hypot(f.x + other.x - f.x0 - other.x0, f.y + other.y - f.y0 - other.y0) / 2
        if (grown > 12 && grown > along && (together || Math.min(f.far, other.far) > 8)) { this.pinch = this.own = true; this.lead = null; this.trail = []; this.fly = null; this.tapped = null; this.setHome('free'); f.tap = other.tap = false }
        else if (Math.max(f.far, other.far) > 14) judged = true
      }
      step = e.timeStamp; f.x = p.x; f.y = p.y; f.far = Math.max(f.far, Math.hypot(p.x - f.x0, p.y - f.y0))
      if (other && this.pinch) {
        this.cam.x -= (p.x - ox) / 2 / this.cam.z; this.cam.y -= (p.y - oy) / 2 / this.cam.z; const d0 = Math.hypot(ox - other.x, oy - other.y), d1 = Math.hypot(p.x - other.x, p.y - other.y)
        if (d0 > 8 && d1 > 8) this.zoomAt((p.x + other.x) / 2, (p.y + other.y) / 2, d1 / d0); this.limit(); this.wake(); return
      }
      if (together && !judged) return
      const first = !this.lead; if (first && f.far > SLOP) this.lead = f
      if (this.lead !== f) return
      // The first step makes up the distance since the finger landed, so the map sits exactly under it.
      const dx = p.x - (first ? f.x0 : ox), dy = p.y - (first ? f.y0 : oy); this.own = true; if (first) { this.fly = null; this.tapped = null; this.setHome('free'); if (other) other.tap = false }
      this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; this.limit()
      this.trail.push({ x: p.x, y: p.y, t: e.timeStamp }); while (this.trail.length > 2 && e.timeStamp - this.trail[0].t > 100) this.trail.shift(); this.wake()
    })
    const up = (e: PointerEvent) => {
      const f = this.ptr.get(e.pointerId); if (!f) return; this.ptr.delete(e.pointerId)
      const now = performance.now(), led = this.lead === f, trail = this.trail, tap = f.tap && !this.pinch && (f.far <= SLOP && !led || f.far < ROLL && now - f.t < 300)
      if (this.pinch || tap && f.h) for (const q of this.ptr.values()) q.tap = false
      if (this.ptr.size < 2) this.pinch = false
      if (this.ptr.size) settle(); if (led) { this.lead = null; this.trail = [] }
      this.wake(); if (e.type === 'pointercancel') return
      if (!tap) {
        // Let go while moving and the map glides on at the speed of the last tenth of a second.
        const a = trail[0], b = trail[trail.length - 1]
        if (led && a && b.t > a.t && e.timeStamp - b.t < 60 && !this.reduced.matches) { const ms = Math.max(16, b.t - a.t), vx = (b.x - a.x) / ms, vy = (b.y - a.y) / ms, k = Math.min(1, 4 / (Math.hypot(vx, vy) || 1)); this.vel = { x: vx * k, y: vy * k } }
        return
      }
      if (f.t - this.lastTap.t < DOUBLE && Math.hypot(f.x0 - this.lastTap.x, f.y0 - this.lastTap.y) < 30) { this.lastTap.t = -1e9; this.tapped = null; const c = this.cam, z = this.clampZ(c.z * 2), ox = f.x0 - this.w / 2, oy = f.y0 - this.h / 2; this.setHome('free'); this.go({ z, x: c.x + ox / c.z - ox / z, y: c.y + oy / c.z - oy / z }, 300); this.own = true; return }
      this.lastTap = { t: now, x: f.x0, y: f.y0 }; const h = f.h; if (!h) return
      // Light up what was tapped at once, then wait to see whether a second tap follows.
      this.tapped = { ...h, t: now }; clearTimeout(this.tapTimer)
      this.tapTimer = window.setTimeout(() => { this.opened = performance.now(); h.station ? this.on.station(h.station) : this.on.run(h.run!) }, DOUBLE)
    }
    add(c, 'pointerup', up); add(c, 'pointercancel', up)
  }
  /** What is under a point: a station if it is close, else the nearest track. */
  private hit(x: number, y: number, reach: number): Hit | null {
    if (this.mo.moving) return null
    const z = this.lz, W = Math.max(Math.min(z, MAX_Z) * TRACK, 1.7), pitch = W * PITCH
    let bs = '', ds = Infinity
    // Stops too small to be drawn are left out, so they do not take taps from their line. An open run keeps its own.
    const own = this.lit()
    for (const q of this.stops) if (ringed(q) || z > 3 || own?.has(q.id)) for (const g of q.rings) { const d = segment(x, y, ...g); if (d < ds) { ds = d; bs = q.id } }
    if (ds < Math.min(reach * .7, Math.max(6, z * 1.1))) return { station: bs }
    // The nearest point of each run: how far, where, and which way the track goes there.
    const near = new Map<string, { d: number; x: number; y: number; ux: number; uy: number }>()
    for (const e of this.edges) if (e.run) { const a = e.at; for (let i = 2; i < a.length; i += 2) {
      const ax = a[i - 2], ay = a[i - 1], dx = a[i] - ax, dy = a[i + 1] - ay; if (Math.min(ax, a[i]) - reach > x || Math.max(ax, a[i]) + reach < x) continue
      const l = Math.hypot(dx, dy) || 1, t = clamp(((x - ax) * dx + (y - ay) * dy) / (l * l), 0, 1), px = ax + dx * t, py = ay + dy * t, d = Math.hypot(x - px, y - py)
      if (d < reach && d < (near.get(e.run)?.d ?? Infinity)) near.set(e.run, { d, x: px, y: py, ux: dx / l, uy: dy / l })
    } }
    let br = '', de = Infinity
    for (const [run, q] of near) {
      // A line squeezed between two others gets a third more room. One tapped dead on still wins.
      let left = false, right = false
      if (pitch < 14) for (const o of near.values()) if (o !== q && Math.abs(o.ux * q.uy - o.uy * q.ux) < .2) { const v = (o.y - q.y) * q.ux - (o.x - q.x) * q.uy; if (Math.abs(v) > pitch * .5 && Math.abs(v) < pitch * 1.6) v > 0 ? right = true : left = true }
      const d = q.d * (left && right ? .5 : 1) * (run === this.s.selectedRun ? .8 : 1); if (d < de) { de = d; br = run }
    }
    if (de < 6) return { run: br }
    for (const l of this.shown) if (x > l.box[0] - 3 && x < l.box[0] + l.box[2] + 3 && y > l.box[1] - 3 && y < l.box[1] + l.box[3] + 3) return { station: l.id }
    if (br) return { run: br }
    return ds < reach ? { station: bs } : null
  }

  // ---- drawing
  private theme() {
    const probe = document.createElement('span'); probe.style.display = 'none'; probe.style.setProperty('forced-color-adjust', 'none'); this.box.append(probe)
    const read = (v: string) => { probe.style.color = `var(--${v})`; return getComputedStyle(probe).color }
    for (const k of ['page', 'ink', 'unrun', 'river', 'northern'] as const) this.css[k] = read(k)
    probe.remove(); this.dark = lum(rgb(this.css.page)) < .3; this.tint.clear()
  }
  private color(line: string) {
    let c = this.tint.get(line); if (c) return c
    c = line === 'northern' ? this.css.northern : this.world.line.get(line)!.color
    // The darkest lines vanish on the dark page, so lift them a little there.
    const p = rgb(c); if (this.dark && lum(p) < .4) c = `rgb(${p.map(v => Math.round(mix(v, 255, .3))).join()})`
    this.tint.set(line, c); return c
  }
  /** Track nobody has run: the line's own colour, faded into the page. The Liberty line uses the plain grey, and the Northern line's black is fainter than the rest, between the Jubilee line's grey faded and in full. */
  private faded(line: string) { return line === 'liberty' ? this.css.unrun : line === 'northern' ? blend(this.css.northern, this.css.page, this.dark ? .3 : .19) : blend(this.color(line), this.css.page, this.look.faint) }
  /** The edge of track that has been run. */
  private edged(line: string) { return blend(this.color(line), this.look.ring, this.dark ? .5 : .52) }
  private get look() { return LOOK[this.dark ? 'dark' : 'light'] }
  private resize() {
    const w = this.box.clientWidth, h = this.box.clientHeight; if (!w || !h) return
    const first = !this.w; this.w = w; this.h = h; this.dpr = Math.min(devicePixelRatio || 1, this.s.interactive ? 2.5 : 3); this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr)
    if (first || this.home !== 'free' || this.s.selectedRun) { this.fly = null; const c = this.s.selectedRun ? this.runCam(this.s.selectedRun!) : this.homeCam(); this.cam = c }
    if (first && this.s.selectedStation && !this.s.selectedRun) { this.reveal(this.s.selectedStation); if (this.fly) { this.cam = (this.fly as { b: Cam }).b; this.fly = null } }
    this.choice = null; this.dirty = true; cancelAnimationFrame(this.raf); this.raf = 0; this.frame(performance.now())
  }
  private wake() { this.dirty = true; if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.frame) }
  private lastT = 0
  private frame = (now: number) => {
    this.raf = 0; if (this.dead || !this.w) return
    const dt = Math.min(40, now - this.lastT); this.lastT = now; this.dt = dt; let more = false
    if (this.mo.moving) { this.mo.step(dt); more = true }
    if (this.fly) { const f = this.fly, p = clamp((now - f.t0) / f.ms, 0, 1); this.cam = MapEngine.between(f.a, f.b, 1 - (1 - p) ** 3); if (p >= 1) { this.cam = { ...f.b }; this.fly = null } more = true }
    else if (Math.hypot(this.vel.x, this.vel.y) > .02) { this.cam.x -= this.vel.x * dt / this.cam.z; this.cam.y -= this.vel.y * dt / this.cam.z; const f = Math.exp(-dt / GLIDE); this.vel.x *= f; this.vel.y *= f; this.limit(); more = true }
    // Names are chosen afresh once the map is still, so where they rest depends only on the camera.
    const moving = more || this.ptr.size > 0 || now < this.wheelEnd; if (moving !== this.moving) { this.moving = moving; this.dirty = true }
    const want = 1; if (this.labelFade !== want) { this.labelFade = this.reduced.matches ? want : clamp(this.labelFade + (want ? dt / 260 : -dt / 140), 0, 1); more = true }
    if (this.draw0 && now < this.draw0 + DRAW) more = true
    if (this.backdrop && this.backdropFade < 1 && this.mo.p > 0) { this.backdropFade = this.reduced.matches ? 1 : Math.min(1, this.backdropFade + dt / 400); more = true }
    if (this.dirty || more) { this.dirty = this.busy = false; this.render(now) }
    if (more || this.busy) this.wake()
  }
  /** Puts every point of track and every station on screen. Each lies between where the diagram's camera and the real map's camera put it,
   *  so the place both cameras agree on never moves. `end` holds the whole picture at one drawing, to choose the names it will have. Returns the width of a line. */
  private place(cam: Cam, end?: View): number {
    const { w, h, mo } = this, [cd, cg] = mo.cams(cam); mo.frame(cam, w, h)
    const t = this.t = end ?? mo.centre, W = thick(cd.z, cg.z, t), pitch = W * PITCH
    const zd = cd.z, xd0 = w / 2 - cd.x * zd, yd0 = h / 2 - cd.y * zd, zg = cg.z, xg0 = w / 2 - cg.x * zg, yg0 = h / 2 - cg.y * zg
    this.pr = { zd, xd0, yd0, zg, xg0, yg0 }; this.lz = mix(zd, zg, t)
    for (const e of this.edges) {
      const a = e.at, d = e.d, g = e.g; let vis = 0
      for (let i = 0, j = 0; j < a.length; i += 4, j += 2) {
        const xd = d[i] * zd + d[i + 2] * pitch + xd0, yd = d[i + 1] * zd + d[i + 3] * pitch + yd0, xg = g[i] * zg + g[i + 2] * pitch + xg0, yg = g[i + 1] * zg + g[i + 3] * pitch + yg0, k = end ?? mo.k(xd, yd, xg, yg)
        const x = a[j] = arcAxis(xd, xg, yd - yg, k), y = a[j + 1] = arcAxis(yd, yg, xg - xd, k)
        vis |= (x > -20 ? 1 : 0) | (x < w + 20 ? 2 : 0) | (y > -20 ? 4 : 0) | (y < h + 20 ? 8 : 0)
      }
      e.w = vis === 15 ? 1 : 0
    }
    const tips = this.tips(); for (const q of this.stops) q.end = tips.includes(q.id)
    for (const q of this.stops) {
      const xg = q.g[0] * zg + xg0, yg = q.g[1] * zg + yg0
      for (let i = 0; i < q.d.length; i += 2) { const xd = q.d[i] * zd + xd0, yd = q.d[i + 1] * zd + yd0, k = end ?? mo.k(xd, yd, xg, yg); if (!i) q.k = k; q.at[i] = arcAxis(xd, xg, yd - yg, k); q.at[i + 1] = arcAxis(yd, yg, xg - xd, k) }
      this.span(q, W)
      // a round end would stick out past the mark: draw it back so the two finish level
      for (const { e, i } of q.stub) { const a = i * 2, b = i ? a - 2 : 2, dx = e.at[b] - e.at[a], dy = e.at[b + 1] - e.at[a + 1], back = W * (.5 - BAR / 2) * clamp(1 - q.k * 2, 0, 1) / (Math.hypot(dx, dy) || 1); e.at[a] += dx * Math.min(back, 1); e.at[a + 1] += dy * Math.min(back, 1) }
    }
    return W
  }

  private render(now: number) {
    const { ctx, cam, w, h, s, mo } = this
    if (this.retitle) this.plan()
    const W = this.place(cam), t = this.t, { zd, xd0, yd0, zg, xg0, yg0 } = this.pr, z = this.lz
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.fillStyle = this.css.page; ctx.fillRect(0, 0, w, h); ctx.lineJoin = 'round'; ctx.lineCap = 'round'
    // The drawn river gives way to the real one, with the parks, as the map turns geographic.
    const real = this.backdrop && (mo.moving || t === 1) ? this.backdropFade : 0
    if (real > 0) mo.moving ? this.drawSoft(real) : this.drawBackdrop(real, zg, xg0, yg0)
    if (real < 1) {
      const { d, g } = this.river; ctx.beginPath(); for (let i = 0; i < d.length; i += 2) { const xd = d[i] * zd + xd0, yd = d[i + 1] * zd + yd0, xg = g[i] * zg + xg0, yg = g[i + 1] * zg + yg0, k = mo.k(xd, yd, xg, yg), x = arcAxis(xd, xg, yd - yg, k), y = arcAxis(yd, yg, xg - xd, k); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }
      ctx.globalAlpha = 1 - real; ctx.strokeStyle = this.css.river; ctx.lineWidth = Math.max(3, mix(2.6 * zd, zg, t)); ctx.stroke(); ctx.globalAlpha = 1
    }
    // track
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
    // Run: wider, in full colour and with a dark edge, as the palest lines hardly differ from a faded one without it.
    for (const q of groups) if (q.on.length) { path(q.on); ctx.strokeStyle = back(this.edged(q.l.id), .6); ctx.lineWidth = W * DONE + 2.4; ctx.stroke() }
    for (const q of groups) stroke(q.on, back(this.color(q.l.id), .6), W * DONE, q.l.mode !== 'tube')
    for (const id of plan) if (id !== sel) { // dashed outline in the line's colour, open in the middle
      const es = (this.byRun.get(id) ?? []).map(q => q.e).filter(e => e.w && !s.progress.edges.get(e.line)?.has(e.key)); if (!es.length) continue
      const c = this.color(es[0].line); path(es); ctx.lineCap = 'butt'; ctx.setLineDash([W * 1.5, W * .9]); ctx.strokeStyle = sel ? blend(c, this.css.page, .3) : c; ctx.lineWidth = W * 1.35; ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = this.css.page; ctx.lineWidth = W * .6; ctx.stroke(); ctx.lineCap = 'round'
    }
    if (strong.size && sel !== animating) { const es = [...strong]; stroke(es, this.color(es[0].line), W * 1.2, es[0].twin, 2) }
    // What was just tapped lights up at once, before it opens.
    const hot = this.tapped; if (hot && now - hot.t > 600) this.tapped = null
    else if (hot) { this.busy = true; if (hot.run && hot.run !== sel) { const es = (this.byRun.get(hot.run) ?? []).map(q => q.e).filter(e => e.w); if (es.length) stroke(es, this.color(es[0].line), W * 1.5, es[0].twin, 3) } }
    if (animating) this.grow(animating, ease(grow), W * (sel === animating ? 1.2 : 1))
    const names = this.labels(z, W); this.halos(names); this.stations(z, W, sel); this.write(names)
    if (this.ghost) { const k = (now - this.ghost.t0) / 260; if (k >= 1) this.ghost = null; else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 - clamp(k, 0, 1); ctx.drawImage(this.ghost.c, 0, 0); ctx.globalAlpha = 1; this.busy = true } }
  }
  /** The real map part way to the diagram. Every point moves with the track near it; the Thames is the drawn river unbending, and parks come up as their part of the map arrives. */
  private drawSoft(fade: number) {
    const { ctx, mo, t } = this, { zd, xd0, yd0, zg, xg0, yg0 } = this.pr
    for (const s of this.backdrop!.soft) {
      const a = fade * (s.thames ? 1 : s.kind === 'boundary' ? ramp(t, .3, 1) : ramp(mo.k(s.c[0] * zd + xd0, s.c[1] * zd + yd0, s.c[2] * zg + xg0, s.c[3] * zg + yg0), .22, .95)); if (a <= 0) continue
      ctx.beginPath()
      for (const { d, g } of s.rings) {
        for (let i = 0; i < d.length; i += 2) { const xd = d[i] * zd + xd0, yd = d[i + 1] * zd + yd0, xg = g[i] * zg + xg0, yg = g[i + 1] * zg + yg0, k = mo.k(xd, yd, xg, yg), x = arcAxis(xd, xg, yd - yg, k), y = arcAxis(yd, yg, xg - xd, k); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }
        if (s.kind !== 'river') ctx.closePath()
      }
      ctx.globalAlpha = a
      if (s.kind === 'park' || s.kind === 'water') { ctx.fillStyle = s.kind === 'park' ? this.look.park : this.css.river; ctx.fill('evenodd') }
      else if (s.kind === 'boundary') { ctx.strokeStyle = this.look.edge; ctx.lineWidth = 1.2; ctx.stroke() }
      else { ctx.strokeStyle = this.css.river; ctx.lineWidth = s.thames ? mix(Math.max(3, 2.6 * zd), Math.max(3, s.w * zg), t) : Math.max(1, s.w * zg); ctx.stroke() }
    }
    ctx.globalAlpha = 1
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
  private stations(z: number, W: number, sel: string | null) {
    const { ctx, w, h, s } = this, on = this.lit(), small = clamp((z - 2.2) / 1.2, 0, 1)
    const { ring: ink } = this.look, page = this.css.page, soft = blend(ink, page, .5), link = [new Path2D(), new Path2D()], ring = [new Path2D(), new Path2D()], core = [new Path2D(), new Path2D()], ticks = new Map<string, Path2D>()
    const r = Math.max(1.9, W), rim = Math.max(1.3, W * .34), dots = new Path2D(); let anyDot = false
    for (const q of this.stops) {
      const [x0, y0, x1, y1] = q.ring, tick = clamp(1 - q.k * 2, 0, 1), dot = 1 - tick, k = (on ? !on.has(q.id) : !s.progress.stations.has(q.id)) ? 1 : 0; if (Math.max(x0, x1) < -40 || Math.min(x0, x1) > w + 40 || Math.max(y0, y1) < -40 || Math.min(y0, y1) > h + 40) continue
      if (ringed(q)) q.rings.forEach((g, i) => {
        for (const p of [ring[k], core[k]]) { p.moveTo(g[0], g[1]); p.lineTo(g[2] + .01, g[3]) }
        if (i) { const o = q.rings[i - 1]; link[k].moveTo((o[0] + o[2]) / 2, (o[1] + o[3]) / 2); link[k].lineTo((g[0] + g[2]) / 2, (g[1] + g[3]) / 2) }
      })
      else if (small > 0) {
        // On shared track the tick grows from the outermost line on the name's side.
        let X = x0, Y = y0, line = q.line
        if (q.plain) { let far = -Infinity; for (const [n, { e }] of q.ends.entries()) { const [x, y] = q.lanes[n], d = x * q.tick[0] + y * q.tick[1]; if (d > far) { far = d; X = x; Y = y; line = e.line } } }
        if (tick > 0) {
          const run = s.progress.stations.has(q.id) || !!on?.has(q.id), full = this.color(line), c = run ? full : blend(full, page, k ? .42 : .6), a = W * .3, l = W * (.5 + .72 * tick)
          let p = ticks.get(k && run ? blend(full, page, .6) : c); if (!p) ticks.set(k && run ? blend(full, page, .6) : c, p = new Path2D())
          const from = q.ends.length === 1 ? -l : a; p.moveTo(X + q.tick[0] * from, Y + q.tick[1] * from); p.lineTo(X + q.tick[0] * l, Y + q.tick[1] * l)
        }
        if (dot > 0 && !q.plain) { const a = W * .27 * dot; dots.moveTo(X + a, Y); dots.arc(X, Y, a, 0, 7); anyDot = true }
      }
    }
    // One station under two names
    for (const [a, b] of LINKED) { const p = this.stop.get(a)?.rings[0], q = this.stop.get(b)?.rings[0], k = (on ? !(on.has(a) && on.has(b)) : !(s.progress.stations.has(a) && s.progress.stations.has(b))) ? 1 : 0; if (p && q) { link[k].moveTo((p[0] + p[2]) / 2, (p[1] + p[3]) / 2); link[k].lineTo((q[0] + q[2]) / 2, (q[1] + q[3]) / 2) } }
    ctx.globalAlpha = small; ctx.lineCap = 'butt'; ctx.lineWidth = Math.max(1.2, W * BAR); for (const [c, p] of ticks) { ctx.strokeStyle = c; ctx.stroke(p) }
    if (anyDot) { ctx.fillStyle = page; ctx.fill(dots) } ctx.globalAlpha = 1; ctx.lineCap = 'round'
    for (const k of [1, 0]) { ctx.strokeStyle = k ? soft : ink; ctx.lineWidth = rim * 1.25; ctx.stroke(link[k]); ctx.lineWidth = r * 2; ctx.stroke(ring[k]); ctx.strokeStyle = page; ctx.lineWidth = r * 2 - rim * 2; ctx.stroke(core[k]) }
    const mark = this.tapped?.station ?? s.selectedStation, q = mark && this.stop.get(mark)
    if (q) { ctx.beginPath(); for (const g of q.rings) { ctx.moveTo(g[0], g[1]); ctx.lineTo(g[2] + .01, g[3]) } for (const [wide, c] of [[r * 2 + MARK * 2, ink], [r * 2 + 6, this.css.page], [r * 2 - 2, ink]] as const) { ctx.lineWidth = Math.max(2, wide); ctx.strokeStyle = c; ctx.stroke() } }
  }
  /** Where a station's rings lie on screen: one, or several joined by a link if it stops at places well apart. */
  private span(q: Stop, W: number) {
    const lanes = q.ends.map(({ e, i, pin }) => ({ pin, p: [e.at[i * 2], e.at[i * 2 + 1]] })); q.lanes = lanes.map(l => l.p); if (!q.big || q.plain && q.end) { const own = q.end && this.world.run.get(this.s.selectedRun!)!.line, [x, y] = lanes[Math.max(0, q.ends.findIndex(o => o.e.line === own))].p; q.ring = [x, y, x, y]; q.rings = [q.ring]; return }
    const groups: number[][] = []
    for (let i = 0; i < q.at.length; i += 2) { const last = groups.at(-1), k = last && last[last.length - 1] * 2; if (last && k !== undefined && Math.hypot(q.at[i] - q.at[k], q.at[i + 1] - q.at[k + 1]) <= W * 1.6) last.push(i / 2); else groups.push([i / 2]) }
    q.rings = groups.flatMap(g => { const pts = lanes.filter(l => g.includes(l.pin)).map(l => l.p); return pts.length ? [across(pts, W)] : [] })
    const a = q.rings[0], b = q.rings[q.rings.length - 1]; q.ring = [a[0], a[1], b[2], b[3]]
  }
  /** The links between a station's circles, and between two stations that are one, on screen. */
  private links(): Seg[] {
    const mid = (g: Seg) => [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2], join = (a: Seg, b: Seg) => [...mid(a), ...mid(b)] as Seg
    return [...this.stops.flatMap(q => ringed(q) ? q.rings.slice(1).map((g, i) => join(q.rings[i], g)) : []), ...LINKED.flatMap(([a, b]) => { const p = this.stop.get(a)?.rings[0], q = this.stop.get(b)?.rings[0]; return p && q ? [join(p, q)] : [] })]
  }
  private width = (t: string) => { let v = this.widths.get(t); if (v === undefined) { const font = this.ctx.font; this.ctx.font = `500 100px ${FONT}`; v = this.ctx.measureText(t).width / 100; this.ctx.font = font; this.widths.set(t, v) } return v }
  /** `side` is a side as in the diagram's data, or for a name placed on the spot `side~across~down~letters`: moved by so many text sizes, and split into lines of about so many letters. */
  private shape(name: string, side: string): Shape {
    const k = name + '|' + side; let f = this.shapes.get(k); if (f) return f
    const [spot, sx, sy, max] = side.split('~'), dx = Number(sx ?? 0), dy = Number(sy ?? 0)
    const at = (size: number, gap: number) => { const l = labelLayout(name, spot, 0, 0, size, gap, t => this.width(t) * size, max ? Number(max) : undefined), [x, y, w, h] = l.box; return { l, v: [l.x + dx * size, x + dx * size, y + dy * size, w, h, ...l.ys.map(v => v + dy * size)] } }
    const o = at(0, 0), g = at(0, 1), z = at(1, 0), less = (v: number[]) => v.map((q, i) => q - o.v[i])
    f = { lines: o.l.lines, align: o.l.anchor === 'middle' ? 'center' : o.l.anchor === 'end' ? 'right' : 'left', nudge: o.v, gap: less(g.v), size: less(z.v), pin: parseSide(spot).pin * 2 }; this.shapes.set(k, f); return f
  }
  /** x, box and baselines on screen. */
  private put(q: Stop, f: Shape, size: number, gap: number): number[] {
    const z = this.lz, i = Math.min(f.pin, q.at.length - 2), X = q.at[i], Y = q.at[i + 1]
    return f.nudge.map((n, k) => n * z + f.gap[k] * gap + f.size[k] * size + (k < 2 ? X : k === 2 || k > 4 ? Y : 0))
  }
  /** Where the letters themselves lie: a box for each line of a name. */
  private ink(q: Stop, side: string, size: number, gap: number): Box[] {
    const f = this.shape(q.name, side), v = this.put(q, f, size, gap)
    return f.lines.map((t, i) => { const w = this.width(t) * size, up = size * .74; return [f.align === 'center' ? v[0] - w / 2 : f.align === 'right' ? v[0] - w : v[0], v[5 + i] - up, w, up + size * (/[gjpqy]/.test(t) ? .22 : .02)] })
  }
  private textSize(z: number) { return clamp(z * TEXT, 10.5, 19) }
  private gap(q: Stop, z: number, W: number, solved: boolean, geo: number) { const g = (q.big ? 1.25 : 1) * z + /* run track is wider */ (this.s.progress.stations.has(q.id) ? W * (DONE - 1) / 2 + 1.2 : 0); return solved ? g : Math.max(/* clear of the marker on an open station */ q.id === this.s.selectedStation ? Math.max(1.9, W) + MARK + 3 : 0, q.big || q.end ? W * .95 + 3 : (geo ? W * .5 : W * 1.15) + 3, Math.min(g, 20) * (geo ? .9 : 1)) }
  /** How far inside the clear part of the map a box is. Negative if the panel, the screen edge or the buttons would cut it. */
  private room(b: Box, over = this.over()) {
    const i = this.s.inset, right = b[0] + b[2], low = b[1] + b[3], d = Math.min(b[0] - i.left, this.w - right, b[1], this.h - (i.bottom > 60 ? i.bottom : 0) - low)
    return Math.min(d, ...over.map(o => Math.max(o[0] - right, b[0] - o[0] - o[2], o[1] - low, b[1] - o[1] - o[3])))
  }
  /** Draws the names. Which ones, and on which side, is settled in choose(); between choices they only follow their stations, so nothing pops while the map moves. */
  private labels(z: number, W: number): Text[] {
    const out: Text[] = []; this.shown = []; const { cam, mo } = this, geo = mo.target, c = this.choice
    if (!mo.moving) {
      // arrived: each name carries on from the size and gap it came in with
      if (this.titled) { this.titled = false; for (const n of this.names.values()) { if (n.wanted && n.b) { const f = this.fit(n, z, W, geo); n.ds = n.b[0] - f[0]; n.dg = n.b[1] - f[1] } n.a = n.b = undefined; n.from = false } }
      if (this.names.size && c?.geo !== geo && this.labelFade === 0) this.names.clear()
      const far = !c || c.geo !== geo || (this.moving ? Math.abs(Math.log(z / c.z)) > .3 || Math.abs(cam.x - c.x) * z > this.w * .3 || Math.abs(cam.y - c.y) * z > this.h * .3 : !c.rest || c.x !== cam.x || c.y !== cam.y || c.z !== z)
      if (far) this.choose(z, W, geo)
      else if (this.later && !this.moving) {
        for (const [q, side] of this.later()) this.names.set(q.id + '|' + side, { q, side, solved: false, on: true, wanted: true, alpha: 0, clear: this.crossed.has(q.id), halo: 0, zoom: z, ds: 0, dg: 0, dx: 0, dy: 0, lean: 0, from: false })
      }
      if (this.later) this.busy = true
    }
    if (this.labelFade <= 0) return out
    const melt = Math.exp(-this.dt / 70), step = this.reduced.matches ? 1 : this.dt / 170, full = this.textSize(z)
    const going = new Set<Stop>(), staying = new Set<Stop>(); if (!this.titled) for (const n of this.names.values()) if (n.wanted) staying.add(n.q); else if (n.alpha > 0) going.add(n.q)
    if (going.size) this.busy = true
    for (const [key, n] of this.names) {
      const way = Math.hypot(n.dx, n.dy), left = way < .1 || this.reduced.matches ? 0 : Math.max(melt, 1 - SPEED * this.dt / way)   // a long slide is no faster than the eye can follow
      n.dx = left && n.dx * left; n.dy = left && n.dy * left; n.lean = Math.abs(n.lean) < .01 || this.reduced.matches ? 0 : n.lean * Math.max(melt, left)
      n.ds = Math.abs(n.ds) < .02 ? 0 : n.ds * melt; n.dg = Math.abs(n.dg) < .05 ? 0 : n.dg * melt
      // zooming out, text shrinks with the map until names are chosen again, so they never run into each other
      // Between the drawings a name that both have rides on its station, changing size as it goes. One that only the old drawing has fades as its station sets off; a new one arrives as its station does.
      const u = geo ? n.q.k : 1 - n.q.k, between = this.titled && (n.a ?? n.b), [size, gap] = between ? n.a && n.b ? [mix(n.a[0], n.b[0], u), mix(n.a[1], n.b[1], u)] : between : this.fit(n, z, W, geo).map((v, i) => v + (i ? n.dg : n.ds))
      const f = this.shape(n.q.name, n.side), v = this.put(n.q, f, size, gap).map((p, i) => i < 2 ? p + n.dx : i === 2 || i > 4 ? p + n.dy : p), box = v.slice(1, 5) as Box, room = this.room(box); let goal = n.wanted && room >= 4 ? n.on ? 1 : .5 : 0
      if (this.titled) goal = (room >= 4 ? n.on ? 1 : .5 : 0) * (n.wanted ? n.from ? 1 : ramp(u, .55, 1) : n.from ? 1 - ramp(u, 0, .45) : 0)
      if (n.wanted && !n.alpha && going.has(n.q)) goal = 0   // its other place first
      n.alpha = n.alpha < goal ? Math.min(goal, n.alpha + step) : Math.max(goal, n.alpha - step * (staying.has(n.q) ? 2 : 1))
      const give = Number(n.clear); n.halo = n.halo < give ? Math.min(give, n.halo + step) : Math.max(give, n.halo - step)
      if (n.alpha !== goal || n.halo !== give || n.ds || n.dg || n.dx || n.dy || n.lean) this.busy = true
      if (!n.wanted && n.alpha === 0 && !(this.titled && n.from)) { this.names.delete(key); continue }
      const alpha = n.alpha * (1 - 2.8 * this.t * (1 - this.t)) * this.labelFade * clamp(1 + room / 12, 0, 1); if (alpha <= 0) continue
      if (n.wanted) this.shown.push({ id: n.q.id, box })
      out.push({ todo: !this.s.selectedRun && !this.s.progress.stations.has(n.q.id), alpha, size, f, v, still: !this.moving && !n.ds && !n.dx && !n.dy, halo: n.halo, lean: n.lean })
    }
    return out
  }
  /** The track stops short of letters that would lie on it, so they read as well on a line that has been run. Under the circles, which stay whole. */
  private halos(names: Text[]) { const { ctx } = this, on = names.filter(n => n.halo); if (!on.length) return; ctx.strokeStyle = this.css.page; this.each(on, (t, n) => { ctx.lineWidth = HALO * n.halo * 32 / n.size; ctx.strokeText(t, 0, 0) }) }
  private write(names: Text[]) { const todo = blend(this.look.text, this.css.page, .7); this.each(names, (t, n) => { this.ctx.fillStyle = n.todo ? todo : this.look.text; this.ctx.fillText(t, 0, 0) }) }
  private each(names: Text[], draw: (t: string, n: Text) => void) {
    const { ctx, dpr } = this; ctx.font = `500 16px ${FONT}`; ctx.textRendering = 'geometricPrecision'
    for (const n of names) { ctx.globalAlpha = n.alpha; ctx.textAlign = n.f.align; const k = n.size / 16 * dpr, long = n.lean ? Math.max(...n.f.lines.map(t => this.width(t))) : 0; n.f.lines.forEach((t, i) => { const y = n.v[5 + i] * dpr, x = n.v[0] + (n.lean ? n.lean * (long - this.width(t)) * n.size : 0); ctx.setTransform(k, 0, 0, k, x * dpr, n.still ? Math.round(y) : y); draw(t, n) }) }
    ctx.globalAlpha = 1; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  /** Names for the drawing the map has just set off for, chosen with every station where it will come to rest. */
  private plan() {
    this.retitle = false; if (!this.mo.moving) return
    const now = { z: this.lz, W: thick(this.pr.zd, this.pr.zg, this.t), geo: 1 - this.mo.target }, moving = this.moving
    for (const n of this.names.values()) { n.from = n.wanted; n.a = n.wanted ? this.fit(n, now.z, now.W, now.geo).map((v, i) => v + (i ? n.dg : n.ds)) : undefined; n.b = undefined; n.ds = n.dg = n.dx = n.dy = n.lean = 0 }
    const to = this.mo.target, W = this.place(this.cam, to); this.moving = false; this.choose(this.cam.z, W, to, null); this.moving = moving; this.titled = true
    for (const n of this.names.values()) if (n.wanted) n.b = this.fit(n, this.cam.z, W, to)
  }
  /** The size and gap a name is drawn with, before what is left of its last change. */
  private fit(n: { q: Stop; zoom: number; solved: boolean }, z: number, W: number, geo: number) { const full = this.textSize(z), base = Math.min(full, this.textSize(n.zoom) * z / n.zoom); return [base, this.gap(n.q, z, W, n.solved, geo) * (n.solved ? 1 : base / full)] }
  /** Whether a name reads the same in both places, line for line. */
  private slides(name: string, from: string, to: string) { const a = this.shape(name, from), b = this.shape(name, to); return a.lines.join('|') === b.lines.join('|') }
  /** A name whose new place is close by goes there as it is. Returns it under its new key, still where it was: what is left of the way melts. */
  private slide(n: Name | undefined, q: Stop, side: string, key: string, now: { z: number; W: number; geo: number }, z: number, solved: boolean, geo: number): Name | undefined {
    if (!n) return
    if (!this.slides(q.name, n.side, side)) return
    const a = this.shape(q.name, n.side), b = this.shape(q.name, side)
    const [size, gap] = this.fit(n, now.z, now.W, now.geo), s = size + n.ds, was = this.put(q, a, s, gap + n.dg), next = this.fit({ q, zoom: z, solved }, now.z, now.W, geo), to = this.put(q, b, s, next[1])
    const dx = was[1] + n.dx - to[1], dy = was[2] + n.dy - to[2]; if (Math.hypot(dx, dy) > s * SLIDE) return
    for (const [k, o] of this.names) if (o === n) this.names.delete(k)
    n.side = side; n.dx = dx; n.dy = dy; n.lean += LEAN[a.align] - LEAN[b.align]; n.dg = 0; n.ds = s - next[0]; n.zoom = z; n.solved = solved; this.names.set(key, n); return n
  }
  /** `now` is how names are being drawn at this moment, when that is not the picture being chosen for; null leaves their size and gap alone. */
  private choose(z: number, W: number, geo: number, now: { z: number; W: number; geo: number } | null = { z, W, geo }) {
    const { w, h, s } = this, on = this.lit(), size = this.textSize(z), grid = new Map<number, Box[]>(), next = new Set<string>(), first = !this.names.size, live = new Map<Stop, Name>(); this.later = null
    for (const n of this.names.values()) if (n.alpha > (live.get(n.q)?.alpha ?? 0)) live.set(n.q, n)
    const hit = (b: Box, add: boolean, pad = 1) => { for (let x = Math.floor((b[0] - pad) / 64); x <= Math.floor((b[0] + b[2] + pad) / 64); x++) for (let y = Math.floor((b[1] - pad) / 64); y <= Math.floor((b[1] + b[3] + pad) / 64); y++) { const k = x * 4096 + y, c = grid.get(k); if (add) c ? c.push(b) : grid.set(k, [b]); else if (c?.some(q => b[0] < q[0] + q[2] + pad && b[0] + b[2] + pad > q[0] && b[1] < q[1] + q[3] && b[1] + b[3] > q[1])) return true } return false }
    // On the real map two names need more between them than the lines of one name have, or they read as one. Only the best known, and the ends of an open run, go closer sooner than go unnamed.
    const named: Box[] = [], tight = (b: Box) => (!!geo || !!on) && named.some(q => { const part = on ? apart(b, q, size) : size * .45; return b[0] < q[0] + q[2] + 6 && q[0] < b[0] + b[2] + 6 && b[1] < q[1] + q[3] + part && q[1] < b[1] + b[3] + part })
    // a label may not cover another interchange, except that the two ends of an open run, which are always named, may when there is nowhere else
    const rings: (readonly [Box, number])[] = []
    for (const q of this.stops) if (ringed(q)) for (const [x0, y0, x1, y1] of q.rings) { if (Math.max(x0, x1) < -w || Math.min(x0, x1) > w * 2 || Math.max(y0, y1) < -h || Math.min(y0, y1) > h * 2) continue; const r = W * .85, m = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / r) || 1; for (let i = 0; i <= m; i++) { const o: Box = [mix(x0, x1, i / m) - r, mix(y0, y1, i / m) - r, r * 2, r * 2]; if (on) rings.push([o, on.has(q.id) ? .3 : .1]); else hit(o, true) } }
    // nor a link between interchange circles
    for (const [x0, y0, x1, y1] of this.links()) { const m = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4) || 1; if (!on) for (let i = 0; i <= m; i++) hit([mix(x0, x1, i / m) - 1, mix(y0, y1, i / m) - 1, 2, 2], true) }
    // The drawn positions are solved for the diagram at reading size. Elsewhere text looks for the side with least track under it.
    const free = geo === 1 || z < 9 || !!on, ox = w / 2 - this.cam.x * z, oy = h / 2 - this.cam.y * z, lz = this.lz; this.lz = z
    let track: Set<number> | undefined   // slow to make and seldom asked for
    const cover = (b: Box) => { track ??= this.trackCells(z); let n = 0, all = 0; for (let x = Math.floor((b[0] - ox) / CELL); x <= Math.floor((b[0] + b[2] - ox) / CELL); x++) for (let y = Math.floor((b[1] - oy) / CELL); y <= Math.floor((b[1] + b[3] - oy) / CELL); y++) { all++; if (track.has((x + 8192) * 16384 + y + 8192)) n++ } return n / all }
    // On the diagram a name keeps off every line its station is not on.
    const reach = geo || !free ? [] : this.edges.filter(e => e.w).map(e => { const o: Box = [Infinity, Infinity, -Infinity, -Infinity]; for (let j = 0, a = e.at; j < a.length; j += 2) { o[0] = Math.min(o[0], a[j]); o[1] = Math.min(o[1], a[j + 1]); o[2] = Math.max(o[2], a[j]); o[3] = Math.max(o[3], a[j + 1]) } return { e, o } })
    const foreign = (b: Box, q: Stop) => reach.some(({ e, o }) => {
      if (o[2] < b[0] - W || o[0] > b[0] + b[2] + W || o[3] < b[1] - W || o[1] > b[1] + b[3] + W || q.ends.some(o => o.e.line === e.line)) return false
      for (let j = 2, a = e.at; j < a.length; j += 2) if (Math.max(a[j - 2], a[j]) > b[0] - W / 2 && Math.min(a[j - 2], a[j]) < b[0] + b[2] + W / 2 && Math.max(a[j - 1], a[j + 1]) > b[1] - W / 2 && Math.min(a[j - 1], a[j + 1]) < b[1] + b[3] + W / 2) {
        const m = Math.ceil(Math.hypot(a[j] - a[j - 2], a[j + 1] - a[j - 1]) / 3) || 1
        for (let k = 0; k <= m; k++) { const x = mix(a[j - 2], a[j], k / m), y = mix(a[j - 1], a[j + 1], k / m); if (x > b[0] - W / 2 && x < b[0] + b[2] + W / 2 && y > b[1] - W / 2 && y < b[1] + b[3] + W / 2) return true }
      }
      return false
    })
    // The open run's own line is never written over.
    const line: number[] = []; if (on) for (const { e } of this.strong()) for (let j = 2, a = e.at; j < a.length; j += 2) { const n = Math.ceil(Math.hypot(a[j] - a[j - 2], a[j + 1] - a[j - 1]) / 3) || 1; for (let k = 0; k <= n; k++) line.push(mix(a[j - 2], a[j], k / n), mix(a[j - 1], a[j + 1], k / n)) }
    const across = (b: Box) => { let n = 0; for (let k = 0; k < line.length; k += 2) if (line[k] > b[0] - 1 && line[k] < b[0] + b[2] + 1 && line[k + 1] > b[1] && line[k + 1] < b[1] + b[3]) n++; return n }
    const lit = on ? [...on] : [], ends = new Set([lit[0], lit[lit.length - 1]]), ahead = new Set(on ? [] : s.planned.flatMap(id => { const r = this.world.run.get(id); return r ? [r.from, r.to] : [] }))
    // Names keep their places through a pan or a pinch and as it ends. Otherwise they depend on the view alone, not on what was open before it.
    const c = this.cam, l = this.left, back = !this.moving && !this.own && l && l.geo === geo && l.w === w && l.h === h && Math.abs(l.cam.x - c.x) + Math.abs(l.cam.y - c.y) + Math.abs(l.cam.z - c.z) < 1e-6 && !l.part ? l : null
    const held = new Map(back?.spots); if (now && (this.moving || this.own)) for (const n of this.names.values()) if (n.wanted) held.set(n.q.id, n.side)
    const score = (q: Stop) => q.rank + (q.id === s.selectedStation ? 1000 : 0) + (on?.has(q.id) ? ends.has(q.id) ? 400 : 200 : 0) + (ahead.has(q.id) ? 100 : 0) + (held.has(q.id) && this.moving ? 1.5 : 0)
    // a margin all round, so names are ready before a pan brings them in
    const list = this.stops.filter(q => q.at[0] > -w * .3 && q.at[0] < w * 1.3 && q.at[1] > -h * .3 && q.at[1] < h * 1.3 && (!on || on.has(q.id) || z > 7)).map(q => [score(q), q] as const).sort((a, b) => b[0] - a[0])
    const most = z < 2.4 ? 14 : z < 3.6 ? geo ? 26 : 34 : 420
    const small = (q: Stop) => z < 7.6 && q.id !== s.selectedStation && (!q.big || q.plain && !geo) && q.rank < 15 && !ahead.has(q.id)
    // On the diagram names are fitted round the track, an open run's first and then the best known. Past reading size only the open station's name is.
    const near = free ? this.nearest(z, W, geo) : null
    let spots: Map<string, string> | null = back && !on && !s.selectedStation ? new Map(back.spots) : this.settle(free ? list.map(q => q[1]).filter(q => on?.has(q.id) || !small(q)) : list.map(q => q[1]).filter(q => q.id === s.selectedStation), free ? [] : list.map(q => q[1]), z, W, size, most, held, geo, near ?? this.nearest(z, W, geo))
    const settled = spots; if (!now) while (this.later) (this.later as Later)()   // the switch needs them all as it sets off
    // a run whose ends must be written over faded track, as when it is drawn small, has all its names placed that way, ends first
    const seen = (q: Stop, side?: string) => { if (!side) return false; const v = this.put(q, this.shape(q.name, side), size, this.gap(q, z, W, false, geo)); return this.room(v.slice(1, 5) as Box) >= 4 }
    if (free && !geo && list.some(([, q]) => ends.has(q.id) && this.room([q.at[0], q.at[1], 0, 0]) >= 0 && !seen(q, spots?.get(q.id)))) spots = null
    // names with a place go in before those of an open run that found none, which take the best there is
    if (spots && on) list.sort((a, b) => Number(spots.has(b[1].id)) - Number(spots.has(a[1].id)))
    for (const [, q] of list) {
      const must = !!on?.has(q.id) || q.id === s.selectedStation; if (next.size >= most && !must) break
      if (small(q) && !must) continue
      const spot = spots?.get(q.id); if (spots && free && !spot && (!must || geo && !ends.has(q.id) && q.id !== s.selectedStation)) continue
      const loose = free || !!spot, gap = this.gap(q, z, W, !loose, geo), own = q.side[geo]; let side = spot ?? own
      if (free && spot && on) { const v = this.put(q, this.shape(q.name, spot), size, gap), b: Box = [v[1], v[2] + size * .1, v[3], v[4] - size * .2]; hit(b, true); named.push(b) }
      if (free && !spot) {
        let best: Box | null = null, cost = Infinity, under = 0; const most = must ? 1 : geo ? q.rank > 15 ? .5 : .25 : q.rank > 15 ? .2 : .08
        for (const a of [own, ...SIDES]) {
          const v = this.put(q, this.shape(q.name, a), size, gap), b: Box = [v[1], v[2] + size * .1, v[3], v[4] - size * .2]; if (hit(b, false)) continue
          const on = line.length ? across(b) : 0; if (on && !ends.has(q.id)) continue
          let dim = 0; for (const [o, cost] of rings) if (b[0] < o[0] + o[2] + 1 && b[0] + b[2] + 1 > o[0] && b[1] < o[1] + o[3] && b[1] + b[3] > o[1]) dim += cost; if (dim && !ends.has(q.id)) continue
          if (!geo && !must && foreign(b, q)) continue
          const lost = !near!(b, q); if (lost && !ends.has(q.id) && q.id !== s.selectedStation && !(must && near!(b, q, false, true))) continue
          const u = cover(b), close = tight(b); if (close && (lit.length ? !ends.has(q.id) && q.id !== s.selectedStation : q.rank < 30)) continue
          const c = u + (lost ? .6 : 0) + (close ? 1 : 0) + (geo && u > most ? 3 : 0) + on * .2 + dim + (a === own ? 0 : .15) - (held.get(q.id) === a ? .15 : 0) + (this.room(b) < 4 ? ends.has(q.id) ? 9 : .5 : 0)
          if (c < cost) { cost = c; under = u; best = b; side = a }
        }
        if (!best || under > most) continue
        hit(best, true); named.push(best)
      }
      const key = q.id + '|' + side, old = this.names.get(key) ?? (now ? this.slide(live.get(q), q, side, key, now, z, !loose, geo) : undefined); next.add(key)
      if (old) {
        // carry on from the size and gap it has now
        const a = now && this.fit(old, now.z, now.W, now.geo); old.zoom = z; old.solved = !loose
        if (a) { const b = this.fit(old, now.z, now.W, geo); old.ds += a[0] - b[0]; old.dg += a[1] - b[1] } old.on = !on || on.has(q.id); old.wanted = true; old.clear = this.crossed.has(q.id)
      } else this.names.set(key, { q, side, solved: !loose, on: !on || on.has(q.id), wanted: true, alpha: first ? 1 : 0, clear: this.crossed.has(q.id), halo: first && this.crossed.has(q.id) ? 1 : 0, zoom: z, ds: 0, dg: 0, dx: 0, dy: 0, lean: 0, from: false })
    }
    for (const [k, n] of this.names) if (!next.has(k)) n.wanted = false
    this.lz = lz; this.choice = { ...this.cam, rest: !this.moving, geo }
    if (this.own && !this.moving && !on && !s.selectedStation) { this.left = { cam: { ...this.cam }, geo, w, h, spots: settled, part: !!this.later }; this.own = false }
  }
  /** Cells of a coarse grid with track in them. The grid is fixed to the map, so panning does not move labels from side to side. */
  /** A place for each name, in the order given, that touches no track, circle, link or other name. When there is none, a name in the way moves to another of its own places.
   *  `fixed` are stations whose names stay where the diagram has them. */
  private settle(list: Stop[], fixed: Stop[], z: number, W: number, size: number, most: number, held: Map<string, string>, geo: number, near: Near): Map<string, string> {
    this.crossed.clear(); if (!list.length) return new Map()
    const key = [z, W, size, geo, this.w, this.h].join(); if (this.tried.key !== key) this.tried = { key, at: new Map() }
    const C = 24, dots = new Map<number, [number, number, number, string, number][]>(), { w, h } = this, picked = this.s.selectedStation
    const dot = (x: number, y: number, r: number, id: string, kind = 4) => { if (x < -w * .5 || x > w * 1.5 || y < -h * .5 || y > h * 1.5) return; const k = Math.floor(x / C) * 4096 + Math.floor(y / C), c = dots.get(k); if (c) c.push([x, y, r, id, kind]); else dots.set(k, [[x, y, r, id, kind]]) }
    const line = (x0: number, y0: number, x1: number, y1: number, r: number, id = '', kind = 4) => { const m = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 5) || 1; for (let i = 0; i <= m; i++) dot(mix(x0, x1, i / m), mix(y0, y1, i / m), r, id, kind) }
    // On the real map, with nowhere else to go, the well known, and the stops of an open run, may lie over their own line where it is still faint, and the best known over any line, a faint one first.
    const lit = new Set(this.strong().map(q => q.e)), run = this.lit(), ends = run && [...run], close = !!geo && !run && z >= LAST_Z, sought = (q: Stop) => q.rank > 15 || !geo && ringed(q) || !!run?.has(q.id)
    // track just out of sight counts too, or a name would have to move once it comes into view
    const about = (a: Float32Array) => { const n = a.length, off = (k: 0 | 1, size: number) => Math.max(a[k], a[n - 2 + k]) < -size * .5 || Math.min(a[k], a[n - 2 + k]) > size * 1.5; return !off(0, w) && !off(1, h) }
    for (const e of this.edges) if (e.w || about(e.at)) for (let j = 2, a = e.at; j < a.length; j += 2) line(a[j - 2], a[j - 1], a[j], a[j + 1], W / 2 + 1, e.line, !geo || e.key && this.s.progress.edges.get(e.line)?.has(e.key) || lit.has(e) ? 3 : 2)
    for (const q of this.stops) if (ringed(q)) for (const g of q.rings) line(...g, Math.max(1.9, W) + (q.id === picked ? MARK : 0) + 1); else if (z > 3 && !geo) for (const p of q.plain ? q.lanes : [q.ring]) dot(p[0] + q.tick[0] * W * .9, p[1] + q.tick[1] * W * .9, W * .32 + 1, q.id)
    for (const g of this.links()) line(...g, 2)
    const reach = Math.max(1.9, W) + (picked ? MARK : 0) + 1
    /** What a name would touch: 0 nothing, 1 only its own line where that is faint, 2 another faint line, 3 a line in full colour or a line of the diagram, 4 a mark or a link. Stops looking past `most`. */
    const touch = (b: Box, q: Stop, most: number) => {
      const x0 = b[0], y0 = b[1], x1 = x0 + b[2], y1 = y0 + b[3], cy1 = Math.floor((y1 + reach) / C); let worst = 0
      for (let x = Math.floor((x0 - reach) / C), cx1 = Math.floor((x1 + reach) / C); x <= cx1; x++) for (let y = Math.floor((y0 - reach) / C); y <= cy1; y++) {
        const cell = dots.get(x * 4096 + y); if (!cell) continue
        for (const [px, py, r, own, kind] of cell) {
          if (kind <= worst || kind === 4 && own === q.id) continue
          const dx = px < x0 ? x0 - px : px > x1 ? px - x1 : 0, dy = py < y0 ? y0 - py : py > y1 ? py - y1 : 0
          if (dx * dx + dy * dy < r * r) { worst = kind === 2 && q.ends.some(o => o.e.line === own) ? Math.max(worst, 1) : kind; if (worst > most) return worst }
        }
      }
      return worst
    }
    /** How much of a name would lie over track in full colour. */
    const bold = (b: Box) => cover(b, 3), under = (b: Box) => cover(b, 2)
    const cover = (b: Box, what: number) => { let n = 0; for (let x = Math.floor(b[0] / C); x <= Math.floor((b[0] + b[2]) / C); x++) for (let y = Math.floor(b[1] / C); y <= Math.floor((b[1] + b[3]) / C); y++) for (const [px, py, , , kind] of dots.get(x * 4096 + y) ?? []) if (px > b[0] && px < b[0] + b[2] && py > b[1] && py < b[1] + b[3]) n += kind === what ? 1 : 0; return n * 5 * W / (b[2] * b[3]) }
    const written = (o: Spot) => o.side.replace('~', `~${o.dx}~${o.dy}~`)
    const box = (q: Stop, side: string, gap: number): Box => { const v = this.put(q, this.shape(q.name, side), size, gap); return [v[1], v[2] + size * .1, v[3], v[4] - size * .2] }
    const meet = (a: Box, b: Box) => { if (a[0] >= b[0] + b[2] + 3 || b[0] >= a[0] + a[2] + 3) return false; const part = run ? apart(a, b, size) : size * .4; return a[1] < b[1] + b[3] + part && b[1] < a[1] + a[3] + part } // more than between the lines of one name
    const known = new Map<string, Spot[]>(), over = this.over()
    const spots = (q: Stop) => {
      let out = known.get(q.id); if (out) return out
      const long = Math.max(170, this.width(q.name) * size + 48), was = held.get(q.id), inside = this.room([q.at[0] - long, q.at[1] - 90, long * 2, 180], over) >= 4 && q.at.length === (geo ? q.at.length : 2), kept = inside && this.tried.at.get(q)
      if (kept) { const dx = q.at[0] - kept.x, dy = q.at[1] - kept.y; kept.x += dx; kept.y += dy; for (const o of kept.l) { o.b[0] += dx; o.b[1] += dy } known.set(q.id, kept.l); return kept.l }
      out = []; known.set(q.id, out)
      const own = parseSide(q.side[geo]), gap = this.gap(q, z, W, false, geo), split = q.name.includes(' '), hidden = this.room([q.at[0], q.at[1], 0, 0], over) < 0 // under the panel or a button, or out of view
      const hurry = !!geo && this.moving   // the rest is tried once the map is still
      for (let pin = 0; pin < (geo ? 1 : q.at.length / 2); pin++) for (const side of SIDES) {
        const level = side === 'n' || side === 's', slides = hidden || hurry && q.rank <= 15 ? STAY : hurry || q.rank < 15 && z > 7.6 ? (geo ? CLOSE : NEAR)[level ? 0 : side.length === 1 ? 1 : 2] : level ? ACROSS : side.length === 1 ? DOWN : q.rank >= 30 ? FAR : CORNER
        const base = side + (pin || '') + '~'; for (const max of !split || hurry && q.rank <= 15 ? [''] : level ? ['', '99'] : q.rank >= 30 ? ['', '5', '99'] : ['', '5']) {
          const o = box(q, `${base}0~0~${max}`, gap), l = side.includes('w') ? -1 : 1, u = side.includes('n') ? -1 : 1
          for (const [sx, sy] of slides) {
            if (level && Math.abs(sx * size) > o[2] / 2) continue
            const dx = l * sx || 0, dy = u * sy || 0, b: Box = [o[0] + dx * size, o[1] + dy * size, o[2], o[3]]
            out.push({ side: base + max, dx, dy, b, c: (side === own.side ? 0 : .15) + (pin === own.pin ? 0 : .1) + (Math.abs(sx) + Math.abs(sy)) * .12 + (max ? .05 : 0) + (!inside && this.room(b, over) < 4 ? 2 : 0) - (!inside && was && was === `${base}${dx}~${dy}~${max}` ? .5 : 0) })
          }
        }
      }
      out.sort((a, b) => a.c - b.c); if (inside && !hurry && !fixed.length) this.tried.at.set(q, { x: q.at[0], y: q.at[1], l: out }); return out
    }
    const put = new Map<string, { q: Stop; b: Box; side: string }>(), wide = Math.max(200, size * 14), still = fixed.filter(q => q.id !== picked).map(q => box(q, q.side[0], this.gap(q, z, W, true, 0)))
    const on = (o: Spot, q: Stop) => o.on ??= touch(o.b, q, geo && sought(q) ? 3 : 0)
    const clean = (o: Spot, q: Stop) => o.clean ??= touch(o.b, q, 0) === 0
    const just = (o: Spot, q: Stop) => o.just ??= near(o.b, q, true)
    const good = (o: Spot, q: Stop) => o.ok ??= !still.some(b => meet(o.b, b)) && clean(o, q) && near(o.b, q), fair = (o: Spot, q: Stop) => o.ok || !still.some(b => meet(o.b, b)) && clean(o, q) && just(o, q)
    /** Everywhere round its mark that a well known name would read as its own, clear of all track first, then with the least under its letters. Many places are tried, so the track about is painted on a small grid once and added up. */
    const searched = new Map<Stop, Spot[]>(), fine = (q: Stop, last = false) => {
      const had = searched.get(q) ?? []; if (searched.has(q) && !last || !q.rings.length || this.room([q.at[0], q.at[1], 0, 0], over) < 0) return had
      const away = last || q.rank >= 30 ? AWAY : 1.4, gap = this.gap(q, z, W, false, geo), r = Math.max(1.9, W) + size * away, step = z < 10 && (!geo || q.rank >= 30) ? 1 : 2, best = new Map<number, Spot>()
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const [a, b, c, d] of q.rings) { x0 = Math.min(x0, a, c); x1 = Math.max(x1, a, c); y0 = Math.min(y0, b, d); y1 = Math.max(y1, b, d) }
      const [mine, all] = near.about(q, 160), worst = q.rank >= 30 && !run ? 3 : geo ? run || last ? 2 : 1 : 0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
      const others = all.map(m => [Math.hypot(m[0] - cx, m[1] - cy), m] as const).sort((a, b) => a[0] - b[0]).map(m => m[1])   // the nearest rule out most places
      const far = (x: number, y: number, w: number, h: number, l: Mark[], least: number) => { let d = Infinity; for (const m of l) { const dx = m[0] < x ? x - m[0] : m[0] > x + w ? m[0] - x - w : 0, dy = m[1] < y ? y - m[1] : m[1] > y + h ? m[1] - y - h : 0, e = Math.sqrt(dx * dx + dy * dy) - m[2]; if (e < d) { d = e; if (d < least) return d } } return d }
      const lines = (max: string) => this.shape(q.name, `e~0~0~${max}`).lines.join('|'), forms = (q.name.includes(' ') ? q.rank >= 30 ? ['', '5', '99'] : ['', '5'] : ['']).filter((m, i, all) => all.findIndex(o => lines(o) === lines(m)) === i).flatMap(max => ['e', 'w', 'n'].map(side => ({ side, max, o: box(q, `${side}~0~0~${max}`, gap), ink: this.ink(q, `${side}~0~0~${max}`, size, gap) }))), long = Math.max(...forms.map(f => f.o[2])), tall = Math.max(...forms.map(f => f.o[3]))
      const left = Math.floor(x0 - r - long) - 2, top = Math.floor(y0 - r - tall) - 4, cols = Math.ceil(x1 + r + long) + 4 - left, rows = Math.ceil(y1 + r + tall) + 6 - top, paint = new Uint8Array(cols * rows), sum = new Float64Array((cols + 1) * (rows + 1))
      for (let i = Math.floor((left - reach) / C); i <= Math.floor((left + cols + reach) / C); i++) for (let j = Math.floor((top - reach) / C); j <= Math.floor((top + rows + reach) / C); j++) for (const [px, py, pr, own, kind] of dots.get(i * 4096 + j) ?? []) {
        if (kind === 4 && own === q.id) continue   // Victoria is a line as well
        const mine = q.ends.some(o => o.e.line === own), v = (kind === 2 && mine ? 1 : kind) > worst ? 5 : kind === 3 ? mine ? 3 : 4 : mine ? 1 : 2
        for (let y = Math.max(0, Math.ceil(py - pr - top)); y < rows && y <= py + pr - top; y++) { const half = Math.sqrt(Math.max(0, pr * pr - (y + top - py) ** 2)); for (let x = Math.max(0, Math.ceil(px - half - left)); x < cols && x <= px + half - left; x++) if (paint[y * cols + x] < v) paint[y * cols + x] = v }
      }
      // its own line before another's, and faint before full colour; the last may not be covered at all
      const worth = [0, 1, 5, 1.3, 6, 1e6]
      for (let y = 0; y < rows; y++) for (let x = 0, line = 0; x < cols; x++) { line += worth[paint[y * cols + x]]; sum[(y + 1) * (cols + 1) + x + 1] = sum[y * (cols + 1) + x + 1] + line }
      for (const [form, { side, max, o, ink }] of forms.entries()) {
        const extra = max === '99' ? .1 : 0, parts = ink.map(b => [b[0] - o[0] - left, b[1] - o[1] - top, b[2] + 1, b[3] + 1]), row = cols + 1, area = ink.reduce((n, b) => n + b[2] * b[3], 0)
        for (let x = x0 - r - o[2]; x < x1 + r; x += step) {
          const mid = x + o[2] / 2; if ((mid < x0 - o[2] * .3 ? 'w' : mid > x1 + o[2] * .3 ? 'e' : 'n') !== side) continue
          for (let y = y0 - r - o[3]; y < y1 + r; y += step) {
            const ax = Math.max(x0 - x - o[2], x - x1, 0), ay = Math.max(y0 - y - o[3], y - y1, 0); if (ax * ax + ay * ay > r * r) continue
            let n = 0
            for (const b of parts) { const l = Math.floor(x + b[0]), t = Math.floor(y + b[1]) * row, u = Math.min(rows, Math.ceil(y + b[1] + b[3])) * row, e = Math.min(cols, Math.ceil(x + b[0] + b[2])); n += sum[u + e] - sum[t + e] - sum[u + l] + sum[t + l] }
            if (n >= 1e6) continue
            const mx = Math.max(x - cx, 0, cx - x - o[2]), my = Math.max(y - cy, 0, cy - y - o[3]); let c = Math.sqrt(mx * mx + my * my) / size * .1 + (n ? .3 + n / area * 2 : 0) + extra
            const key = (form * 256 + Math.floor((x - left) / 6)) * 256 + Math.floor((y - top) / 6), was = best.get(key); if (was && was.c <= c) continue
            const d = far(x, y, o[2], o[3], mine, 1.5); if (d < 1.5 || d > size * away || far(x, y, o[2], o[3], others, d + .7) < d + .7) continue
            const b: Box = [x, y, o[2], o[3]]; if (this.room(b, over) < 4) c += 9; if (was && was.c <= c) continue
            best.set(key, { side: `${side}~${max}`, dx: (x - o[0]) / size, dy: (y - o[1]) / size, b, fine: true, c })
          }
        }
      }
      const out = [...best.values()].sort((a, b) => a.c - b.c); searched.set(q, out); return out
    }
    /** The best place that will do. One already named keeps its side if it can, then its lines, so that it slides there and need not go out and come back. */
    const pick = (q: Stop, will: (o: Spot) => boolean, might = will, more: Spot[] = []) => {
      const all = more.length ? [...spots(q), ...more] : spots(q), was = held.get(q.id); if (!was) return all.find(will)
      const [side, , , max] = was.split('~'), same = `${side}~${max}`, alike = (o: Spot) => o.c < 2 && this.slides(q.name, was, o.side.replace('~', '~0~0~'))
      return all.find(o => o.c < 2 && o.side === same && will(o)) ?? all.find(o => alike(o) && will(o)) ?? (might === will ? undefined : all.find(o => alike(o) && might(o))) ?? all.find(will)
    }
    for (const q of list) {
      if (put.size >= most && q.id !== picked) break
      // While the map moves a name keeps its place as long as that is still good.
      const was = held.get(q.id), may = run ? geo ? 2 : 0 : q.rank >= 30 ? 3 : close ? 2 : 1; if (was) { const b = box(q, was, this.gap(q, z, W, false, geo)); let hit = false; for (const p of put.values()) if (meet(b, p.b)) { hit = true; break } if (!hit && this.room(b, over) >= 4 && !still.some(o => meet(b, o)) && (touch(b, q, 0) === 0 && near(b, q) || (q.rank >= 30 || geo && sought(q) || close || run?.has(q.id)) && touch(b, q, may) <= may && near(b, q, true))) { put.set(q.id, { q, b, side: was }); continue } }
      const all = spots(q), by: { q: Stop; b: Box; side: string }[] = [...put.values()].filter(p => Math.abs(p.b[0] + p.b[2] / 2 - q.at[0]) < wide + p.b[2] && Math.abs(p.b[1] + p.b[3] / 2 - q.at[1]) < wide), at = (b: Box) => by.filter(p => meet(b, p.b))
      const open = (o: Spot) => !by.some(p => meet(o.b, p.b)) && good(o, q); let to: Spot | undefined
      // failing that it goes where it can slide to
      to = pick(q, open, o => !by.some(p => meet(o.b, p.b)) && fair(o, q))
      if (!to && sought(q)) to = all.find(o => !by.some(p => meet(o.b, p.b)) && fair(o, q))
      if ((q.rank > 15 || !geo && ringed(q)) && (!to || to.c >= 2)) for (const o of all) {
        if (to && o.c >= to.c) break
        if (!fair(o, q)) continue
        // see whether the names in the way can all go somewhere else that is in view
        const block = at(o.b), gone = new Set(block.map(p => p.q.id)), taken = [o.b, ...[...put.values()].filter(p => !gone.has(p.q.id)).map(p => p.b)], moves: { q: Stop; b: Box; side: string }[] = []
        if (block.every(p => { const n = pick(p.q, n => n.c < 2 && !taken.some(b => meet(n.b, b)) && (good(n, p.q) || !geo && fair(n, p.q))); if (n) { taken.push(n.b); moves.push({ q: p.q, b: n.b, side: written(n) }) } return !!n })) { for (const m of moves) put.set(m.q.id, m); to = o; break }
      }
      const cut = to && to.c >= 2 ? to : undefined; if (cut) to = undefined   // under a button or off the edge: only if nothing in view will do
      if (!to && (sought(q) || run?.has(q.id)) && !this.moving) {
        const l = fine(q).filter(o => !still.some(b => meet(o.b, b))); to = l.find(o => !by.some(p => meet(o.b, p.b)))
        // or another of the best known makes room, the same way
        if (!to) for (const o of l) {
          const block = at(o.b); if (block.length > 2 || block.some(p => p.q.rank < 30)) continue
          const taken = [o.b, ...[...put.values()].filter(p => !block.includes(p)).map(p => p.b)], moves: { q: Stop; b: Box; side: string }[] = []
          if (block.every(p => { const n = pick(p.q, n => n.c < 2 && !taken.some(b => meet(n.b, b)) && !still.some(b => meet(n.b, b)) && (n.fine || fair(n, p.q)), undefined, fine(p.q)); if (n) { taken.push(n.b); moves.push({ q: p.q, b: n.b, side: written(n) }) } return !!n })) { for (const m of moves) put.set(m.q.id, m); to = o; break }
        }
      }
      if (!to && geo && sought(q)) {
        const top = run ? run.has(q.id) ? 2 : 1 : q.rank >= 30 ? 3 : 1, free = all.filter(o => o.c < 2 && !by.some(p => meet(o.b, p.b)) && !still.some(b => meet(o.b, b)) && on(o, q) <= top && just(o, q)), at = (k: number) => free.find(o => o.on! <= k)
        to = free.find(o => o.on! <= 1 && near(o.b, q)) ?? at(1) ?? at(2) ?? (top < 3 ? q.id === ends?.[0] || q.id === ends?.at(-1) ? all.find(o => o.c < 2 && on(o, q) <= 2 && !by.some(p => meet(o.b, p.b))) : undefined : free.map(o => [bold(o.b), o] as const).filter(o => o[0] < .2).sort((a, b) => a[0] - b[0])[0]?.[1])
      }
      if (!to && run?.has(q.id)) to = all.find(o => o.c < 2 && !by.some(p => meet(o.b, p.b)) && !still.some(b => meet(o.b, b)) && touch(o.b, q, geo ? 2 : 0) <= (geo ? 2 : 0) && near(o.b, q, true, true))
      to ??= cut; if (to) put.set(q.id, { q, b: to.b, side: written(to) })
    }
    const crosses = (p: { q: Stop; side: string }) => this.ink(p.q, p.side, size, this.gap(p.q, z, W, false, geo)).some(b => touch(b, p.q, 0))
    for (const [id, p] of put) if ((close || sought(p.q)) && crosses(p)) this.crossed.add(id)
    const out = new Map([...put].map(([id, p]) => [id, p.side]))
    // Close in on the real map nobody goes unnamed for want of a clear place: once all the others have theirs, faint track will do. That takes long to look for, so it is done a few names a frame.
    const rest = close && !this.moving ? list.filter(q => !put.has(q.id)) : []
    if (rest.length) this.later = () => {
      const t = performance.now(), found: [Stop, string][] = []
      while (rest.length && performance.now() - t < 2) {
        const q = rest.shift()!, near = [...put.values()], to = fine(q, true).find(o => o.c < 9 && !near.some(p => meet(o.b, p.b))); if (!to) continue
        const p = { q, b: to.b, side: written(to) }; put.set(q.id, p); out.set(q.id, p.side); found.push([q, p.side]); if (crosses(p)) this.crossed.add(q.id)
      }
      if (!rest.length) { this.later = null; if (this.left?.spots === out) this.left.part = false }
      return found
    }
    return out
  }
  /** Whether a name would read as its own station's: clearly nearer to that mark than to any other, with a name or without one. `just`: nearer at all, and small stops do not count while the map is too small to name them. */
  private nearest(z: number, W: number, geo: number) {
    const C = 32, { w, h } = this, run = this.lit(), R = Math.max(1.9, W), marks = new Map<number, [number, number, number, Stop][]>(), own = new Map<Stop, [number, number, number][]>()
    const add = (x: number, y: number, r: number, q: Stop) => { const l = own.get(q); if (l) l.push([x, y, r]); else own.set(q, [[x, y, r]]); const k = Math.floor(x / C) * 4096 + Math.floor(y / C), c = marks.get(k); if (c) c.push([x, y, r, q]); else marks.set(k, [[x, y, r, q]]) }
    for (const q of this.stops) {
      if (q.at[0] < -w * .5 || q.at[0] > w * 1.5 || q.at[1] < -h * .5 || q.at[1] > h * 1.5) continue
      if (ringed(q)) for (const [x0, y0, x1, y1] of q.rings) { const m = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4); for (let i = 0; i <= m; i++) add(m ? mix(x0, x1, i / m) : x0, m ? mix(y0, y1, i / m) : y0, R, q) }
      else if (geo) add(q.ring[0], q.ring[1], W * .27, q)
      else for (const p of q.plain ? q.lanes : [q.ring]) add(p[0] + q.tick[0] * W * .8, p[1] + q.tick[1] * W * .8, W * .4, q)
    }
    const gap = (b: Box, x: number, y: number, r: number) => Math.hypot(Math.max(b[0] - x, 0, x - b[0] - b[2]), Math.max(b[1] - y, 0, y - b[1] - b[3])) - r
    const rival = (o: Stop, q: Stop, just: boolean, faint = false) => o !== q && !(faint && run?.has(q.id) && !run.has(o.id)) && !(just && z < 6 && !ringed(o)) && !paired(o.id, q.id)   // `faint`: with a run open, its stops need only be told from each other, as the rest are faint
    const reads = (b: Box, q: Stop, just = false, faint = false) => {
      let d = Infinity; for (const [x, y, r] of own.get(q) ?? []) d = Math.min(d, gap(b, x, y, r)); if (d === Infinity) return true
      const far = just ? Math.max(d, 0) + (q.rank < 30 ? 1 : .7) : Math.max(d, 0) * 1.3 + 2.5, m = far + R
      for (let x = Math.floor((b[0] - m) / C); x <= Math.floor((b[0] + b[2] + m) / C); x++) for (let y = Math.floor((b[1] - m) / C); y <= Math.floor((b[1] + b[3] + m) / C); y++) for (const [px, py, r, o] of marks.get(x * 4096 + y) ?? []) if (rival(o, q, just, faint) && gap(b, px, py, r) < far) return false
      return true
    }
    return Object.assign(reads, { about: (q: Stop, r: number): [Mark[], Mark[]] => {
      const others: Mark[] = [], [x, y] = q.at
      for (const c of marks.values()) for (const [px, py, pr, o] of c) if (Math.abs(px - x) < r && Math.abs(py - y) < r && rival(o, q, true)) others.push([px, py, pr])
      return [own.get(q) ?? [], others]
    } })
  }
  private trackCells(z: number) {
    const cells = new Set<number>(), ox = this.w / 2 - this.cam.x * z, oy = this.h / 2 - this.cam.y * z
    for (const e of this.edges) if (e.w) for (let j = 2, a = e.at; j < a.length; j += 2) {
      const x0 = a[j - 2] - ox, y0 = a[j - 1] - oy, dx = a[j] - ox - x0, dy = a[j + 1] - oy - y0, m = Math.min(400, Math.ceil(Math.hypot(dx, dy) / (CELL * .7))) || 1
      for (let k = 0; k <= m; k++) cells.add((Math.floor((x0 + dx * k / m) / CELL) + 8192) * 16384 + Math.floor((y0 + dy * k / m) / CELL) + 8192)
    }
    return cells
  }
}

const LINKED = [['bank', 'monument']], paired = (a: string, b: string) => LINKED.some(l => l.includes(a) && l.includes(b)), ringed = (q: Stop) => q.end || q.big && !(q.plain && q.k < .5)
// Small moves to try for a name over or under its station, beside it, and off a corner, in text sizes. Outwards is positive.
const ACROSS = [0, .4, .8].flatMap(y => [0, .4, -.4, .8, -.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.4, -2.4].map(x => [x, y])), DOWN = [0, .4, .8, 1.2].flatMap(x => [0, .4, -.4, .8, -.8].map(y => [x, y])), CORNER = [0, .4, .8, 1.2, 1.6].flatMap(x => [0, .4, .8, 1.2].map(y => [x, y]))
const FAR = [...CORNER, ...[1.6, 2, 2.4, 2.8].flatMap(y => [0, .4, .8, 1.2].map(x => [x, y]))]
const STAY = [[0, 0]], NEAR = [ACROSS, DOWN, CORNER].map(a => a.filter(([x, y]) => Math.abs(x) + Math.abs(y) < 1.3)), CLOSE = NEAR.map(a => a.filter(([x, y]) => Math.abs(x) + Math.abs(y) < .9))
/** How far from its mark, in text sizes, the name of one of the best known may go to keep off the track. */
const AWAY = 2
/** How far the track keeps from letters written across it, in px. */
const HALO = 2.5
/** The least between the names of two stations while a run is open. A name of two lines and another under it, evenly spaced, read as one name of three. */
const apart = (a: Box, b: Box, size: number) => size * (Math.max(a[3], b[3]) > size * 1.4 ? .8 : .45)
/** How far a name slides to a new place, in text sizes. Further than that it goes out before it comes back, so it is never there twice. */
const SLIDE = 10
/** And the fastest it goes, in px a millisecond. */
const SPEED = .3
const LEAN: Record<string, number> = { left: 0, center: .5, right: 1 }
const BUTTON = 44, CELL = 6, SIDES = ['e', 'w', 'n', 's', 'ne', 'se', 'nw', 'sw']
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
