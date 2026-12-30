// Draws the map on a canvas and handles touch. All geometry is ready before the first frame: a frame only blends two sets of points.
import type { World } from '../data'
import { edgeKey, type Progress } from '../progress'
import { buildEdges, buildRiver, labelLayout, project, type Edge, type Schematic } from './geometry'

export interface State {
  progress: Progress; view: 'diagram' | 'geographic'; selectedRun: string | null; selectedStation: string | null; planned: string[]
  inset: { top: number; right: number; bottom: number; left: number }; interactive: boolean; animateRun: string | null
}
interface Cam { x: number; y: number; z: number }
interface MapEdge extends Edge { key: string; run: string; twin: boolean; at: Float32Array; w: number }
interface Stop { id: string; name: string; d: number[]; g: [number, number]; side: [string, string]; pin: [number, number]; big: boolean; rank: number; tick: [number, number]; at: number[] }
type Box = [number, number, number, number]

const MORPH = 1250, DRAW = 2400, MAX_Z = 34
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const ease = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
// Named first when there is little room: the places people steer by.
const LANDMARKS = new Set('kings-cross-st-pancras waterloo bank oxford-circus stratford paddington victoria london-bridge liverpool-street canary-wharf hammersmith brixton wimbledon richmond clapham-junction heathrow-terminals-2-and-3 epping reading shenfield morden stanmore edgware high-barnet cockfosters uxbridge amersham chesham watford-junction cheshunt chingford walthamstow-central upminster barking lewisham abbey-wood west-croydon crystal-palace ealing-broadway harrow-on-the-hill west-ruislip romford finsbury-park highbury-and-islington camden-town baker-street green-park earls-court willesden-junction canada-water whitechapel euston westminster'.split(' '))

