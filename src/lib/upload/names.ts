import type { Line } from '../types'
import type { World } from '../data'
export const lineColor = (l?: Line) => l?.id === 'northern' ? 'var(--northern)' : l?.color ?? 'var(--unrun)'
export const stationName = (w: World, id: string) => w.station.get(id)?.name ?? id
export const runName = (w: World, id: string) => { const r = w.run.get(id); return r ? `${stationName(w, r.from)} to ${stationName(w, r.to)}` : id }
export const niceDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const say = (e: unknown) => e instanceof Error ? e.message : String(e)
