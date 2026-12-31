import { expect, test } from 'vitest'
import { decode, door, nearest, spots, track, weights, worldMetres, wx, wy, type LatLon } from './geo'

test('decodes a line written by tools/route-streets', () => {
  const p = decode('_p~iF~ps|U_ulLnnqC')   // the example from Google's description of the format
  expect([...p]).toEqual([wx(-120.2), wy(38.5), wx(-120.95), wy(40.7)])
})
test('a track is as long as the page says, and knows which streets it runs twice', () => {
  const r: LatLon[] = [[51.5, 0], [51.501, 0], [51.502, 0], [51.501, 0], [51.501, .002]], t = track(r, .472)
  expect(t.at[t.n - 1]).toBeCloseTo(472, 6)
  expect([...t.twice.slice(0, 4)]).toEqual([0, 1, 1, 0])
})
test('nearest finds the foot of the perpendicular', () => {
  const t = track([[51.5, 0], [51.5, .01]]), q = nearest(t, wx(.005), wy(51.501))
  expect(q.x).toBeCloseTo(wx(.005), 9); expect(q.d * worldMetres(51.5)).toBeCloseTo(111.2, 0)
})
test('straight points weigh nothing, corners do', () => {
  const w = weights(Float64Array.from([0, 0, 1, 0, 2, 0, 2, 2])); expect(w[1]).toBeCloseTo(0); expect(w[2]).toBeGreaterThan(1)
})
test('names go on straight stretches, the right way up, or nowhere', () => {
  const [s] = spots([100, 0, 0, 0], 40, 300); expect(s.x).toBeCloseTo(50); expect(Math.abs(s.a)).toBeLessThan(.01)
  expect(spots([0, 0, 30, 0], 40, 300)).toEqual([])
  expect(spots([0, 0, 20, 0, 20, 20, 0, 20, 0, 1], 60, 300)).toEqual([])
})

test('the circle at each end of a run is where the line ends, unless the line stops far from the station', () => {
  const t = track([[51.5, -.2], [51.51, -.2]]), m = 300 / worldMetres(51.5), at = (lat: number) => [wx(-.2), wy(lat)] as const
  expect(door(t, ...at(51.4985), false, m).y).toBeCloseTo(at(51.5)[1], 9); expect(door(t, ...at(51.5115), true, m).y).toBeCloseTo(at(51.51)[1], 9)
  expect(door(t, ...at(51.53), true, m).y).toBe(at(51.53)[1])
})
