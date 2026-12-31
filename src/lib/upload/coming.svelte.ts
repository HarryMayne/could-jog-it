// Who is coming on a planned run, or came on one that is done. A tap shows at once; outbox.svelte.ts sends it.
import { isDemo } from '../data'
import { sameName } from '../people'
import type { Guest, Log, Run } from '../types'
import type { PhotoRepo } from './github'
import type { Change, RawLog } from './log'
import { setPlan } from './log'

/** Taps not saved yet: a name and whether they are in. Without `saves` there is nothing to save them on, and they are only for an invite. */
interface Taps { run: string; entry?: string; saves: boolean; names: Record<string, boolean> }
const KEY = 'could-jog-it.taps'
/** By run or entry id. */
const taps = $state<Record<string, Taps | undefined>>({})
/** Why GitHub refused, by run. */
export const failed = $state<Record<string, string | undefined>>({})
const stored = (): Record<string, Taps> => { try { const x = JSON.parse(localStorage.getItem(KEY)!); return x && typeof x === 'object' ? x : {} } catch { return {} } }
/** They survive the page closing. */
function put(key: string, t?: Taps) {
  if (t) taps[key] = t; else delete taps[key]
  if (isDemo()) return
  const l = stored(); if (t?.saves) l[key] = t; else delete l[key]
  try { if (Object.keys(l).length) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY) } catch { /* private window */ }
}
export function load(runs: Map<string, Run>) { for (const [k, t] of Object.entries(stored())) if (runs.has(t?.run) && t.names && typeof t.names === 'object') taps[k] = t }

const has = (l: string[], n: string) => l.some(x => sameName(x, n))
/** From end to end of what was run, unless the form says otherwise later. */
export const whole = (names: string[], parts: [number, number][]): Guest[] => names.map(name => ({ name, from: Math.min(...parts.flat()), to: Math.max(...parts.flat()) }))
/** These names, with the taps that are not saved yet. */
export function merged(key: string, names: string[]) {
  const t = Object.entries(taps[key]?.names ?? {})
  return [...names.filter(n => !t.some(([x, on]) => !on && sameName(x, n))), ...t.filter(([x, on]) => on && !has(names, x)).map(([x]) => x)]
}
export const unsaved = (key: string, name?: string) => Object.keys(taps[key]?.names ?? {}).some(n => !name || sameName(n, name))
export function forgetTaps(key: string) { put(key) }
/** The next taps to send, leaving out these runs. */
export function pending(not?: Set<string>) { const f = Object.entries(taps).find(([, t]) => t?.saves && !not?.has(t.run)); return f && { key: f[0], run: f[1]!.run } }
/** Turn `was` into `now`, as if each change had been tapped. */
export function setTaps(run: string, was: string[], now: string[], saves: boolean) {
  const names = Object.fromEntries([...now.filter(n => !has(was, n)).map(n => [n, true]), ...was.filter(n => !has(now, n)).map(n => [n, false])])
  put(run, Object.keys(names).length ? { run, saves, names } : undefined)
}
export function tap(run: string, entry: string | undefined, name: string, on: boolean, saves: boolean) {
  const key = entry ?? run
  put(key, { run, entry, saves, names: { ...taps[key]?.names, [name]: on } }); delete failed[run]
}

const guests = (key: string, e: { guests: Guest[]; done: [number, number][] }) => { const names = merged(key, e.guests.map(g => g.name)); return [...e.guests.filter(g => has(names, g.name)), ...whole(names.filter(n => !e.guests.some(g => sameName(g.name, n))), e.done)] }
/** If the run or its plan has gone by now, nothing changes: whoever moved it took the names along. */
function write(raw: RawLog, run: string, entry?: string): Change {
  const same = { log: raw, files: [], remove: [] }
  if (entry) return raw.entries.some(e => e?.id === entry) ? { ...same, log: { ...raw, entries: raw.entries.map(e => e?.id === entry ? { ...e, guests: guests(entry, { guests: Array.isArray(e.guests) ? e.guests : [], done: e.done }) } : e) } } : same
  const plan = raw.planned.find(p => p?.runId === run)
  return plan ? setPlan(raw, run, plan.date, merged(run, Array.isArray(plan.guests) ? plan.guests : [])) : same
}
/** The log with the taps laid over it, for everything else that shows or uses the names. */
export function lay(log: Log): Log {
  if (!Object.keys(taps).length) return log
  return { ...log, entries: log.entries.map(e => taps[e.id] ? { ...e, guests: guests(e.id, e) } : e), planned: log.planned.map(p => taps[p.runId]?.saves ? { ...p, guests: merged(p.runId, p.guests ?? []) } : p) }
}
/** Taps made while these are on their way stay for the next time. */
export async function sendTaps(repo: PhotoRepo, key: string): Promise<RawLog> {
  const t = taps[key]!, sent = { ...t.names }
  const raw = await repo.commit({ message: `Who ${t.entry ? 'came on' : 'is coming to'} ${t.run}`, plan: r => write(r, t.run, t.entry) })
  const now = taps[key], rest = Object.fromEntries(Object.entries(now?.names ?? {}).filter(([n, on]) => sent[n] !== on))
  put(key, now && Object.keys(rest).length ? { ...now, names: rest } : undefined)
  return raw
}
