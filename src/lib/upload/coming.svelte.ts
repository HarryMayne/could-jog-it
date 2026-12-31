// Who is coming on a planned run, or came on one that is done. A tap shows at once and saves by itself.
import type { World } from '../data'
import { sameName } from '../people'
import type { Entry, Guest, Run } from '../types'
import type { Gate } from './gate.svelte'
import type { Change, RawLog } from './log'
import { setPlan } from './log'
import { say } from './names'

/** Taps not saved yet, by run or entry id: a name and whether they are in. Kept while the page is open, so closing a run cannot lose one. */
const taps = $state<Record<string, Record<string, boolean> | undefined>>({})
export const failed = $state<Record<string, string | undefined>>({})
/** Runs being marked as done: who came can only be saved after that. */
export const jobs = new Map<string, Promise<void>>()
const timers = new Map<string, ReturnType<typeof setTimeout>>(), saving = new Set<string>()

const has = (l: string[], n: string) => l.some(x => sameName(x, n))
/** From end to end of what was run, unless the form says otherwise later. */
export const whole = (names: string[], parts: [number, number][]): Guest[] => names.map(name => ({ name, from: Math.min(...parts.flat()), to: Math.max(...parts.flat()) }))
/** These names, with the taps that are not saved yet. */
export function merged(key: string, names: string[]) {
  const t = Object.entries(taps[key] ?? {})
  return [...names.filter(n => !t.some(([x, on]) => !on && sameName(x, n))), ...t.filter(([x, on]) => on && !has(names, x)).map(([x]) => x)]
}
export const unsaved = (key: string, name?: string) => Object.keys(taps[key] ?? {}).some(n => !name || sameName(n, name))
export function forgetTaps(key: string) { clearTimeout(timers.get(key)); delete taps[key]; delete failed[key] }

const guests = (key: string, e: { guests: Guest[]; done: [number, number][] }) => { const names = merged(key, e.guests.map(g => g.name)); return [...e.guests.filter(g => has(names, g.name)), ...whole(names.filter(n => !e.guests.some(g => sameName(g.name, n))), e.done)] }
/** If the run or its plan has gone by now, nothing changes: whoever moved it took the names along. */
function write(raw: RawLog, run: Run, entry?: string): Change {
  const same = { log: raw, files: [], remove: [] }
  if (entry) return raw.entries.some(e => e?.id === entry) ? { ...same, log: { ...raw, entries: raw.entries.map(e => e?.id === entry ? { ...e, guests: guests(entry, { guests: Array.isArray(e.guests) ? e.guests : [], done: e.done }) } : e) } } : same
  const plan = raw.planned.find(p => p?.runId === run.id)
  return plan ? setPlan(raw, run.id, plan.date, merged(run.id, Array.isArray(plan.guests) ? plan.guests : [])) : same
}
/** On this page straight away, for everything else that shows or uses the names. */
function here(world: World, run: Run, entry?: string) {
  const { entries, planned } = world.log
  world.log = entry ? { ...world.log, entries: entries.map(e => e.id === entry ? { ...e, guests: guests(entry, e) } : e) }
    : { ...world.log, planned: planned.map(p => p.runId === run.id ? { ...p, guests: merged(run.id, p.guests ?? []) } : p) }
}

export function tap(world: World, gate: Gate, run: Run, entry: Entry | undefined, name: string, on: boolean, saves: boolean) {
  const key = entry?.id ?? run.id
  taps[key] = { ...taps[key], [name]: on }; delete failed[key]
  if (!saves) return
  here(world, run, entry?.id)
  clearTimeout(timers.get(key)); timers.set(key, setTimeout(() => save(world, gate, run, entry?.id), 600))
}
/** Saves whatever has not been saved. Taps made meanwhile go in the next one. */
export function save(world: World, gate: Gate, run: Run, entry?: string) {
  const key = entry ?? run.id
  clearTimeout(timers.get(key))
  if (saving.has(key) || !unsaved(key)) return
  delete failed[key]
  return gate.ready(async () => {
    if (saving.has(key)) return
    saving.add(key)
    try {
      while (unsaved(key)) {
        const sent = { ...taps[key] }
        await jobs.get(run.id)
        const raw = await gate.repo!.commit({ message: `Who ${entry ? 'came on' : 'is coming to'} ${run.id}`, plan: r => write(r, run, entry) })
        const rest = Object.fromEntries(Object.entries(taps[key] ?? {}).filter(([n, on]) => sent[n] !== on))
        gate.show(raw); if (Object.keys(rest).length) { taps[key] = rest; here(world, run, entry) } else delete taps[key]
      }
    } catch (e) { failed[key] = say(e); gate.next = () => { save(world, gate, run, entry) }; gate.problem(e) } finally { saving.delete(key) }
  })
}
