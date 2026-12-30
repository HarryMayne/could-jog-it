// The map as plain geometry, for things that are not the interactive map: the poster and the tiny map on the share image.
import type { Network } from '../types'
import { LABEL_LINE, buildEdges, buildRiver, labelLayout, parseSide, type Schematic } from '../map/geometry'
import { stationPts, type Pt } from './shared'
export interface Seg { line: string; a: string; b: string; pts: Pt[]; d: string }
export interface Label { id: string; x: number; y: number; anchor: 'start' | 'middle' | 'end'; lines: string[] }
export interface Drawing {
  /** x, y, w, h of everything, labels included */
  box: [number, number, number, number]
  /** line width, label size and leading, in the drawing's own units */
  stroke: number; font: number; leading: number
  at: Map<string, Pt>
  /** Path under each station marker: a bar across the tracks at an interchange, a short tick towards the name elsewhere */
  marks: Map<string, string>
  segs: Seg[]; labels: Label[]; river?: string; diagram: boolean
}
const path = (p: Pt[]) => 'M' + p.map(q => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join('L')
const bounds = (p: Pt[]): Drawing['box'] => { const x = p.map(q => q[0]), y = p.map(q => q[1]), a = Math.min(...x), b = Math.min(...y); return [a, b, Math.max(...x) - a, Math.max(...y) - b] }

/** Straight lines between real positions, for when the diagram is not there. */
function geographic(net: Network): Drawing {
  const at = new Map([...stationPts(net)].map(([k, [x, y]]) => [k, [x * 2000, y * 2000] as Pt]))
  const segs = net.lines.flatMap(l => l.edges.map(([a, b]): Seg => { const pts = [at.get(a)!, at.get(b)!]; return { line: l.id, a, b, pts, d: path(pts) } }))
  return { box: bounds([...at.values()]), stroke: 4, font: 5, leading: 5, at, marks: new Map([...at].map(([k, p]) => [k, path([p, p])])), segs, labels: [], diagram: false }
}

// The sizes the diagram's names were placed for, so what is clear there is clear here
const FONT = 1.2, STROKE = 0.72, PITCH = 0.76
function diagram(net: Network, sch: Schematic): Drawing {
  const station = new Map(net.stations.map(s => [s.id, s])), ends = new Map<string, Pt[]>(), way = new Map<string, Pt>()
  const segs = buildEdges(sch, station).map((e): Seg => {
    const pts = Array.from({ length: e.n }, (_, i): Pt => [e.d[i * 4] + e.d[i * 4 + 2] * PITCH, e.d[i * 4 + 1] + e.d[i * 4 + 3] * PITCH])
    for (const [id, p] of [[e.a, pts[0]], [e.b, pts[e.n - 1]]] as const) ends.set(id, [...ends.get(id) ?? [], p])
    way.set(e.a, [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]]); way.set(e.b, [pts[e.n - 1][0] - pts[e.n - 2][0], pts[e.n - 1][1] - pts[e.n - 2][1]])
    return { line: e.line, a: e.a, b: e.b, pts, d: path(pts) }
  })
  const at = new Map<string, Pt>(), marks = new Map<string, string>(), labels: Label[] = [], all = segs.flatMap(s => s.pts)
  for (const s of net.stations) {
    const info = sch.stations[s.id]; if (!info) continue
    const own: Pt[] = []; for (let i = 0; i < info.p.length; i += 2) own.push([info.p[i], info.p[i + 1]])
    const pts = ends.get(s.id) ?? own
    // The two points furthest apart, so the bar crosses every track that stops here
    let far: Pt[] = [pts[0], pts[0]], most = -1
    for (const p of pts) for (const q of pts) { const l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (l > most) { most = l; far = [p, q] } }
    const mid: Pt = [(far[0][0] + far[1][0]) / 2, (far[0][1] + far[1][1]) / 2], big = s.lines.length > 1; at.set(s.id, mid)
    const { pin } = parseSide(info.d), hang = own[pin] ?? own[0]
    // The whole spec goes in: labelLayout applies any nudge itself
    const l = labelLayout(s.name, info.d, hang[0], hang[1], FONT, big ? 1.25 : 1), [bx, by, bw, bh] = l.box
    marks.set(s.id, big ? path(far) : tick(mid, way.get(s.id) ?? [1, 0], [bx + bw / 2, by + bh / 2], pts.length < 2, STROKE * 1.25))
    labels.push({ id: s.id, x: l.x, y: l.ys[0], anchor: l.anchor, lines: l.lines }); all.push([bx, by], [bx + bw, by + bh])
  }
  const r = buildRiver(sch).d, river = Array.from({ length: r.length / 2 }, (_, i): Pt => [r[i * 2], r[i * 2 + 1]]).filter(q => q.every(Number.isFinite))
  return { box: bounds(all), stroke: STROKE, font: FONT, leading: FONT * LABEL_LINE, at, marks, segs, labels, river: path(river), diagram: true }
}

/** Square to the track, on the name's side. Where the name sits off the end of a line, a bar across it. */
function tick([x, y]: Pt, [dx, dy]: Pt, name: Pt, end: boolean, reach: number) {
  const l = Math.hypot(dx, dy) || 1, nx = -dy / l * reach, ny = dx / l * reach, vx = name[0] - x, vy = name[1] - y, to = nx * vx + ny * vy
  if (end && Math.abs(to) < reach * Math.hypot(vx, vy) * 0.5) return path([[x - nx, y - ny], [x + nx, y + ny]])
  const k = Math.sign(to) || 1; return path([[x, y], [x + nx * k, y + ny * k]])
}

export function drawing(net: Network, schematic?: Schematic): Drawing {
  if (schematic?.lines) try { return diagram(net, schematic) } catch (e) { console.error('The diagram could not be drawn, using real positions', e) }
  return geographic(net)
}