export class MapEngine {
  private ctx: CanvasRenderingContext2D; private edges: MapEdge[]; private byRun = new Map<string, { e: MapEdge; back: boolean }[]>(); private stops: Stop[]; private stop = new Map<string, Stop>()
  private river: { d: Float32Array; g: Float32Array }; private bounds: { d: Box; g: Box }
  private cam: Cam = { x: 85, y: 52, z: 5 }; private w = 0; private h = 0; private dpr = 1
  private t = 0; private morph: { from: number; to: number; t0: number; cam0: Cam; cam1: Cam } | null = null
  private fly: { t0: number; ms: number; a: Cam; b: Cam } | null = null; private vel = { x: 0, y: 0 }; private draw0 = 0; private labelFade = 1; private labelT = 0
  private raf = 0; private dirty = true; private dead = false; private off: (() => void)[] = []
  private css = {} as Record<'page' | 'ink' | 'unrun' | 'river' | 'northern' | 'card', string>; private dark = false; private tint = new Map<string, string>()
  private sprites = new Map<string, HTMLCanvasElement>(); private widths = new Map<string, number>(); private shown: { id: string; box: Box }[] = []; private kept = new Set<string>()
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
    this.stops = world.net.stations.map(st => {
      const m = sch.stations[st.id], side = (x: string): [string, number] => { const q = /^([nsew]+)(\d?)$/.exec(x)!; return [q[1], +q[2] || 0] }, a = side(m.d), b = side(m.g)
      const e = this.edges.find(e => e.a === st.id || e.b === st.id)!, i = e.a === st.id ? 0 : e.n - 1, j = i ? i - 1 : 1, dx = e.d[j * 4] - e.d[i * 4], dy = e.d[j * 4 + 1] - e.d[i * 4 + 1], l = Math.hypot(dx, dy) || 1
      let tick: [number, number] = [-dy / l, dx / l]; const want = [a[0].includes('e') ? 1 : a[0].includes('w') ? -1 : 0, a[0].includes('s') ? 1 : a[0].includes('n') ? -1 : 0]
      if (tick[0] * want[0] + tick[1] * want[1] < 0) tick = [-tick[0], -tick[1]]
      const rank = (LANDMARKS.has(st.id) ? 20 : 0) + st.lines.length * 2 + (ends.has(st.id) ? 4 : 0)
      return { id: st.id, name: st.name, d: m.p, g: project(st.lon, st.lat), side: [a[0], b[0]], pin: [a[1], 0], big: st.lines.length > 1 || m.p.length > 2 || (degree.get(st.id) ?? 0) > 2, rank, tick, at: m.p.map(() => 0) }
    })
    for (const q of this.stops) this.stop.set(q.id, q)
    this.river = buildRiver(sch)
    const span = (f: (q: Stop) => number[]): Box => { const p = this.stops.flatMap(f), x = p.filter((_, i) => i % 2 === 0), y = p.filter((_, i) => i % 2); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] }
    this.bounds = { d: span(q => q.d), g: span(q => q.g) }
    this.t = s.view === 'diagram' ? 0 : 1; if (s.animateRun) this.draw0 = performance.now() + 350
    this.theme(); this.listen(); this.resize(); document.fonts?.load('500 12px "Cabin Variable"').then(() => { this.sprites.clear(); this.widths.clear(); this.wake() })
  }
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); clearTimeout(this.tapTimer); this.off.forEach(f => f()) }

  update(s: State) {
    const o = this.s; this.s = s
    const inset = (['top', 'right', 'bottom', 'left'] as const).some(k => o.inset[k] !== s.inset[k])
    if (s.animateRun !== o.animateRun && s.animateRun) this.draw0 = performance.now() + 350
    if (s.view !== o.view) {
      const to = s.view === 'diagram' ? 0 : 1, cam1 = s.selectedRun ? this.runCam(s.selectedRun) : this.home === 'free' ? this.carry(o.view === 'diagram' ? 0 : 1, to) : this.homeCam()
      this.fly = null; this.vel = { x: 0, y: 0 }
      if (this.reduced.matches || !this.w) { this.t = to; this.morph = null; this.cam = cam1; this.labelFade = 1 } else this.morph = { from: this.t, to, t0: performance.now(), cam0: { ...this.cam }, cam1 }
    } else if (s.selectedStation && (s.selectedStation !== o.selectedStation || inset)) this.reveal(s.selectedStation)
    else if (s.selectedRun !== o.selectedRun || (inset && s.selectedRun)) { if (s.selectedRun) this.go(this.runCam(s.selectedRun)); else if (this.home !== 'free') this.go(this.homeCam()) }
    else if (inset && this.home !== 'free') this.go(this.homeCam())
    this.wake()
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
    // Favour the centre: roughly zone 1 on a phone, most of the map on a big screen.
    const a = this.area(), geo = this.s.view === 'geographic', z = Math.max(all.z, clamp(Math.max(a.w / 118, a.h / 104), geo ? 4.4 : 5.2, 13))
    const cx = geo ? 85 : a.w < 700 ? 84 : 84, cy = geo ? 52 : 52
    return { z, x: cx - (a.cx - this.w / 2) / z, y: cy - (a.cy - this.h / 2) / z }
  }
  private runCam(id: string): Cam {
    const b: Box = [1e9, 1e9, -1e9, -1e9], v = this.s.view === 'diagram' ? 'd' : 'g'
    for (const { e } of this.byRun.get(id) ?? []) for (let i = 0; i < e.n; i++) { const x = e[v][i * 4], y = e[v][i * 4 + 1]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y) }
    if (b[0] > b[2]) return this.homeCam()
    const a = this.area(); return this.fitBox(b, Math.min(64, a.w * .13, a.h * .16))
  }
  /** Same place in the other view, judged by the nearest stations. */
  private carry(from: number, to: number): Cam {
    const a = this.area(), c = this.cam, px = c.x + (a.cx - this.w / 2) / c.z, py = c.y + (a.cy - this.h / 2) / c.z; let sx = 0, sy = 0, sw = 0
    for (const q of this.stops) { const f = from ? q.g : q.d, g = to ? q.g : q.d, w = 1 / ((f[0] - px) ** 2 + (f[1] - py) ** 2 + 4) ** 2; sx += (px + (g[0] - f[0])) * w; sy += (py + (g[1] - f[1])) * w; sw += w }
    const z = this.clampZ(c.z * (to ? 1.15 : 1 / 1.15)); return { z, x: sx / sw - (a.cx - this.w / 2) / z, y: sy / sw - (a.cy - this.h / 2) / z }
  }
  private clampZ(z: number) { return clamp(z, Math.min(this.fitCam().z * .8, 4), MAX_Z) }
  private go(b: Cam, ms = 700) { this.vel = { x: 0, y: 0 }; if (this.morph) { this.morph.cam1 = b; return } if (this.reduced.matches || !this.w) { this.cam = { ...b }; this.fly = null } else this.fly = { t0: performance.now(), ms, a: { ...this.cam }, b }; this.wake() }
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
    add(c, 'wheel', (e: WheelEvent) => { e.preventDefault(); if (this.morph) return; const p = pos(e), k = e.deltaMode ? 16 : 1; this.vel = { x: 0, y: 0 }; this.zoomAt(p.x, p.y, Math.exp(-clamp(e.deltaY * k, -120, 120) * (e.ctrlKey ? .012 : .0028))) }, { passive: false })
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
    for (const q of this.stops) for (let i = 0; i < q.at.length; i += 2) { const j = i + 2 < q.at.length && this.t < .5 ? i + 2 : i, d = segment(x, y, q.at[i], q.at[i + 1], q.at[j], q.at[j + 1]); if (d < ds) { ds = d; bs = q.id } }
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
    for (const k of ['page', 'ink', 'unrun', 'river', 'northern', 'card'] as const) this.css[k] = read(k)
    probe.remove(); this.dark = lum(rgb(this.css.page)) < .3; this.tint.clear(); this.sprites.clear()
  }
  private color(line: string) {
    let c = this.tint.get(line); if (c) return c
    c = line === 'northern' ? this.css.northern : this.world.line.get(line)!.color
    // The darkest lines vanish on the dark page, so lift them a little there.
    const p = rgb(c); if (this.dark && lum(p) < .3) c = `rgb(${p.map(v => Math.round(mix(v, 255, .28))).join()})`
    this.tint.set(line, c); return c
  }
  private resize() {
    const w = this.box.clientWidth, h = this.box.clientHeight; if (!w || !h) return
    const first = !this.w; this.w = w; this.h = h; this.dpr = Math.min(devicePixelRatio || 1, this.s.interactive ? 2.5 : 3); this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr)
    if (first || this.home !== 'free' || this.s.selectedRun) { this.fly = null; const c = this.s.selectedRun ? this.runCam(this.s.selectedRun) : this.homeCam(); if (this.morph) this.morph.cam1 = c; else this.cam = c }
    if (first && this.s.selectedStation && !this.s.selectedRun) { this.reveal(this.s.selectedStation); if (this.fly) { this.cam = (this.fly as { b: Cam }).b; this.fly = null } }
    this.dirty = true; cancelAnimationFrame(this.raf); this.raf = 0; this.frame(performance.now())
  }
  private wake() { this.dirty = true; if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.frame) }
  private lastT = 0
  private frame = (now: number) => {
    this.raf = 0; if (this.dead || !this.w) return
    const dt = Math.min(40, now - this.lastT); this.lastT = now; let more = false
    if (this.morph) {
      const m = this.morph, p = clamp((now - m.t0) / MORPH, 0, 1), k = ease(p); this.t = mix(m.from, m.to, k); this.cam = MapEngine.between(m.cam0, m.cam1, k)
      if (p >= 1) { this.t = m.to; this.morph = null } more = true
    } else if (this.fly) { const f = this.fly, p = clamp((now - f.t0) / f.ms, 0, 1); this.cam = MapEngine.between(f.a, f.b, 1 - (1 - p) ** 3); if (p >= 1) this.fly = null; more = true }
    else if (!this.ptr.size && Math.hypot(this.vel.x, this.vel.y) > .02) { this.cam.x -= this.vel.x * dt / this.cam.z; this.cam.y -= this.vel.y * dt / this.cam.z; const f = Math.exp(-dt / 190); this.vel.x *= f; this.vel.y *= f; this.limit(); more = true }
    const want = this.morph ? 0 : 1; if (this.labelFade !== want) { this.labelFade = this.reduced.matches ? want : clamp(this.labelFade + (want ? dt / 260 : -dt / 140), 0, 1); more = true }
    if (this.draw0 && now < this.draw0 + DRAW) more = true
    if (this.dirty || more) { this.dirty = false; this.render(now) }
    if (more) this.wake()
  }
  private line(z: number) { return clamp(z * .66, 1.7, 10) }

  private render(now: number) {
    const { ctx, cam, w, h, t, s } = this, z = cam.z, W = this.line(z), pitch = W * 1.2, ox = w / 2 - cam.x * z, oy = h / 2 - cam.y * z
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.fillStyle = this.css.page; ctx.fillRect(0, 0, w, h); ctx.lineJoin = 'round'; ctx.lineCap = 'round'
    // river
    const { d, g } = this.river; ctx.beginPath(); for (let i = 0; i < d.length; i += 2) { const x = mix(d[i], g[i], t) * z + ox, y = mix(d[i + 1], g[i + 1], t) * z + oy; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }
    ctx.strokeStyle = this.css.river; ctx.lineWidth = Math.max(3, mix(2.3, 1.5, t) * z); ctx.stroke()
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
      ctx.strokeStyle = c; ctx.lineWidth = wide; ctx.stroke(); if (twin && wide > 2.2) { ctx.strokeStyle = this.css.page; ctx.lineWidth = wide * .36; ctx.stroke() }
    }
    const grey = sel ? blend(this.css.unrun, this.css.page, .45) : this.css.unrun, lines = this.world.net.lines, groups = lines.map(l => ({ l, off: [] as MapEdge[], on: [] as MapEdge[] })), at = new Map(groups.map(q => [q.l.id, q]))
    for (const e of this.edges) if (e.w && e.run !== sel) { const q = at.get(e.line)!; (s.progress.edges.get(e.line)?.has(e.key) && e.run !== animating ? q.on : q.off).push(e) }
    for (const q of groups) stroke(q.off, grey, W, q.l.mode !== 'tube')
    for (const q of groups) stroke(q.on, sel ? blend(this.color(q.l.id), this.css.page, .3) : this.color(q.l.id), W * 1.06, q.l.mode !== 'tube')
    for (const id of plan) if (id !== sel) { // dashed outline in the line's colour, open in the middle
      const es = (this.byRun.get(id) ?? []).map(q => q.e).filter(e => e.w && !s.progress.edges.get(e.line)?.has(e.key)); if (!es.length) continue
      const c = this.color(es[0].line); path(es); ctx.lineCap = 'butt'; ctx.setLineDash([W * 1.5, W * .9]); ctx.strokeStyle = sel ? blend(c, this.css.page, .3) : c; ctx.lineWidth = W * 1.35; ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = this.css.page; ctx.lineWidth = W * .6; ctx.stroke(); ctx.lineCap = 'round'
    }
    if (sel) { const es = (this.byRun.get(sel) ?? []); if (es.length && sel !== animating) stroke(es.map(q => q.e), this.color(es[0].e.line), W * 1.35 + .6, es[0].e.twin, 3) }
    if (animating) this.grow(animating, ease(grow), W * (sel === animating ? 1.35 : 1.06))
    this.stations(z, W, t, sel); this.labels(z, W, sel)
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
    if (es[0].e.twin && wide > 2.2) { ctx.strokeStyle = this.css.page; ctx.lineWidth = wide * .36; ctx.stroke() }
    if (f < 1) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, wide * 1.3, 0, 7); ctx.fill() }
  }
  private stations(z: number, W: number, t: number, sel: string | null) {
    const { ctx, cam, w, h, s } = this, ox = w / 2 - cam.x * z, oy = h / 2 - cam.y * z, on = sel ? new Set(this.world.run.get(sel)?.stations) : null, small = clamp((z - 2.2) / 1.2, 0, 1)
    const soft = blend(this.css.ink, this.css.page, .32), ring = [new Path2D(), new Path2D()], core = [new Path2D(), new Path2D()], dots = [new Path2D(), new Path2D()], ticks = [new Path2D(), new Path2D()]
    const r = Math.max(1.7, W * .86), tick = t < .5 ? 1 - t * 2 : 0, dot = 1 - tick
    for (const q of this.stops) {
      for (let i = 0; i < q.d.length; i += 2) { q.at[i] = mix(q.d[i], q.g[0], t) * z + ox; q.at[i + 1] = mix(q.d[i + 1], q.g[1], t) * z + oy }
      const [x, y] = q.at; if (x < -40 || x > w + 40 || y < -40 || y > h + 40) continue
      const k = on && !on.has(q.id) ? 1 : 0
      if (q.big) { ring[k].moveTo(x, y); core[k].moveTo(x, y); for (let i = 0; i < q.at.length; i += 2) { ring[k].lineTo(q.at[i] + .01, q.at[i + 1]); core[k].lineTo(q.at[i] + .01, q.at[i + 1]) } }
      else if (small > 0) {
        if (tick > 0) { const e = W * (.5 + .75 * tick); ticks[k].moveTo(x, y); ticks[k].lineTo(x + q.tick[0] * e, y + q.tick[1] * e) }
        if (dot > 0) { dots[k].moveTo(x + W * .3 * dot, y); dots[k].arc(x, y, W * .3 * dot, 0, 7) }
      }
    }
    for (const k of [1, 0]) {
      ctx.globalAlpha = small; ctx.lineCap = 'butt'; ctx.strokeStyle = k ? soft : this.css.ink; ctx.lineWidth = Math.max(1.2, W * .62); if (tick > 0) ctx.stroke(ticks[k])
      ctx.fillStyle = this.dark ? this.css.page : this.css.card; if (dot > 0) ctx.fill(dots[k]); ctx.globalAlpha = 1; ctx.lineCap = 'round'
      ctx.strokeStyle = k ? soft : this.css.ink; ctx.lineWidth = r * 2; ctx.stroke(ring[k]); ctx.strokeStyle = this.dark ? this.css.page : this.css.card; ctx.lineWidth = r * 2 - Math.max(1.3, W * .5); ctx.stroke(core[k])
    }
    const q = s.selectedStation && this.stop.get(s.selectedStation)
    if (q) { ctx.lineWidth = r * 2 + 11; ctx.strokeStyle = this.css.ink; ctx.beginPath(); ctx.moveTo(q.at[0], q.at[1]); for (let i = 0; i < q.at.length; i += 2) ctx.lineTo(q.at[i] + .01, q.at[i + 1]); ctx.stroke(); ctx.lineWidth = r * 2 + 6; ctx.strokeStyle = getComputedStyle(this.box).getPropertyValue('--tape') || '#ffc83d'; ctx.stroke(); ctx.lineWidth = r * 2 - 2; ctx.strokeStyle = this.css.ink; ctx.stroke() }
  }
  private measure(size: number) { return (s: string) => { const k = s; let v = this.widths.get(k); if (v === undefined) { this.ctx.font = `500 100px "Cabin Variable", "Gill Sans", sans-serif`; v = this.ctx.measureText(s).width / 100; this.widths.set(k, v) } return v * size } }
  private labels(z: number, W: number, sel: string | null) {
    this.shown = []; if (this.labelFade <= 0) return
    const { ctx, w, h, s } = this, geo = this.t > .5 ? 1 : 0, size = Math.round(clamp(z * 1.25, 10.5, 15) * 2) / 2, on = sel ? new Set(this.world.run.get(sel)?.stations) : null, width = this.measure(size), grid = new Map<number, Box[]>(), next = new Set<string>()
    const hit = (b: Box, add: boolean, pad = 1) => { for (let x = Math.floor((b[0] - pad) / 64); x <= Math.floor((b[0] + b[2] + pad) / 64); x++) for (let y = Math.floor((b[1] - pad) / 64); y <= Math.floor((b[1] + b[3] + pad) / 64); y++) { const k = x * 4096 + y, c = grid.get(k); if (add) c ? c.push(b) : grid.set(k, [b]); else if (c?.some(q => b[0] < q[0] + q[2] + pad && b[0] + b[2] + pad > q[0] && b[1] < q[1] + q[3] && b[1] + b[3] > q[1])) return true } return false }
    // a label may not cover another interchange
    for (const q of this.stops) if (q.big) { const r = W * .8; for (let i = 0; i < q.at.length; i += 2) if (q.at[i] > -20 && q.at[i] < w + 20 && q.at[i + 1] > -20 && q.at[i + 1] < h + 20) hit([q.at[i] - r, q.at[i + 1] - r, r * 2, r * 2], true) }
    const score = (q: Stop) => q.rank + (q.id === s.selectedStation ? 1000 : 0) + (on?.has(q.id) ? 200 : 0) + (this.kept.has(q.id) ? 1.5 : 0)
    const list = this.stops.filter(q => q.at[0] > -80 && q.at[0] < w + 80 && q.at[1] > -30 && q.at[1] < h + 30 && (!on || on.has(q.id) || z > 7)).map(q => [score(q), q] as const).sort((a, b) => b[0] - a[0])
    const most = z < 2.4 ? 14 : z < 3.6 ? 26 : 400; let n = 0
    for (const [, q] of list) {
      if (n >= most && !on?.has(q.id)) break
      const at = q.pin[geo] * 2, gap = q.big ? W * .86 + 3 : W * 1.1 + 3, own = q.side[geo], sides = q.rank > 15 || on?.has(q.id) ? [own, ...(z < 9 || geo ? ['e', 'w', 'n', 's'] : [])] : geo ? [own, 'e', 'w'] : [own]
      for (const side of sides) {
        const l = labelLayout(q.name, side, q.at[at], q.at[at + 1], size, gap, width), b: Box = [l.box[0], l.box[1] + size * .1, l.box[2], l.box[3] - size * .2]
        if (hit(b, false)) continue
        hit(b, true); n++; next.add(q.id); this.shown.push({ id: q.id, box: l.box })
        ctx.globalAlpha = this.labelFade * (on && !on.has(q.id) ? .4 : 1); this.sprite(q.name, l, size); break
      }
    }
    ctx.globalAlpha = 1; this.kept = next
  }
  /** Text is drawn once per size, then copied: far cheaper than drawing haloed text every frame. */
  private sprite(name: string, l: ReturnType<typeof labelLayout>, size: number) {
    const k = `${name}|${size}|${l.anchor}`, d = this.dpr, pad = 4; let c = this.sprites.get(k)
    if (!c) {
      if (this.sprites.size > 1400) this.sprites.clear()
      c = document.createElement('canvas'); c.width = Math.ceil((l.box[2] + pad * 2) * d); c.height = Math.ceil((l.box[3] + pad * 2) * d); const x = c.getContext('2d')!; x.scale(d, d); x.font = `500 ${size}px "Cabin Variable", "Gill Sans", sans-serif`; x.textAlign = l.anchor === 'middle' ? 'center' : l.anchor === 'end' ? 'right' : 'left'; x.lineJoin = 'round'
      const ax = l.x - l.box[0] + pad; x.strokeStyle = this.css.page; x.lineWidth = 3.2; x.globalAlpha = .85; l.lines.forEach((t, i) => x.strokeText(t, ax, l.ys[i] - l.box[1] + pad)); x.globalAlpha = 1; x.fillStyle = this.css.ink; l.lines.forEach((t, i) => x.fillText(t, ax, l.ys[i] - l.box[1] + pad)); this.sprites.set(k, c)
    }
    this.ctx.drawImage(c, Math.round((l.box[0] - pad) * d) / d, Math.round((l.box[1] - pad) * d) / d, c.width / d, c.height / d)
  }
}

function segment(x: number, y: number, ax: number, ay: number, bx: number, by: number) { const dx = bx - ax, dy = by - ay, t = dx || dy ? clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1) : 0; return Math.hypot(x - ax - dx * t, y - ay - dy * t) }
function rgb(c: string): number[] {
  if (c[0] === '#') { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255] }
  const m = c.match(/[\d.]+/g)!.map(Number); return c.startsWith('color(') ? m.slice(0, 3).map(v => v * 255) : m.slice(0, 3)
}
const lum = (p: number[]) => (p[0] * .299 + p[1] * .587 + p[2] * .114) / 255
/** `a` mixed into `b`: keep is how much of a stays. Solid colours, so overlapping strokes never show. */
const blend = (a: string, b: string, keep: number) => { const p = rgb(a), q = rgb(b); return `rgb(${p.map((v, i) => Math.round(mix(q[i], v, keep))).join()})` }
