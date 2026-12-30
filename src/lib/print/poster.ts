// Poster layout: which photos, where they hang, and which side of the map each is nearest.
import type { World } from '../data'
import type { Entry, Photo, Run } from '../types'
import type { Progress } from '../progress'
import type { Drawing } from './drawing'
import { doneSteps, spread, type Pt } from './shared'

/** Tenths of a millimetre on A2 landscape. A3 is the same shape, so it simply scales. */
export const PW = 5940, PH = 4200
export const PAPERS = { a2: { w: 594, h: 420, label: 'A2' }, a3: { w: 420, h: 297, label: 'A3' } } as const
const EDGE = 150
/** Between joined photos, and the height of the coloured block under them */
export const GAP = 10, TAG = 124

export interface Strip { run: Run; entry: Entry; photos: Photo[]; x: number; y: number; w: number; h: number; pw: number; ph: number; across: boolean }
export interface Box { x: number; y: number; w: number; h: number }

/** Up to `max` photos, dealt out a line at a time, then a run at a time, so no line hogs the edge. */
export function choose(world: World, prog: Progress, max = 24, per = 3) {
  const byLine = new Map<string, { run: Run; entry: Entry; photos: Photo[]; n: number }[]>()
  const entries = [...world.log.entries].filter(e => e.photos.length && world.run.has(e.runId)).sort((a, b) => (prog.number.get(a.id) ?? 0) - (prog.number.get(b.id) ?? 0))
  // Finished runs first; a part-done run still gets its photos up if there is room
  for (const finished of [true, false]) for (const entry of entries) {
    const run = world.run.get(entry.runId)!
    if (prog.runsDone.has(run.id) !== finished) continue
    const q = byLine.get(run.line) ?? []; byLine.set(run.line, q)
    const same = q.find(s => s.run === run)
    if (same) same.photos.push(...entry.photos); else q.push({ run, entry, photos: [...entry.photos], n: 0 })
  }
  let left = max, moved = true
  while (left && moved) {
    moved = false
    for (const q of byLine.values()) {
      const s = q.filter(s => s.n < Math.min(per, s.photos.length)).sort((a, b) => a.n - b.n)[0]
      if (s && left) { s.n++; left--; moved = true }
    }
  }
  return [...byLine.values()].flat().filter(s => s.n).map(s => ({ ...s, photos: spread(s.photos, s.n) }))
}

type Side = 'left' | 'right' | 'top' | 'bottom'
export interface Layout { map: Box; scale: number; ox: number; oy: number; strips: Strip[] }

