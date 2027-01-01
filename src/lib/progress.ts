import type { Entry, Log, Network, Run } from './types'
const R = Math.PI / 180
export const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const x = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(x))
}
export interface Progress {
  /** line id -> set of edgeKey() run on that line. Shared track fills one line at a time. */
  edges: Map<string, Set<string>>
  stations: Set<string>; kmDone: number; kmTotal: number; stationsTotal: number
  runsDone: Set<string>; runsStarted: Set<string>
  /** entry id -> how many runs were started before it, and one. For sorting photos: the number people see is `place`. */
  number: Map<string, number>
  /** run id -> its number, 1 to 45: the finished ones in the order they were finished, then the rest as planned. */
  place: Map<string, number>
}
/** Same measure as run.straightKm, but only the stretches covered; each index pair counts once. */
const steps = (es: Entry[]) => { const s = new Set<number>(); for (const e of es) for (const [a, b] of e.done) for (let i = Math.min(a, b); i < Math.max(a, b); i++) s.add(i); return s }
/** With `routes`, distances are what is really run on foot: each route's length, shared along it by straight-line distance. */
export function progress(net: Network, log: Log, routes?: Record<string, { km: number }>): Progress {
  const st = new Map(net.stations.map(s => [s.id, s])); const run = new Map(net.runs.map(r => [r.id, r]))
  const p: Progress = { edges: new Map(net.lines.map(l => [l.id, new Set()])), stations: new Set(), kmDone: 0, kmTotal: 0, stationsTotal: net.stations.length, runsDone: new Set(), runsStarted: new Set(), number: new Map(), place: new Map() }
  const len = (r: Run, i: number) => km(st.get(r.stations[i])!, st.get(r.stations[i + 1])!)
  for (const r of net.runs) {
    let straight = 0; for (let i = 0; i < r.stations.length - 1; i++) straight += len(r, i)
    const k = routes?.[r.id] ? routes[r.id].km / straight : 1; p.kmTotal += straight * k
    const got = steps(log.entries.filter(e => e.runId === r.id))
    for (const i of got) {
      if (i < 0 || i >= r.stations.length - 1) continue
      p.kmDone += len(r, i) * k; p.edges.get(r.line)!.add(edgeKey(r.stations[i], r.stations[i + 1]))
      p.stations.add(r.stations[i]); p.stations.add(r.stations[i + 1])
    }
    if (got.size) p.runsStarted.add(r.id)
    if (got.size >= r.stations.length - 1) p.runsDone.add(r.id)
  }
  const day = (r: Run) => { const es = log.entries.filter(e => e.runId === r.id).sort((a, b) => a.date.localeCompare(b.date)); return es[es.findIndex((_, i) => steps(es.slice(0, i + 1)).size >= r.stations.length - 1)]?.date ?? '9' }
  const planned = [...net.runs].sort((a, b) => a.order - b.order), ended = new Map(planned.filter(r => p.runsDone.has(r.id)).map(r => [r.id, day(r)]))
  for (const r of [...planned.filter(r => ended.has(r.id)).sort((a, b) => ended.get(a.id)!.localeCompare(ended.get(b.id)!)), ...planned.filter(r => !ended.has(r.id))]) p.place.set(r.id, p.place.size + 1)
  const nth = new Map<string, number>()
  for (const e of [...log.entries].filter(e => run.has(e.runId)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    if (!nth.has(e.runId)) nth.set(e.runId, nth.size + 1)
    p.number.set(e.id, nth.get(e.runId)!)
  }
  return p
}
