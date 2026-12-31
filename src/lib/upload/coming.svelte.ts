// Who is coming on a planned run, or came on one that is done. A tap shows at once; outbox.svelte.ts sends it.
import { isDemo } from '../data'
import { sameName } from '../people'
import type { Log, Planned, Run } from '../types'
import type { PhotoRepo } from './github'
import { setPlan, standIn, tapEntry, tapped, withTaps, withYes, type Change, type RawLog, type Taps as Names } from './log'
export { whole } from './log'

/** Where a tap belongs, in case the run has moved on by the time it is sent: the day it was planned for, or the stretch that was run. */
export interface Spot { day?: string; done?: [number, number][] }
/** Taps not saved yet: a name and whether they are in. Without `saves` there is no plan to save them on: they wait on this phone until the run gets a date or is marked. */
interface Taps extends Spot { run: string; entry?: string; saves: boolean; names: Names; /** This version of them. */ n?: string }
const KEY = 'could-jog-it.taps'
/** By run or entry id. */
const taps = $state<Record<string, Taps | undefined>>({})
/** Why GitHub refused, by run. */
export const failed = $state<Record<string, string | undefined>>({})
/** Taps this phone would not store: they are only here while the page is open. */
export const loose = $state({ taps: false })
/** What has been sent, dropped or replaced, so that another tab that still has it does not send it again. Only what is named here is dropped: storage that was emptied is no reason to forget a run. */
const OVER = 'could-jog-it.over'
const overs = (): string[] => { try { const l = JSON.parse(localStorage.getItem(OVER)!); return Array.isArray(l) ? l : [] } catch { return [] } }
export function over(n?: string) { if (n && !isDemo()) try { localStorage.setItem(OVER, JSON.stringify([...overs().slice(-199), n])) } catch { /* private window, or full */ } }
export const isOver = () => { const l = new Set(overs()); return (n?: string) => !!n && l.has(n) }
const stored = (): Record<string, Taps> => { try { const x = JSON.parse(localStorage.getItem(KEY)!); return x && typeof x === 'object' ? x : {} } catch { return {} } }
/** They survive the page closing. */
function put(key: string, t?: Taps) {
  over(taps[key]?.n); if (t) taps[key] = t = { ...t, n: crypto.randomUUID() }; else delete taps[key]
  if (isDemo()) return
  const l = stored(); if (t) l[key] = t; else delete l[key]
  try { if (Object.keys(l).length) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY) } catch { /* private window, or full */ }
  const now = stored(); loose.taps = Object.entries(taps).some(([k, t]) => t?.saves && JSON.stringify(now[k]?.names) !== JSON.stringify(t.names))
}
/** Another tab may have sent these, or changed them. */
export function catchUp() { const gone = isOver(), l = stored(); for (const [k, t] of Object.entries(taps)) if (gone(t?.n)) { if (l[k] && !gone(l[k].n)) taps[k] = l[k]; else delete taps[k] } }
export function load(runs: Map<string, Run>) { for (const [k, t] of Object.entries(stored())) if (runs.has(t?.run) && t.names && typeof t.names === 'object') taps[k] = t }

