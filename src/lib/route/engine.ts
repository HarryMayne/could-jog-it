// Draws one run's route over its streets, on a single canvas. The streets are painted once into square
// tiles, a few per frame, so moving about only ever copies pictures and draws the line and the names.
import { door, nearest, passes, spots, track, wx, wy, worldMetres, type LatLon, type Track } from './geo'
import { CELL, type Area, type Box, type Label, type Main, type Streets, type Way, type Wide } from './streets'

export interface Stop { id: string; name: string; lat: number; lon: number }
export interface Inset { top: number; right: number; bottom: number; left: number; /** buttons in the top right corner: width and height */ corner?: [number, number] }
interface Options { route: LatLon[]; stops: Stop[]; km?: number; inset: Inset; still?: boolean; /** Each at an index into `stops`; half way between two was taken on the way. */ photos?: { src: string; at: number }[]; onphoto?: (i: number) => void; /** Metres along the route: outside this stretch it is faint, and the view fits the stretch. */ part?: [number, number]; /** Fetches a square of streets. */ cell?: (id: string) => Promise<Streets>; onview?: (v: { fit: boolean; in: boolean; out: boolean }) => void }
/** `ids` are the squares of streets under it and `had` which of them it shows, a bit each. */
interface Tile { c: HTMLCanvasElement; used: number; ids: string[]; had: number; age: number; at: number }
interface Cam { x: number; y: number; z: number }
interface Pin { id: string; name: string; x: number; y: number; tx: number; ty: number; far: boolean; end: string; rank: number; w: number }
/** One photo on the map, and where its picture last went. */
interface Pic { i: number; x: number; y: number; img: HTMLImageElement; box?: Box }
interface Name { x: number; y: number; a: number; on: boolean; text: string; w: number; aside: number /* how far the route is to one side of the street, in world units */ }

const T = 512, MAX = 18.5, FONT = '"Google Sans", system-ui, sans-serif'
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const ease = (t: number) => 1 - (1 - t) ** 3
const hit = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]
/** Real widths in metres, drawn a bit generously, and the zoom each kind of way first shows at. */
const ROAD = [17, 13, 9.5, 5, 0, 0], LEAST = [1.6, 1.2, .9, .8, 0, 0], FROM = [9, 11, 13, 14, 14, 14, 8, 13]
/** How near the route has to be to count as running along a street: it may be on the pavement. */
const ON = [22, 19, 14, 9, 6, 6, 0, 0]

