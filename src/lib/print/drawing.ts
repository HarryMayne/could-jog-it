// The map as plain geometry, for things that are not the interactive map: the poster and the tiny map on the share image.
import type { Network, Station } from '../types'
import { LABEL_LINE, buildEdges, buildRiver, labelLayout, type Schematic } from '../map/geometry'
import { stationPts, type Pt } from './shared'
export interface Seg { line: string; a: string; b: string; pts: Pt[]; d: string }
export interface Label { id: string; x: number; y: number; anchor: 'start' | 'middle' | 'end'; lines: string[] }
export interface Drawing {
  /** x, y, w, h of everything, labels included */
  box: [number, number, number, number]
  /** line width, label size and leading, in the drawing's own units */
  stroke: number; font: number; leading: number
  at: Map<string, Pt>
  /** Path under each station marker: a point for most, a bar across the tracks at an interchange */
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

const FONT = 1.25
function diagram(net: Network, sch: Schematic, broad: boolean): Drawing {
  // Track to colour in is broader, with room for a felt tip
  const STROKE = broad ? 0.95 : 0.72, PITCH = broad ? 1.05 : 0.85
  const station = new Map(net.stations.map(s => [s.id, s])), ends = new Map<string, Pt[]>()
  const segs = buildEdges(sch, station).map((e): Seg => {
    const pts = Array.from({ length: e.n }, (_, i): Pt => [e.d[i * 4] + e.d[i * 4 + 2] * PITCH, e.d[i * 4 + 1] + e.d[i * 4 + 3] * PITCH])
    for (const [id, p] of [[e.a, pts[0]], [e.b, pts[e.n - 1]]] as const) ends.set(id, [...ends.get(id) ?? [], p])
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
    marks.set(s.id, path(far)); at.set(s.id, [(far[0][0] + far[1][0]) / 2, (far[0][1] + far[1][1]) / 2])
    const l = label(s, info.d, far, STROKE), [bx, by, bw, bh] = l.box
    labels.push({ id: s.id, x: l.x, y: l.ys[0], anchor: l.anchor, lines: l.lines }); all.push([bx, by], [bx + bw, by + bh])
  }
  const r = buildRiver(sch).d, river = Array.from({ length: r.length / 2 }, (_, i): Pt => [r[i * 2], r[i * 2 + 1]]).filter(q => q.every(Number.isFinite))
  return { box: bounds(all), stroke: STROKE, font: FONT, leading: FONT * LABEL_LINE, at, marks, segs, labels, river: path(river), diagram: true }
}

/** The live map's own label placing, started from whichever end of the station's bar is on that side. */
function label(s: Station, side: string, far: Pt[], stroke: number) {
  const xs = far.map(p => p[0]), ys = far.map(p => p[1])
  const x = side.includes('e') ? Math.max(...xs) : side.includes('w') ? Math.min(...xs) : (xs[0] + xs[1]) / 2
  const y = side.includes('s') ? Math.max(...ys) : side.includes('n') ? Math.min(...ys) : (ys[0] + ys[1]) / 2
  return labelLayout(s.name, side, x, y, FONT, stroke * (s.lines.length > 1 ? 0.7 : 0.5) + 0.25)
}

export function drawing(net: Network, schematic?: Schematic, broad = false): Drawing {
  if (schematic?.lines) try { return diagram(net, schematic, broad) } catch (e) { console.error('The diagram could not be drawn, using real positions', e) }
  return geographic(net)
}
