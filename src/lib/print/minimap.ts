// The whole network, tiny: done track in colour, the rest grey.
import type { Network } from '../types'
import type { Schematic } from '../map/geometry'
import type { Progress } from '../progress'
import { UNRUN, isDone, type Pt } from './shared'
import { drawing, type Drawing } from './drawing'
let kept: Drawing | undefined
export function miniMap(c: CanvasRenderingContext2D, d: { world: { net: Network }; schematic?: Schematic }, p: Progress, b: { x: number; y: number; w: number; h: number }) {
  const m = kept ??= drawing(d.world.net, d.schematic)
  const xs = m.segs.flatMap(s => s.pts.map(q => q[0])), ys = m.segs.flatMap(s => s.pts.map(q => q[1]))
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const s = Math.min(b.w / (x1 - x0), b.h / (y1 - y0)), oy = b.y + (b.h - s * (y1 - y0)) / 2
  const P = (q: Pt): Pt => [b.x + (q[0] - x0) * s, oy + (q[1] - y0) * s]
  c.lineCap = c.lineJoin = 'round'
  for (const on of [false, true]) for (const e of m.segs) if (isDone(p, e.line, e.a, e.b) === on) {
    c.strokeStyle = on ? d.world.net.lines.find(l => l.id === e.line)!.color : UNRUN; c.lineWidth = on ? 5 : 2.2
    c.beginPath(); e.pts.forEach((q, i) => i ? c.lineTo(...P(q)) : c.moveTo(...P(q))); c.stroke()
  }
}
