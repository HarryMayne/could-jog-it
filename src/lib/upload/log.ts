// Reading, checking and merging log.json. The file is public and hand-editable, so nothing in it is trusted.
import { EMPTY } from '../data'
import { PEOPLE } from '../config'
import { sameName, startPeople } from '../people'
import { SEALED } from './mail'
import type { Entry, Guest, Log, Network, Person, Photo, Planned, Run } from '../types'

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,150}$/
const SRC = /^(photos\/[A-Za-z0-9][A-Za-z0-9_-]{0,150}\/\d{1,5}\.jpg|demo\/[\w./-]+|data:image\/(jpeg|png|webp|svg\+xml)[;,].*)$/s
export function isDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(s + 'T00:00:00Z')
  return !isNaN(+d) && d.toISOString().startsWith(s)
}
/** Plain text only: no control, invisible or direction-changing characters but the one that joins an emoji together, no half characters, sensible length. Counts as cleanName does. */
export function cleanText(s: unknown, max: number): string {
  return typeof s === 'string' ? [...s.slice(0, max * 4).normalize('NFC').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '').replace(/\p{Cs}/gu, '').trim()].slice(0, max).join('').trim() : ''
}
const num = (x: unknown, max: number) => typeof x === 'number' && isFinite(x) && x > 0 && x <= max ? x : undefined
const list = (x: unknown): any[] => Array.isArray(x) ? x : []
/** The first of each: pages list things by these, and two the same would break them. */
const once = <T>(a: T[], is: (a: T, b: T) => boolean) => a.filter((x, i) => a.findIndex(y => is(x, y)) === i)
const sameGuest = (a: { name: string }, b: { name: string }) => sameName(a.name, b.name)
/** Counts saves, so a phone can tell an old copy of the log from a new one. */
export const revOf = (l: any): number => Number.isSafeInteger(l?.rev) && l.rev > 0 && l.rev < 1e12 ? l.rev : 0

