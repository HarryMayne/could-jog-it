import { expect, test } from 'vitest'
import net from '../../public/data/network.json'
import { progress } from './progress'
import type { Network, Log, Entry } from './types'
const N = net as unknown as Network
const e = (runId: string, done: [number, number][]): Entry => ({ id: runId, runId, date: '2027-01-02', done, guests: [], photos: [] })
const log = (...entries: Entry[]): Log => ({ version: 1, entries, planned: [] })
test('network', () => { expect(N.runs.length).toBe(45); expect(N.stations.length).toBe(420) })
test('empty', () => { const p = progress(N, log()); expect(p.kmDone).toBe(0); expect(Math.round(p.kmTotal)).toBe(770) })
test('every run done covers everything', () => {
  const p = progress(N, log(...N.runs.map(r => e(r.id, [[0, r.stations.length - 1]]))))
  expect(p.kmDone).toBeCloseTo(p.kmTotal); expect(p.stations.size).toBe(420); expect(p.runsDone.size).toBe(45)
  for (const l of N.lines) expect(p.edges.get(l.id)!.size).toBe(l.edges.length)
})
test('half a run is started, not done', () => { const p = progress(N, log(e('victoria-brixton-walthamstow-central', [[0, 5]]))); expect(p.runsDone.size).toBe(0); expect(p.runsStarted.size).toBe(1); expect(p.stations.size).toBe(6) })
test('parts of one run share a number', () => {
  const part = (id: string, runId: string, date: string) => ({ ...e(runId, [[0, 1]]), id, date })
  const n = progress(N, log(part('c', 'liberty-romford-upminster', '2027-03-03'), part('b', 'victoria-brixton-walthamstow-central', '2027-02-02'), part('a', 'victoria-brixton-walthamstow-central', '2027-01-01'))).number
  expect([n.get('a'), n.get('b'), n.get('c')]).toEqual([1, 1, 2])
})
import realNet from '../../public/data/network.json'
import routes from '../../public/data/routes.json'
test('counts route distance once per run when it is given the routes', () => {
  const net = realNet as any, r = net.runs[0], log = { version: 1 as const, planned: [], entries: [1, 2].map(n => ({ id: `e${n}`, runId: r.id, date: '2027-01-02', done: [[0, r.stations.length - 1]] as [number, number][], guests: [], photos: [] })) }
  const p = progress(net, log, routes as any)
  expect(p.kmDone).toBeCloseTo((routes as any)[r.id].km, 6)
  expect(p.kmTotal).toBeCloseTo(Object.values(routes as any).reduce((s: number, x: any) => s + x.km, 0) as number, 6)
})
test('a run done in parts, there and back over each other, counts once and is done', () => {
  const net = realNet as any, r = net.runs.find((r: any) => r.stations.length > 6), n = r.stations.length - 1, part = (id: string, a: number, b: number) => ({ ...e(r.id, [[a, b]]), id })
  const two = progress(net, log(part('a', 4, n), part('b', 0, 3)), routes as any), all = progress(net, log(part('a', 4, n), part('b', 5, 0)), routes as any)
  expect([...two.runsDone]).toEqual([]); expect(two.runsStarted.size).toBe(1); expect([...all.runsDone]).toEqual([r.id])
  expect(all.kmDone).toBeCloseTo((routes as any)[r.id].km, 6)
})
test('an entry with no stretch counts for nothing', () => { const p = progress(N, log(e('victoria-brixton-walthamstow-central', []))); expect([p.runsStarted.size, p.stations.size, p.kmDone]).toEqual([0, 0, 0]) })
