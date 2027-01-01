// What has been tapped but is not on GitHub yet: runs marked as done, marks taken back, and who is coming.
// It is kept on this phone, shown as if it were saved, and sent by itself once there is signal.
import { isDemo, newerLog, type World } from '../data'
import { logs } from '../logs.svelte'
import { sameName } from '../people'
import type { Entry, Log, Run } from '../types'
import { markDate } from '../ui/helpers'
import { steady } from '../ui/steady'
import { adopt, catchUp, failed, forgetTaps, giveBack, isOver, lay as layTaps, load as loadTaps, loose, merged, over, pending, sendTaps, setTaps, tap, tapsFor, whole } from './coming.svelte'
import { dropDraft, listDrafts, loadDraft, loadPhoto, remember, saveDraft, type Kept, type Left } from './draft'
import { newDay } from './day.svelte'
import { Gate, signal } from './gate.svelte'
import { saveEntry, UploadError, wentTo, type PhotoRepo, type Progress } from './github'
import { cleanEntry, covers, EntryGone, newEntryId, planBack, putEntry, setPlan, standIn, takeBack, tapped, withTaps, worth, type RawLog, type Taps } from './log'

/** `taps`: names tapped on this phone that nobody else has heard of. `day`, on an undo, is for a run that was marked before its entry kept its plan. */
export type Op = { n: string; run: string; entry: Entry; day?: string; taps?: Taps } & ({ kind: 'mark'; progress: Progress } | { kind: 'undo'; who: string[] })
const KEY = 'could-jog-it.waiting', SPENT = 'could-jog-it.spent', dayKey = (e: string) => `could-jog-it-plan-${e}`
const read = <T>(k: string, or: T): T => { try { return JSON.parse(localStorage.getItem(k)!) ?? or } catch { return or } }
const write = (k: string, v: unknown) => { try { if (v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)) } catch { /* private window: only while the page is open */ } }
const kept = (): Op[] => { const l = read<unknown>(KEY, []); return Array.isArray(l) ? l : [] }

let ops = $state.raw<Op[]>([])
/** `late`: something has been waiting long enough to say so. `shut`: there is no way in without a password, or at all. */
export const post = $state<{ late: boolean; shut?: 'locked' | 'off'; readonly unkept: boolean }>({ late: false, get unkept() { return lost || loose.taps } })
/** Something waiting could not be stored, so it goes if the page does. */
let lost = $state(false)
/** Why something that was asked for did not happen, by run. */
export const told = $state<Record<string, string | undefined>>({})
/** Runs marked, or given photos, since the page opened. `quiet` ones do not ask who came. */
export const just = $state<Record<string, { id: string; quiet?: boolean } | undefined>>({})
/** Forms not finished, by entry. */
export const drafts = $state<Record<string, Left | undefined>>({})
/** What is being saved for a run. Kept while the page is open, so closing a run and coming back cannot start a second save on top of the first. */
export const working = $state<Record<string, { what: 'edit' | 'photos'; text: string } | undefined>>({})
/** Forms that are open, or still saving. */
export const forms = new Set<string>()
export const waiting = (run: string) => ops.some(o => o.run === run)
/** The run marked last that has not been sent. */
export const waitingRun = () => ops.findLast(o => o.kind === 'mark')?.run
/** Another tab may have its own, so only ours are touched. */
function change(f: (l: Op[]) => Op[]) { ops = f(ops); if (!isDemo()) { const l = f(kept()); write(KEY, l.length ? l : undefined); const now = new Set(kept().map(o => o?.n)); lost = ops.some(o => !now.has(o.n)) } }
const add = (o: Op) => { change(l => [...l, o]); delete failed[o.run]; delete told[o.run]; if (lost) post.late = true; setTimeout(() => { if (ops.some(x => x.n === o.n)) post.late = true }, 4000) }
const drop = (n: string) => { over(n); change(l => l.filter(o => o.n !== n)); if (idle()) post.late = false }
const idle = () => !ops.length && !pending()
/** Nothing is being written, sent or waiting to be, so the page could go without anybody noticing. */
export const calm = () => idle() && !forms.size && !Object.values(working).some(Boolean)