export function layout(world: World, d: Drawing, picks: ReturnType<typeof choose>, head: Box, foot: Box): Layout {
  const n = picks.reduce((s, p) => s + p.photos.length, 0)
  const pw = n > 18 ? 276 : n > 12 ? 306 : n > 6 ? 364 : 404, ph = pw
  const long = (k: number, unit: number) => k * unit + (k - 1) * GAP
  const needSides = n > 0, needTop = n > 14
  const thick = pw, topThick = ph + GAP + TAG
  const map: Box = { x: EDGE, y: head.y + head.h + 40, w: PW - 2 * EDGE, h: 0 }
  if (needSides) { map.x += thick + 150; map.w -= 2 * (thick + 150) }
  // The top row hangs beside the title, the bottom row beside the key, so neither costs the map much
  if (needTop) map.y = Math.max(map.y, EDGE + topThick + 70)
  map.h = foot.y - 50 - map.y
  const scale = Math.min(map.w / d.box[2], map.h / d.box[3])
  const ox = map.x + (map.w - d.box[2] * scale) / 2 - d.box[0] * scale, oy = map.y + (map.h - d.box[3] * scale) / 2 - d.box[1] * scale
  const P = (id: string): Pt => { const p = d.at.get(id)!; return [ox + p[0] * scale, oy + p[1] * scale] }

  const rail: Record<Side, [number, number]> = { left: [head.y + head.h + 20, foot.y - 90], right: [EDGE, foot.y - 60], top: [head.x + head.w + 80, PW - EDGE - thick - 160], bottom: [0, 0] }
  const sides: Side[] = needTop ? ['left', 'right', 'top'] : ['left', 'right']
  const targets = picks.map(p => {
    const photo = p.photos.map(x => x.station).filter((s): s is string => !!s && d.at.has(s) && p.run.stations.includes(s))
    const done = [...doneSteps(p.entry)].flatMap(i => [p.run.stations[i], p.run.stations[i + 1]]).filter(s => d.at.has(s))
    return (photo.length ? [...photo, ...done] : done.length ? done : p.run.stations.filter(s => d.at.has(s))).map(P)
  })
  const size = picks.map(p => long(p.photos.length, ph) + GAP + TAG), wide = picks.map(p => long(p.photos.length, pw))
  const mid = targets.map(t => t.reduce<Pt>((s, q) => [s[0] + q[0] / t.length, s[1] + q[1] / t.length], [0, 0]))

  /** Where everything lands for one assignment of strips to sides, and how untidy it is. */
  const place = (on: Side[]) => {
    const out: { x: number; y: number; w: number; h: number; from: Pt; to: Pt }[] = []; let cost = 0
    for (const side of sides) {
      const top = side === 'top', idx = picks.map((_, i) => i).filter(i => on[i] === side).sort((a, b) => top ? mid[a][0] - mid[b][0] : mid[a][1] - mid[b][1])
      const len = (i: number) => (top ? wide : size)[i], [r0, r1] = rail[side], used = idx.reduce((s, i) => s + len(i), 0)
      const gap = (r1 - r0 - used) / (idx.length + 1)
      cost += 220 * idx.length ** 2 // share them round the edge
      if (idx.length && gap < 45) cost += (45 - gap) * 400
      // Even gaps, eased towards the stretch each strip shows
      let at = r0 + gap; const pos = idx.map(i => { const p = at; at += len(i) + gap; return p })
      idx.forEach((i, k) => {
        const w = top ? wide[i] : thick, h = top ? topThick : size[i], lo = k ? pos[k - 1] + len(idx[k - 1]) + 50 : r0, hi = (k < idx.length - 1 ? pos[k + 1] - 50 : r1) - len(i)
        pos[k] = Math.max(lo, Math.min(hi, (pos[k] + (top ? mid[i][0] - w / 2 : mid[i][1] - h / 2)) / 2)); if (hi < lo) pos[k] = lo
        const x = top ? pos[k] : side === 'left' ? EDGE : PW - EDGE - thick, y = top ? EDGE : pos[k]
        const from: Pt = top ? [x + w / 2, y + h] : [side === 'left' ? x + w : x, y + h / 2]
        let to = targets[i][0], best = Infinity
        for (const t of targets[i]) { const l = Math.hypot(t[0] - from[0], t[1] - from[1]); if (l < best) { best = l; to = t } }
        cost += best; out[i] = { x, y, w, h, from, to }
      })
    }
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) if (cross(out[i].from, out[i].to, out[j].from, out[j].to)) cost += 1500
    return { out, cost }
  }
  let on: Side[] = picks.map((_, i) => mid[i][0] < PW / 2 ? 'left' : 'right'), best = place(on)
  // Try moving each strip, and swapping each pair, until nothing gets tidier
  for (let round = 0, better = true; better && round < 12; round++) {
    better = false
    const attempt = (next: Side[]) => { const r = place(next); if (r.cost < best.cost - 1) { best = r; on = next; better = true } }
    for (let i = 0; i < on.length; i++) { for (const s of sides) if (s !== on[i]) attempt(on.map((v, k) => k === i ? s : v)); for (let j = i + 1; j < on.length; j++) if (on[i] !== on[j]) attempt(on.map((v, k) => k === i ? on[j] : k === j ? on[i] : v)) }
  }
  const strips = picks.map((p, i): Strip => ({ ...p, x: best.out[i].x, y: best.out[i].y, w: best.out[i].w, h: best.out[i].h, pw, ph, across: on[i] === 'top' }))
  return { map, scale, ox, oy, strips }
}
function cross(a: Pt, b: Pt, c: Pt, d: Pt) { const s = (p: Pt, q: Pt, r: Pt) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return s(a, b, c) !== s(a, b, d) && s(c, d, a) !== s(c, d, b) }
