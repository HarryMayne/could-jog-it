import { expect, test } from 'vitest'
import net from '../../../public/data/network.json'
import type { Entry, Network } from '../types'
import { cleanName, cleanStretch, covered, shots } from './helpers'
const N = net as unknown as Network
const vic = N.runs.find(r => r.id === 'victoria-brixton-walthamstow-central')!, circle = N.runs.find(r => r.line === 'circle')!
const ph = (station?: string) => ({ src: 'x', w: 1, h: 1, station })
const entry = (photos: Entry['photos'], done: Entry['done']): Entry => ({ id: 'e', runId: 'r', date: '2027-01-02', done, guests: [], photos })
test('a photo with no station sits after the last one before it', () => {
  const s = vic.stations
  expect(shots(vic, entry([ph(s[0]), ph(), ph(s[3])], [[0, 7]])).map(x => [x.at, x.loose])).toEqual([[0, false], [.5, true], [3, false]])
})
test('a run logged backwards still hangs in line order', () => expect(shots(vic, entry([ph(vic.stations[5]), ph(vic.stations[2])], [[5, 2]])).map(s => s.at)).toEqual([2, 5]))
test('covered stations, whichever way it was run', () => expect([...covered(vic, [entry([], [[5, 3], [0, 1]])])].sort()).toEqual([0, 1, 3, 4, 5]))
test('the Circle passes a station twice and keeps both photos apart', () => {
  const twice = circle.stations.find((s, i, a) => a.indexOf(s) !== i)!
  expect(shots(circle, entry([ph(twice), ph(twice)], [[0, circle.stations.length - 1]])).map(x => x.at)).toEqual(circle.stations.flatMap((s, i) => s === twice ? [i] : []))
})
test('links are not trusted', () => {
  expect(cleanName(' Sam\n\u202e<b> ')).toBe('Sam <b>'); expect(cleanName('x'.repeat(500)).length).toBe(40)
  expect(cleanStretch(vic, '9', '2')).toEqual([2, 9]); expect(cleanStretch(vic, '-1', '99')).toEqual([0, 15]); expect(cleanStretch(vic, '1e1', null)).toEqual([0, 15])
})