const has = (l: string[], n: string) => l.some(x => sameName(x, n))
/** What has been tapped for a run or an entry and not saved yet. */
export const tapsFor = (key: string): Names => ({ ...taps[key]?.names })
/** These names, with the taps that are not saved yet. */
export const merged = (key: string, names: string[]) => withTaps(names, taps[key]?.names)
/** A yes was to one day. If the run has moved since, it only puts them on the list. */
const dated = (t: Taps | undefined, date: unknown): Names => !t?.day || t.day === date ? t?.names ?? {} : Object.fromEntries(Object.entries(t.names).map(([n, on]) => [n, on && true]))
/** Which of them have said themselves that they are in. */
export const sure = (key: string, plan?: Planned) => withYes(plan?.yes ?? [], merged(key, plan?.guests ?? []), dated(taps[key], plan?.date))
export const unsaved = (key: string, name?: string) => Object.keys(taps[key]?.names ?? {}).some(n => !name || sameName(n, name))
export function forgetTaps(key: string) { put(key) }
/** The next taps to send, leaving out these runs. */
export function pending(not?: Set<string>) { const f = Object.entries(taps).find(([, t]) => t?.saves && !not?.has(t.run)); return f && { key: f[0], run: f[1]!.run } }
/** Taps that were on their way with something that is not being sent after all. */
export function giveBack(run: string, names: Names, saves: boolean, day?: string) { put(run, Object.keys(names).length ? { run, saves, names, day } : undefined) }
/** These runs have a plan now, so what was tapped before can be saved. */
export function adopt(planned: { runId: string; date: string }[]) { for (const p of planned) { const t = taps[p.runId]; if (t && !t.saves) put(p.runId, { ...t, saves: true, day: p.date }) } }
/** Turn `was` into `now`, as if each change had been tapped. */
export function setTaps(run: string, was: string[], now: string[], saves: boolean, day?: string) {
  giveBack(run, Object.fromEntries([...now.filter(n => !has(was, n)).map(n => [n, true]), ...was.filter(n => !has(now, n)).map(n => [n, false])]), saves, day)
}
export function tap(run: string, entry: string | undefined, name: string, on: Names[string], saves: boolean, spot: Spot = {}) {
  catchUp(); const key = entry ?? run
  put(key, { run, entry, saves, day: spot.day ?? taps[key]?.day, done: spot.done ?? taps[key]?.done, names: { ...taps[key]?.names, [name]: on } }); delete failed[run]
}

/** Where taps go now. The other phone may have marked the run, taken it back, or marked it as something else since they were made. */
function home<E extends { id: string; runId: string; date: string; done: any; plan?: any }>(log: { entries: E[]; planned: any[] }, t: Taps): { entry: E } | { plan: any } | undefined {
  const same = t.entry && (log.entries.find(e => e?.id === t.entry) ?? standIn(log.entries, t.run, t.done)); if (same) return { entry: same }
  const plan = log.planned.find(p => p?.runId === t.run); if (plan) return { plan }
  const ran = t.entry ? undefined : standIn(log.entries.filter(e => !t.day || e?.date >= t.day || e?.plan?.date === t.day), t.run); return ran && { entry: ran }
}
function write(raw: RawLog, t: Taps): Change {
  const at = home(raw, t)
  if (!at) return { log: raw, files: [], remove: [] }
  return 'entry' in at ? tapped(raw, at.entry.id, t.names) : setPlan(raw, t.run, at.plan.date, withTaps(Array.isArray(at.plan.guests) ? at.plan.guests : [], t.names), dated(t, at.plan.date))
}
/** The log with the taps laid over it, for everything else that shows or uses the names. */
export function lay(log: Log): Log {
  for (const t of Object.values(taps)) {
    const at = t?.saves && home(log, t); if (!at) continue
    if ('entry' in at) log = { ...log, entries: log.entries.map(e => e === at.entry ? tapEntry(e, t.names) : e) }
    else log = { ...log, planned: log.planned.map(p => p === at.plan ? { ...p, guests: withTaps(p.guests ?? [], t.names), yes: withYes(p.yes ?? [], withTaps(p.guests ?? [], t.names), dated(t, p.date)) } : p) }
  }
  return log
}
/** Taps made while these are on their way stay for the next time. */
export async function sendTaps(repo: PhotoRepo, key: string, show: (raw: RawLog) => void) {
  if (!taps[key]) return
  const t = $state.snapshot(taps[key]) as Taps, sent = t.names
  const raw = await repo.commit({ message: `Who ${t.entry ? 'came on' : 'is coming to'} ${t.run}`, plan: r => write(r, t) })
  show(raw)     // before the tap goes, or its tick would go and come back
  const now = taps[key], rest = Object.fromEntries(Object.entries(now?.names ?? {}).filter(([n, on]) => sent[n] !== on))
  put(key, now && Object.keys(rest).length ? { ...now, names: rest } : undefined)
}
