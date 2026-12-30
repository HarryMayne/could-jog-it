import { expect, test } from 'vitest'
import net from '../../../public/data/network.json'
import type { Entry, Network } from '../types'
import { cleanName, cleanStretch, shots, strips } from './helpers'
const N = net as unknown as Network
const vic = N.runs.find(r => r.id === 'victoria-brixton-walthamstow-central')!, circle = N.runs.find(r => r.line === 'circle')!
const ph = (station?: string) => ({ src: 'x', w: 1, h: 1, station })
const entry = (photos: Entry['photos'], done: Entry['done']): Entry => ({ id: 'e', runId: 'r', date: '2027-01-02', done, guests: [], photos })
test('strips hold four, gaps join up, loose photos wait for the strip to end', () => {
  const s = vic.stations, b = strips(vic, entry([ph(s[0]), ph(), ph(s[3]), ph(s[4]), ph(s[5]), ph(s[6])], [[0, 7]]))
  expect(b.map(x => x.kind)).toEqual(['strip', 'loose', 'strip'])
  expect(b[0].kind === 'strip' && b[0].pieces.map(p => p.kind)).toEqual(['shot', 'gap', 'shot', 'shot', 'shot'])
  expect(b[0].kind === 'strip' && b[0].pieces[1]).toEqual({ kind: 'gap', stations: [1, 2] })
})
test('a run logged backwards still hangs in line order', () => expect(shots(vic, entry([ph(vic.stations[5]), ph(vic.stations[2])], [[5, 2]])).map(s => s.at)).toEqual([2, 5]))
test('no photos, no strips', () => expect(strips(vic, entry([], [[0, 15]]))).toEqual([]))
test('the Circle visits a station twice without inventing a gap', () => {
  const b = strips(circle, entry(circle.stations.filter((s, i, a) => a.indexOf(s) === i).map(ph), [[0, circle.stations.length - 1]]))
  expect(b.flatMap(x => x.kind === 'strip' ? x.pieces : []).some(p => p.kind === 'gap')).toBe(false)
})
test('links are not trusted', () => {
  expect(cleanName(' Sam\n\u202e<b> ')).toBe('Sam <b>'); expect(cleanName('x'.repeat(500)).length).toBe(40)
  expect(cleanStretch(vic, '9', '2')).toEqual([2, 9]); expect(cleanStretch(vic, '-1', '99')).toEqual([0, 15]); expect(cleanStretch(vic, '1e1', null)).toEqual([0, 15])
})
