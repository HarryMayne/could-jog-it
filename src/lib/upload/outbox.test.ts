// Marking a run, taking it back and ticking names with patchy signal, on phones that get closed.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import network from '../../../public/data/network.json'
import type { Log, Network } from '../types'
import { FakeGitHub } from './fake'
import { lock } from './vault'
const net = network as unknown as Network, RUN = 'waterloo-city-waterloo-bank', run = net.runs.find(r => r.id === RUN)!
const vault = { ...await lock('github_pat_FAKE', 'one two three four'), open: 'one two three four' }
let gen = 0, gh: FakeGitHub, down: boolean, store: Map<string, string>
const real = setTimeout
beforeEach(() => {
  store = new Map(); down = false; gh = new FakeGitHub()
  gh.push({ 'log.json': JSON.stringify({ version: 1, rev: 1, entries: [], planned: [{ runId: RUN, date: '2027-01-02', guests: ['Dom'] }] }) })
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T12:00:00') })
  vi.stubGlobal('setTimeout', (f: () => void, ms = 0) => { const g = gen; return real(() => { if (g === gen) f() }, ms / 500) })
  vi.stubGlobal('location', { search: '' }); vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('document', { hidden: false, addEventListener: () => {} })
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } })
  vi.stubGlobal('fetch', async (u: string, i?: RequestInit) => {
    if (down) throw new TypeError('Failed to fetch')
    return u.endsWith('vault.json') ? new Response(JSON.stringify(vault)) : u.includes('raw.') ? new Response(JSON.stringify(gh.log())) : gh.fetch(u, i)
  })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
/** A phone opening the page. It keeps what was stored, and forgets everything else. */
async function open(log: Log = gh.log()) {
  vi.resetModules(); gen++      // the page before this one is dead
  const box = await import('./outbox.svelte'), coming = await import('./coming.svelte')
  const w = { net, routes: {}, station: new Map(net.stations.map(s => [s.id, s])), line: new Map(net.lines.map(l => [l.id, l])), run: new Map(net.runs.map(r => [r.id, r])) } as any
  await box.keepUp(w, () => structuredClone(log))
  return { ...box, tap: coming.tap, w, ids: () => w.log.entries.map((e: any) => e.id), sent: () => vi.waitFor(() => { if (box.waiting(RUN) || coming.pending()) throw new Error('still waiting') }, 5000) }
}
const all: [number, number][] = [[0, 1]]

