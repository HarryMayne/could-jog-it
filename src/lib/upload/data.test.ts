// What a phone shows after a save, while the public copy is still behind.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import network from '../../../public/data/network.json'
import type { Log } from '../types'
const RUN = 'waterloo-city-waterloo-bank', PIC = 'photos/a/1.jpg'
const log = (rev: number | undefined, ...ids: string[]) => ({ version: 1, ...(rev && { rev }), planned: [], entries: ids.map(id => ({ id, runId: RUN, date: '2027-01-02', done: [[0, 1]], guests: [], photos: [{ src: PIC, w: 4, h: 3 }] })) })
let pub: unknown, slow = 0, store: Map<string, string>, files: Map<string, Response>
const blocked = () => { throw new DOMException('no', 'SecurityError') }
beforeEach(() => {
  store = new Map(); files = new Map(); slow = 0
  vi.useFakeTimers({ toFake: ['Date'] }); vi.stubGlobal('location', { search: '' })
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) } })
  vi.stubGlobal('caches', { has: async () => files.size > 0, open: async () => ({ put: async (k: string, r: Response) => { files.set(k, r) }, keys: async () => [...files.keys()].map(url => ({ url })), match: async (k: { url: string }) => files.get(k.url)?.clone(), delete: async (k: { url: string }) => files.delete(k.url) }) })
  vi.stubGlobal('fetch', async (u: string) => {
    if (u.endsWith('network.json')) return new Response(JSON.stringify(network)); if (!u.endsWith('log.json')) return new Response('{}')
    if (slow) await new Promise(r => setTimeout(r, slow)); return new Response(typeof pub === 'string' ? pub : JSON.stringify(pub))
  })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
/** A new page, as after a reload. Settles on the last log it shows. */
async function open() {
  vi.resetModules(); const data = await import('../data'); let now: Log | undefined
  const w = await data.loadWorld(l => { now = l }); const settle = async () => { await new Promise(r => setTimeout(r, slow + 30)); return (now ?? w.log).entries.map(e => e.id) }
  const { logs } = await import('../logs.svelte'); return { data, logs, w, settle, first: w.log.entries.map(e => e.id) }
}
test('a reload straight after a save keeps it until the public copy catches up', async () => {
  pub = log(1, 'a'); const p = await open(); expect(await p.settle()).toEqual(['a'])
  p.data.keepLog(log(2, 'a', 'b')); const q = await open(); expect(q.first).toEqual(['a', 'b']); expect(await q.settle()).toEqual(['a', 'b'])
  pub = log(3, 'a', 'b', 'hal'); expect(await (await open()).settle()).toEqual(['a', 'b', 'hal'])
  pub = log(2, 'a', 'b'); expect(await (await open()).settle()).toEqual(['a', 'b', 'hal'])     // another stale server
})
test('an old copy that arrives after a save does not undo it', async () => {
  pub = log(1, 'a'); slow = 1400; const p = await open(); expect(p.first).toEqual([]); p.data.keepLog(log(2, 'a', 'b'));
  await new Promise(r => setTimeout(r, 300)); expect(await p.settle()).toEqual([])     // nothing replaced what the page was showing
  slow = 0; expect((await open()).first).toEqual(['a', 'b'])
})
test('an old log put back by hand is believed once it cannot be lag', async () => {
  pub = log(5, 'a', 'b'); await (await open()).settle(); pub = log(4, 'a'); expect(await (await open()).settle()).toEqual(['a', 'b'])
  vi.setSystemTime(Date.now() + 16 * 60_000); expect(await (await open()).settle()).toEqual(['a'])
})
test('what older versions of the site kept still loads', async () => { store.set('could-jog-it.log', JSON.stringify(log(undefined, 'old'))); pub = log(undefined, 'new'); const p = await open(); expect(p.first).toEqual(['old']); expect(await p.settle()).toEqual(['new']) })
test('a photo just sent shows from this device, through a reload, for an hour', async () => {
  pub = log(1, 'a'); const p = await open(); expect(p.data.photoUrl(PIC)).toMatch(/^https:\/\/raw\./)
  await p.data.keepPhoto(PIC, new Uint8Array([1, 2])); expect(p.data.photoUrl(PIC)).toMatch(/^blob:/); expect((await open()).data.photoUrl(PIC)).toMatch(/^blob:/)
  vi.setSystemTime(Date.now() + 61 * 60_000); expect((await open()).data.photoUrl(PIC)).toMatch(/^https:\/\/raw\./); expect(files.size).toBe(0)
})
test('storage blocked: works until the page is closed', async () => {
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked }); vi.stubGlobal('caches', { has: blocked, open: blocked }); pub = log(1, 'a')
  const p = await open(); expect(await p.settle()).toEqual(['a']); p.data.keepLog(log(2, 'b')); await p.data.keepPhoto(PIC, new Uint8Array([1])); expect(p.data.photoUrl(PIC)).toMatch(/^blob:/)
})
test('a damaged log does not replace a good one, and does not stop a first visit', async () => {
  for (const bad of ['{"version":1,"ent', '[]', 'null', '{"version":1,"entries":7}']) { pub = bad; const p = await open(); expect(p.first).toEqual([]); expect(p.logs.at).toBe('lost') }
  pub = log(1, 'a'); await (await open()).settle(); pub = 'oops'; expect(await (await open()).settle()).toEqual(['a'])
})
test('a hostile log is cleaned before it reaches a page, fresh or kept', async () => {
  const bad = log(1, 'a', '../x') as any; bad.entries[0].photos = [{ src: 'https://evil.example/x.jpg' }, { src: 'javascript:alert(1)' }, { src: '//evil.example/x' }]; bad.people = [{ id: 'x', name: 'X', photo: 'https://evil.example/x.jpg' }]; pub = bad
  for (let i = 0; i < 2; i++) { const p = await open(); expect(p.w.log.entries).toMatchObject([{ id: 'a', photos: [] }]); expect(p.w.log.people).toEqual([{ id: 'x', name: 'X' }]); expect(p.data.photoUrl('https://evil.example/x.jpg')).toMatch(/^https:\/\/raw\.githubusercontent\.com\//) }
})
test('until the log is here nothing counts as known, and trying again brings it in', async () => {
  pub = log(1, 'a'); slow = 1400; const p = await open(); expect(p.logs.at).toBe('loading'); expect(await p.settle()).toEqual(['a']); expect(p.logs.at).toBe('ready')
  store.clear(); slow = 0; pub = 'oops'; const q = await open(); expect(q.logs.at).toBe('lost'); q.logs.again(); expect(q.logs.at).toBe('loading'); await q.settle(); expect(q.logs.at).toBe('lost')
  pub = log(2, 'a', 'b'); q.logs.again(); expect(await q.settle()).toEqual(['a', 'b']); expect(q.logs.at).toBe('ready')
  pub = 'oops'; expect((await open()).logs.at).toBe('ready')      // this device has seen one
})
test('looking again brings only what is new', async () => {
  const net = network as any; pub = log(1, 'a'); const p = await open(); await p.settle(); expect(await p.data.newerLog(net)).toBeUndefined()
  pub = log(2, 'a', 'b'); expect((await p.data.newerLog(net))?.entries.map(e => e.id)).toEqual(['a', 'b']); expect(await p.data.newerLog(net)).toBeUndefined()
  pub = log(1, 'a'); expect(await p.data.newerLog(net)).toBeUndefined(); pub = 'oops'; await expect(p.data.newerLog(net)).rejects.toThrow()
})