export function cleanEntry(x: any, runs: Map<string, Run>): Entry | null {
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !ID.test(x.id) || !isDate(x.date)) return null
  const run = runs.get(x.runId)
  if (!run) return null
  const n = run.stations.length
  const pair = (a: any, b: any): [number, number] | null =>
    Number.isInteger(a) && Number.isInteger(b) && Math.min(a, b) >= 0 && Math.max(a, b) < n && a !== b ? [Math.min(a, b), Math.max(a, b)] : null
  const e: Entry = {
    id: x.id, runId: x.runId, date: x.date,
    done: list(x.done).slice(0, 200).flatMap(p => { const q = Array.isArray(p) ? pair(p[0], p[1]) : null; return q ? [q] : [] }),
    guests: once(list(x.guests).slice(0, 100).flatMap((g): Guest[] => {
      const name = cleanText(g?.name, 40), q = pair(g?.from, g?.to)
      return name && q ? [{ name, from: q[0], to: q[1] }] : []
    }), sameGuest),
    photos: once(list(x.photos).slice(0, 1000).flatMap((p): Photo[] => {
      if (typeof p?.src !== 'string' || !SRC.test(p.src) || p.src.includes('..')) return []
      const w = num(p.w, 20000) ?? 0, h = num(p.h, 20000) ?? 0, fits = w && h && w / h < 12 && h / w < 12
      const o: Photo = { src: p.src, w: fits ? w : 4, h: fits ? h : 3 }
      if (run.stations.includes(p.station)) o.station = p.station
      const caption = cleanText(p.caption, 200), by = cleanText(p.by, 40)
      if (caption) o.caption = caption
      if (by) o.by = by
      return [o]
    }), (a, b) => a.src === b.src),
  }
  const km = num(x.km, 500), minutes = num(x.minutes, 20000), note = cleanText(x.note, 2000)
  if (km) e.km = km
  if (minutes) e.minutes = minutes
  if (note) e.note = note
  if (isDate(x.plan?.date)) e.plan = { date: x.plan.date, ...coming(x.plan) }
  return e
}
const FACE = /^(people\/[A-Za-z0-9][A-Za-z0-9_-]{0,150}\.jpg|demo\/[\w./-]+|data:image\/(jpeg|png|webp|svg\+xml)[;,].*)$/s
export function cleanPeople(x: unknown): Person[] {
  const out: Person[] = []
  for (const p of list(x).slice(0, 500)) {
    const name = cleanText(p?.name, 40)
    if (!name || typeof p.id !== 'string' || !ID.test(p.id) || out.some(o => o.id === p.id || sameName(o.name, name))) continue
    out.push({ id: p.id, name, ...(typeof p.photo === 'string' && FACE.test(p.photo) && !p.photo.includes('..') && { photo: p.photo }), ...(p.host === true && { host: true }), ...(typeof p.mail === 'string' && SEALED.test(p.mail) && { mail: p.mail }) })
  }
  return out
}
const names = (x: unknown) => { const guests = once(list(x).slice(0, 100).map(n => cleanText(n, 40)).filter(n => n && !PEOPLE.some(h => sameName(h, n))), sameName); return guests.length ? { guests } : {} }
/** Who is coming, and which of them have said so. */
const coming = (x: any) => { const g = names(x?.guests), yes = names(x?.yes).guests?.filter(n => g.guests?.some(o => sameName(o, n))) ?? []; return { ...g, ...(yes.length && { yes }) } }
export function cleanLog(x: any, net: Network): Log {
  const runs = new Map(net.runs.map(r => [r.id, r]))
  const seen = new Set<string>(), pics = new Set<string>()
  // Far more than there will ever be, but few enough that a silly log cannot freeze a phone.
  let guests = 2000, photos = 5000
  return {
    version: 1,
    entries: list(x?.entries).slice(0, 1000).flatMap(e => {
      const c = cleanEntry(e, runs); if (!c || seen.has(c.id)) return []
      seen.add(c.id); c.guests = c.guests.slice(0, guests); c.photos = c.photos.filter(p => !pics.has(p.src) && pics.add(p.src)).slice(0, photos); guests -= c.guests.length; photos -= c.photos.length
      return [c]
    }),
    planned: once(list(x?.planned).slice(0, 500).flatMap((p): Planned[] => runs.has(p?.runId) && isDate(p?.date) ? [{ runId: p.runId, date: p.date, ...coming(p) }] : []), (a, b) => a.runId === b.runId),
    ...(Array.isArray(x?.people) && { people: cleanPeople(x.people) }),
  }
}

/** log.json exactly as stored. Merges change one entry and leave everything else alone, even what we cannot read. */
export interface RawLog { version: 1; entries: any[]; planned: any[]; [k: string]: unknown }
export function parseRaw(text: string | null): RawLog {
  if (text === null) return structuredClone(EMPTY) as unknown as RawLog
  let x: any
  try { x = JSON.parse(text) } catch { x = null }
  // Never write over a log we do not understand: that is how runs get lost.
  if (!x || typeof x !== 'object' || x.version !== 1 || !Array.isArray(x.entries)) throw new Error('The list of runs is damaged, so nothing was changed. Harry needs to mend it first.')
  return { ...x, planned: list(x.planned) }
}