/** What to say about something that has been waiting for a while. */
export const wording = () => post.unkept ? 'Keep this page open until it is sent.' : unheard() ? 'It will be sent when there is signal.' : 'Sending'
export const unheard = () => signal.lost || typeof navigator !== 'undefined' && navigator.onLine === false
/** The same when GitHub has said no: whether it is safe, and what happens next. */
const refused = (e: unknown) => post.unkept ? wording() : !(e instanceof UploadError) || e.kind === 'other' && !e.wait ? 'It is kept on this phone and will be tried again.'
  : e.wait ? `It will be sent in about ${Math.ceil(e.wait / 60)} minutes.` : 'It is kept on this phone. Harry needs to make a new upload key before it can be sent.'

/** Photos that are not on the run yet. Once Save has been pressed they go by themselves. */
export const photoWords = (d: Left) => { if (!d.photos) return d.ready && unheard() ? 'Your changes will be sent when there is signal.' : ''; const n = d.photos === 1 ? '1 photo' : `${d.photos} photos`; return !d.ready ? `${n} not saved yet.` : unheard() ? `${n} will be sent when there is signal.` : '' }

/** The log with everything that is waiting laid over it. */
export function laid(log: Log): Log {
  let { entries, planned } = log
  for (const o of ops) if (o.kind === 'mark') {
    if (!entries.some(e => e.id === o.entry.id)) entries = [...entries, o.entry]
    planned = planned.filter(p => p.runId !== o.run || p.date > o.entry.date)
  } else {
    if (entries.some(e => e.id === o.entry.id && worth(e))) continue
    entries = entries.filter(e => e.id !== o.entry.id); planned = planBack(planned, o.run, o.entry.plan, o.who, o.entry.plan?.date ?? o.day)
  }
  return layTaps(ops.length ? { ...log, entries, planned } : log)
}
const spent = () => { const l = read<unknown>(SPENT, []); return Array.isArray(l) ? l : [] }
/** The same on both phones, so that both of them tapping Mark as done is one run. Never one that was deleted, or its photos would be mixed up with the old ones. */
function markId(date: string, run: string, done: [number, number][]) { const id = `${date}-${run}-${done.flat().join('-')}`; return id.length > 150 || spent().includes(id) ? newEntryId(date, run) : id }
/** An entry has been deleted from here. */
export function spend(id: string) { if (!isDemo()) write(SPENT, [...spent().slice(-50), id]) }
/** The date a run was planned for, if it was marked on this phone before entries kept their plan. */
export const dayOf = (entry: string): string | undefined => { try { return localStorage.getItem(dayKey(entry)) ?? undefined } catch { return undefined } }

let truth: () => Log = () => ({ version: 1, entries: [], planned: [] }), sending = '', world: World, gate: Gate

/** Somebody has been invited to a run from another page: they are ticked on it, as a tap on Home does. */
export function tickOn(w: World, run: Run, name: string) {
  const plan = w.log.planned.find(p => p.runId === run.id)
  if (merged(run.id, plan?.guests ?? []).some(n => sameName(n, name))) return
  tap(run.id, undefined, name, true, !!plan, { day: plan?.date }); if (plan) flush()
}
/** Done, from this moment, whatever the signal. */
export function mark(w: World, run: Run, done: [number, number][]) {
  const plan = w.log.planned.find(p => p.runId === run.id), date = markDate(plan?.date), id = markId(date, run.id, done), who = merged(run.id, plan?.guests ?? [])
  const entry: Entry = { id, runId: run.id, date, done, guests: whole(who, done), photos: [], ...(plan && { plan: { date: plan.date, ...(who.length && { guests: who }), ...(plan.yes?.length && { yes: plan.yes }) } }) }
  add({ kind: 'mark', n: crypto.randomUUID(), run: run.id, entry, taps: tapsFor(run.id), progress: { blobs: {} } })
  forgetTaps(run.id)     // they go with the mark
  just[run.id] = { id }
  flush()
}
/** Take back a mark. Its planned date and who was coming go back too. */
export function undo(entry: Entry) {
  const run = entry.runId, mine = ops.findLast(o => o.kind === 'mark' && o.entry.id === entry.id), who = merged(entry.id, entry.guests.map(g => g.name)), day = mine?.day ?? dayOf(entry.id), taps = tapsFor(entry.id)
  const secret = mine?.kind === 'mark' && mine.n !== sending && !mine.progress.attempt && !truth().entries.some(e => e.id === entry.id)
  delete just[run]; forgetTaps(entry.id)
  if (mine && mine.n !== sending) drop(mine.n)
  const plan = truth().planned.find(p => p.runId === run)
  // Nobody else has heard of it: what was tapped before the mark, and since, is only waiting again.
  if (secret) setTaps(run, plan?.guests ?? [], [...entry.plan?.guests ?? [], ...who.filter(n => !entry.plan?.guests?.includes(n))], !!plan, plan?.date)
  else add({ kind: 'undo', n: crypto.randomUUID(), run, entry, day, who, taps })
  flush()
}
/** Give up on what is waiting for a run: the password was not given, or there is nowhere to send it. */
export function forgetRun(run: string) { for (const o of ops.filter(o => o.run === run)) { drop(o.n); if (o.kind === 'mark' && o.taps) giveBack(run, o.taps, truth().planned.some(p => p.runId === run), o.entry.plan?.date) } delete just[run] }

