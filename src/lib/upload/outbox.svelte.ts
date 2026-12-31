// What has been tapped but is not on GitHub yet: runs marked as done, marks taken back, and who is coming.
// It is kept on this phone, shown as if it were saved, and sent by itself once there is signal.
import { isDemo, newerLog, type World } from '../data'
import { logs } from '../logs.svelte'
import type { Entry, Log, Run } from '../types'
import { markDate } from '../ui/helpers'
import { steady } from '../ui/steady'
import { failed, forgetTaps, lay as layTaps, load as loadTaps, merged, pending, sendTaps, setTaps, whole } from './coming.svelte'
import { listDrafts } from './draft'
import { Gate } from './gate.svelte'
import { UploadError, type PhotoRepo, type Progress } from './github'
import { cleanEntry, newEntryId, putEntry, removeEntry, setPlan, type RawLog } from './log'
import { say } from './names'

/** `day` is the date the run was planned for, which Undo puts back. */
export type Op = { n: string; run: string; entry: Entry; day?: string } & ({ kind: 'mark'; progress: Progress } | { kind: 'undo'; who: string[] })
const KEY = 'could-jog-it.waiting', SPENT = 'could-jog-it.spent', dayKey = (e: string) => `could-jog-it-plan-${e}`
const read = <T>(k: string, or: T): T => { try { return JSON.parse(localStorage.getItem(k)!) ?? or } catch { return or } }
const write = (k: string, v: unknown) => { try { if (v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)) } catch { /* private window: only while the page is open */ } }
const kept = (): Op[] => { const l = read<unknown>(KEY, []); return Array.isArray(l) ? l : [] }

let ops = $state.raw<Op[]>([])
/** `late`: something has been waiting long enough to say so. `shut`: there is no way in without a password, or at all. */
export const post = $state<{ late: boolean; shut?: 'locked' | 'off' }>({ late: false })
/** Runs marked, or given photos, since the page opened. `quiet` ones do not ask who came. */
export const just = $state<Record<string, { id: string; quiet?: boolean } | undefined>>({})
/** Forms not finished, by entry, with how many of their photos have not been sent. */
export const drafts = $state<Record<string, number | undefined>>({})
export const waiting = (run: string) => ops.some(o => o.run === run)
/** The run marked last that has not been sent. */
export const waitingRun = () => ops.findLast(o => o.kind === 'mark')?.run
/** Another tab may have its own, so only ours are touched. */
function change(f: (l: Op[]) => Op[]) { ops = f(ops); if (!isDemo()) { const l = f(kept()); write(KEY, l.length ? l : undefined) } }
const add = (o: Op) => { change(l => [...l, o]); delete failed[o.run]; setTimeout(() => { if (ops.some(x => x.n === o.n)) post.late = true }, 4000) }
const drop = (n: string) => { change(l => l.filter(o => o.n !== n)); if (!ops.length && !pending()) post.late = false }

/** The log with everything that is waiting laid over it. */
export function laid(log: Log): Log {
  let { entries, planned } = log
  for (const o of ops) if (o.kind === 'mark') {
    if (!entries.some(e => e.id === o.entry.id)) entries = [...entries, o.entry]
    planned = planned.filter(p => p.runId !== o.run || p.date > o.entry.date)
  } else {
    entries = entries.filter(e => e.id !== o.entry.id || e.photos.length)
    if (o.day && !planned.some(p => p.runId === o.run)) planned = [...planned, { runId: o.run, date: o.day, ...(o.who.length && { guests: o.who }) }]
  }
  return layTaps(ops.length ? { ...log, entries, planned } : log)
}
const spent = () => { const l = read<unknown>(SPENT, []); return Array.isArray(l) ? l : [] }
/** The same on both phones, so that both of them tapping Mark as done is one run. Never one that was deleted, or its photos would be mixed up with the old ones. */
function markId(date: string, run: string, done: [number, number][]) { const id = `${date}-${run}-${done.flat().join('-')}`; return id.length > 150 || spent().includes(id) ? newEntryId(date, run) : id }
/** An entry has been deleted from here. */
export function spend(id: string) { if (!isDemo()) write(SPENT, [...spent().slice(-50), id]) }
/** The date a run was planned for, before the entry used it up. */
export const dayOf = (entry: string): string | undefined => { try { return localStorage.getItem(dayKey(entry)) ?? undefined } catch { return undefined } }

