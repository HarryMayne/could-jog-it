// node tools/schematic/build.mjs   Reads layout.mjs and network.json, checks everything, writes public/data/schematic.json.
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { FIXED, SHARED, LINES, SIDES, RIVER, PLAIN } from './layout.mjs'
import { buildEdges, labelLayout, project } from '../../src/lib/map/geometry.ts'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { placeLabels } from './place-labels.mjs'
const root = new URL('../../', import.meta.url), net = JSON.parse(readFileSync(new URL('public/data/network.json', root)))
const station = new Map(net.stations.map(s => [s.id, s])), key = (a, b) => a < b ? `${a}|${b}` : `${b}|${a}`
const errors = [], warn = [], base = id => id.split('#')[0], pos = { ...FIXED }
for (const id in FIXED) if (!station.has(base(id))) errors.push(`unknown station ${id}`)

const expand = str => str.split(/\s+/).flatMap(t => {
  const m = t.match(/^\[(-?)(.+)\]$/); if (!m) return [t]
  const a = expand(SHARED[m[2]]); return m[1] ? a.reverse() : a
})
/** Tokens to a path: nodes {id?, x, y, slot}. Unplaced stations are spread evenly between placed ones. */
function place(tokens) {
  const nodes = []; let slot = 0
  for (const t of tokens) {
    if (t[0] === '~') { slot = +t.slice(1); if (nodes.length) nodes.at(-1).slot = slot; nodes.slot = slot; continue }
    if (/^-?[\d.]+,/.test(t)) { const [x, y] = t.split(',').map(Number); nodes.push({ x, y, slot }); continue }
    if (t.endsWith('#')) { nodes.push({ id: t.slice(0, -1), pass: true, slot }); continue }
    if (nodes.at(-1)?.id === t) { nodes.at(-1).slot = slot; continue }
    const p = pos[t]; nodes.push({ id: base(t), key: t, x: p?.[0], y: p?.[1], slot })
  }
  const out = []
  for (let i = 0; i < nodes.length;) {
    if (nodes[i].x !== undefined) { out.push(nodes[i++]); continue }
    let j = i; const free = []; const poly = [out.at(-1)]
    for (; j < nodes.length; j++) { if (nodes[j].x === undefined) free.push(nodes[j]); else { poly.push(nodes[j]); if (nodes[j].id) break } }
    const len = poly.slice(1).map((q, k) => Math.hypot(q.x - poly[k].x, q.y - poly[k].y)), total = len.reduce((a, b) => a + b, 0), corner = []
    let c = 0; len.slice(0, -1).forEach(l => corner.push(c += l))
    let last = 0; const got = []
    free.forEach((f, k) => {
      let s = total * (k + 1) / (free.length + 1); for (const q of corner) if (Math.abs(s - q) < .9) s = q + (s < q ? -.9 : .9)
      let a = 0, m = 0; while (m < len.length - 1 && a + len[m] < s) a += len[m++]
      const u = (s - a) / len[m]; f.x = poly[m].x + (poly[m + 1].x - poly[m].x) * u; f.y = poly[m].y + (poly[m + 1].y - poly[m].y) * u
      if (!f.pass) pos[f.key] = [f.x, f.y]; got.push([s, f])
    })
    const all = [...got, ...corner.map((s, k) => [s, poly[k + 1]])].sort((a, b) => a[0] - b[0]); out.push(...all.map(q => q[1])); i = j
  }
  return out
}
const r2 = x => Math.round(x * 1000) / 1000, lines = {}, chains = []
for (const l of net.lines) {
  const serves = new Set(l.edges.flat()), want = new Set(l.edges.map(e => key(...e))); lines[l.id] = []
  for (const str of LINES[l.id] ?? []) {
    const nodes = place(expand(str)), chain = []; let cur
    nodes.forEach((n, i) => {
      if (i) {
        const p = nodes[i - 1], dx = Math.abs(n.x - p.x), dy = Math.abs(n.y - p.y)
        if (dx > .011 && dy > .011 && Math.abs(dx - dy) > .011) errors.push(`${l.id}: ${p.key ?? [p.x, p.y]} to ${n.key ?? [n.x, n.y]} is not octilinear (${r2(dx)}, ${r2(dy)})`)
        if (dx < .011 && dy < .011 && n.id !== p.id) warn.push(`${l.id}: repeated point ${n.key}`)
      }
      const stop = n.id && !n.pass && serves.has(n.id)
      if (cur) { cur.p.push(r2(n.x), r2(n.y), n.slot); if (n.id && !stop) (cur.via ??= []).push(n.id) }
      if (stop && !(cur && cur.a === n.id)) { if (cur) { cur.b = n.id; chain.push(cur) } cur = { a: n.id, p: [r2(n.x), r2(n.y), n.slot] } }
    })
    for (const e of chain) if (!want.delete(key(e.a, e.b))) errors.push(`${l.id}: ${e.a} to ${e.b} is not in the network, or is drawn twice`)
    lines[l.id].push(chain); chains.push(chain)
  }
  for (const k of want) errors.push(`${l.id}: missing ${k}`)
}
// no line may lie on top of another: shared track sits side by side
{ const drawn = buildEdges({ stations: {}, lines, river: RIVER }, station), cell = new Map(), hit = new Map()
  drawn.forEach((e, k) => { for (let i = 1; i < e.n; i++) { const q = j => [e.d[j * 4] + e.d[j * 4 + 2] * .777, e.d[j * 4 + 1] + e.d[j * 4 + 3] * .777], a = q(i - 1), b = q(i), l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(l / .3); if (l) for (let j = 0; j < m; j++) { const x = a[0] + (b[0] - a[0]) * j / m, y = a[1] + (b[1] - a[1]) * j / m, c = `${Math.floor(x)},${Math.floor(y)}`; (cell.get(c) ?? cell.set(c, []).get(c)).push([x, y, (b[0] - a[0]) / l, (b[1] - a[1]) / l, e.line, k]) } } })
  for (const [c, own] of cell) { const [cx, cy] = c.split(',').map(Number), near = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) near.push(...cell.get(`${cx + i},${cy + j}`) ?? []); for (const p of own) for (const q of near) if (p[4] < q[4] && Math.abs(p[2] * q[3] - p[3] * q[2]) < .1 && Math.hypot(p[0] - q[0], p[1] - q[1]) < .5) { const k = `${p[4]} and ${q[4]}, ${drawn[p[5]].a} to ${drawn[p[5]].b}`; (hit.get(k) ?? hit.set(k, new Set()).get(k)).add(`${p[0].toFixed(1)},${p[1].toFixed(1)}`) } }
  for (const [k, at] of hit) if (at.size > 4) warn.push(`overlap: ${k} (${at.size} points from ${[...at][0]})`)
}
// geographic slots: only where two lines really run between the same neighbours
const users = new Map()
for (const id in lines) for (const e of lines[id].flat()) { const q = [e.a, ...(e.via ?? []), e.b]; q.slice(1).forEach((b, i) => { const k = key(q[i], b); (users.get(k) ?? users.set(k, new Set()).get(k)).add(id) }) }
for (const id in lines) for (const e of lines[id].flat()) {
  const q = [e.a, ...(e.via ?? []), e.b]; if (!q.slice(1).some((b, i) => users.get(key(q[i], b)).size > 1)) continue
  let v = e.p[2]; for (let i = 2; i < e.p.length - 1; i += 3) if (Math.abs(e.p[i]) > Math.abs(v)) v = e.p[i]
  e.g = q.slice(1).map((b, i) => users.get(key(q[i], b)).size > 1 ? v : 0)
}
const stations = {}
for (const s of net.stations) {
  const ks = Object.keys(pos).filter(k => base(k) === s.id); if (!ks.length) { errors.push(`not placed: ${s.id}`); continue }
  stations[s.id] = { p: ks.flatMap(k => pos[k].map(r2)), d: 'e', g: 'e', ...(PLAIN.includes(s.id) ? { plain: true } : {}) }
}
const flat = Object.entries(stations).flatMap(([id, s]) => s.p.flatMap((_, i) => i % 2 ? [] : [[id, s.p[i], s.p[i + 1]]]))
flat.forEach((a, i) => flat.slice(i + 1).forEach(b => { const d = Math.hypot(a[1] - b[1], a[2] - b[2]); if (a[0] !== b[0] && d < 1.5) errors.push(`too close: ${a[0]} and ${b[0]} (${r2(d)})`); else if (a[0] !== b[0] && d < 2.2) warn.push(`tight: ${a[0]} and ${b[0]} (${r2(d)})`) }))
if (errors.length) { console.log(errors.join('\n')); console.log(errors.length, 'errors'); if (!process.argv.includes('--force')) process.exit(1) }
const sch = { stations, lines, river: RIVER }