/** A photo in the form: already in the repo (src) or waiting to go up (key). */
export type DraftPhoto = Omit<Photo, 'src'> & ({ src: string; key?: undefined } | { key: string; src?: undefined })
export type DraftEntry = Omit<Entry, 'photos'> & { photos: DraftPhoto[] }
export interface Change { log: RawLog; files: { path: string; key: string }[]; remove: string[]; entry?: Entry; /** What this phone asked for in anything where the other phone’s value was kept, or joined to it. */ gave?: Partial<Pick<Entry, Field>> }
export const FIELDS = ['date', 'km', 'minutes', 'note', 'done'] as const
type Field = typeof FIELDS[number]
export class EntryGone extends Error { constructor() { super('Somebody deleted this run while you were editing it.') } }

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
/** Three-way: my value if I changed it, otherwise whatever is there now. */
const pick = <T>(base: T, mine: T, theirs: T) => same(base, mine) ? theirs : mine
/** Words changed on two phones: what was typed here goes after what is saved, so that neither is lost. */
export function join(base: string, mine: string, saved: string, between: string): string {
  const flat = (s: string) => ` ${s.replace(/\s+/g, ' ').trim()} `, on = base && mine.startsWith(base) && /^\s/.test(mine.slice(base.length)), words = (on ? mine.slice(base.length) : mine).trim()
  return !saved ? mine : !words || flat(saved).includes(flat(words)) ? saved : flat(mine).includes(flat(saved)) ? mine : saved + between + words
}
const count = (n: unknown) => Number.isInteger(n) && n as number > 0 && n as number < 90_000 ? n as number : 0
const fileNo = (src: string) => count(+(/\/(\d+)\.jpg$/.exec(src)?.[1] ?? 0))

const has = (l: string[], n: string) => l.some(x => sameName(x, n))
/** The run with these people on it, and nobody else. */
export const withNames = (e: Entry, names?: string[]): Entry => !names ? e : { ...e, guests: [...e.guests.filter(g => has(names, g.name)), ...whole(names.filter(n => !e.guests.some(g => sameName(g.name, n))), e.done)] }
/** From end to end of what was run, unless the form says otherwise later. */
export const whole = (names: string[], parts: [number, number][]): Guest[] => names.map(name => ({ name, from: Math.min(...parts.flat()), to: Math.max(...parts.flat()) }))
/** Names tapped on or off. `yes`: they said so themselves. `asked`: on, but they have not. */
export type Taps = Record<string, boolean | 'yes' | 'asked'>
export function withTaps(names: string[], taps: Taps = {}) {
  const t = Object.entries(taps)
  return [...names.filter(n => !t.some(([x, on]) => !on && sameName(x, n))), ...t.filter(([x, on]) => on && !has(names, x)).map(([x]) => x)]
}
/** Which of `who` have said they are in, with these taps. Putting somebody on says nothing of what they have said. */
export function withYes(yes: string[], who: string[], taps: Taps = {}) {
  const t = Object.entries(taps), said = t.filter(([, on]) => on === 'yes').map(([n]) => n)
  return who.filter(n => has(said, n) || has(yes, n) && !t.some(([x, on]) => (!on || on === 'asked') && sameName(x, n)))
}
const called = (guests: unknown): string[] => list(guests).map(g => typeof g === 'string' ? g : g?.name).filter(n => typeof n === 'string')
/** The entry with these taps on who came. */
export function tapEntry<E extends { guests?: any; done?: any }>(e: E, taps?: Taps): E {
  const was = called(e.guests), now = withTaps(was, taps), parts = list(e.done).filter(Array.isArray)
  return now.length === was.length && now.every((n, i) => n === was[i]) || !parts.length ? e : { ...e, guests: [...list(e.guests).filter(g => has(now, String(g?.name ?? ''))), ...whole(now.filter(n => !has(was, n)), parts as [number, number][])] }
}
export const tapped = (raw: RawLog, id: string, taps?: Taps): Change => ({ log: { ...raw, entries: raw.entries.map(e => e?.id === id ? tapEntry(e, taps) : e) }, files: [], remove: [] })

