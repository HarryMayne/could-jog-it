import { DATA_BASE } from './config'
import type { Log, Network, RouteInfo, Run, Station, Line } from './types'
export const isDemo = () => new URLSearchParams(location.search).has('demo')
const get = async <T>(u: string): Promise<T> => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json() }
export const EMPTY: Log = { version: 1, entries: [], planned: [{ runId: 'waterloo-city-waterloo-bank', date: '2027-01-02' }] }
export interface World {
  net: Network; log: Log; routes: Record<string, RouteInfo>
  station: Map<string, Station>; line: Map<string, Line>; run: Map<string, Run>
  logError?: string
}
// The log comes from another site and can take seconds, so the last one seen on this device shows first.
const SEEN = 'could-jog-it.log'
const seen = (): Log | undefined => { try { const l = JSON.parse(localStorage.getItem(SEEN)!) as Log; return l?.version === 1 && Array.isArray(l.entries) && Array.isArray(l.planned) ? l : undefined } catch { return undefined } }
/** `onfresh` runs if the log has changed since this device last saw it. */
export async function loadWorld(onfresh: (log: Log) => void = () => {}): Promise<World> {
  let logError: string | undefined
  const old = isDemo() ? undefined : seen()
  const fresh = get<Log>(isDemo() ? 'data/demo-log.json' : DATA_BASE + 'log.json').then(l => { if (!isDemo()) try { localStorage.setItem(SEEN, JSON.stringify(l)) } catch { /* private window */ } return l })
  if (old) fresh.then(l => { if (JSON.stringify(l) !== JSON.stringify(old)) onfresh(l) }, () => {})
  // On a first visit do not hold the map back for a slow log: it fills in when it arrives.
  const wait = old || isDemo() ? new Promise<never>(() => {}) : new Promise<Log>(r => setTimeout(() => { r(EMPTY); fresh.then(onfresh, () => {}) }, 1200))
  const [net, routes, log] = await Promise.all([
    get<Network>('data/network.json'),
    get<Record<string, RouteInfo>>('data/routes.json').catch(() => ({})),
    old ?? Promise.race([fresh.catch(e => { logError = String(e); return EMPTY }), wait]),
  ])
  const by = <T extends { id: string }>(a: T[]) => new Map(a.map(x => [x.id, x]))
  return { net, routes, log, station: by(net.stations), line: by(net.lines), run: by(net.runs), logError }
}
/** Photo paths in the log are relative to the data repo, except in the demo. */
export const photoUrl = (src: string) => /^(https?:|data:|demo\/)/.test(src) ? src : DATA_BASE + src