async function send(o: Op, repo: PhotoRepo): Promise<RawLog> {
  const id = o.entry.id
  // If it has been given photos or words since, it was no mistake, and stays.
  if (o.kind === 'undo') return repo.commit({ message: `Undo ${id}`, plan: raw => {
    const e = raw.entries.find(e => e?.id === id), stays = worth(e)
    told[o.run] = !stays ? undefined : e.photos?.length ? 'This run has photos now, so it was kept.' : 'More has been added to this run, so it was kept.'
    return stays ? tapped(raw, id, o.taps) : takeBack(raw, o.entry, o.who, o.day, world.run)
  } })
  const p = o.progress
  // An earlier try may have got through without us hearing.
  if (p.attempt) { if (await repo.landed(p.attempt.sha)) return repo.readLog(); p.attempt = undefined }
  return repo.commit({ message: `Add ${id}`, progress: p, onprogress: () => change(l => l.map(x => x.n === o.n ? o : x)), plan: raw => {
    // Whoever ran it with them may have marked it first, even on another day's date. Then only the names tapped here are news: anybody else missing was taken off.
    const taps = o.taps ?? tapsFor(o.run), there = raw.entries.find(e => e?.id === id) ?? (!drafts[id] && covers(raw.entries, o.run, o.entry.done) ? standIn(raw.entries, o.run, o.entry.done) : undefined)
    if (there) return tapped(raw, there.id, taps)
    // The plan as it is now, which can have people on it that this phone has not heard of.
    const plan = raw.planned.find(p => p?.runId === o.run); if (!plan) return putEntry(raw, o.entry, null, world.run)
    const who = withTaps(Array.isArray(plan.guests) ? plan.guests.filter((n: unknown) => typeof n === 'string') : [], taps)
    return putEntry(setPlan(raw, o.run, plan.date, who, taps).log, { ...o.entry, guests: whole(who, o.entry.done) }, null, world.run)
  } })
}