test('a run marked with no signal shows at once, survives the page closing, and is sent later', async () => {
  let p = await open(); down = true; p.mark(p.w, run, all); expect(p.ids()).toHaveLength(1); expect(p.w.log.planned).toEqual([])
  p = await open(); expect(p.ids()).toHaveLength(1); expect(p.waitingRun()).toBe(RUN); expect(p.post.late).toBe(true)
  down = false; p = await open(); await p.sent()
  expect(gh.log()).toMatchObject({ entries: [{ runId: RUN, date: '2027-01-02', guests: [{ name: 'Dom' }] }], planned: [] }); expect(p.ids()).toHaveLength(1); expect(p.post.late).toBe(false)
  await open(); expect(gh.log().entries).toHaveLength(1); expect(store.has('could-jog-it.waiting')).toBe(false)
})
test('marked and taken back with no signal: nobody hears of it, and the plan is as it was', async () => {
  const p = await open(); down = true; await p.flush(); p.mark(p.w, run, all); await p.flush(); p.undo(p.w.log.entries[0])
  expect(p.w.log).toMatchObject({ entries: [], planned: [{ date: '2027-01-02', guests: ['Dom'] }] }); expect(p.waiting(RUN)).toBe(false)
})
test('undo then mark again, all while the first is on its way', async () => {
  const p = await open(); p.mark(p.w, run, all); p.undo(p.w.log.entries[0]); expect(p.ids()).toEqual([]); p.mark(p.w, run, all); expect(p.ids()).toHaveLength(1)
  await p.sent(); expect(gh.log().entries).toHaveLength(1); expect(gh.log().planned).toEqual([])
})
test('undo waits for signal too, and puts the date and the names back', async () => {
  let p = await open(); p.mark(p.w, run, all); await p.sent(); down = true; p.undo(p.w.log.entries[0]); expect(p.w.log.planned).toMatchObject([{ date: '2027-01-02', guests: ['Dom'] }])
  await p.flush(); const old = gh.log(); down = false; p = await open(old); expect(p.ids()).toEqual([]); await p.sent()
  expect(gh.log()).toMatchObject({ entries: [], planned: [{ date: '2027-01-02', guests: ['Dom'] }] })
})
test('an undo that was kept never removes photos added since', async () => {
  let p = await open(); p.mark(p.w, run, all); await p.sent(); down = true; p.undo(p.w.log.entries[0]); await p.flush()
  const log = gh.log(); log.entries[0].photos = [{ src: `photos/${log.entries[0].id}/1.jpg`, w: 4, h: 3 }]; log.rev++; gh.push({ 'log.json': JSON.stringify(log) })
  down = false; p = await open(); await p.sent(); expect(gh.log().entries[0].photos).toHaveLength(1); expect(p.ids()).toHaveLength(1)
})
test('the reply is lost: the run is there once', async () => {
  let p = await open(), cut = false; gh.after = m => { if (m === 'PATCH' && !cut) { cut = down = true; throw new Error() } }
  p.mark(p.w, run, all); await p.flush(); expect(p.waiting(RUN)).toBe(true); down = false; p = await open(); await p.sent(); expect(gh.log().entries).toHaveLength(1)
})
test('both phones mark it, one of them with no signal and on another day', async () => {
  let harry = await open(); down = true; harry.mark(harry.w, run, all); await harry.flush(); const his = new Map(store)
  store.clear(); down = false; vi.setSystemTime(new Date('2027-01-04T12:00:00')); const hal = await open(); hal.mark(hal.w, run, all); await hal.sent()
  store = his; harry = await open(); await harry.sent(); expect(gh.log().entries).toHaveLength(1); expect(harry.ids()).toHaveLength(1)
})
test('GitHub refuses: the run stays marked here, and it says why', async () => {
  gh.before = (_, path) => path === '/git/trees' ? new Response('{"message":"no"}', { status: 418 }) : undefined
  const p = await open(); p.mark(p.w, run, all); await p.flush(); expect(p.ids()).toHaveLength(1); expect(store.has('could-jog-it.waiting')).toBe(true)
  await expect(p.settle(RUN)).rejects.toThrow(/refused/); gh.before = undefined; await p.flush(); expect(gh.log().entries).toHaveLength(1)
})
test('ticks survive too, and go with the run if it is marked first', async () => {
  let p = await open(); down = true; p.tap(RUN, undefined, 'Barks', true, true); p.tap(RUN, undefined, 'Dom', false, true); expect(p.w.log.planned[0].guests).toEqual(['Barks'])
  p = await open(); expect(p.w.log.planned[0].guests).toEqual(['Barks']); p.mark(p.w, run, all); expect(p.w.log.entries[0].guests.map((g: any) => g.name)).toEqual(['Barks'])
  p.undo(p.w.log.entries[0]); expect(p.w.log.planned[0].guests).toEqual(['Barks'])
  down = false; p = await open(); await p.sent(); expect(gh.log().planned[0].guests).toEqual(['Barks'])
})
test('rubbish in storage is ignored', async () => {
  for (const bad of ['{', '7', '[1,null,{"kind":"mark"}]', JSON.stringify([{ kind: 'mark', n: 'x', run: 'nowhere', progress: { blobs: {} }, entry: { id: 'a' } }])]) { store.set('could-jog-it.waiting', bad); store.set('could-jog-it.taps', bad); const p = await open(); expect(p.ids()).toEqual([]) }
})
