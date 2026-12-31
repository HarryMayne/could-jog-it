import { expect, test } from 'vitest'
import network from '../../../public/data/network.json'
import type { Network } from '../types'
import { metadataBlocks, prepare, readExif, stripMetadata, whole, type Exif } from './photos'
import { suggest } from './suggest'
import { withExif } from './testimage'
import { isVault, lock, tidyPassword, unlock, WrongPassword } from './vault'
const net = network as unknown as Network, st = new Map(net.stations.map(s => [s.id, s]))
const stops = (id: string) => net.runs.find(r => r.id === id)!.stations.map(s => st.get(s)!)
const TOY = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9])

test('password round trip', async () => {
  const v = await lock('github_pat_test', 'correct horse battery'); expect(isVault(v)).toBe(true); expect(v.iterations).toBeGreaterThanOrEqual(600_000)
  expect(JSON.stringify(v)).not.toContain('github_pat'); expect(await unlock(JSON.parse(JSON.stringify(v)), ' correct  horse battery ')).toBe('github_pat_test')
  await expect(unlock(v, 'correct horse batterz')).rejects.toBeInstanceOf(WrongPassword); await expect(unlock(v, 'Correct horse battery')).rejects.toBeInstanceOf(WrongPassword)
  await expect(unlock({ ...v, data: 'AAAA' + v.data.slice(4) }, 'correct horse battery')).rejects.toBeInstanceOf(WrongPassword)
  await expect(lock('x', 'short')).rejects.toThrow('16'); expect(isVault({ ...v, iterations: 1000 })).toBe(false); expect(tidyPassword('a  b ')).toBe('a b')
  const w = await lock('github_pat_test', 'correct horse battery'); expect(w.salt).not.toBe(v.salt); expect(w.iv).not.toBe(v.iv)
}, 30_000)
test('exif is read, then every trace is stripped', () => {
  const j = withExif(TOY, { lat: 51.5033, lon: -0.1147, time: '2027:01:02 10:11:12' }), x = readExif(j)
  expect(x.lat).toBeCloseTo(51.5033, 4); expect(x.lon).toBeCloseTo(-0.1147, 4); expect(x.time).toBe(Date.UTC(2027, 0, 2, 10, 11, 12))
  expect(metadataBlocks(j).map(m => m.marker)).toEqual([0xe1, 0xe1, 0xfe])
  const s = stripMetadata(j); expect(s).toEqual(TOY); expect(metadataBlocks(s)).toEqual([]); expect(readExif(s)).toEqual({})
})
test('a JPEG we cannot follow to its picture is refused, not passed as clean', () => {
  expect(() => metadataBlocks(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0x45, 0x78, 0x69, 0x66]))).toThrow('whole'); expect(() => metadataBlocks(new Uint8Array([1, 2, 3]))).toThrow('Not a JPEG')
})
test('junk never throws', () => { for (let i = 0; i < 300; i++) { const j = withExif(TOY, { lat: 1, lon: 1, time: '2027:01:02 10:11:12' }); for (let k = 0; k < 20; k++) j[10 + Math.floor(Math.random() * 300)] = Math.random() * 256; readExif(j) } expect(readExif(new Uint8Array())).toEqual({}) })

const VIC = stops('victoria-brixton-walthamstow-central'), at = (i: number, t: number, s = VIC): Exif => ({ lat: s[i].lat + 0.001, lon: s[i].lon, time: t })
const ids = (r: { station?: string }[], s = VIC) => r.map(x => x.station === undefined ? null : s.findIndex(y => y.id === x.station))
test('near a station by location; far from one is along the way', () => {
  expect(ids(suggest(VIC, [at(3, 1), { lat: 51.7, lon: 0.3, time: 2 }]))).toEqual([3, null])
})
test('no location: between neighbours by time, either direction, whatever order they were picked in', () => {
  expect(ids(suggest(VIC, [at(4, 400), { time: 200 }, at(0, 0)]))).toEqual([4, 2, 0])
  expect(ids(suggest(VIC, [at(6, 0), { time: 100 }, { time: 200 }, at(3, 300), { time: 400 }]))).toEqual([6, 5, 4, 3, 2])
  expect(ids(suggest(VIC, [at(2, 0), { time: 10 }, at(2, 20)]))).toEqual([2, 2, 2])
})
test('no locations at all: in order from the start, or the end if run backwards', () => {
  expect(ids(suggest(VIC, [{}, {}, {}]))).toEqual([0, 1, 2]); expect(ids(suggest(VIC, [{}, {}], true))).toEqual([VIC.length - 1, VIC.length - 2])
  expect(ids(suggest(VIC.slice(0, 2), [{}, {}, {}]))).toEqual([0, 1, null]); expect(suggest([], [{}])).toEqual([{ why: 'route' }])
})
test('the Circle passes Edgware Road twice', () => {
  const c = stops('circle-hammersmith-edgware-road'), n = c.length
  const r = suggest(c, [at(n - 3, 0, c), at(n - 1, 100, c), { time: 50 }]); expect(r[2].station).toBe(c[n - 2].id)
})
test('a photo that was cut off is not blamed on the phone, and a video is not a photo', async () => {
  const jpg = (...b: number[]) => new Blob([new Uint8Array([0xff, 0xd8, 1, 2, 3, ...b])])
  expect(await whole(jpg(0xff, 0xd9))).toBe(true); expect(await whole(jpg(0xff, 0xd9, 0, 0, 7))).toBe(true); expect(await whole(jpg())).toBe(false); expect(await whole(new Blob(['heic']))).toBe(true)
  for (const f of [new File(['x'], 'clip.mov', { type: 'video/quicktime' }), new File(['x'], 't.pdf', { type: 'application/pdf' }), new File(['x'], 't.pdf')]) await expect(prepare(f)).rejects.toMatchObject({ other: true })
})
