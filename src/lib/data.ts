import { DATA_BASE } from './config'
import type { Entry, Log, Network, RouteInfo, Run, Station, Line } from './types'
import { cleanLog, revOf } from './upload/log'
import { logs } from './logs.svelte'
import RAN from './ran.json'
export const isDemo = () => new URLSearchParams(location.search).has('demo')
const get = async <T>(u: string, init?: RequestInit): Promise<T> => { const r = await fetch(u, init); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json() }
/** What a new photo repo starts with. */
export const EMPTY: Log = { version: 1, entries: [], planned: [{ runId: 'waterloo-city-waterloo-bank', date: '2027-01-02' }] }
export interface World {
  net: Network; log: Log; routes: Record<string, RouteInfo>
  station: Map<string, Station>; line: Map<string, Line>; run: Map<string, Run>
}
// The log comes from another site and can take seconds, so the last one seen on this device shows first.
// It is kept as it was stored: anybody can edit it, so it is cleaned every time it is read.
const SEEN = 'could-jog-it.log', PHOTOS = 'could-jog-it.photos', MINUTE = 60_000
interface Seen { at: number; log: unknown }
const isLog = (l: any) => l?.version === 1 && Array.isArray(l.entries)
let newest: Seen | undefined
function seen(): Seen | undefined {
  try { const x = JSON.parse(localStorage.getItem(SEEN)!); return isLog(x) ? { at: 0, log: x } : isLog(x?.log) ? { at: Number(x.at) || 0, log: x.log } : undefined } catch { return undefined }
}
/** The log as it now is on the branch. The public copy can be five minutes behind it, even after a reload. */
export function keepLog(log: unknown) { store(log); logs.at = 'ready' }
function store(log: unknown) {
  newest = { at: Date.now(), log }
  try { localStorage.setItem(SEEN, JSON.stringify(newest)) } catch { /* private window, or full */ }
}
/** Keep what the public copy says, unless it is older than what this device has. After a quarter of an hour it is not lag: somebody has put an old log back. */
function take(log: unknown): boolean {
  if (!isLog(log)) throw new Error('log.json is damaged')
  const mine = [newest, seen()].filter(s => !!s).sort((a, b) => revOf(b.log) - revOf(a.log))[0]
  if (mine && revOf(log) < revOf(mine.log) && Math.abs(Date.now() - mine.at) < 15 * MINUTE) return false
  store(log); return true
}

/** Photos just sent from this device, by path, until the public copy has them. A path is never used for a second photo. */
const near = new Map<string, string>()
const hold = (src: string, b: BlobPart) => near.set(src, URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })))
export async function keepPhoto(src: string, bytes: Uint8Array<ArrayBuffer>) {
  hold(src, bytes)
  try { await (await caches.open(PHOTOS)).put(DATA_BASE + src, new Response(bytes, { headers: { 'x-at': String(Date.now()) } })) } catch { /* storage blocked: only until a reload */ }
}
async function keptPhotos() {
  try {
    if (!await caches.has(PHOTOS)) return
    const c = await caches.open(PHOTOS)
    await Promise.all((await c.keys()).map(async k => {
      const r = await c.match(k)
      if (!r || !(Math.abs(Date.now() - Number(r.headers.get('x-at'))) < 60 * MINUTE)) return c.delete(k)
      hold(k.url.slice(DATA_BASE.length), await r.arrayBuffer())
    }))
  } catch { /* storage blocked */ }
}
const after = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
/** After this long, offer to try again. The log still shows if it turns up later. */
const PATIENCE = 15_000

