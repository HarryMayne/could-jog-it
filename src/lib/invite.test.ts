import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import net from '../../public/data/network.json'
import type { World } from './data'
import { invitation, standing } from './people'
import { passes, track } from './route/geo'
import type { Entry, Network, Planned } from './types'
const N = net as unknown as Network, vic = N.runs.find(r => r.id === 'victoria-brixton-walthamstow-central')!, end = vic.stations.length - 1
const did = (date: string, done: Entry['done']): Entry => ({ id: date, runId: vic.id, date, done, guests: [], photos: [] })
const world = (entries: Entry[] = [], planned: Planned[] = []) => ({ net: N, routes: {}, log: { version: 1, entries, planned }, station: new Map(N.stations.map(s => [s.id, s])), run: new Map(N.runs.map(r => [r.id, r])) }) as unknown as World
const plan = (date: string) => ({ runId: vic.id, date })
/** Just enough of a browser for the router. */
function browser(hash = '') {
  let on = () => {}
  const steps = [{ hash, state: null as any }]; let at = 0
  vi.stubGlobal('location', { origin: 'https://x.test', pathname: '/could-jog-it/', search: '', get hash() { return steps[at].hash }, set hash(h: string) { steps.splice(at + 1); steps.push({ hash: h, state: null }); at++; on() } })
  vi.stubGlobal('history', { get state() { return steps[at].state }, replaceState(s: any) { steps[at].state = s }, back() { at--; on() } })
  vi.stubGlobal('addEventListener', (_: string, f: () => void) => { on = f })
  return { steps, get at() { return at }, reload() { vi.resetModules(); return import('./router.svelte') } }
}
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2027-01-05T12:00:00')) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

test('a damaged link opens as it is', async () => {
  const r = await browser('#/run/victoria%').reload(); expect(r.route.current).toMatchObject({ page: 'run', id: 'victoria%' })
  r.go('#/join/a%20b?name=Dom&name=%E0'); expect(r.route.current.id).toBe('a b'); expect(r.route.current.query.getAll('name')[0]).toBe('Dom')
})
test('close steps back to the page that opened it, and the first page never steps off the site', async () => {
  const b = browser('#/join/x'); let r = await b.reload(); expect(r.came.from).toBeUndefined()
  r.go('#/route/x'); expect(r.came.from).toBe('#/join/x'); r = await b.reload(); expect(r.came.from).toBe('#/join/x')
  r.leave('#/join/x'); expect(b.at).toBe(0); expect(r.came.from).toBe('#/route/x')
  r.leave('#/route/x'); expect(b.at).toBe(1); expect(b.steps.length).toBe(2)
})
test('an invitation carries its names, stretch and day', () => {
  browser(); const q = (u: string) => new URLSearchParams(u.split('?')[1])
  const whole = invitation(world([], [plan('2027-01-16')]), vic, ['Dom', 'A & B']); expect(whole.url).toContain(`https://x.test/could-jog-it/#/join/${vic.id}?`)
  expect(q(whole.url).getAll('name')).toEqual(['Dom', 'A & B']); expect(q(whole.url).get('on')).toBe('2027-01-16'); expect(q(whole.url).has('from')).toBe(false)
  const part = q(invitation(world(), vic, [], 9, 2).url); expect([part.get('from'), part.get('to'), part.get('on')]).toEqual(['2', '9', null])
  expect(q(invitation(world([], [plan('2027-01-02')]), vic, []).url).get('on')).toBe('')
})
test('a run already done does not ask, only for the stretch that was run', () => {
  const a = did('2027-01-02', [[0, 5]]), b = did('2027-01-04', [[9, 5]]), w = world([b, a], [plan('2027-01-02')])
  expect(standing(w, vic, [0, 5], null)).toEqual({ ran: a }); expect(standing(w, vic, [2, 9], '2027-01-02')).toEqual({ ran: b }); expect(standing(w, vic, [0, end], null)).toEqual({})
})
test('a link to a day when some of it was run says so', () => {
  const a = did('2027-01-23', [[0, 5]])
  expect(standing(world([a]), vic, [0, end], '2027-01-23')).toEqual({ ran: a }); expect(standing(world([a], [plan('2027-02-06')]), vic, [0, end], '2027-01-23')).toEqual({ date: '2027-02-06' })
  expect(standing(world([a]), vic, [6, 9], '2027-01-23')).toEqual({}); expect(standing(world([a]), vic, [5, 9], '2027-01-23')).toEqual({})     // none of theirs
})
test('a date that has passed does not ask; the log knows better than the link', () => {
  expect(standing(world([], [plan('2027-01-02')]), vic, [0, end], null)).toEqual({ missed: '2027-01-02' })
  expect(standing(world([], [plan('2027-01-02')]), vic, [0, end], '')).toEqual({})
  expect(standing(world(), vic, [0, end], '2027-01-02')).toEqual({ missed: '2027-01-02' })
  expect(standing(world([], [plan('2027-01-16')]), vic, [0, end], '2027-01-02')).toEqual({ date: '2027-01-16' })
  expect(standing(world([], [plan('2027-01-05')]), vic, [0, end], '2027-01-05')).toEqual({ date: '2027-01-05' })
})
test('before the log arrives the link’s day shows, and nonsense does not', () => {
  expect(standing(world(), vic, [0, end], '2027-01-16', false)).toEqual({ date: '2027-01-16' }); expect(standing(world(), vic, [0, end], '2027-01-02', false)).toEqual({ missed: '2027-01-02' })
  for (const x of [null, '', 'soon', '2027-19-40']) expect(standing(world(), vic, [0, end], x, false)).toEqual({ date: undefined })
})
test('stops along a route there and back stay in order', () => {
  const t = track([[51.5, 0], [51.5, .01], [51.5, .02], [51.5, .01], [51.5, 0]]), x = (lon: number): [number, number] => [lon / 360 + .5, t.p[1]], at = passes(t, [x(0), x(.01), x(.02), x(.01), x(0)])
  at.forEach((m, i) => expect(m).toBeCloseTo(t.at[i], 3))
})