// Label sides: improve one at a time until nothing moves.
const edges = buildEdges(sch, station), W = .83, ALL = ['e', 'w', 'n', 's', 'ne', 'se', 'sw', 'nw']
function label(view, size, scale) {
  const cell = new Map(), put = (x, y, id) => { const k = `${Math.floor(x / 4)},${Math.floor(y / 4)}`; (cell.get(k) ?? cell.set(k, []).get(k)).push([x, y, id]) }
  for (const e of edges) { const q = e[view]; for (let i = 1; i < e.n; i++) { const [x, y, a, b] = q.slice(i * 4 - 4, i * 4), [X, Y, A, B] = q.slice(i * 4, i * 4 + 4), x0 = x + a * W * scale, y0 = y + b * W * scale, dx = X + A * W * scale - x0, dy = Y + B * W * scale - y0, m = Math.ceil(Math.hypot(dx, dy) / .35); for (let j = 0; j < m; j++) put(x0 + dx * j / m, y0 + dy * j / m) } }
  const L = net.stations.map(s => { const q = stations[s.id].p, pts = view === 'd' ? q.flatMap((_, i) => i % 2 ? [] : [[q[i], q[i + 1]]]) : [project(s.lon, s.lat)]; for (const p of pts) for (let k = 0; k < 4; k++) put(...p, s.id); return { s, pts, big: s.lines.length > 1 } })
  const opts = L.map(o => ALL.map(d => {
    let best
    o.pts.forEach((p, i) => { const b = labelLayout(o.s.name, d, ...p, size, (o.big ? 1.25 : 1) * scale).box; let hit = 0
      for (let cx = Math.floor((b[0] - .3) / 4); cx <= Math.floor((b[0] + b[2] + .3) / 4); cx++) for (let cy = Math.floor((b[1]) / 4); cy <= Math.floor((b[1] + b[3]) / 4); cy++) for (const [x, y, id] of cell.get(`${cx},${cy}`) ?? []) if (id !== o.s.id && x > b[0] - .25 && x < b[0] + b[2] + .25 && y > b[1] + .1 && y < b[1] + b[3] - .1) hit++
      const c = hit + (d.length > 1 ? .6 : 0) + (d === 'w' ? .3 : 0) + (d === 'n' || d === 's' ? .2 : 0); if (!best || c < best.c) best = { c, b, i, d } })
    return best
  }))
  const pick = L.map((o, i) => { const f = view === 'd' && SIDES[o.s.id]; if (f) { const [, side, at] = /^([a-z]+)(\d?)$/.exec(f); opts[i] = [ALL.indexOf(side)].map(k => at ? { ...opts[i][k], i: +at, b: labelLayout(o.s.name, side, ...o.pts[+at], size, (o.big ? 1.25 : 1) * scale).box } : { ...opts[i][k] }) }; return opts[i].reduce((a, b) => b.c < a.c ? b : a) })
  const over = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) + .4) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) + .1)
  const cost = (i, q) => q.c + pick.reduce((n, r, j) => j === i ? n : n + (over(q.b, r.b) > 0 ? 3 + over(q.b, r.b) : 0), 0)
  for (let pass = 0, moved = 1; moved && pass < 30; pass++) { moved = 0; pick.forEach((q, i) => { let c = cost(i, q); for (const o of opts[i]) { const k = cost(i, o); if (k < c - .01) { c = k; pick[i] = o; moved = 1 } } }) }
  pick.forEach((q, i) => { stations[L[i].s.id][view] = q.d + (q.i || ''); if (view === 'd') pick.slice(i + 1).forEach((r, j) => { if (over(q.b, r.b) > .35) warn.push(`labels touch: ${L[i].s.id} ${q.d} and ${L[i + 1 + j].s.id} ${r.d}`) }) })
}
const residual = await placeLabels(net, sch, SIDES); label('g', 1.7, 1)
console.log(residual.map(q => `${q.id}: ${q.side}${q.tracks.length ? ' track ' + q.tracks : ''}${q.stations.length ? ' station ' + q.stations : ''}${q.river ? ' river' : ''}${q.labels.length ? ' name ' + q.labels : ''}${q.far ? ' far ' + q.gap : ''}${q.nearer ? ' nearer ' + q.nearer : ''}${q.askew ? ' askew' : ''}`).join('\n')); console.log(`${residual.length} of ${Object.keys(stations).length} names not clean`)
// Written whole, then moved into place, so the file always loads. Only a clean layout replaces the published one.
const out = process.argv.find(a => a.startsWith('--out='))?.slice(6), target = out ? pathToFileURL(resolve(out)) : new URL('public/data/schematic.json', root), temporary = new URL(target.href + '.tmp')
if (residual.length && !out) { console.log('Not saved. Use --out=file.json to look at it.'); process.exit(1) }
writeFileSync(temporary, JSON.stringify(sch)); renameSync(temporary, target)
console.log(warn.join('\n')); console.log(`${Object.keys(stations).length} stations, ${edges.length} edges, ${edges.reduce((a, e) => a + e.n, 0)} points, ${warn.length} warnings`)
