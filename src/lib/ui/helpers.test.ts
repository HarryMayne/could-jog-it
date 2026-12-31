import { afterEach, expect, test, vi } from 'vitest'
import net from '../../../public/data/network.json'
import type { Entry, Network } from '../types'
import type { World } from '../data'
import { progress } from '../progress'
import { allDay, cardEntry, cleanName, cleanStretch, covered, dayMonth, markDate, nextRun, plannedDate, shots } from './helpers'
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

const order = [...N.runs].sort((a, b) => a.order - b.order), at = (d: string) => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(d)) }
afterEach(() => { vi.useRealTimers() })
const did = (i: number, date: string) => ({ ...entry([], [[0, order[i].stations.length - 1]]), id: date, runId: order[i].id, date }), plan = (i: number, date: string) => ({ runId: order[i].id, date })
const world = (entries: Entry[], planned: { runId: string; date: string }[]) => ({ net: N, log: { version: 1, entries, planned }, run: new Map(N.runs.map(r => [r.id, r])) }) as unknown as World
const next = (w: World) => { const n = nextRun(w, progress(N, w.log)); return n && [n.run.order, n.date] }
test('a run is logged on its planned day for two weeks after it, and otherwise today', () => {
  expect(markDate(undefined, '2027-03-01')).toBe('2027-03-01'); expect(markDate('2027-03-01', '2027-03-01')).toBe('2027-03-01')
  expect(markDate('2027-02-28', '2027-03-01')).toBe('2027-02-28'); expect(markDate('2026-12-31', '2027-01-01')).toBe('2026-12-31'); expect(markDate('2027-03-28', '2027-03-29')).toBe('2027-03-28')
  expect(markDate('2027-02-15', '2027-03-01')).toBe('2027-02-15'); expect(markDate('2027-02-14', '2027-03-01')).toBe('2027-03-01'); expect(markDate('2027-01-16', '2027-03-01')).toBe('2027-03-01'); expect(markDate('2027-03-05', '2027-03-01')).toBe('2027-03-01')
})
test('a planned date shows up to the day itself, then the run is next without one', () => {
  const w = world([did(0, '2027-01-02')], [plan(1, '2027-01-16'), plan(2, '2027-02-06')])
  at('2027-01-16T12:00:00'); expect(next(w)).toEqual([2, '2027-01-16']); expect(plannedDate(w, order[1].id)).toBe('2027-01-16')
  at('2027-01-17T12:00:00'); expect(next(w)).toEqual([2, undefined]); expect(plannedDate(w, order[1].id)).toBeUndefined(); expect(plannedDate(w, order[2].id)).toBe('2027-02-06')
})
test('today’s run comes before one that nobody marked', () => {
  const w = world([did(0, '2027-01-02')], [plan(1, '2027-01-09'), plan(2, '2027-01-23')])
  at('2027-01-22T12:00:00'); expect(next(w)).toEqual([2, undefined]); at('2027-01-23T12:00:00'); expect(next(w)).toEqual([3, '2027-01-23'])
})
test('a run dated in the future does not hide the plans', () => { at('2027-02-01T12:00:00'); expect(next(world([did(0, '2027-01-02'), did(1, '2028-01-16')], [plan(9, '2027-02-13')]))).toEqual([10, '2027-02-13']) })
test('nothing is next once every run is done', () => { at('2028-10-01T12:00:00'); expect(next(world(order.map((_, i) => did(i, '2027-01-02')), []))).toBeUndefined() })
test('dates carry their year unless it is this one or close by', () => { at('2026-12-31T12:00:00'); expect(dayMonth('2027-01-02')).toBe('2 January'); at('2027-06-01T12:00:00'); expect([dayMonth('2027-01-02'), dayMonth('2028-01-02')]).toEqual(['2 January', '2 January 2028']) })

const out = (id: string, date: string, done: Entry['done'], o: Partial<Entry> = {}): Entry => ({ ...entry([], done), id, runId: vic.id, date, km: 5, minutes: 30, ...o })
test('a run finished in parts gets one card for all of it', () => {
  const s = vic.stations, g = (name: string) => ({ name, from: 0, to: 5 })
  const a = out('a', '2027-02-01', [[5, 9]], { guests: [g('Dom')], photos: [ph(s[6])] }), b = out('b', '2027-03-01', [[0, 5], [9, 15]], { km: 12, minutes: 70, guests: [g('Sam'), g('dom ')], photos: [ph(s[1]), ph(s[12])] })
  const c = cardEntry(vic, [b, a, out('x', '2028-01-01', [[0, 1]], { runId: 'other' })])!
  expect(c).toMatchObject({ date: '2027-03-01', km: 17, minutes: 100, done: [[0, 15]] }); expect(c.guests.map(g => g.name)).toEqual(['Dom', 'Sam']); expect(c.photos.map(p => p.station)).toEqual([s[1], s[6], s[12]])
  const d = cardEntry(vic, [{ ...a, km: undefined }, b])!; expect([d.km, d.minutes]).toEqual([undefined, 100])
})
test('a card shows the last outing until the run is finished, and skips one with no stretch', () => {
  const a = out('a', '2027-02-01', [[0, 5]]), b = out('b', '2027-03-01', [[7, 9]]), none = out('c', '2027-04-01', []), all = out('d', '2027-05-01', [[0, 15]])
  expect(cardEntry(vic, [])).toBeUndefined(); expect(cardEntry(vic, [none])).toBeUndefined(); expect(cardEntry(vic, [b, a, none])).toBe(b); expect(cardEntry(vic, [a, all, out('e', '2027-06-01', [[0, 2]])])).toBe(all)
})
test('a loose photo after the last stop reached stays at that stop', () => {
  const s = vic.stations
  expect(shots(vic, entry([ph(s[2]), ph()], [[0, 2]])).map(x => [x.at, x.loose])).toEqual([[2, false], [2, true]])
})
test('a friend there for all of a part day is not given a stretch of their own', () => {
  expect(allDay(entry([], [[1, 4]]), { from: 1, to: 4 })).toBe(true)
  expect(allDay(entry([], [[1, 4]]), { from: 2, to: 4 })).toBe(false)
  expect(allDay(entry([], [[4, 1]]), { from: 0, to: 6 })).toBe(true)
})
test('an emoji made of parts stays whole in a name', () => {
  const runner = 'Sam \u{1F3C3}\u200d\u2640\ufe0f'
  expect(cleanName(runner)).toBe(runner); expect(cleanName('a'.repeat(39) + '\u{1F600}x')).toBe('a'.repeat(39) + '\u{1F600}'); expect(cleanName('a\u202e\nb')).toBe('a b')
})