/** Photos that a full phone would not store went with the page they were chosen on. */
export const notKept = (n: number) => n === 1 ? '1 photo was not kept on this phone. Add it again.' : `${n} photos were not kept on this phone. Add them again.`
/** Forms that Save was pressed on, for runs with nothing else waiting. Never while a form is open: that one may be about to change it. */
const nextForm = (not?: Set<string>) => forms.size ? undefined : Object.entries(drafts).find(([, d]) => d?.ready && !not?.has(d.run) && !waiting(d.run))
/** Send a form as it was when Save was pressed. */
async function sendForm(id: string, repo: PhotoRepo) {
  await repo.readLog()     // is anybody there? Nothing is said until they are
  const left = drafts[id]; if (forms.size || !left?.ready) return
  const run = left.run; working[run] = { what: 'photos', text: 'Sending' }
  const later = () => { drafts[id] = { ...left, ready: false } }
  let d: Kept | undefined
  try {
    d = await loadDraft<Kept>(id)     // if it cannot be read, that is said, and it is tried again
    if (!d) { delete drafts[id]; return }     // another tab has sent it
    if (!d.ready) return later()
    const bytes = new Map<string, Uint8Array>(), progress = d.progress, entry = d.ready, all = entry.photos.length, form = d
    for (const p of entry.photos) if (p.key !== undefined) { const b = await loadPhoto(id, p.key); if (b) bytes.set(p.key, b) }
    entry.photos = entry.photos.filter(p => p.key === undefined || bytes.has(p.key))
    const missing = all - entry.photos.length
    const had = new Set([...entry.photos, ...d.base?.photos ?? []].map(p => p.src)), hash = new Map(d.form.photos.map(p => [p.key, p.hash]))
    const raw = await saveEntry(repo, { entry, late: true, base: d.base && d.came ? { ...d.base, guests: d.came } : d.base, runs: world.run, progress, bytes: k => bytes.get(k)!, message: `${d.base ? 'Edit' : 'Add'} ${entry.id}`,
      onprogress: (n, of) => { working[run] = { what: 'photos', text: n < of ? `Sending ${n + 1} of ${of}` : 'Saving' }; saveDraft(id, { ...form, progress: structuredClone(progress) }).catch(() => {}) } })
    const at = wentTo(raw, entry, progress); remember(at, raw, had, entry.photos.flatMap(p => p.key === undefined ? [] : [hash.get(p.key) ?? '']))
    await dropDraft(id).catch(() => {}); gate.show(raw); if (just[run] || !d.base) just[run] = { id: at, quiet: true }; delete drafts[id]; if (missing) told[run] = notKept(missing)
  } catch (e) {
    if (!(e instanceof EntryGone)) throw e
    // Taken back or deleted by the other phone: whether to start it again is for whoever has the photos to say.
    later(); await saveDraft(id, { ...d, ready: undefined }).catch(() => {})
  } finally { delete working[run] }
}
/** One tab at a time. */
const alone = async (f: () => Promise<void>) => { const l = typeof navigator === 'undefined' ? undefined : navigator.locks; if (!l) return f(); await l.request('could-jog-it.photos', { ifAvailable: true }, got => { if (!got) throw new UploadError('Another tab is sending them.', 'offline'); return f() }) }

let going: Promise<void> | undefined, timer: ReturnType<typeof setTimeout> | undefined
/** Send everything that is waiting, in order. Resolves when it has gone, or cannot go now. */
export function flush(): Promise<void> { return going ??= run().finally(() => { going = undefined }) }
async function run() {
  const stuck = new Set<string>(), gone = isOver(); let wait = 0
  ops = ops.filter(o => !gone(o.n)); catchUp()     // another tab may have dealt with them
  clearTimeout(timer)
  for (;;) {
    adopt(truth().planned)
    const o = ops.find(o => !stuck.has(o.run)), t = o ? undefined : pending(stuck), f = o || t ? undefined : nextForm(stuck), id = o?.run ?? t?.run ?? f?.[1]!.run
    if (!id) { if (stuck.size) again(wait); else bad = asked = 0; return }
    if (unheard() && (o || t)) post.late = true     // no need to try for ten seconds first
    if (o?.kind === 'mark' && ops.some(x => x.kind === 'undo' && x.entry.id === o.entry.id && ops.indexOf(x) > ops.indexOf(o))) { drop(o.n); continue }
    await gate.ready(() => {})
    if (gate.view !== 'open') { post.shut = gate.view; if (gate.view === 'off') { post.late = true; tick() } return }     // one bad answer can look like that
    post.shut = undefined
    if (gate.error || !gate.repo) return later()
    if (o && !ops.some(x => x.n === o.n)) continue     // taken back while the key was loading
    try {
      if (o) {
        sending = o.n
        const raw = await send(o, gate.repo)
        if (o.kind === 'mark') { if (!o.taps) forgetTaps(o.run) } else write(dayKey(o.entry.id), undefined)
        gate.show(raw); drop(o.n)
      } else if (t) await sendTaps(gate.repo, t.key, gate.show)
      else { const repo = gate.repo; await alone(() => sendForm(f![0], repo)) }
      delete failed[id]
      if (idle()) post.late = false
    } catch (e) {
      if (e instanceof UploadError && e.kind === 'offline') return later()
      gate.problem(e); console.warn(e); failed[id] = refused(e); wait = Math.max(wait, e instanceof UploadError && e.wait || 0); stuck.add(id)
    } finally { sending = '' }
  }
}
/** Phones do not always say when signal is back, so ask now and then. */
function later() { post.late = signal.lost = true; tick() }
const tick = () => { clearTimeout(timer); timer = setTimeout(() => back(false), 20_000) }
let bad = 0, not = 0, asked = 0
/** Refused: after a minute, then less and less often, or when GitHub said. By the clock, because a locked phone stops counting. */
function again(wait: number) { not = Date.now() + (wait ? wait * 1000 : Math.min(30, 2 ** bad++) * 60_000); asked = wait ? not : 0; tick() }

