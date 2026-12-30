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
export async function loadWorld(): Promise<World> {
  let logError: string | undefined
  const [net, routes, log] = await Promise.all([
    get<Network>('data/network.json'),
    get<Record<string, RouteInfo>>('data/routes.json').catch(() => ({})),
    get<Log>(isDemo() ? 'data/demo-log.json' : DATA_BASE + 'log.json').catch(e => { logError = String(e); return EMPTY }),
  ])
  const by = <T extends { id: string }>(a: T[]) => new Map(a.map(x => [x.id, x]))
  return { net, routes, log, station: by(net.stations), line: by(net.lines), run: by(net.runs), logError }
}
/** Photo paths in the log are relative to the data repo, except in the demo. */
export const photoUrl = (src: string) => /^(https?:|data:|demo\/)/.test(src) ? src : DATA_BASE + src