const steps = (done: unknown) => new Set(list(done).flatMap(p => Array.isArray(p) && p.every(Number.isInteger) ? Array.from({ length: Math.min(1000, Math.abs(p[1] - p[0])) }, (_, i) => Math.min(p[0], p[1]) + i) : []))
/** Whether these entries have all of a stretch between them. */
export const covers = (entries: any[], runId: string, done: [number, number][]) => { const got = steps(entries.flatMap(e => e?.runId === runId ? list(e.done) : [])); return [...steps(done)].every(i => got.has(i)) }
/** The entry that now stands for a stretch that was logged as another: the one with most of it, and the latest of those. Without `done`, the latest. */
export function standIn<E extends { runId: string; date: string; done: any }>(entries: E[], runId: string, done?: [number, number][]): E | undefined {
  const want = steps(done), much = (e: E) => [...steps(e.done)].filter(i => want.has(i)).length
  return entries.filter(e => e?.runId === runId && isDate(e.date) && (!done || much(e))).sort((a, b) => much(b) - much(a) || b.date.localeCompare(a.date))[0]
}
/** Something in it that a tap on Undo must not take away. */
export const worth = (e: any) => !!(e?.photos?.length || e?.note || e?.km || e?.minutes)
/** What is planned once a run is taken back: its day, whoever was coming, and anybody added since. `who` came on it. */
export function planBack(planned: any[], runId: string, plan: Entry['plan'], who: string[], day = plan?.date): any[] {
  const there = planned.find(p => p?.runId === runId), before = called(plan?.guests), join = (l: string[]) => [...l, ...who.filter(n => !has(l, n) && (!there || !plan || !has(before, n)))]
  if (there && !plan || !there && !day) return planned
  const guests = join(there ? called(there.guests) : before), yes = withYes(called((there ?? plan)?.yes), guests), now = { ...there, runId, date: there?.date ?? day, ...(guests.length && { guests }), ...(yes.length && { yes }) }
  return there ? same(there.guests ?? [], guests) ? planned : planned.map(p => p === there ? now : p) : [...planned, now]
}
/** Take a run off the log and put its plan back. `known` is the run as this phone has it: the log may already have lost it. */
export function takeBack(raw: RawLog, known: Entry, who: string[], day: string | undefined, runs: Map<string, Run>): Change {
  const c = removeEntry(raw, known.id), e = cleanEntry(raw.entries.find(e => e?.id === known.id), runs), saw = called(known.guests)
  const all = [...who, ...called(e?.guests).filter(n => !has(saw, n) && !has(who, n))]
  return { ...c, log: { ...c.log, planned: planBack(raw.planned, known.runId, e?.plan ?? known.plan, all, e?.plan?.date ?? known.plan?.date ?? day) } }
}

