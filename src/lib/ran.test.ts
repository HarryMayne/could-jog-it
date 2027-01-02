import { expect, test, vi } from 'vitest'
import { ranOf, pathOf, type World } from './data'
import RAN from './ran.json'
import type { Entry, Network } from './types'
import network from '../../public/data/network.json'

const lines = import.meta.glob<{ km: number; line: [number, number][] }>('../../public/geo/ran/*.json', { eager: true, import: 'default' }), files = import.meta.glob<string>('../../public/gpx/ran/*.gpx', { eager: true, query: '?raw', import: 'default' })
const net = network as Network, run = net.runs.find(r => r.id === 'waterloo-city-waterloo-bank')!
const id = Object.keys(RAN)[0], entry = (e: Partial<Entry>): Entry => ({ id, runId: run.id, date: '2027-01-02', done: [[0, 1]], guests: [], photos: [], ...e })
const world = (...entries: Entry[]) => ({ net, log: { version: 1, entries, planned: [] } }) as unknown as World
test('a finished run shows the way it was run, and the planned way until then', () => {
  expect(pathOf(world(entry({})), run)).toBe(`ran/${id}`); expect(pathOf(world(), run)).toBe(run.id)
  expect(pathOf(world(entry({ id: 'another-day' })), run)).toBe(run.id); expect(ranOf(world(entry({ done: [] })), run)).toBeUndefined()
})
test('if the track will not load, the planned way shows', async () => {
  const { wayOf } = await import('./data'), plan = { km: 5.7, line: [[51, 0], [51, 1]] }
  vi.stubGlobal('fetch', async (u: string) => u.includes('ran/') ? new Response('', { status: 404 }) : new Response(JSON.stringify(plan)))
  expect(await wayOf(world(entry({})), run)).toEqual(plan); vi.unstubAllGlobals()
})
test('every track is a line between its stations and nothing else', () => {
  for (const e of Object.keys(RAN)) {
    const geo = lines[`../../public/geo/ran/${e}.json`], gpx = files[`../../public/gpx/ran/${e}.gpx`]
    expect(Object.keys(geo)).toEqual(['km', 'line']); expect(geo.line.length).toBeGreaterThan(10); expect(gpx).not.toMatch(/<time|<ele|<extensions|activity/)
    const r = net.runs.find(r => e.includes(r.id))!, ends = [geo.line[0], geo.line.at(-1)!]
    for (const [lat, lon] of ends) expect(Math.min(...r.stations.map(s => net.stations.find(x => x.id === s)!).map(s => Math.hypot((s.lat - lat) * 111195, (s.lon - lon) * 69200)))).toBeLessThan(300)
  }
})