/** `onfresh` runs if the log has changed since this device last saw it. */
export async function loadWorld(onfresh: (log: Log) => void = () => {}): Promise<World> {
  const demo = isDemo(), old = demo ? undefined : newest = seen(), network = get<Network>('data/network.json')
  /** Nothing if the public copy is older than what is already showing. */
  const read = () => get<unknown>(demo ? 'data/demo-log.json' : DATA_BASE + 'log.json', demo ? undefined : { cache: 'no-cache' })
    .then(async l => demo || take(l) ? cleanLog(l, await network) : undefined)
  const shown = old && network.then(net => cleanLog(old.log, net))
  logs.at = shown ? 'ready' : 'loading'
  if (shown) Promise.all([read(), shown]).then(([l, was]) => { if (l && JSON.stringify(l) !== JSON.stringify(was)) onfresh(l) }, () => {})
  // On a first visit do not hold the map back for a slow log: it fills in when it arrives. Until then the pages say so, and count nothing.
  let tries = 0
  async function first(): Promise<Log | undefined> {
    const n = ++tries, late = setTimeout(() => { if (n === tries && logs.at === 'loading') logs.at = 'lost' }, PATIENCE)
    logs.at = 'loading'
    try { const l = await read(); if (l) onfresh(l); logs.at = 'ready'; return l }
    catch (e) { console.warn(e); if (n === tries && logs.at === 'loading') logs.at = 'lost' } finally { clearTimeout(late) }
  }
  logs.again = () => { if (logs.at === 'lost') first() }
  const [net, routes, log] = await Promise.all([
    network,
    get<Record<string, RouteInfo>>('data/routes.json').catch(() => ({})),
    shown ?? Promise.race([first(), after(demo ? PATIENCE : 1200)]),
    demo ? undefined : Promise.race([keptPhotos(), after(1000)]),
  ])
  const by = <T extends { id: string }>(a: T[]) => new Map(a.map(x => [x.id, x]))
  return { net, routes, log: log ?? { version: 1, entries: [], planned: [] }, station: by(net.stations), line: by(net.lines), run: by(net.runs) }
}
/** The public log once more, if it says anything this device has not seen. Throws if it cannot be read. */
export async function newerLog(net: Network): Promise<Log | undefined> {
  if (isDemo()) return
  const l = await get<unknown>(DATA_BASE + 'log.json', { cache: 'no-cache', signal: AbortSignal.timeout(20_000) }), was = JSON.stringify((newest ?? seen())?.log)
  return take(l) && JSON.stringify(l) !== was ? cleanLog(l, net) : undefined
}
/** The outing whose own track stands in for the planned route: one that did the whole run. See tools/ran.py. */
export function ranOf(w: World, run: Run): { entry: Entry; km: number } | undefined {
  const last = run.stations.length - 1, entry = w.log.entries.find(e => e.runId === run.id && Object.hasOwn(RAN, e.id) && e.done.some(([a, b]) => Math.min(a, b) <= 0 && Math.max(a, b) >= last))
  return entry && { entry, km: (RAN as Record<string, { km: number }>)[entry.id].km }
}
/** Where its files are, under geo/ and gpx/. */
export const pathOf = (w: World, run: Run) => { const r = ranOf(w, run); return r ? `ran/${r.entry.id}` : run.id }
/** The way it was really run, if it has been, otherwise the way it is planned. */
export const wayOf = async (w: World, run: Run): Promise<Geo | null> => { const p = pathOf(w, run); return p === run.id ? geoOf(p) : await geoOf(p).catch(() => null) ?? geoOf(run.id) }
/** Photo paths in the log are relative to the data repo, except in the demo. */
export interface Geo { km: number; line: [number, number][] }
const kept = new Map<string, Promise<Geo | null>>()
/** A run's route, or null if it has none. Kept while the page is open: a phone forgets the file after ten minutes, and out on the run there may be no signal to ask again. */
export function geoOf(id: string): Promise<Geo | null> {
  let g = kept.get(id)
  if (!g) { g = fetch(`geo/${id}.json`).then(r => { if (r.ok) return r.json(); if (r.status === 404) return null; throw new Error(String(r.status)) }); kept.set(id, g); g.catch(() => kept.delete(id)) }
  return g
}
export const photoUrl = (src: string) => near.get(src) ?? (/^(data:image\/|demo\/)/.test(src) ? src : DATA_BASE + src)