let truth: () => Log = () => ({ version: 1, entries: [], planned: [] }), sending = '', world: World, gate: Gate

/** Done, from this moment, whatever the signal. */
export function mark(w: World, run: Run, done: [number, number][]) {
  const plan = w.log.planned.find(p => p.runId === run.id), date = markDate(plan?.date), id = markId(date, run.id, done)
  const entry: Entry = { id, runId: run.id, date, done, guests: whole(merged(run.id, plan?.guests ?? []), done), photos: [] }
  if (plan) write(dayKey(id), plan.date)
  add({ kind: 'mark', n: crypto.randomUUID(), run: run.id, entry, day: plan?.date, progress: { blobs: {} } })
  just[run.id] = { id }
  flush()
}
/** Take back a mark. Its planned date and who was coming go back too. */
export function undo(entry: Entry) {
  const run = entry.runId, mine = ops.findLast(o => o.kind === 'mark' && o.entry.id === entry.id), who = merged(entry.id, entry.guests.map(g => g.name)), day = mine?.day ?? dayOf(entry.id)
  const secret = mine?.kind === 'mark' && mine.n !== sending && !mine.progress.attempt && !truth().entries.some(e => e.id === entry.id)
  delete just[run]; forgetTaps(entry.id)
  if (mine && mine.n !== sending) drop(mine.n)
  const plan = truth().planned.find(p => p.runId === run)
  if (secret) setTaps(run, plan?.guests ?? [], who, !!plan)   // nobody else has heard of it
  else add({ kind: 'undo', n: crypto.randomUUID(), run, entry, day, who })
  flush()
}
/** Give up on what is waiting for a run: the password was not given, or there is nowhere to send it. */
export function forgetRun(run: string) { for (const o of ops.filter(o => o.run === run)) drop(o.n); delete just[run] }

const steps = (es: { done: [number, number][] }[]) => new Set(es.flatMap(e => e.done.flatMap(([a, b]) => Array.from({ length: Math.abs(b - a) }, (_, i) => Math.min(a, b) + i))))
async function send(o: Op, repo: PhotoRepo): Promise<RawLog> {
  const id = o.entry.id, same = (log: RawLog) => ({ log, files: [], remove: [] })
  if (o.kind === 'undo') return repo.commit({ message: `Undo ${id}`, plan: raw => {
    if (raw.entries.find(e => e?.id === id)?.photos?.length) return same(raw)       // it has been given photos since, so it was no mistake
    const c = removeEntry(raw, id)
    return o.day && !raw.planned.some(p => p?.runId === o.run) ? { ...c, log: setPlan(c.log, o.run, o.day, o.who).log } : c
  } })
  const p = o.progress
  // An earlier try may have got through without us hearing.
  if (p.attempt) { if (await repo.landed(p.attempt.sha)) return repo.readLog(); p.attempt = undefined }
  return repo.commit({ message: `Add ${id}`, progress: p, onprogress: () => change(l => l.map(x => x.n === o.n ? o : x)), plan: raw => {
    // Whoever ran it with them may have marked it first, on another day's date.
    const others = steps(raw.entries.flatMap(e => { const c = cleanEntry(e, world.run); return c?.runId === o.run ? [c] : [] }))
    if (drafts[id] === undefined && !raw.entries.some(e => e?.id === id) && [...steps([o.entry])].every(i => others.has(i))) return same(raw)
    return putEntry(raw, o.entry, null, world.run)
  } })
}