/** Everything waiting for this run has to be there before its photos can be. `most` is how many seconds to give it: it goes on being sent after that. */
export async function settle(run: string, most?: number) {
  const up = most === undefined ? new Promise<never>(() => {}) : new Promise<true>(r => setTimeout(() => r(true), most * 1000))
  // a second go only if there is somebody to hear it
  for (let i = 0; i < 2 && waiting(run) && !(i && unheard()); i++) if (await Promise.race([flush(), up])) break
  if (waiting(run)) throw failed[run] ? new UploadError(failed[run]!, 'other', asked > Date.now() ? (asked - Date.now()) / 1000 : undefined) : new UploadError('No signal, or GitHub is not answering.', 'offline')
}

/** Forms left on this phone. */
let listed = false
const list = () => listDrafts().then(l => { listed = true; for (const { id, ...d } of l) if (world.run.has(d.run)) drafts[id] ??= d; if (up && nextForm()) flush() }, () => {})
let up = false, looked = 0, look = async () => {}
const back = (woken: boolean) => { if (typeof document !== 'undefined' && document.hidden) return; newDay(); if (woken && !listed && !isDemo()) list(); if (ops.length || pending() || nextForm()) { if (Date.now() >= (woken ? asked : not)) flush(); else tick() } look() }
/** Makes `world.log` something every page follows, and keeps it up to date. Returns the way to put a newer log in. */
export async function keepUp(w: World, first: () => Log): Promise<(l: Log) => void> {
  world = w; gate = new Gate(w)
  const demo = isDemo()
  if (!demo) {
    ops = kept().filter(o => o && (o.kind === 'mark' && !!o.progress?.blobs || o.kind === 'undo' && Array.isArray(o.who)) && cleanEntry(o.entry, w.run)?.runId === o.run)
    for (const o of ops) if (o.kind === 'mark') just[o.run] = { id: o.entry.id }
    loadTaps(w.run)
    // The database can be slow to wake. Whatever it has shows when it does.
    await Promise.race([list(), new Promise(r => setTimeout(r, 400))])
  }
  up = false
  let raw = $state.raw(first())
  const shown = $derived(laid(raw))
  const set = (l: Log) => { raw = l; looked = Date.now(); if (up) { adopt(l.planned); if (pending()) flush() } }
  truth = () => raw
  Object.defineProperty(w, 'log', { get: () => shown, set, enumerable: true, configurable: true })
  looked = Date.now()
  setInterval(newDay, 60_000)
  if (demo) { steady(); document.addEventListener('visibilitychange', newDay); return set }
  look = async () => {
    if (logs.at === 'lost') return logs.again()
    if (Date.now() - looked < 60_000) return
    const was = looked; looked = Date.now()
    try { const l = await newerLog(w.net); if (l) set(l) } catch { looked = was; tick() }
  }
  steady()
  const woken = () => back(true)
  addEventListener('online', woken); addEventListener('pageshow', woken); document.addEventListener('visibilitychange', woken)
  up = true; if (!demo) adopt(raw.planned)
  if (ops.length || pending()) post.late = true
  if (post.late || nextForm()) flush()
  return set
}
/** One entry as GitHub last had it, for the form to be compared with. */
export const plain = (id: string) => truth().entries.find(e => e.id === id) ?? ops.find(o => o.kind === 'mark' && o.entry.id === id)?.entry
