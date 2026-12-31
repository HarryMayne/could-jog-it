// Places every name on the diagram beside its own station: square to its mark, at one small distance, clear of everything. Same scene as audit.mjs.
import { createScene } from './collision.mjs'
import { parseSide } from '../../src/lib/map/geometry.ts'
const SIDES = ['e', 'w', 'n', 's', 'ne', 'se', 'sw', 'nw'], r2 = x => Math.round(x * 100) / 100
const encode = (side, pin, dx, dy) => side + (pin || '') + (r2(dx) || r2(dy) ? `:${r2(dx)},${r2(dy)}` : '')
const GAP = .4, HARD = 100
export async function placeLabels(net, sch, preferred = {}) {
  const scene = await createScene(net, sch), ids = net.stations.map(s => s.id), index = new Map(ids.map((id, i) => [id, i]))
  function options(id) {
    const s = scene.shape.get(id), p = sch.stations[id].p, out = new Map(), want = preferred[id] ? parseSide(preferred[id]) : null
    const flat = !s.big && Math.abs(s.dir[1]) < .2, tall = !s.big && Math.abs(s.dir[0]) < .2
    if (want && (want.dx || want.dy)) { const q = scene.candidate(id, preferred[id]); return [{ ...q, cost: 0 }] }
    for (const side of want ? [want.side] : SIDES) {
      if (flat && side.length === 1 && 'ew'.includes(side) || tall && 'ns'.includes(side)) continue
      if (!s.big && side.length > 1) continue
      const zero = scene.candidate(id, side), l = zero.layout, b = zero.box, tip = zero.tick ? [zero.tick[2], zero.tick[3], zero.tick[2], zero.tick[3]] : s.box, pad = zero.tick ? 0 : s.reach
      const X0 = Math.min(tip[0], tip[2]), X1 = Math.max(tip[0], tip[2]), Y0 = Math.min(tip[1], tip[3]), Y1 = Math.max(tip[1], tip[3]), cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2
      const slides = side.length > 1 ? [0, .25, .5, .9, -.25, -.5, -.9, 1.1, 1.3] : s.big ? [0, .4, -.4, .8, -.8, 1.2, -1.2, 1.55, -1.55] : [0, .3, -.3, .6, -.6, .9, -.9, 1.2, -1.2, 1.55, -1.55]
      for (const out0 of [0, .2, .45]) for (const slide of slides) {
        const g = GAP + out0; let dx, dy
        if (side === 'e') { dx = X1 + pad + g - b[0]; dy = cy + slide - (b[1] + b[3]) / 2 }
        else if (side === 'w') { dx = X0 - pad - g - b[2]; dy = cy + slide - (b[1] + b[3]) / 2 }
        else if (side === 'n') { dx = cx + slide - l.x; dy = Y0 - pad - g - b[3] }
        else if (side === 's') { dx = cx + slide - l.x; dy = Y1 + pad + g - b[1] }
        else { // off a corner of the ring
          const k = (pad + g) * .72 + (slide > 1 ? slide - .8 : 0); if (slide > 1) { dx = side.includes('e') ? X1 + k - b[0] : X0 - k - b[2]; dy = side.includes('s') ? Y1 + k - b[1] : Y0 - k - b[3] } else dx = side.includes('e') ? X1 + k + Math.max(0, slide) - b[0] : X0 - k - Math.max(0, slide) - b[2]; if (slide <= 1) dy = side.includes('s') ? Y1 + k + Math.max(0, -slide) - b[1] : Y0 - k - Math.max(0, -slide) - b[3]
        }
        const code = encode(side, 0, dx, dy); if (out.has(code)) continue
        const q = scene.candidate(id, code), c = scene.collisions(q)
        const diagonal = !s.big && !flat && !tall
        out.set(code, { ...q, cost: c.count * HARD + out0 * 2 + Math.abs(slide) * .7 + (side.length > 1 ? .5 : 0) + (diagonal && 'ns'.includes(side) ? 1 : 0) + (side === 'w' ? .15 : 0) + (side === 'n' ? .05 : 0) })
      }
    }
    return [...out.values()].sort((a, b) => a.cost - b.cost).slice(0, 60)
  }
  const opts = ids.map(options)
  // neighbours on a line like to have their names on the same side
  const near = ids.map(() => new Map()); for (const l of net.lines) for (const [a, b] of l.edges) { const i = index.get(a), j = index.get(b); near[i].set(j, 1); near[j].set(i, 1) }
  const reach = ids.map((_, i) => opts[i].reduce((q, o) => [Math.min(q[0], o.box[0], o.tick?.[2] ?? 1e9), Math.min(q[1], o.box[1], o.tick?.[3] ?? 1e9), Math.max(q[2], o.box[2], o.tick?.[2] ?? -1e9), Math.max(q[3], o.box[3], o.tick?.[3] ?? -1e9)], [1e9, 1e9, -1e9, -1e9]))
  const pairs = ids.map(() => [])
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = reach[i], b = reach[j], linked = near[i].has(j), close = a[0] < b[2] + .5 && b[0] < a[2] + .5 && a[1] < b[3] + .5 && b[1] < a[3] + .5; if (!linked && !close) continue
    const table = new Float32Array(opts[i].length * opts[j].length), si = scene.shape.get(ids[i]), sj = scene.shape.get(ids[j]), like = linked && !si.big && !sj.big && Math.abs(si.dir[0] * sj.dir[0] + si.dir[1] * sj.dir[1]) > .98, level = Math.abs(si.dir[1]) < .2; let any = false
    opts[i].forEach((p, x) => opts[j].forEach((q, y) => { const v = (close && scene.pairHit(p, q) ? HARD : 0) + (like && p.dir !== q.dir ? (level ? .1 : .6) : 0); if (v) { table[x * opts[j].length + y] = v; any = true } }))
    if (any) { pairs[i].push([j, table, opts[j].length, false]); pairs[j].push([i, table, opts[j].length, true]) }
  }
  const pick = opts.map(() => 0), at = (i, x) => { let c = opts[i][x].cost; for (const [j, t, n, flip] of pairs[i]) c += flip ? t[pick[j] * n + x] : t[x * n + pick[j]]; return c }
  let seed = 712019; const random = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296 }
  const total = () => { let c = 0; for (let i = 0; i < ids.length; i++) { c += opts[i][pick[i]].cost; for (const [j, t, n, flip] of pairs[i]) if (!flip) c += t[pick[i] * n + pick[j]] } return c }
  const settle = () => { for (let moved = 1, k = 0; moved && k < 50; k++) { moved = 0; for (let i = 0; i < ids.length; i++) { let b = pick[i], c = at(i, b); for (let x = 0; x < opts[i].length; x++) { const v = at(i, x); if (v < c - 1e-6) { c = v; b = x } } if (b !== pick[i]) { pick[i] = b; moved = 1 } } } }
  settle(); let best = [...pick], low = total()
  for (let round = 0; round < 3; round++) {
    const N = 1200000; for (let k = 0; k < N; k++) { const T = 20 * (.02 / 20) ** (k / N), i = Math.floor(random() * ids.length), x = Math.floor(random() ** 1.5 * opts[i].length); if (x === pick[i]) continue; const d = at(i, x) - at(i, pick[i]); if (d <= 0 || random() < Math.exp(-d / T)) pick[i] = x }
    settle(); const c = total(); if (c < low) { low = c; best = [...pick] }
  }
  best.forEach((x, i) => { sch.stations[ids[i]].d = opts[i][x].side })
  return (await createScene(net, sch)).audit()
}