let going: Promise<void> | undefined, timer: ReturnType<typeof setTimeout> | undefined
/** Send everything that is waiting, in order. Resolves when it has gone, or cannot go now. */
export function flush(): Promise<void> { return going ??= run().finally(() => { going = undefined }) }
async function run() {
  const stuck = new Set<string>()
  clearTimeout(timer)
  for (;;) {
    const o = ops.find(o => !stuck.has(o.run)), t = o ? undefined : pending(stuck), id = o?.run ?? t?.run
    if (!id) return
    if (o?.kind === 'mark' && ops.some(x => x.kind === 'undo' && x.entry.id === o.entry.id && ops.indexOf(x) > ops.indexOf(o))) { drop(o.n); continue }
    await gate.ready(() => {})
    if (gate.view !== 'open') { post.shut = gate.view; return }
    post.shut = undefined
    if (gate.error || !gate.repo) return later()
    try {
      if (o) {
        sending = o.n
        const raw = await send(o, gate.repo)
        if (o.kind === 'mark') forgetTaps(o.run); else write(dayKey(o.entry.id), undefined)
        gate.show(raw); drop(o.n)
      } else gate.show(await sendTaps(gate.repo, t!.key))
      delete failed[id]
      if (!ops.length && !pending()) post.late = false
    } catch (e) {
      if (e instanceof UploadError && e.kind === 'offline') return later()
      gate.problem(e); failed[id] = say(e); stuck.add(id)
    } finally { sending = '' }
  }
}
/** Phones do not always say when signal is back, so ask now and then. */
function later() { post.late = true; clearTimeout(timer); timer = setTimeout(back, 20_000) }
/** Everything waiting for this run has to be there before its photos can be. */
export async function settle(run: string) {
  for (let i = 0; i < 2 && waiting(run); i++) await flush()
  if (waiting(run)) throw failed[run] ? new Error(failed[run]) : new UploadError('No signal, or GitHub is not answering.', 'offline')
}

let looked = 0, look = async () => {}
const back = () => { if (typeof document !== 'undefined' && document.hidden) return; if (ops.length || pending()) flush(); look() }
/** Makes `world.log` something every page follows, and keeps it up to date. Returns the way to put a newer log in. */
export async function keepUp(w: World, first: () => Log): Promise<(l: Log) => void> {
  world = w; gate = new Gate(w)
  const demo = isDemo()
  if (!demo) {
    ops = kept().filter(o => o && (o.kind === 'mark' && !!o.progress?.blobs || o.kind === 'undo' && Array.isArray(o.who)) && cleanEntry(o.entry, w.run)?.runId === o.run)
    for (const o of ops) if (o.kind === 'mark') just[o.run] = { id: o.entry.id }
    loadTaps(w.run)
    // The database can be slow to wake. Whatever it has shows when it does.
    await Promise.race([listDrafts().then(l => { for (const d of l) drafts[d.id] ??= d.photos }, () => {}), new Promise(r => setTimeout(r, 400))])
  }
  let raw = $state.raw(first())
  const shown = $derived(laid(raw))
  const set = (l: Log) => { raw = l; looked = Date.now() }
  truth = () => raw
  Object.defineProperty(w, 'log', { get: () => shown, set, enumerable: true, configurable: true })
  looked = Date.now()
  if (demo) { steady(); return set }
  look = async () => {
    if (logs.at === 'lost') return logs.again()
    if (Date.now() - looked < 60_000) return
    const was = looked; looked = Date.now()
    try { const l = await newerLog(w.net); if (l) set(l) } catch { looked = was; clearTimeout(timer); timer = setTimeout(back, 20_000) }
  }
  steady()
  addEventListener('online', back); addEventListener('pageshow', back); document.addEventListener('visibilitychange', back)
  if (ops.length || pending()) { post.late = true; flush() }
  return set
}
/** One entry as GitHub last had it, for the form to be compared with. */
export const plain = (id: string) => truth().entries.find(e => e.id === id) ?? ops.find(o => o.kind === 'mark' && o.entry.id === id)?.entry
