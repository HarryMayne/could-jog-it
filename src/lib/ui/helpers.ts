import type { World } from '../data'
import { km } from '../progress'
import { doneSteps } from '../print/shared'
import type { Progress } from '../progress'
import type { Entry, Line, Photo, Run } from '../types'
import { today } from '../upload/names'
export { spread } from '../print/shared'

/** The Northern line is black, so it has to flip in the dark. */
export const lineColor = (l: Line) => l.id === 'northern' ? 'var(--northern)' : l.color
const lum = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0)
/** Text on a line colour: white wherever it reads at our sizes (3 to 1), ink on the pale lines. */
export const inkOn = (l: Line) => { if (l.id === 'northern') return 'var(--page)'; const L = lum(l.color); return 1.05 / (L + .05) >= 3 ? '#ffffff' : '#121317' }
/** Two colours mixed as `color-mix(in oklab)` does it, worked out here because iOS 16.0 and 16.1 cannot read that. */
function mixed(a: string, b: string, keep: number) {
  const lab = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
    const [l, m, s] = [.4122214708 * r + .5363325363 * g + .0514459929 * b, .2119034982 * r + .6806995451 * g + .1073969566 * b, .0883024619 * r + .2817188376 * g + .6299787005 * b].map(Math.cbrt)
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]
  }
  const p = lab(a), q = lab(b), [L, A, B] = p.map((v, i) => v * keep + q[i] * (1 - keep))
  const [l, m, s] = [L + .3963377774 * A + .2158037573 * B, L - .1055613458 * A - .0638541728 * B, L - .0894841775 * A - 1.291485548 * B].map(v => v ** 3)
  return '#' + [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]
    .map(c => Math.round(255 * Math.max(0, Math.min(1, c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055))).toString(16).padStart(2, '0')).join('')
}
/** `--tint` is for quiet buttons on the colour, `--press` for the words on the main one. A pale line gets a paler tint: ink over it goes muddy. */
export const lineStyle = (l: Line) => { const on = inkOn(l), pale = on === '#121317'; return `--line:${lineColor(l)};--on-line:${on};--tint:${l.id === 'northern' ? 'var(--northern-tint)' : mixed(on === '#ffffff' ? on : '#ffffff', l.color, pale ? .45 : .17)};--press:${pale ? '#fff' : lineColor(l)}` }
export const lineName = (l: Line) => /line$/i.test(l.name) || l.mode === 'dlr' ? l.name : `${l.name} line`

const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }); return (d: string) => { const t = new Date(d + 'T00:00:00Z'); return isNaN(+t) ? d : f.format(t) } }
export const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const shortDate = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
const inYear = fmt({ day: 'numeric', month: 'long' }), withYear = fmt({ day: 'numeric', month: 'long', year: 'numeric' })
/** With the year, unless it is this one or the date is within six months. */
export const dayMonth = (d: string) => d.slice(0, 4) === today().slice(0, 4) || Math.abs(Date.parse(d) - Date.parse(today())) < 183 * 864e5 ? inYear(d) : withYear(d)
export const duration = (m: number) => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` }
export const list = (a: string[]) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`
export const n1 = (x: number) => String(Math.round(x * 10) / 10)

export const stName = (w: World, id: string) => w.station.get(id)?.name ?? id
export const runName = (w: World, r: Run) => `${stName(w, r.stations[0])} to ${stName(w, r.stations[r.stations.length - 1])}`
export const stretch = (w: World, r: Run, a: number, b: number) => {
  const at = (i: number) => stName(w, r.stations[Math.max(0, Math.min(r.stations.length - 1, i))])
  return a === b ? at(a) : `${at(a)} to ${at(b)}`
}
/** The designed route's length once there is one, otherwise the straight-line length. */
export const runKm = (w: World, r: Run) => n1(w.routes[r.id]?.km ?? r.straightKm)
/** Indexes into run.stations that have been run to. */
export const covered = (r: Run, es: Entry[]) => { const s = new Set<number>(); for (const e of es) for (const [a, b] of e.done) for (let i = Math.max(0, Math.min(a, b)); i <= Math.min(r.stations.length - 1, Math.max(a, b)); i++) s.add(i); return s }
export const isWhole = (r: Run, a: number, b: number) => Math.min(a, b) <= 0 && Math.max(a, b) >= r.stations.length - 1
/** With us for everything that was run that day. */
export const allDay = (e: Entry, g: { from: number; to: number }) => e.done.every(([a, b]) => Math.min(g.from, g.to) <= Math.min(a, b) && Math.max(g.from, g.to) >= Math.max(a, b))
/** Rough route distance of part of a run: the designed route, shared out by straight-line distance. */
export function stretchKm(w: World, r: Run, a: number, b: number) {
  const len = (i: number) => km(w.station.get(r.stations[i])!, w.station.get(r.stations[i + 1])!)
  let part = 0, all = 0
  for (let i = 0; i < r.stations.length - 1; i++) { const l = len(i); all += l; if (i >= Math.min(a, b) && i < Math.max(a, b)) part += l }
  return (w.routes[r.id]?.km ?? r.straightKm) * (all ? part / all : 1)
}
export type Status = 'done' | 'part' | 'planned' | 'todo'
/** Only while it is still to come: a date that has gone says nothing. */
export const plannedDate = (w: World, id: string) => w.log.planned.filter(p => p.runId === id && p.date >= today()).map(p => p.date).sort()[0]
/** The day to log a run on when it is marked as done: its planned day for two weeks after it, otherwise today. */
export const markDate = (plan?: string, now = today()) => plan && plan <= now && Date.parse(now) - Date.parse(plan) <= 14 * 864e5 ? plan : now
export const status = (w: World, p: Progress, id: string): Status => p.runsDone.has(id) ? 'done' : p.runsStarted.has(id) ? 'part' : plannedDate(w, id) ? 'planned' : 'todo'
/** The next run with a plan, or else the first one nobody has finished. `date` is left out once it has gone. */
export function nextRun(w: World, p: Progress): { run: Run; date?: string } | undefined {
  const now = today(), last = w.log.entries.map(e => e.date).filter(d => d <= now).sort().at(-1) ?? ''
  const plan = [...w.log.planned].sort((a, b) => a.date.localeCompare(b.date)).find(x => w.run.has(x.runId) && !p.runsDone.has(x.runId) && x.date >= last)
  if (plan) return { run: w.run.get(plan.runId)!, ...(plan.date >= now && { date: plan.date }) }
  const run = [...w.net.runs].sort((a, b) => a.order - b.order).find(r => !p.runsDone.has(r.id))
  return run && { run }
}

