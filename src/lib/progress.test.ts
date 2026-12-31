import { expect, test } from 'vitest'
import net from '../../public/data/network.json'
import { progress } from './progress'
import type { Network, Log, Entry } from './types'
const N = net as unknown as Network
const e = (runId: string, done: [number, number][]): Entry => ({ id: runId, runId, date: '2027-01-02', done, guests: [], photos: [] })
const log = (...entries: Entry[]): Log => ({ version: 1, entries, planned: [] })
test('network', () => { expect(N.runs.length).toBe(45); expect(N.stations.length).toBe(420) })
test('empty', () => { const p = progress(N, log()); expect(p.kmDone).toBe(0); expect(Math.round(p.kmTotal)).toBe(772) })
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
