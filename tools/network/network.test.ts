import { expect, test } from 'vitest'
import net from '../../public/data/network.json'
import services from './services.json'
import { edgeKey, km } from '../../src/lib/progress'
import type { Network } from '../../src/lib/types'
// services.json is every service in TfL's route data, as our station ids. tools/network/net.py writes it.
const N = net as unknown as Network, S = services as unknown as Record<string, string[][]>
const steps = (stops: string[]) => stops.slice(1).map((b, i) => edgeKey(stops[i], b))
const at = new Map(N.stations.map(s => [s.id, s]))
const long = (stops: string[]) => stops.slice(1).reduce((t, b, i) => t + km(at.get(stops[i])!, at.get(b)!), 0)
/** The only track passed twice, both times inside one run: the Circle's tail, and there and back to Westferry. */
const TWICE: Record<string, string> = { circle: edgeKey('edgware-road', 'paddington'), dlr: edgeKey('west-india-quay', 'westferry') }

test('45 runs, in order, reaching every station', () => {
  expect(N.runs.length).toBe(45); expect(new Set(N.runs.map(r => r.id)).size).toBe(45)
  expect(N.runs.map(r => r.order)).toEqual(N.runs.map((_, i) => i + 1))
  expect(N.runs[0].id).toBe('waterloo-city-waterloo-bank'); expect(N.runs[44].id).toBe('elizabeth-reading-abbey-wood')
  expect(new Set(N.runs.flatMap(r => r.stations))).toEqual(new Set(N.stations.map(s => s.id))); expect(N.stations.length).toBe(420)
  for (const r of N.runs) { expect([r.from, r.to]).toEqual([r.stations[0], r.stations.at(-1)]); if (r.line !== 'circle') expect(Math.abs(r.straightKm - long(r.stations)), r.id).toBeLessThan(.06) }
})
test.each(N.lines.map(l => [l.id, l] as const))('%s: every piece of track is in exactly one run', (id, line) => {
  const runs = N.runs.filter(r => r.line === id), all = runs.flatMap(r => steps(r.stations))
  expect(all.filter((e, i) => all.indexOf(e) !== i)).toEqual(TWICE[id] ? [TWICE[id]] : [])
  expect(runs.flatMap(r => [...new Set(steps(r.stations))]).sort()).toEqual(line.edges.map(([a, b]) => edgeKey(a, b)).sort())
})
/** Longest stretch of a real service still to be run, then the next, until nothing is left. */
function byRealTrips(line: string) {
  const left = new Set(N.lines.find(l => l.id === line)!.edges.map(([a, b]) => edgeKey(a, b))), out: string[] = []
  while (left.size) {
    let best: string[] = [], most = 0
    for (const s of S[line]) for (let i = 0, from = 0; i < s.length; i++) {
      if (i && !left.has(edgeKey(s[i - 1], s[i]))) from = i
      const cut = s.slice(from, i + 1), l = long(cut); if (l > most + 1e-9) { most = l; best = cut }
    }
    if (!best.length) throw new Error('no service covers ' + [...left])
    for (const e of steps(best)) left.delete(e)
    out.push([best[0], best.at(-1)!].sort().join(' to '))
  }
  return out
}
test.each(['central', 'dlr', 'elizabeth', 'weaver', 'windrush'])('%s is split by the longest real trip, then the next', line => {
  const runs = N.runs.filter(r => r.line === line).map(r => [r.from, r.to].sort().join(' to '))
  expect(byRealTrips(line).filter(x => x !== 'west-india-quay to westferry').sort()).toEqual(runs.sort())
})
