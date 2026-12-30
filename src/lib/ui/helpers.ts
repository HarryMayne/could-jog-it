import type { World } from '../data'
import { km } from '../progress'
import type { Progress } from '../progress'
import type { Entry, Line, Photo, Run } from '../types'

/** The Northern line is black, so it has to flip in the dark. */
export const lineColor = (l: Line) => l.id === 'northern' ? 'var(--northern)' : l.color
const lum = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0)
/** Text on a line colour: white or ink, whichever is easier to read. */
export const inkOn = (l: Line) => { if (l.id === 'northern') return 'var(--page)'; const L = lum(l.color); return 1.05 / (L + .05) > (L + .05) / (lum('#1a1f4d') + .05) ? '#ffffff' : '#1a1f4d' }
export const lineStyle = (l: Line) => `--line:${lineColor(l)};--on-line:${inkOn(l)}`
export const lineName = (l: Line) => /line$/i.test(l.name) || l.mode === 'dlr' ? l.name : `${l.name} line`

const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }); return (d: string) => { const t = new Date(d + 'T00:00:00Z'); return isNaN(+t) ? d : f.format(t) } }
export const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const shortDate = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
export const duration = (m: number) => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` }
export const list = (a: string[]) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`
export const n1 = (x: number) => String(Math.round(x * 10) / 10)

export const stName = (w: World, id: string) => w.station.get(id)?.name ?? id
export const runName = (w: World, r: Run) => `${stName(w, r.stations[0])} to ${stName(w, r.stations[r.stations.length - 1])}`
export const stretch = (w: World, r: Run, a: number, b: number) => {
  const at = (i: number) => stName(w, r.stations[Math.max(0, Math.min(r.stations.length - 1, i))])
  return a === b ? at(a) : `${at(a)} to ${at(b)}`
}
export const isWhole = (r: Run, a: number, b: number) => Math.min(a, b) <= 0 && Math.max(a, b) >= r.stations.length - 1
/** Rough route distance of part of a run: the designed route, shared out by straight-line distance. */
export function stretchKm(w: World, r: Run, a: number, b: number) {
  const len = (i: number) => km(w.station.get(r.stations[i])!, w.station.get(r.stations[i + 1])!)
  let part = 0, all = 0
  for (let i = 0; i < r.stations.length - 1; i++) { const l = len(i); all += l; if (i >= Math.min(a, b) && i < Math.max(a, b)) part += l }
  return (w.routes[r.id]?.km ?? r.straightKm) * (all ? part / all : 1)
}
export type Status = 'done' | 'part' | 'planned' | 'todo'
export const plannedDate = (w: World, id: string) => w.log.planned.filter(p => p.runId === id).map(p => p.date).sort()[0]
export const status = (w: World, p: Progress, id: string): Status => p.runsDone.has(id) ? 'done' : p.runsStarted.has(id) ? 'part' : plannedDate(w, id) ? 'planned' : 'todo'
/** The next run with a date, or else the first one nobody has finished. */
export function nextRun(w: World, p: Progress): { run: Run; date?: string } | undefined {
  const last = w.log.entries.map(e => e.date).sort().at(-1) ?? ''
  const plan = [...w.log.planned].sort((a, b) => a.date.localeCompare(b.date)).find(x => w.run.has(x.runId) && !p.runsDone.has(x.runId) && x.date >= last)
  if (plan) return { run: w.run.get(plan.runId)!, date: plan.date }
  const run = [...w.net.runs].sort((a, b) => a.order - b.order).find(r => !p.runsDone.has(r.id))
  return run && { run }
}

/** One photo in viewing order. `at` is an index into run.stations; a loose photo sits half way to the next stop. */
export interface Shot { photo: Photo; at: number; loose: boolean; entry: Entry; run: Run }
export type Piece = { kind: 'shot'; shot: Shot; n: number } | { kind: 'gap'; stations: number[] }
export type Block = { kind: 'strip'; pieces: Piece[] } | { kind: 'loose'; snaps: { shot: Shot; n: number }[] }
export const FRAMES = 4

/** Station photos in running order, with loose ones where they sit in the log: after the last station photo before them. */
export function shots(run: Run, entry: Entry): Shot[] {
  const seen = new Map<string, number>(), out: Shot[] = []
  let last = Math.min(...entry.done.map(([a, b]) => Math.min(a, b)), run.stations.length - 1)
  for (const photo of entry.photos) {
    const where = photo.station ? run.stations.flatMap((s, i) => s === photo.station ? [i] : []) : []
    if (!where.length) { out.push({ photo, at: last + .5, loose: true, entry, run }); continue }
    const k = seen.get(photo.station!) ?? 0; seen.set(photo.station!, k + 1)
    last = where[Math.min(k, where.length - 1)]
    out.push({ photo, at: last, loose: false, entry, run })
  }
  return out.sort((a, b) => a.at - b.at)
}
/** Four photos to a strip, like the real thing. Stations with no photo become short gaps inside the strip. */
export function strips(run: Run, entry: Entry): Block[] {
  const all = shots(run, entry), have = new Set(all.filter(s => !s.loose).map(s => run.stations[s.at])), out: Block[] = []
  const covered = new Set(entry.done.flatMap(([a, b]) => { const r = []; for (let i = Math.max(0, Math.min(a, b)); i <= Math.min(run.stations.length - 1, Math.max(a, b)); i++) r.push(i); return r }))
  let pieces: Piece[] = [], wait: { shot: Shot; n: number }[] = [], frames = 0
  const flush = () => { if (pieces.length) out.push({ kind: 'strip', pieces }); if (wait.length) out.push({ kind: 'loose', snaps: wait }); pieces = []; wait = []; frames = 0 }
  if (!all.length) return out
  const events = [...all.map((s, n) => ({ at: s.at, s, n })), ...[...covered].filter(i => !have.has(run.stations[i])).map(at => ({ at, s: null, n: -1 }))].sort((a, b) => a.at - b.at)
  for (const e of events) {
    if (!e.s) { const p = pieces.at(-1); if (p?.kind === 'gap') p.stations.push(e.at); else pieces.push({ kind: 'gap', stations: [e.at] }); continue }
    if (e.s.loose) { wait.push({ shot: e.s, n: e.n }); continue }
    if (frames === FRAMES) flush()
    pieces.push({ kind: 'shot', shot: e.s, n: e.n }); frames++
  }
  flush()
  return out
}

/** Names from a link: no control characters, one line, short. */
export const cleanName = (s: string | null) => (s ?? '').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim().slice(0, 40).trim()
export function cleanStretch(run: Run, from: string | null, to: string | null): [number, number] {
  const end = run.stations.length - 1, n = (s: string | null) => s !== null && /^\d{1,3}$/.test(s) && +s <= end ? +s : NaN
  const a = n(from), b = n(to)
  return isNaN(a) || isNaN(b) || a === b ? [0, end] : [Math.min(a, b), Math.max(a, b)]
}
/** The native share sheet if there is one, otherwise the clipboard. */
export async function share(data: { title?: string; text?: string; url?: string }): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (navigator.share) try { await navigator.share(data); return 'shared' } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled' }
  try { await navigator.clipboard.writeText([data.text, data.url].filter(Boolean).join(' ')); return 'copied' } catch { return 'failed' }
}