/** `late` is for a form that sends itself: anything saved elsewhere since it was opened stands, because nobody is there to see it replaced. Words are always kept from both. */
export function putEntry(raw: RawLog, mine: DraftEntry, base: Entry | null, runs: Map<string, Run>, late = false): Change {
  const at = raw.entries.findIndex(e => e?.id === mine.id)
  if (base && at < 0) throw new EntryGone()
  // Both of them tapping Mark as done is one run, not two.
  const bare = !mine.photos.length && !mine.guests.length && !mine.note && !mine.km && !mine.minutes
  if (at < 0 && bare && raw.entries.some(e => { const c = cleanEntry(e, runs); return c && c.runId === mine.runId && c.date === mine.date && same(c.done, mine.done) })) return { log: raw, files: [], remove: [] }
  const theirs = at < 0 ? null : cleanEntry(raw.entries[at], runs)
  const was = base ?? (theirs && { ...theirs, photos: [], guests: [] })
  const now = theirs ?? { ...mine, photos: [], guests: [] } as Entry

  const bPhotos = new Map((was?.photos ?? []).map(p => [p.src, p])), tPhotos = new Map(now.photos.map(p => [p.src, p]))
  // A number is never used twice, or phones would go on showing the old photo for the new one.
  let n = Math.max(count(raw.entries[at]?.lastPhoto), gone(raw, mine.id), ...[...bPhotos.keys(), ...tPhotos.keys()].map(fileNo))
  const files: Change['files'] = [], photos: Photo[] = [], kept = new Set<string>()
  for (const p of mine.photos) {
    let q: Photo
    if (p.key !== undefined) {
      const path = `photos/${mine.id}/${++n}.jpg`
      files.push({ path, key: p.key })
      q = { src: path, w: p.w, h: p.h, station: p.station, caption: p.caption, by: p.by }
    } else {
      const t = tPhotos.get(p.src), b = bPhotos.get(p.src)
      if (!t) continue                                       // the other person removed it
      kept.add(p.src)
      q = { ...t, station: pick(b?.station, p.station, t.station), caption: pick(b?.caption, p.caption, t.caption) }
    }
    photos.push(q)
  }
  const remove: string[] = []
  for (const t of now.photos) if (!kept.has(t.src)) {
    if (bPhotos.has(t.src)) { if (t.src.startsWith(`photos/${mine.id}/`)) remove.push(t.src) }   // I removed it
    else photos.push(t)                                                                          // they added it
  }
  const isIn = (a: Guest[], g: Guest) => a.some(h => same(h, g))
  const bg = was?.guests ?? [], tg = now.guests
  const off = (g: Guest) => late && bg.some(h => sameGuest(h, g)) && !tg.some(h => sameGuest(h, g))
  const stay = mine.guests.filter(g => isIn(tg, g) || !isIn(bg, g) && !off(g)), guests = [...stay, ...tg.filter(g => !isIn(bg, g) && !stay.some(m => sameGuest(m, g)))]
  const due = base ? undefined : raw.planned.find(p => p?.runId === mine.runId && isDate(p.date)), plan = raw.entries[at]?.plan ?? (due ? { date: due.date, ...(called(due.guests).length && { guests: called(due.guests) }), ...(called(due.yes).length && { yes: called(due.yes) }) } : mine.plan)
  const gave: NonNullable<Change['gave']> = {}, own = Object.fromEntries(FIELDS.map(k => {
    const both = !same(was?.[k], mine[k]) && !same(was?.[k], now[k]) && !same(mine[k], now[k])
    const v = !both ? pick<unknown>(was?.[k], mine[k], now[k]) : k === 'note' ? join(was?.note ?? '', mine.note ?? '', now.note ?? '', '\n\n') : late ? now[k] : mine[k]
    if (both && !same(v, mine[k])) Object.assign(gave, { [k]: mine[k] })
    return [k, v]
  })) as Pick<Entry, Field>
  const entry = {
    ...(at < 0 ? {} : raw.entries[at]), id: mine.id, runId: mine.runId, ...own, guests, photos,
    ...(plan && { plan }),
    ...Math.max(0, ...photos.map(p => fileNo(p.src))) < n && { lastPhoto: n },
  }
  const entries = [...raw.entries]
  if (at < 0) entries.push(entry); else entries[at] = entry
  // A plan has happened once its run is logged on or after that day.
  const planned = base ? raw.planned : raw.planned.filter(p => !(p?.runId === entry.runId && isDate(p.date) && p.date <= entry.date))
  return { log: { ...raw, entries, planned }, files, remove, entry, ...(Object.keys(gave).length && { gave }) }
}
/** The last photo number of a run that was deleted. Marked again, it can get the same id, and would get the same file names. */
const gone = (raw: RawLog, id: string) => { const l = raw.lastPhotos; return l && typeof l === 'object' && Object.hasOwn(l, id) ? count((l as Record<string, unknown>)[id]) : 0 }
export function removeEntry(raw: RawLog, id: string): Change {
  const e = raw.entries.find(e => e?.id === id), n = Math.max(count(e?.lastPhoto), gone(raw, id), ...list(e?.photos).map(p => fileNo(String(p?.src))))
  return {
    log: { ...raw, entries: raw.entries.filter(e => e?.id !== id), ...(e && n && { lastPhotos: { ...raw.lastPhotos as object, [id]: n } }) }, files: [],
    remove: ID.test(id) ? [`photos/${id}/`] : [],
  }
}
/** Leave `guests` out to keep whoever was already coming. A yes was to one day, so another day asks again. */
export function setPlan(raw: RawLog, runId: string, date: string | null, guests?: string[], taps?: Taps): Change {
  const was = raw.planned.find(p => p?.runId === runId), who = guests ?? was?.guests, yes = withYes(was?.date === date ? called(was?.yes) : [], called(who), taps)
  const planned = raw.planned.filter(p => p?.runId !== runId)
  if (date) planned.push({ runId, date, ...Array.isArray(who) && who.length ? { guests: who } : {}, ...(yes.length && { yes }) })
  return { log: { ...raw, planned }, files: [], remove: [] }
}
const peopleIn = (raw: RawLog): any[] => Array.isArray(raw.people) ? raw.people : startPeople()
const faceFile = (x: unknown): x is string => typeof x === 'string' && x.startsWith('people/') && FACE.test(x)
function newPerson(people: any[], name: string, host?: boolean) {
  const slug = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'guest'
  let id = slug; for (let n = 2; people.some(p => p?.id === id); n++) id = `${slug}-${n}`
  return { id, name, ...(host && { host: true }) }
}
/**
 * Put someone on the board, or give them a new photo. `hash` names the file, so a new photo never shows an old cached one.
 * The photo before it stays until the next change, because other phones may still be reading a log that names it.
 */
