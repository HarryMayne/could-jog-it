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
// Whatever the last page was still doing, such as opening the vault, ends here, or it would write into the next test.
afterEach(async () => { gen++; down = true; await new Promise(r => real(r, 300)); vi.useRealTimers(); vi.unstubAllGlobals() })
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
  await expect(p.settle(RUN)).rejects.toThrow("It is kept on this phone and will be tried again."); gh.before = undefined; await p.flush(); expect(gh.log().entries).toHaveLength(1)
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

// Two phones, each with its own storage
const names = (e: any) => (e?.guests ?? []).map((g: any) => g.name ?? g).sort()
/** Another phone: what the first one kept is put away, and handed back by the function returned. */
const swap = () => { const his = store; store = new Map(); return () => { store = his } }
const two = (guests = ['Dom', 'Griffiths']) => gh.push({ 'log.json': JSON.stringify({ version: 1, rev: 2, entries: [], planned: [{ runId: RUN, date: '2027-01-02', guests }] }) })
const plan = () => gh.log().planned[0]
test('1: the other phone takes a mark back: the date and everyone who was coming are as they were', async () => {
  two(); const a = await open(); a.mark(a.w, run, all); await a.sent(); swap()
  const b = await open(); b.undo(b.w.log.entries[0]); expect(b.w.log.planned[0]).toMatchObject({ date: '2027-01-02', guests: ['Dom', 'Griffiths'] })
  await b.sent(); expect(gh.log().entries).toEqual([]); expect(plan()).toEqual({ runId: RUN, date: '2027-01-02', guests: ['Dom', 'Griffiths'] })
})
test('1: somebody added after the mark is kept by an undo', async () => {
  const a = await open(); a.mark(a.w, run, all); await a.sent(); a.tap(RUN, a.w.log.entries[0].id, 'Zoe', true, true); await a.flush(); swap()
  const b = await open(); b.undo(b.w.log.entries[0]); await b.sent(); expect(names(plan())).toEqual(['Dom', 'Zoe'])
})
test('1: an undo never takes away what the other phone wrote about the run', async () => {
  const a = await open(); a.mark(a.w, run, all); await a.sent(); const log = gh.log(); log.entries[0].note = 'windy'; log.rev++; gh.push({ 'log.json': JSON.stringify(log) })
  a.undo(a.w.log.entries[0]); await a.sent(); expect(gh.log().entries).toMatchObject([{ note: 'windy' }]); expect(gh.log().planned).toEqual([])
})
test('2: ticked with no signal, and the other phone marks the run first', async () => {
  two(['Griffiths']); let a = await open(); down = true; a.tap(RUN, undefined, 'Dom', true, true, { day: '2027-01-02' }); await a.flush(); const back = swap()
  down = false; const b = await open(); b.mark(b.w, run, all); await b.sent(); back(); a = await open(); expect(names(a.w.log.entries[0])).toEqual(['Dom', 'Griffiths'])
  await a.sent(); expect(names(gh.log().entries[0])).toEqual(['Dom', 'Griffiths'])
})
test('2: ticked as having come with no signal, and the other phone takes the run back', async () => {
  let a = await open(); a.mark(a.w, run, all); await a.sent(); down = true; a.tap(RUN, a.w.log.entries[0].id, 'Zoe', true, true); await a.flush(); const back = swap()
  down = false; const b = await open(); b.undo(b.w.log.entries[0]); await b.sent(); back(); a = await open(); await a.sent(); expect(names(plan())).toEqual(['Dom', 'Zoe'])
})
test('2: somebody the other phone added while this one had no signal is on the run it marks', async () => {
  let a = await open(); down = true; a.mark(a.w, run, all); await a.flush(); const back = swap()
  down = false; const b = await open(); b.tap(RUN, undefined, 'Zoe', true, true); await b.flush(); back(); a = await open(); await a.sent()
  expect(names(gh.log().entries[0])).toEqual(['Dom', 'Zoe'])
})
test('4: a phone that cannot store a mark says so, and one that can does not', async () => {
  let p = await open(); down = true; p.mark(p.w, run, all); expect(p.post.unkept).toBe(false)
  store = new Map(); p = await open(gh.log()); vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('full') }, removeItem: () => {} })
  p.mark(p.w, run, all); expect(p.post.unkept).toBe(true); down = false; await p.flush(); expect(p.post.unkept).toBe(false); expect(gh.log().entries).toHaveLength(1)
})
test('5: a mark that is not needed any more hands on who came', async () => {
  gh.push({ 'log.json': JSON.stringify({ version: 1, rev: 3, entries: [], planned: [] }) })     // nothing planned, so each phone uses its own day
  let b = await open(); down = true; b.tap(RUN, undefined, 'Ann', true, false); b.mark(b.w, run, all); b.tap(RUN, b.w.log.entries[0].id, 'Griffiths', true, true); await b.flush(); const back = swap()
  down = false; vi.setSystemTime(new Date('2027-01-04T19:00:00')); const a = await open(); a.mark(a.w, run, all); await a.sent(); back(); b = await open(); await b.sent()
  expect(gh.log().entries).toHaveLength(1); expect(names(gh.log().entries[0])).toEqual(['Ann', 'Griffiths'])
})
test('6: somebody taken off stays off when the other phone marks it too, and whom it ticked itself is added', async () => {
  two(); let b = await open(); down = true; b.tap(RUN, undefined, 'Zoe', true, true); b.mark(b.w, run, all); await b.flush(); const back = swap()
  down = false; const a = await open(); a.mark(a.w, run, all); await a.sent(); a.tap(RUN, a.w.log.entries[0].id, 'Dom', false, true); await a.flush(); expect(names(gh.log().entries[0])).toEqual(['Griffiths'])
  back(); b = await open(); await b.sent(); expect(names(gh.log().entries[0])).toEqual(['Griffiths', 'Zoe'])
})
test('somebody ticked on a run with no date waits on the phone, and comes along when it gets one', async () => {
  gh.push({ 'log.json': JSON.stringify({ version: 1, rev: 3, entries: [], planned: [] }) }); let p = await open(); p.tickOn(p.w, run, 'Dom'); await p.flush(); expect(gh.log().planned).toEqual([])
  p = await open(); gh.push({ 'log.json': JSON.stringify({ version: 1, rev: 4, entries: [], planned: [{ runId: RUN, date: '2027-01-09', guests: ['Zoe'] }] }) }); p = await open(); await p.sent(); expect(names(plan())).toEqual(['Dom', 'Zoe'])
})