/** One photo in viewing order. `at` is an index into run.stations; a loose photo sits half way to the next stop, or at the last stop if nobody ran on from there. */
export interface Shot { photo: Photo; at: number; loose: boolean; entry: Entry; run: Run }
/** Station photos in running order, with loose ones where they sit in the log: after the last station photo before them. */
export function shots(run: Run, entry: Entry): Shot[] {
  const seen = new Map<string, number>(), out: Shot[] = []
  const ran = doneSteps(entry)
  let last = Math.min(...entry.done.map(([a, b]) => Math.min(a, b)), run.stations.length - 1)
  for (const photo of entry.photos) {
    const where = photo.station ? run.stations.flatMap((s, i) => s === photo.station ? [i] : []) : []
    if (!where.length) { out.push({ photo, at: ran.has(last) ? last + .5 : last, loose: true, entry, run }); continue }
    const k = seen.get(photo.station!) ?? 0; seen.set(photo.station!, k + 1)
    last = where[Math.min(k, where.length - 1)]
    out.push({ photo, at: last, loose: false, entry, run })
  }
  return out.sort((a, b) => a.at - b.at)
}
/** What a run's card shows: all of it once it is finished, however many days that took, otherwise the last outing. */
export function cardEntry(run: Run, all: Entry[]): Entry | undefined {
  const steps = run.stations.length - 1, size = (es: Entry[]) => doneSteps(...es).size
  const es = all.filter(e => e.runId === run.id && size([e])).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), last = es.at(-1)
  const whole = es.findLast(e => size([e]) >= steps)
  if (whole || !last || size(es) < steps) return whole ?? last
  const sum = (f: 'km' | 'minutes') => es.every(e => e[f]) ? es.reduce((s, e) => s + e[f]!, 0) : undefined
  const guests = es.flatMap(e => e.guests).filter((g, i, a) => a.findIndex(x => x.name.trim().toLowerCase() === g.name.trim().toLowerCase()) === i)
  return { id: last.id, runId: run.id, date: last.date, km: sum('km'), minutes: sum('minutes'), done: [[0, steps]], guests, photos: es.flatMap(e => shots(run, e)).sort((a, b) => a.at - b.at).map(s => s.photo) }
}
/** Names from a link: no control characters, one line, short. */
export const cleanName = (s: string | null) => (s ?? '').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim().slice(0, 40).trim()
export function cleanStretch(run: Run, from: string | null, to: string | null): [number, number] {
  const end = run.stations.length - 1, n = (s: string | null) => s !== null && /^\d{1,3}$/.test(s) && +s <= end ? +s : NaN
  const a = n(from), b = n(to)
  return isNaN(a) || isNaN(b) || a === b ? [0, end] : [Math.min(a, b), Math.max(a, b)]
}
/** Pages opened inside another app, such as Instagram, or from the Home Screen: most of them cannot download a file. */
export const inApp = () => /; wv\)|FBA[NV]|Instagram/.test(navigator.userAgent) || /iP(hone|ad|od)/.test(navigator.userAgent) && !/Safari\//.test(navigator.userAgent)
type Words = { title?: string; text?: string; url?: string }
export const copy = (d: Words): Promise<'copied' | 'failed'> => navigator.clipboard ? navigator.clipboard.writeText([d.text, d.url].filter(Boolean).join(' ')).then(() => 'copied' as const, () => 'failed' as const) : Promise.resolve('failed')
/** The native share sheet if there is one, otherwise the clipboard. */
export async function share(data: Words): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (navigator.share) try { await navigator.share(data); return 'shared' } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled' }
  return copy(data)
}