/** Somebody else has the name already. */
export class Taken extends Error { constructor(name: string) { super(`${name} is already a member.`) } }
export function putPerson(raw: RawLog, who: { name: string; host?: boolean; /** Locked. Empty takes it off. */ mail?: string; /** Somebody new, who must not write over another of the same name. */ fresh?: boolean }, hash?: string): Change {
  const people = [...peopleIn(raw)], name = cleanText(who.name, 40), at = people.findIndex(p => sameName(String(p?.name ?? ''), name))
  const was = at < 0 ? newPerson(people, name, who.host) : people[at], photo = hash && `people/${was.id}-${hash}.jpg`
  // The same photo and email are this very save, which landed though its answer was lost.
  if (who.fresh && at >= 0 && (photo && was.photo !== photo || who.mail && was.mail !== who.mail)) throw new Taken(was.name)
  const swap = !!photo && was.photo !== photo, now = { ...was, ...(swap && { photo, old: was.photo }), ...(who.mail && { mail: who.mail }) }
  if (who.mail === '') delete now.mail
  if (at < 0) people.push(now); else people[at] = now
  return { log: { ...raw, people }, files: photo ? [{ path: photo, key: 'face' }] : [], remove: swap && faceFile(was.old) && was.old !== photo ? [was.old] : [] }
}
/**
 * The board in the order of `names`, then anyone `names` leaves out, such as somebody just added on the other phone.
 * Harry, Hal and people who are only a name on a run are put on the board so they can have a place. Any other name
 * that is not there was removed on the other phone, and stays removed.
 */
export function arrange(raw: RawLog, names: string[]): Change {
  const was = peopleIn(raw), is = (p: any, n: string) => sameName(cleanText(p?.name, 40), n), out: any[] = []
  const wanted = once(names.map(n => cleanText(n, 40)).filter(Boolean), sameName), ran = raw.entries.flatMap(e => list(e?.guests))
  for (const n of wanted) {
    const there = was.filter(p => is(p, n)), host = PEOPLE.some(h => sameName(h, n))
    if (there.length) out.push(...there); else if (host || ran.some(g => is(g, n))) out.push(newPerson([...was, ...out], n, host))
  }
  const people = [...out, ...was.filter(p => !wanted.some(n => is(p, n)))]
  return { log: same(people, was) ? raw : { ...raw, people }, files: [], remove: [] }
}
/** Off the board, or only without their photo. Runs they came on still name them. */
export function dropPerson(raw: RawLog, name: string, onlyPhoto: boolean): Change {
  const people = peopleIn(raw), is = (p: any) => sameName(String(p?.name ?? ''), name), gone = people.filter(is)
  return {
    log: { ...raw, people: onlyPhoto ? people.map(p => { if (!is(p)) return p; const { photo: _, old: __, ...rest } = p; return rest }) : people.filter(p => !is(p)) }, files: [],
    remove: gone.flatMap(p => [p.photo, p.old].filter(faceFile)),
  }
}
export function newEntryId(date: string, runId: string) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789', out: string[] = []
  while (out.length < 4) for (const b of crypto.getRandomValues(new Uint8Array(8))) if (b < 248 && out.length < 4) out.push(abc[b % abc.length])
  return `${date}-${runId}-${out.join('')}`
}