export class RouteView {
  private ctx: CanvasRenderingContext2D; private t: Track; private pins: Pin[]; private pics: Pic[] = []; private cam: Cam = { x: .5, y: .35, z: 10 }; private w = 0; private h = 0; private dpr = 1
  private box: Box; private all: Box | null = null; private mpw: number; private main: Main | null = null; private wide: Wide | null = null; private inset: Inset
  /** The squares of streets here now, the ones used longest ago first. */
  private cells = new Map<string, Streets>(); private going = new Set<string>(); private need: string[] = []; private missed = new Map<string, { n: number; until: number }>()
  private tiles = new Map<string, Tile>(); private spare: HTMLCanvasElement[] = []; private frameNo = 0; private age = 0
  private css = {} as Record<'page' | 'soft' | 'ink' | 'muted' | 'unrun' | 'river' | 'line' | 'edge' | 'road' | 'path' | 'onLine', string>; private park = ''; private dark = false
  private raf = 0; private last = 0; private dead = false; private off: (() => void)[] = []; private atFit = true
  private fly: { t0: number; ms: number; a: Cam; b: Cam } | null = null; private vel = { x: 0, y: 0 }; private wheel: { z: number; x: number; y: number } | null = null; private busy = 0
  private widths = new Map<string, number>(); private names = new WeakMap<Way, { k: number; s: Name[] }>(); private grid = new Map<string, number[]>(); private cell = 0; private hot: string | null = null
  private still = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(private canvas: HTMLCanvasElement, private o: Options) {
    this.ctx = canvas.getContext('2d')!; this.inset = o.inset
    this.t = track(o.route, o.km); this.mpw = worldMetres(o.route[0][0])
    const all = o.stops, first = all[0].id, end = all[all.length - 1].id, seen = new Set<string>()
    this.pins = all.filter(s => !seen.has(s.id) && seen.add(s.id)).map((s, i) => {
      const px = wx(s.lon), py = wy(s.lat), { x, y } = !o.part && (s.id === first || s.id === end) ? door(this.t, px, py, s.id !== first, 300 / this.mpw) : { x: px, y: py }, q = nearest(this.t, x, y)
      return { id: s.id, name: s.name, x, y, tx: q.x, ty: q.y, far: q.d * this.mpw > 22, end: s.id === first ? first === end ? 'Start and finish' : 'Start' : s.id === end ? 'Finish' : '', rank: s.id === first || s.id === end ? -1 : i, w: 0 }
    }).sort((a, b) => a.rank - b.rank)
    this.pics = this.place(o.photos ?? [])
    const b: Box = [1, 1, 0, 0], add = (x: number, y: number) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y) }
    const [from, to] = o.part ?? [0, Infinity]; for (let i = 0; i < this.t.n; i++) if (this.t.at[i] >= from && this.t.at[i] <= to) add(this.t.p[i * 2], this.t.p[i * 2 + 1])
    if (o.part) for (const p of this.pins) add(p.tx, p.ty)
    for (const p of this.pins) if (p.far) add(p.x, p.y)
    this.box = b
    // Which bits of the route pass near a point, for telling the streets on it from the ones beside it.
    this.cell = 80 / this.mpw
    for (let i = 0; i < this.t.n - 1; i++) { const p = this.t.p, c = this.cell, x0 = Math.min(p[i * 2], p[i * 2 + 2]), x1 = Math.max(p[i * 2], p[i * 2 + 2]), y0 = Math.min(p[i * 2 + 1], p[i * 2 + 3]), y1 = Math.max(p[i * 2 + 1], p[i * 2 + 3]); for (let x = Math.floor(x0 / c); x <= Math.floor(x1 / c); x++) for (let y = Math.floor(y0 / c); y <= Math.floor(y1 / c); y++) { const k = x + ' ' + y, l = this.grid.get(k); if (l) l.push(i); else this.grid.set(k, [i]) } }
    this.colours()
    const mq = matchMedia('(prefers-color-scheme: dark)'), flip = () => { this.colours(); this.clear(); this.wake() }; mq.addEventListener('change', flip); this.off.push(() => mq.removeEventListener('change', flip))
    const ro = new ResizeObserver(() => this.size()); ro.observe(canvas); this.off.push(() => ro.disconnect())
    document.fonts.load(`600 14px ${FONT}`).finally(() => { if (!this.dead) { this.widths.clear(); this.names = new WeakMap(); for (const p of this.pins) p.w = 0; this.wake() } })
    this.size(); if (!o.still) this.listen()
  }
  /** At a station a photo sits on its ring, otherwise spread along the line to the next one. The two ends go first, as they get the room. */
  private place(photos: { src: string; at: number }[]): Pic[] {
    if (!photos.length) return []
    const t = this.t, at = passes(t, this.o.stops.map(s => [wx(s.lon), wy(s.lat)])), end = this.o.stops.length - 1
    const pics = photos.map(({ src, at: a }, i): Pic => {
      const pin = a % 1 ? undefined : this.pins.find(p => p.id === this.o.stops[a]?.id), img = new Image(); img.onload = () => this.wake(); img.src = src
      if (pin) return { i, x: pin.x, y: pin.y, img }
      const same = photos.flatMap((p, j) => p.at === a ? [j] : []), from = at[Math.floor(a)], to = at[Math.min(end, Math.ceil(a))], m = from + (to - from) * (same.indexOf(i) + 1) / (same.length + 1)
      let s = 0; while (s < t.n - 2 && t.at[s + 1] < m) s++; const f = clamp((m - t.at[s]) / (t.at[s + 1] - t.at[s] || 1), 0, 1)
      return { i, x: t.p[s * 2] + f * (t.p[s * 2 + 2] - t.p[s * 2]), y: t.p[s * 2 + 1] + f * (t.p[s * 2 + 3] - t.p[s * 2 + 1]), img }
    })
    return [...new Set([pics[0], pics[pics.length - 1], ...pics])]
  }
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); for (const f of this.off) f(); this.clear(); this.spare = [] }
  /** The main roads to show at once, and the list of squares to fetch as they come into view. */
  setStreets(m: Main) {
    const b: Box = [...this.box], n = 2 ** CELL; for (const id of m.cells) { const [x, y] = id.split('-').map(Number); b[0] = Math.min(b[0], x / n); b[1] = Math.min(b[1], y / n); b[2] = Math.max(b[2], (x + 1) / n); b[3] = Math.max(b[3], (y + 1) / n) }
    this.main = m; this.all = b; this.age++; this.wake()
  }
  setWide(s: Wide) { this.wide = s; this.age++; this.wake() }
  /** After losing signal: ask again now for whatever is missing. */
  again() { this.missed.clear(); this.wake() }
  /** The squares there are under a box. */
  private squares(x0: number, y0: number, x1: number, y1: number) {
    const n = 2 ** CELL, out: string[] = []; if (!this.main) return out
    for (let y = Math.floor(y0 * n + 1e-6); y < y1 * n - 1e-6; y++) for (let x = Math.floor(x0 * n + 1e-6); x < x1 * n - 1e-6; x++) { const id = `${x}-${y}`; if (this.main.cells.has(id)) out.push(id) }
    return out
  }
  /** The part of the world on screen, and `m` pixels round it. */
  private seen(m = 0): Box { const k = this.k(), x = (this.w / 2 + m) / k, y = (this.h / 2 + m) / k; return [this.cam.x - x, this.cam.y - y, this.cam.x + x, this.cam.y + y] }
  /** Works out which squares this view needs, nearest the middle first, and lets go of old ones. */
  private gather() {
    if (!this.main || !this.o.cell) return
    if (this.level < 13) { this.need = []; return }
    const n = 2 ** CELL, far = (id: string) => { const [x, y] = id.split('-').map(Number); return Math.hypot((x + .5) / n - this.cam.x, (y + .5) / n - this.cam.y) }, all = this.squares(...this.seen(90))
    for (const id of all) { const s = this.cells.get(id); if (s) { this.cells.delete(id); this.cells.set(id, s) } }
    const cap = Math.max(48, all.length * 2); for (const id of this.cells.keys()) { if (this.cells.size <= cap) break; this.cells.delete(id) }
    this.need = all.filter(id => !this.cells.has(id)).map(id => ({ id, d: far(id) })).sort((a, b) => a.d - b.d).map(q => q.id); this.fetch()
  }
  private fetch() {
    const now = performance.now()
    for (const id of this.need) {
      if (this.going.size >= 6) return
      if (this.going.has(id) || this.cells.has(id) || (this.missed.get(id)?.until ?? 0) > now) continue
      this.going.add(id)
      this.o.cell!(id).then(s => { this.cells.set(id, s); this.missed.delete(id) }, () => {
        // Try again, sooner at first, for as long as it is on screen.
        const n = (this.missed.get(id)?.n ?? 0) + 1, wait = Math.min(20000, 1000 * 2 ** n); this.missed.set(id, { n, until: performance.now() + wait }); setTimeout(() => this.wake(), wait + 20)
      }).finally(() => { this.going.delete(id); if (!this.dead) { this.fetch(); this.wake() } })
    }
  }
  setInset(i: Inset) { this.inset = i; if (this.atFit) this.cam = this.fitCam(); this.wake() }

  private colours() {
    const el = this.canvas, was = el.style.color, read = (v: string) => { el.style.color = v; return getComputedStyle(el).color }
    // The site's reduced-motion rule gives everything a very short transition, and mid-transition the old colour is what reads back.
    el.style.setProperty('transition', 'none', 'important')
    el.style.setProperty('forced-color-adjust', 'none')
    this.dark = matchMedia('(prefers-color-scheme: dark)').matches
    // Mixed here, not with color-mix(), which iOS 16.0 and 16.1 cannot read.
    const blend = (a: string, b: string, keep: number) => { const [p, q] = [a, b].map(v => read(`var(--${v})`).match(/[\d.]+/g)!.map(Number)); return `rgb(${[0, 1, 2].map(i => Math.round(p[i] * keep + q[i] * (1 - keep))).join()})` }
    this.css = { page: read('var(--page)'), soft: read('var(--soft)'), ink: read('var(--ink)'), muted: read('var(--muted)'), unrun: read('var(--unrun)'), river: read('var(--river)'), line: read('var(--line)'), onLine: read('var(--on-line)'), road: this.dark ? blend('unrun', 'soft', .62) : read('var(--page)'), path: blend('muted', 'page', this.dark ? .48 : .6), edge: blend('line', 'ink', this.dark ? .62 : .58) }
    el.style.color = was; el.style.removeProperty('transition'); this.park = this.dark ? '#1c2b22' : '#e2f1dd'   // the main map's parks
  }
  private get level() { return Math.max(0, Math.ceil(this.cam.z - .35)) }
  private clear() { for (const t of this.tiles.values()) this.spare.push(t.c); this.tiles.clear() }
  private size() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return
    this.w = w; this.h = h; this.dpr = Math.min(3, devicePixelRatio || 1); this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr)
    if (this.atFit) this.cam = this.fitCam()
    // Drawn at once: resizing wipes the canvas, and waiting a frame would show it blank.
    this.draw(performance.now()); this.wake()
  }
  wake() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(t => { this.raf = 0; this.step(t) }) }

  // Where the map is
  private k(z = this.cam.z) { return T * 2 ** z }
  private fitted?: { w: number; h: number; i: Inset; c: Cam }
  private fitCam(): Cam {
    const { w, h, inset: i, fitted: f } = this; if (f && f.w === w && f.h === h && f.i === i) return f.c
    let c = this.fitIn(i)
    // If the buttons would sit on the route, go under them or beside them, whichever leaves it bigger.
    if (i.corner) { const [cw, ch] = i.corner, k = this.k(c.z), p = this.t.p, x0 = (w / 2 - cw - 14) / k + c.x, y1 = (ch + 14 - h / 2) / k + c.y; for (let q = 0; q < p.length; q += 2) if (p[q] > x0 && p[q + 1] < y1) { const a = this.fitIn({ ...i, right: Math.max(i.right, cw + 20) }), b = this.fitIn({ ...i, top: Math.max(i.top, ch + 20) }); c = a.z > b.z ? a : b; break } }
    this.fitted = { w, h, i, c }; return c
  }
  private fitIn(i: Inset): Cam {
    const b = this.box, w = Math.max(60, this.w - i.left - i.right), h = Math.max(60, this.h - i.top - i.bottom)
    const z = Math.min(16.5, Math.log2(Math.min(w / Math.max(b[2] - b[0], 1e-9), h / Math.max(b[3] - b[1], 1e-9)) / T)), k = this.k(z)
    return { x: (b[0] + b[2]) / 2 - (i.left - i.right) / 2 / k, y: (b[1] + b[3]) / 2 - (i.top - i.bottom) / 2 / k, z }
  }
  /** Out as far as all of London, or a little more than the route if that is bigger. */
  private least() { const b = this.all, z = this.fitCam().z - .6; return b ? Math.min(z, Math.max(8.4, Math.log2(Math.min(this.w / (b[2] - b[0]), this.h / (b[3] - b[1])) / T))) : z }
  private keep(c: Cam): Cam { const b = this.all ?? this.box, m = 60 / this.k(c.z); return { x: clamp(c.x, b[0] - m, b[2] + m), y: clamp(c.y, b[1] - m, b[3] + m), z: clamp(c.z, this.least(), MAX) } }
  /** The same place stays under (x, y) while the zoom changes. */
  private about(c: Cam, z: number, x: number, y: number): Cam { z = clamp(z, this.least(), MAX); const d = 1 / this.k(c.z) - 1 / this.k(z); return this.keep({ x: c.x + (x - this.w / 2) * d, y: c.y + (y - this.h / 2) * d, z }) }
  private to(b: Cam, ms = 380) { this.vel = { x: 0, y: 0 }; this.wheel = null; if (this.still.matches) { this.cam = b; this.fly = null } else this.fly = { t0: performance.now(), ms, a: { ...this.cam }, b }; this.wake() }
  private get aim() { return this.fly?.b ?? this.cam }
  private free() { this.atFit = false }
  fit() { this.atFit = true; this.hot = null; this.to(this.fitCam(), 600) }
  /** Zooms about a point, or about the middle of the part of the map nothing covers. */
  zoom(by: number, x?: number, y?: number) { const i = this.inset; this.free(); this.to(this.about(this.aim, this.aim.z + by, x ?? (this.w + i.left - i.right) / 2, y ?? (this.h + i.top - i.bottom) / 2)) }
  pan(dx: number, dy: number) { this.free(); const k = this.k(this.aim.z); this.to(this.keep({ ...this.aim, x: this.aim.x + dx / k, y: this.aim.y + dy / k }), 260) }
  show(id: string) {
    const p = this.pins.find(q => q.id === id); if (!p) return
    this.free(); this.hot = id; const z = Math.max(15.6, this.aim.z), i = this.inset, k = this.k(z)
    this.to(this.keep({ x: p.x - (i.left - i.right) / 2 / k, y: p.y - (i.top - i.bottom) / 2 / k, z }), 700)
  }

  private listen() {
    const c = this.canvas, ptr = new Map<number, { x: number; y: number }>(); let moved = false, multi = false, lastTap = { t: -1e9, x: 0, y: 0 }, slide: { y: number; x: number; y0: number; z: number } | null = null, x0 = 0, y0 = 0, t = 0
    const on = <K extends keyof HTMLElementEventMap>(n: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { c.addEventListener(n, f, o); this.off.push(() => c.removeEventListener(n, f)) }
    const at = (e: MouseEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    on('pointerdown', e => {
      if (e.button) return
      const q = at(e); try { c.setPointerCapture(e.pointerId) } catch { /* the pointer has already gone */ }
      ptr.set(e.pointerId, q); this.fly = null; this.wheel = null; this.vel = { x: 0, y: 0 }; t = e.timeStamp
      if (ptr.size === 1) { moved = multi = false; x0 = q.x; y0 = q.y; slide = e.timeStamp - lastTap.t < 320 && Math.hypot(q.x - lastTap.x, q.y - lastTap.y) < 36 ? { x: q.x, y0: q.y, y: q.y, z: this.cam.z } : null } else { multi = true; slide = null }
    })
    on('pointermove', e => {
      const was = ptr.get(e.pointerId), q = at(e)
      if (!was) { if (e.pointerType === 'mouse') c.style.cursor = this.picAt(q.x, q.y) || this.under(q.x, q.y) ? 'pointer' : ''; return }
      if (!moved && Math.hypot(q.x - x0, q.y - y0) < (e.pointerType === 'mouse' ? 3 : 7) && ptr.size === 1) return
      if (!moved) { moved = true; if (ptr.size === 1) { ptr.set(e.pointerId, q); if (slide) slide.y0 = q.y; t = e.timeStamp; return } }
      this.free()
      if (ptr.size === 1 && slide) this.cam = this.about(this.cam, slide.z + (q.y - slide.y0) / 90, slide.x, slide.y)   // tap, then hold and slide: zoom with one thumb
      else if (ptr.size === 1) {
        const dx = q.x - was.x, dy = q.y - was.y, k = this.k(), dt = Math.max(1, e.timeStamp - t); t = e.timeStamp
        this.cam = this.keep({ ...this.cam, x: this.cam.x - dx / k, y: this.cam.y - dy / k }); const m = Math.min(1, dt / 40); this.vel = { x: this.vel.x * (1 - m) + dx / dt * m, y: this.vel.y * (1 - m) + dy / dt * m }
      } else if (ptr.size === 2) {
        const o = [...ptr].find(([id]) => id !== e.pointerId)![1], d0 = Math.hypot(was.x - o.x, was.y - o.y), d1 = Math.hypot(q.x - o.x, q.y - o.y), k = this.k()
        const mid = { x: (was.x + o.x) / 2, y: (was.y + o.y) / 2 }; this.cam = { ...this.cam, x: this.cam.x - (q.x - was.x) / 2 / k, y: this.cam.y - (q.y - was.y) / 2 / k }
        this.cam = this.about(this.cam, this.cam.z + Math.log2(Math.max(10, d1) / Math.max(10, d0)), mid.x + (q.x - was.x) / 2, mid.y + (q.y - was.y) / 2)
      }
      ptr.set(e.pointerId, q); this.busy = performance.now(); this.wake()
    })
    const up = (e: PointerEvent) => {
      if (!ptr.delete(e.pointerId)) return
      if (ptr.size) { this.vel = { x: 0, y: 0 }; return }
      if (e.type === 'pointercancel') { this.vel = { x: 0, y: 0 }; return }
      if (moved) { if (multi || slide || e.timeStamp - t > 60 || this.still.matches) this.vel = { x: 0, y: 0 }; lastTap.t = -1e9; this.wake(); return }
      if (multi) { this.zoom(-1, x0, y0); return }
      if (slide) { lastTap.t = -1e9; this.zoom(e.shiftKey ? -1 : 1.2, x0, y0); return }
      const q = at(e), pic = this.picAt(q.x, q.y); if (pic) { lastTap.t = -1e9; this.o.onphoto?.(pic.i); return }
      const id = this.under(q.x, q.y); if (id) { this.show(id); lastTap.t = -1e9 } else { this.hot = null; lastTap = { t: e.timeStamp, ...q }; this.wake() }
    }
    on('pointerup', up); on('pointercancel', up)
    on('wheel', e => {
      e.preventDefault(); const q = at(e), d = e.deltaY * (e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? .012 : .0032)
      this.free(); const from = this.wheel?.z ?? this.aim.z; this.fly = null; this.vel = { x: 0, y: 0 }; this.wheel = { z: clamp(from - clamp(d, -.8, .8), this.least(), MAX), ...q }; this.busy = performance.now(); this.wake()
    }, { passive: false })
  }
  private picAt(x: number, y: number) { return this.pics.find(({ box: b }) => b && x > b[0] && x < b[2] && y > b[1] && y < b[3]) }
  private under(x: number, y: number) {
    let best = 24, id = ''; for (const p of this.pins) { const [a, b] = this.xy(p.x, p.y), d = Math.hypot(a - x, b - y); if (d < best) { best = d; id = p.id } }
    return id || this.labels.find(l => x > l.box[0] && x < l.box[2] && y > l.box[1] && y < l.box[3])?.id || ''
  }
  private labels: { id: string; box: Box }[] = []

  private step(now: number) {
    const dt = clamp(now - this.last, 1, 40); this.last = now; let more = false
    if (this.fly) {
      const { a, b, t0, ms } = this.fly, f = clamp((now - t0) / ms, 0, 1), e = ease(f), z = a.z + (b.z - a.z) * e
      // A zoom has one point that stays still. Steering by it keeps the move straight on screen.
      const q = Math.abs(b.z - a.z) < .02 ? e : (2 ** -z - 2 ** -a.z) / (2 ** -b.z - 2 ** -a.z)
      this.cam = { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q, z }; if (f < 1) more = true; else { this.cam = b; this.fly = null }
    } else if (this.wheel) {
      const g = this.wheel, left = g.z - this.cam.z, z = Math.abs(left) < .004 || this.still.matches ? g.z : this.cam.z + left * (1 - Math.exp(-dt / 55))
      this.cam = this.about(this.cam, z, g.x, g.y); if (z === g.z) this.wheel = null; else more = true
    } else if (Math.hypot(this.vel.x, this.vel.y) > .02) {
      const k = this.k(), f = Math.exp(-dt / 280); this.cam = this.keep({ ...this.cam, x: this.cam.x - this.vel.x * dt / k, y: this.cam.y - this.vel.y * dt / k }); this.vel.x *= f; this.vel.y *= f; more = true
    }
    if (this.draw(now) || more) this.wake()
    if (this.o.onview) { const v = { fit: this.atFit, in: this.aim.z < MAX - .01, out: this.aim.z > this.least() + .01 }; if (v.fit !== this.said?.fit || v.in !== this.said.in || v.out !== this.said.out) this.o.onview(this.said = v) }
  }
  private said?: { fit: boolean; in: boolean; out: boolean }

  // Drawing
  private xy(x: number, y: number): [number, number] { const k = this.k(); return [(x - this.cam.x) * k + this.w / 2, (y - this.cam.y) * k + this.h / 2] }
  /** True when there is more to paint. */
  private draw(now: number) {
    const { ctx, dpr } = this; this.frameNo++
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = this.dark ? this.css.page : this.css.soft; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    const more = this.ground(now)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); this.route(); this.words()
    return more
  }
  private ground(now: number) {
    if (!this.main && !this.wide) return false
    this.gather()
    const { ctx, dpr, w, h } = this, L = this.level, kt = this.k() / 2 ** L, n = 2 ** L
    const ox = w / 2 - this.cam.x * this.k(), oy = h / 2 - this.cam.y * this.k()
    const x0 = Math.floor(-ox / kt), x1 = Math.floor((w - ox) / kt), y0 = Math.floor(-oy / kt), y1 = Math.floor((h - oy) / kt)
    // Mid-gesture, spend less of each frame on new tiles.
    const until = performance.now() + (now - this.busy < 120 || this.fly ? 5 : 12); let left = false, made = 0
    const want: [number, number][] = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && y >= 0 && x < n && y < n) want.push([x, y])
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; want.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy))
    for (const [x, y] of want) {
      const key = `${L}/${x}/${y}`; let t = this.tiles.get(key)
      if (!t || this.old(t)) {
        // An old picture stays up until its replacement is ready, so nothing flashes.
        if (this.o.still || !made || performance.now() < until) { const was = t; t = this.paint(L, x, y); this.tiles.set(key, t); if (was) this.bin(was); made++ } else left = true
      }
      const px = (v: number, o: number) => Math.round((o + v * kt) * dpr), X = px(x, ox), Y = px(y, oy), W = px(x + 1, ox) - X, H = px(y + 1, oy) - Y
      if (t) { t.used = this.frameNo; ctx.drawImage(t.c, X, Y, W, H); continue }
      // Until it is ready, borrow the picture from another zoom.
      let found = false
      for (let up = 1; up <= 5 && !found && L - up >= 0; up++) { const s = 2 ** up, p = this.tiles.get(`${L - up}/${Math.floor(x / s)}/${Math.floor(y / s)}`); if (p) { const c = p.c.width / s; ctx.drawImage(p.c, (x % s) * c, (y % s) * c, c, c, X, Y, W, H); p.used = this.frameNo; found = true } }
      if (!found) for (let i = 0; i < 4; i++) { const p = this.tiles.get(`${L + 1}/${x * 2 + i % 2}/${y * 2 + (i >> 1)}`); if (p) { ctx.drawImage(p.c, X + (i % 2) * W / 2, Y + (i >> 1) * H / 2, W / 2, H / 2); p.used = this.frameNo } }
    }
    const cap = Math.max(20, want.length * 2 + 6)
    if (this.tiles.size > cap) for (const [key, t] of [...this.tiles].sort((a, b) => a[1].used - b[1].used).slice(0, this.tiles.size - cap)) if (t.used !== this.frameNo) { this.tiles.delete(key); this.bin(t) }
    return left
  }
  private bin(t: Tile) { if (this.spare.length < 6) this.spare.push(t.c) }
  private has(ids: string[]) { let m = 0; for (let i = 0; i < ids.length; i++) if (this.cells.has(ids[i])) m |= 1 << i; return m }
  /** Whether there is more to show than when it was painted. While squares are still coming it waits for a few at a time. */
  private old(t: Tile) {
    if (t.age !== this.age) return true
    const m = this.has(t.ids); if (m === t.had || (m & t.had) !== t.had) return false
    if (m === 2 ** t.ids.length - 1 || performance.now() - t.at > 250) return true
    setTimeout(() => this.wake(), 260); return false
  }
  private paint(L: number, tx: number, ty: number): Tile {
    const size = T * Math.min(2, Math.max(1, Math.ceil(this.dpr))), c = this.spare.pop() ?? document.createElement('canvas'); c.width = c.height = size
    const g = c.getContext('2d')!, u = size / T, k = size * 2 ** L, ox = tx * size, oy = ty * size, pad = 30 * u, m = 2 ** L * T / this.mpw * u   // m: canvas pixels to a metre
    const sees = (b: Box) => b[0] * k - ox < size + pad && b[2] * k - ox > -pad && b[1] * k - oy < size + pad && b[3] * k - oy > -pad
    const add = (p: Float64Array, close = false) => {
      let lx = p[0] * k - ox, ly = p[1] * k - oy; g.moveTo(lx, ly); const end = p.length - 2
      for (let i = 2; i <= end; i += 2) { const x = p[i] * k - ox, y = p[i + 1] * k - oy; if (i === end || Math.abs(x - lx) + Math.abs(y - ly) > .8) { g.lineTo(x, y); lx = x; ly = y } }
      if (close) g.closePath()
    }
    const areas = (l: Area[]) => { for (const water of [false, true]) { g.fillStyle = water ? this.css.river : this.park; for (const a of l) if (a.water === water && sees(a.box) && (a.box[2] - a.box[0]) * k > 2) { g.beginPath(); for (const r of a.rings) add(r, true); g.fill('evenodd') } } }
    const land = this.dark ? this.css.page : this.css.soft; g.fillStyle = land; g.fillRect(0, 0, size, size); g.lineJoin = g.lineCap = 'round'
    if (this.wide) { areas(this.wide.areas); g.strokeStyle = this.css.river; for (const r of this.wide.rivers) if (sees([r.box[0] - 1e-5, r.box[1] - 1e-5, r.box[2] + 1e-5, r.box[3] + 1e-5])) { g.beginPath(); add(r.p); g.lineWidth = Math.max(r.width > 100 ? 1.5 * u : .8 * u, r.width * m); g.stroke() } }
    const near: Box = [(tx * size - pad) / k, (ty * size - pad) / k, ((tx + 1) * size + pad) / k, ((ty + 1) * size + pad) / k], ids = L >= 13 ? this.squares(...near) : [], t: Tile = { c, used: 0, ids, had: this.has(ids), age: this.age, at: performance.now() }
    if (!this.main || L < 9) return t
    // Up close the streets come in squares, each with finer parks and water in place of the rough ones. Until one arrives, its main roads show.
    const n = 2 ** CELL, rect = (id: string) => { const [x, y] = id.split('-').map(Number), X = Math.floor(x / n * k - ox), Y = Math.floor(y / n * k - oy); return [X, Y, Math.ceil((x + 1) / n * k - ox) - X, Math.ceil((y + 1) / n * k - oy) - Y] as const }
    const here = ids.filter(id => this.cells.has(id)), gone = ids.filter(id => !this.cells.has(id))
    for (const id of here) { const q = rect(id); g.save(); g.beginPath(); g.rect(...q); g.clip(); g.fillStyle = land; g.fillRect(...q); areas(this.cells.get(id)!.areas); g.restore() }
    const pick = (l: Way[]) => l.filter(w => L >= FROM[w.c] && sees(w.box))
    if (!ids.length) this.lines(g, pick(this.main.ways), L, u, m, add)
    else if (gone.length) { g.save(); g.beginPath(); for (const id of gone) g.rect(...rect(id)); g.clip(); this.lines(g, pick(this.main.ways), L, u, m, add); g.restore() }
    if (here.length) this.lines(g, here.flatMap(id => pick(this.cells.get(id)!.ways)), L, u, m, add)
    return t
  }
  private lines(g: CanvasRenderingContext2D, ways: Way[], L: number, u: number, m: number, add: (p: Float64Array) => void) {
    g.strokeStyle = this.css.river; for (const w of ways) if (w.c > 5) { g.beginPath(); add(w.p); g.lineWidth = w.c === 6 ? Math.max(1.2 * u, 10 * m) : Math.max(.7 * u, 2.5 * m); g.stroke() }
    // Paths go under the roads, so a dashed line never crosses a carriageway.
    if (L >= 14) for (const steps of [false, true]) {
      g.beginPath(); for (const w of ways) if (w.c === (steps ? 5 : 4)) add(w.p)
      g.lineCap = 'butt'; g.strokeStyle = this.dark ? this.css.soft : this.css.page; g.lineWidth = Math.max(2.4 * u, 4 * m); g.stroke()
      g.strokeStyle = this.css.path; g.setLineDash(steps ? [1.5 * u, 1.5 * u] : [4 * u, 3 * u]); g.lineWidth = steps ? Math.max(3 * u, 3.5 * m) : (L > 15 ? 1.4 : 1) * u; g.stroke(); g.setLineDash([]); g.lineCap = 'round'
    }
    const width = (cl: number) => Math.max(LEAST[cl] * u * (L > 12 ? 1.6 : 1), ROAD[cl] * m)
    for (const edge of [true, false]) for (const cl of [3, 2, 1, 0]) {
      const fat = width(cl), cased = fat > 3 * u; if (edge && !cased) continue
      g.beginPath(); for (const w of ways) if (w.c === cl) add(w.p)
      g.strokeStyle = edge ? this.dark ? this.css.page : this.css.unrun : cased ? this.css.road : this.css.unrun; g.lineWidth = edge ? fat + 2 * u : fat; g.stroke()
    }
  }

  private get lw() { return this.o.still ? this.pins.length > 20 ? 3.6 : 5 : clamp(4 + (this.cam.z - 10) * .85, 4, 9) }
  private marks: { x: number; y: number; km: number }[] = []
  private route() {
    const { ctx, w, h, cam } = this, { p, w: wt, n, at, twice } = this.t, k = this.k(), lw = this.lw, X = w / 2 - cam.x * k, Y = h / 2 - cam.y * k, m = 40
    // Where the route goes up a street and back down it, the two directions sit side by side.
    const aside = this.o.still ? 0 : clamp((cam.z - 13.2) / 1.6, 0, 1) * (lw * .5 + 1.4)
    const seg: number[] = []; let prev = -1   // x0 y0 x1 y1 at0 at1 joined
    const line = new Path2D(); let open = false, ex = 0, ey = 0
    for (let i = 0; i < n; i++) {
      if (wt[i] * k < .6) continue
      if (prev >= 0) {
        let ax = p[prev * 2] * k + X, ay = p[prev * 2 + 1] * k + Y, bx = p[i * 2] * k + X, by = p[i * 2 + 1] * k + Y
        if (Math.min(ax, bx) < w + m && Math.max(ax, bx) > -m && Math.min(ay, by) < h + m && Math.max(ay, by) > -m) {
          if (aside && twice[prev]) { const l = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / l * aside, ny = -(bx - ax) / l * aside; ax += nx; bx += nx; ay += ny; by += ny }
          if (!open) line.moveTo(ax, ay); else if (Math.abs(ax - ex) + Math.abs(ay - ey) > .3) line.lineTo(ax, ay)
          line.lineTo(bx, by); ex = bx; ey = by; open = true; seg.push(ax, ay, bx, by, at[prev], at[i])
        } else open = false
      }
      prev = i
    }
    // Stations off the route are tied to where it passes them.
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    if (cam.z > 13 && !this.o.still) { ctx.beginPath(); for (const q of this.pins) if (q.far) { const a = this.xy(q.x, q.y), b = this.xy(q.tx, q.ty); if (Math.hypot(a[0] - b[0], a[1] - b[1]) > lw + 6) { ctx.moveTo(...a); ctx.lineTo(...b) } } ctx.strokeStyle = this.css.ink; ctx.lineWidth = 2; ctx.setLineDash([.1, 5]); ctx.stroke(); ctx.setLineDash([]) }
    const fill = lw - (lw > 5 ? 0 : .4); let strong = line
    if (this.o.part) {
      const [from, to] = this.o.part; strong = new Path2D()
      for (let i = 0; i < seg.length; i += 6) { const [ax, ay, bx, by, a, b] = seg.slice(i, i + 6), f = clamp((from - a) / (b - a || 1), 0, 1), g = clamp((to - a) / (b - a || 1), 0, 1); if (g > f) { strong.moveTo(ax + (bx - ax) * f, ay + (by - ay) * f); strong.lineTo(ax + (bx - ax) * g, ay + (by - ay) * g) } }
      ctx.globalAlpha = .34; ctx.strokeStyle = this.css.line; ctx.lineWidth = fill; ctx.stroke(line); ctx.globalAlpha = 1
    }
    ctx.strokeStyle = this.css.edge; ctx.lineWidth = lw + 2; ctx.stroke(strong); ctx.strokeStyle = this.css.line; ctx.lineWidth = fill; ctx.stroke(strong)
    this.marks = []; if (this.o.still) return
    // Arrowheads and kilometres sit at fixed places along the route, so they stay put while the map moves.
    const mpp = this.mpw / k, step = mpp * 78, gap = 2 ** Math.ceil(Math.log2(step)), each = [1, 2, 5, 10, 20, 50].find(q => q * 1000 / mpp > (cam.z > 12.5 ? 62 : 90)) ?? 100
    const heads = new Path2D(), r = lw * .38
    for (let i = 0; i < seg.length; i += 6) {
      const ax = seg[i], ay = seg[i + 1], dx = seg[i + 2] - ax, dy = seg[i + 3] - ay, a = seg[i + 4], span = seg[i + 5] - a, l = Math.hypot(dx, dy)
      if (lw > 6 && l > lw) for (let d = Math.ceil((a - gap / 2) / gap) * gap + gap / 2; d < a + span; d += gap) { const f = clamp((d - a) / span, lw / 2 / l, 1 - lw / 2 / l), x = ax + dx * f, y = ay + dy * f, ux = dx / l * r, uy = dy / l * r; heads.moveTo(x - ux * .6 - uy, y - uy * .6 + ux); heads.lineTo(x + ux * .7, y + uy * .7); heads.lineTo(x - ux * .6 + uy, y - uy * .6 - ux) }
      for (let q = Math.max(1, Math.ceil(a / 1000 / each)) * each; q * 1000 < a + span; q += each) { const f = (q * 1000 - a) / span; this.marks.push({ x: ax + dx * f, y: ay + dy * f, km: q }) }
    }
    ctx.strokeStyle = this.css.onLine; ctx.lineWidth = Math.max(1.5, lw * .2); ctx.stroke(heads)
  }

  private width(text: string, font: string) { const key = font + text; let w = this.widths.get(key); if (w === undefined) { this.ctx.font = `${font} ${FONT}`; w = this.ctx.measureText(text).width; this.widths.set(key, w) } return w }
  private say(text: string, x: number, y: number, colour: string, halo = 4, back = this.dark ? this.css.page : this.css.soft) { const { ctx } = this; ctx.strokeStyle = back; ctx.lineWidth = halo; ctx.strokeText(text, x, y); ctx.fillStyle = colour; ctx.fillText(text, x, y) }
  private words() {
    const { ctx, w, h, lw } = this, taken: Box[] = [], still = this.o.still, clear = (b: Box) => !taken.some(t => hit(t, b)), size = still ? 14 : 15
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'
    const seen = this.pins.map(p => ({ p, at: this.xy(p.x, p.y) })).filter(({ at: [x, y] }) => x > -200 && x < w + 200 && y > -40 && y < h + 40), r = still ? (this.pins.length > 20 ? 2.6 : 4) : clamp(3.6 + (this.cam.z - 10) * .8, this.pins.length > 25 ? 3 : 4, 8.5)
    // Rings first, so no name lands on one that matters more.
    const rings: Box[] = []
    for (const { p, at: [x, y] } of seen) { const q = p.rank < 0 ? r + 1.5 : r; rings.push([x - q, y - q, x + q, y + q]); if (p.rank < 0 || p.id === this.hot || this.cam.z > 12) taken.push([x - q, y - q, x + q, y + q]) }
    for (const { p, at: [x, y] } of [...seen].reverse()) { const q = p.rank < 0 ? r + 1.5 : r; if (p.id === this.hot) { ctx.beginPath(); ctx.arc(x, y, q + 5, 0, 7); ctx.strokeStyle = this.css.ink; ctx.lineWidth = 3; ctx.stroke() } ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.fillStyle = this.css.page; ctx.fill(); ctx.strokeStyle = this.css.ink; ctx.lineWidth = Math.max(1.6, q * .42); ctx.stroke() }
    const [cw, ch] = this.inset.corner ?? [0, 0], hidden = (b: Box) => (b[0] < 6 || b[2] > w - 6 ? 20 : 0) + (b[2] > w - cw && b[1] < ch ? 20 : 0)
    this.labels = []; const font = `600 ${size}px`, small = '500 13px'
    for (const { p, at: [x, y] } of seen.sort((a, b) => (a.p.id === this.hot ? -2 : a.p.rank) - (b.p.id === this.hot ? -2 : b.p.rank))) {
      const two = !still && p.end, g = r + (p.id === this.hot ? 13 : 7), tw = Math.max(p.w ||= this.width(p.name, font), two ? this.width(p.end, small) : 0), th = two ? 36 : 19
      const places: [number, number, number][] = [[x + g, y - th / 2, 0], [x - g - tw, y - th / 2, 1], [x - tw / 2, y - g - th, .5], [x - tw / 2, y + g, .5], [x + g * .6, y - g * .6 - th, 0], [x + g * .6, y + g * .6, 0], [x - g * .6 - tw, y - g * .6 - th, 1], [x - g * .6 - tw, y + g * .6, 1]]
      // An end by the edge of the screen: above or below, moved in until it fits.
      if (p.rank < 0 && tw < w - 24) { const cx = clamp(x - tw / 2, 12, w - 12 - tw), side = x < w / 2 ? 0 : 1; places.push([cx, y - g - th, side], [cx, y + g, side]) }
      const boxOf = (q: [number, number, number]): Box => [q[0] - 3, q[1] - 1, q[0] + tw + 3, q[1] + th + 1], ok = places.filter(q => { const b = boxOf(q); return clear(b) && (p.rank >= 0 && !still || b[0] > 4 && b[2] < w - 4 && b[1] > 4 && b[3] < h - 4) })
      // On a small picture every usual place of an end can lie over the route: then a little further along, or away.
      if (still && p.rank < 0 && !ok.some(q => !this.covers(boxOf(q)))) for (const e of [0, 5, 10, 15]) for (let i = 0; i <= 8; i++) {
        const f = i / 8, cx = x - tw * f, up = (f - .5) * 2 * (th / 2 + g), more: [number, number, number][] = [[cx, y - g - th - e, f], [cx, y + g + e, f], [x + g + e, y - th / 2 + up, 0], [x - g - tw - e, y - th / 2 + up, 1]]
        const q = more.find(q => { const b = boxOf(q); return clear(b) && b[0] > 4 && b[2] < w - 4 && b[1] > 4 && b[3] < h - 4 && !this.covers(b) && !rings.some(o => hit(o, b)) }); if (q) { ok.push(q); break }
      }
      // The side with least of the route behind it reads best.
      const pick = p.id === this.hot || p.rank < 0 || ok.length ? (ok.length ? ok : p.rank < 0 && !still ? places : ok).map(q => ({ q, s: this.covers(boxOf(q)) + hidden(boxOf(q)) + 2 * rings.filter(o => hit(o, boxOf(q))).length })).sort((a, b) => a.s - b.s)[0] : undefined
      // Zoomed out there is no room for every name, so only the ones that hide nothing.
      if (!pick || p.rank >= 0 && p.id !== this.hot && (still || this.cam.z < 12.5 && pick.s > 3)) continue
      const best = pick.q
      const b = boxOf(best); taken.push(b); this.labels.push({ id: p.id, box: b })
      const put = (text: string, f: string, yy: number, c: string) => { const lw = this.width(text, f); ctx.font = `${f} ${FONT}`; this.say(text, best[0] + (tw - lw) * best[2], yy, c, 5) }
      put(p.name, font, best[1] + 10, this.css.ink); if (two) put(p.end, small, best[1] + 27, this.css.muted)
    }
    this.photos(taken, rings, r, hidden)
    for (const q of this.marks) {
      if (q.x < -40 || q.x > w + 40 || q.y < -20 || q.y > h + 20) continue
      // On the line if there is room, otherwise just beside it.
      const text = `${q.km} km`, tw = this.width(text, '600 12px') + 12, side = tw / 2 + lw / 2 + 3, b = [[0, 0], [side, 0], [-side, 0], [0, 15 + lw / 2], [0, -15 - lw / 2]].map(([x, y]): Box => [q.x + x - tw / 2, q.y + y - 10, q.x + x + tw / 2, q.y + y + 10]).find((b, i) => clear(b) && (!i || b[0] > 4 && b[2] < w - 4) && !rings.some(o => hit(o, b))); if (!b) continue
      taken.push(b); ctx.beginPath(); ctx.roundRect(b[0], b[1], tw, 20, 10); ctx.fillStyle = this.css.ink; ctx.fill(); ctx.strokeStyle = this.css.page; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = this.css.page; ctx.font = `600 12px ${FONT}`; ctx.fillText(text, b[0] + 6, b[1] + 10.5)
    }
    if (!this.main || still || this.cam.z < 14) return
    // Street names: the ones being run first and darkest, set beside the line rather than under it.
    const k = this.k(), key = Math.round(this.cam.z * 2) / 2, [x0, y0, x1, y1] = this.seen(), on: Name[] = [], rest: (Name & { c: number })[] = [], areas: Label[] = []
    const near = this.squares(x0, y0, x1, y1).flatMap(id => this.cells.get(id) ?? [])
    for (const s of near) for (const v of s.ways) {
      if (!v.name || v.box[2] < x0 || v.box[0] > x1 || v.box[3] < y0 || v.box[1] > y1) continue
      let c = this.names.get(v); if (c?.k !== key) this.names.set(v, c = { k: key, s: this.placeNames(v, key) })
      for (const q of c.s) if (q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1) { if (q.on) on.push(q); else if (v.c < (this.cam.z < 14.8 ? 2 : 6) || v.c > 5) rest.push({ ...q, c: v.c }) }
    }
    rest.sort((a, b) => a.c - b.c)   // a big road's name before a small one's, whichever square it is in
    const where = new Map<string, [number, number][]>()
    for (const [set, colour, f] of [[on, this.css.ink, '600 13.5px'], [rest, this.css.muted, '500 12.5px']] as const) {
      ctx.font = `${f} ${FONT}`
      for (const q of set) {
        const [x, y] = this.xy(q.x, q.y), same = where.get(q.text); if (same?.some(([a, b]) => Math.hypot(a - x, b - y) < (q.on ? 260 : 340))) continue
        const ca = Math.cos(q.a), sa = Math.sin(q.a), n = Math.ceil(q.w / 16), gap = lw / 2 + 11, mid = q.aside * k
        const at = (off: number) => { const X = x - sa * off, Y = y + ca * off, boxes: Box[] = []; for (let i = 0; i <= n; i++) { const d = (i / n - .5) * q.w; boxes.push([X + ca * d - 8, Y + sa * d - 8, X + ca * d + 8, Y + sa * d + 8]) } return { X, Y, boxes } }
        // On the side of the line the street is, or else the other one.
        const way = mid > 0 ? -1 : 1, put = (q.on ? [mid + way * gap, mid - way * gap] : [0]).map(at).find(o => o.boxes.every(clear)); if (!put) continue
        const { X, Y, boxes } = put
        taken.push(...boxes); if (same) same.push([x, y]); else where.set(q.text, [[x, y]])
        ctx.save(); ctx.translate(X, Y); ctx.rotate(q.a); this.say(q.text, -q.w / 2, .5, colour, 3.5, q.on ? undefined : this.css.road); ctx.restore()
      }
    }
    for (const s of near) for (const a of s.labels) if (a.x > x0 && a.x < x1 && a.y > y0 && a.y < y1) areas.push(a)
    for (const a of areas.sort((a, b) => b.wide - a.wide)) {
      const tw = this.width(a.name, '500 13px'); if (a.wide / this.mpw * k < tw) continue
      const [x, y] = this.xy(a.x, a.y), b: Box = [x - tw / 2 - 4, y - 10, x + tw / 2 + 4, y + 10], same = where.get(a.name)
      if (same?.some(([c, d]) => Math.hypot(c - x, d - y) < 340) || !clear(b) || this.covers(b)) continue
      taken.push(b); if (same) same.push([x, y]); else where.set(a.name, [[x, y]]); ctx.font = `500 13px ${FONT}`; this.say(a.name, x - tw / 2, y, this.css.muted)
    }
  }
  /** Each photo beside the place it was taken, where it covers least. Zoomed out, the ones with no room wait until there is some. */
  private photos(taken: Box[], rings: Box[], r: number, hidden: (b: Box) => number) {
    const { ctx, w, h } = this, still = this.o.still, size = still ? 52 : 64, far = r + size / 2 + 12, d = far * .8
    const close: Box = [0, 0, 112, 72]   // the Close button, in the top left corner
    for (const p of this.pics) {
      p.box = undefined; if (!p.img.complete || !p.img.naturalWidth) continue
      const [x, y] = this.xy(p.x, p.y); if (x < -size || x > w + size || y < -size || y > h + size) continue
      let best: Box | undefined, least = Infinity
      for (const [a, b] of [[0, -far], [0, far], [far, 0], [-far, 0], [d, -d], [-d, -d], [d, d], [-d, d]]) {
        const q: Box = [x + a - size / 2, y + b - size / 2, x + a + size / 2, y + b + size / 2]; if (taken.some(o => hit(o, q)) || !still && hit(close, q) || still && (q[0] < 6 || q[1] < 6 || q[2] > w - 6 || q[3] > h - 6)) continue
        const s = this.covers(q) + hidden(q) + 2 * rings.filter(o => hit(o, q)).length; if (s < least) { least = s; best = q }
      }
      // On the small picture the line matters more.
      if (!best || still && least > 2 && p !== this.pics[0] && p !== this.pics[1]) continue
      p.box = best; taken.push([best[0] - 3, best[1] - 3, best[2] + 3, best[3] + 3])
      const cx = (best[0] + best[2]) / 2, cy = (best[1] + best[3]) / 2, l = Math.hypot(cx - x, cy - y), { naturalWidth: iw, naturalHeight: ih } = p.img, s = Math.min(iw, ih)
      ctx.beginPath(); ctx.moveTo(x + (cx - x) / l * (r + 3), y + (cy - y) / l * (r + 3)); ctx.lineTo(cx, cy); ctx.strokeStyle = this.css.ink; ctx.lineWidth = 2; ctx.stroke()
      ctx.beginPath(); ctx.roundRect(best[0] - 3, best[1] - 3, size + 6, size + 6, 17); ctx.fillStyle = this.css.page; ctx.fill()
      ctx.save(); ctx.beginPath(); ctx.roundRect(best[0], best[1], size, size, 14); ctx.clip(); ctx.drawImage(p.img, (iw - s) / 2, (ih - s) / 2, s, s, best[0], best[1], size, size); ctx.restore()
    }
  }
  /** Roughly how much of the route runs behind a box on screen. */
  private covers(b: Box) { let n = 0; const k = this.k(); for (let i = 0; i <= 4; i++) for (let j = 0; j <= 2; j++) { const q = this.close((b[0] + (b[2] - b[0]) * i / 4 - this.w / 2) / k + this.cam.x, (b[1] + (b[3] - b[1]) * j / 2 - this.h / 2) / k + this.cam.y); if (q.d * k < this.lw / 2 + 5) n++ } return n }
  /** The nearest bit of route, looking only in the next cells along. */
  private close(x: number, y: number) {
    const c = this.cell, X = Math.floor(x / c), Y = Math.floor(y / c), p = this.t.p; let d = Infinity, a = 0, fx = 0, fy = 0
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of this.grid.get(X + i + ' ' + (Y + j)) ?? []) { const ax = p[s * 2], ay = p[s * 2 + 1], dx = p[s * 2 + 2] - ax, dy = p[s * 2 + 3] - ay, l2 = dx * dx + dy * dy, t = l2 ? clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1) : 0, q = Math.hypot(ax + t * dx - x, ay + t * dy - y); if (q < d) { d = q; a = Math.atan2(dy, dx); fx = ax + t * dx; fy = ay + t * dy } }
    return { d, a, fx, fy }
  }
  private placeNames(v: Way, z: number): Name[] {
    const k = this.k(z), tw = this.width(v.name, '600 13.5px'), out: Name[] = []
    // A name beside the line may overhang the end of a short street; one on the road has to fit.
    for (const over of [true, false]) for (const q of spots(v.p, (over ? tw * .7 : tw + 6) / k, 300 / k)) {
      const c = this.close(q.x, q.y), turn = Math.abs(Math.sin(c.a - q.a)), on = c.d * this.mpw < ON[v.c] && turn < .35, aside = (c.fy - q.y) * Math.cos(q.a) - (c.fx - q.x) * Math.sin(q.a)
      if (on !== over) continue
      // A name lying across the line hides both.
      if (!on && [-.5, -.25, 0, .25, .5].some(f => this.close(q.x + Math.cos(q.a) * f * tw / k, q.y + Math.sin(q.a) * f * tw / k).d * k < 13)) continue
      out.push({ ...q, on, text: v.name, w: on ? tw : this.width(v.name, '500 12.5px'), aside })
    }
    return out
  }
}
