// Reading, checking and merging log.json. The file is public and hand-editable, so nothing in it is trusted.
import { EMPTY } from '../data'
import { sameName, startPeople } from '../people'
import type { Entry, Guest, Log, Network, Person, Photo, Planned, Run } from '../types'

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,150}$/
const SRC = /^(photos\/[A-Za-z0-9][A-Za-z0-9_-]{0,150}\/\d{1,5}\.jpg|demo\/[\w./-]+|data:image\/(jpeg|png|webp|svg\+xml)[;,].*)$/s
export function isDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(s + 'T00:00:00Z')
  return !isNaN(+d) && d.toISOString().startsWith(s)
}
/** Plain text only: no control or direction-changing characters, sensible length. */
export function cleanText(s: unknown, max: number): string {
  return typeof s === 'string' ? s.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, max) : ''
}
const num = (x: unknown, max: number) => typeof x === 'number' && isFinite(x) && x > 0 && x <= max ? x : undefined
const list = (x: unknown): any[] => Array.isArray(x) ? x : []

export function cleanEntry(x: any, runs: Map<string, Run>): Entry | null {
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !ID.test(x.id) || !isDate(x.date)) return null
  const run = runs.get(x.runId)
  if (!run) return null
  const n = run.stations.length
  const pair = (a: any, b: any): [number, number] | null =>
    Number.isInteger(a) && Number.isInteger(b) && Math.min(a, b) >= 0 && Math.max(a, b) < n && a !== b ? [Math.min(a, b), Math.max(a, b)] : null
  const e: Entry = {
    id: x.id, runId: x.runId, date: x.date,
    done: list(x.done).flatMap(p => { const q = Array.isArray(p) ? pair(p[0], p[1]) : null; return q ? [q] : [] }),
    guests: list(x.guests).slice(0, 100).flatMap((g): Guest[] => {
      const name = cleanText(g?.name, 40), q = pair(g?.from, g?.to)
      return name && q ? [{ name, from: q[0], to: q[1] }] : []
    }),
    photos: list(x.photos).slice(0, 1000).flatMap((p): Photo[] => {
      if (typeof p?.src !== 'string' || !SRC.test(p.src) || p.src.includes('..')) return []
      const o: Photo = { src: p.src, w: num(p.w, 20000) ?? 4, h: num(p.h, 20000) ?? 3 }
      if (run.stations.includes(p.station)) o.station = p.station
      const caption = cleanText(p.caption, 200), by = cleanText(p.by, 40)
      if (caption) o.caption = caption
      if (by) o.by = by
      return [o]
    }),
  }
  const km = num(x.km, 500), minutes = num(x.minutes, 20000), note = cleanText(x.note, 2000)
  if (km) e.km = km
  if (minutes) e.minutes = minutes
  if (note) e.note = note
  return e
}
const FACE = /^(people\/[A-Za-z0-9][A-Za-z0-9_-]{0,150}\.jpg|demo\/[\w./-]+|data:image\/(jpeg|png|webp|svg\+xml)[;,].*)$/s
export function cleanPeople(x: unknown): Person[] {
  const out: Person[] = []
  for (const p of list(x).slice(0, 500)) {
    const name = cleanText(p?.name, 40)
    if (!name || typeof p.id !== 'string' || !ID.test(p.id) || out.some(o => o.id === p.id || sameName(o.name, name))) continue
    out.push({ id: p.id, name, ...(typeof p.photo === 'string' && FACE.test(p.photo) && !p.photo.includes('..') && { photo: p.photo }), ...(p.host === true && { host: true }) })
  }
  return out
}
const names = (x: unknown) => { const guests = list(x).filter((n): n is string => typeof n === 'string' && !!n.trim()); return guests.length ? { guests } : {} }
export function cleanLog(x: any, net: Network): Log {
  const runs = new Map(net.runs.map(r => [r.id, r]))
  const seen = new Set<string>()
  return {
    version: 1,
    entries: list(x?.entries).flatMap(e => { const c = cleanEntry(e, runs); if (!c || seen.has(c.id)) return []; seen.add(c.id); return [c] }),
    planned: list(x?.planned).flatMap((p): Planned[] => runs.has(p?.runId) && isDate(p?.date) ? [{ runId: p.runId, date: p.date, ...names(p.guests) }] : []),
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
  if (!x || typeof x !== 'object' || x.version !== 1 || !Array.isArray(x.entries)) throw new Error('log.json in the photo repo is damaged, so nothing was changed. It needs fixing on GitHub first.')
  return { ...x, planned: list(x.planned) }
}

/** A photo in the form: already in the repo (src) or waiting to go up (key). */
export type DraftPhoto = Omit<Photo, 'src'> & ({ src: string; key?: undefined } | { key: string; src?: undefined })
export type DraftEntry = Omit<Entry, 'photos'> & { photos: DraftPhoto[] }
export interface Change { log: RawLog; files: { path: string; key: string }[]; remove: string[]; entry?: Entry }
export class EntryGone extends Error { constructor() { super('Somebody deleted this run while you were editing it.') } }

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
/** Three-way: my value if I changed it, otherwise whatever is there now. */
const pick = <T>(base: T, mine: T, theirs: T) => same(base, mine) ? theirs : mine
const fileNo = (src: string) => +(/\/(\d+)\.jpg$/.exec(src)?.[1] ?? 0)

export function putEntry(raw: RawLog, mine: DraftEntry, base: Entry | null, runs: Map<string, Run>): Change {
  const at = raw.entries.findIndex(e => e?.id === mine.id)
  if (base && at < 0) throw new EntryGone()
  const theirs = at < 0 ? null : cleanEntry(raw.entries[at], runs)
  const was = base ?? (theirs && { ...theirs, photos: [], guests: [] })
  const now = theirs ?? { ...mine, photos: [], guests: [] } as Entry

  const bPhotos = new Map((was?.photos ?? []).map(p => [p.src, p])), tPhotos = new Map(now.photos.map(p => [p.src, p]))
  let n = Math.max(0, ...[...bPhotos.keys(), ...tPhotos.keys()].map(fileNo))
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
  const has = (a: Guest[], g: Guest) => a.some(h => same(h, g))
  const bg = was?.guests ?? [], tg = now.guests
  const guests = [...mine.guests.filter(g => !has(bg, g) || has(tg, g)), ...tg.filter(g => !has(bg, g) && !has(mine.guests, g))]
  const entry = {
    ...(at < 0 ? {} : raw.entries[at]), id: mine.id, runId: mine.runId,
    date: pick(was?.date, mine.date, now.date), km: pick(was?.km, mine.km, now.km), minutes: pick(was?.minutes, mine.minutes, now.minutes),
    done: pick(was?.done, mine.done, now.done), guests, note: pick(was?.note, mine.note, now.note), photos,
  }
  const entries = [...raw.entries]
  if (at < 0) entries.push(entry); else entries[at] = entry
  // A plan has happened once its run is logged on or after that day.
  const planned = base ? raw.planned : raw.planned.filter(p => !(p?.runId === entry.runId && isDate(p.date) && p.date <= entry.date))
  return { log: { ...raw, entries, planned }, files, remove, entry }
}
export const removeEntry = (raw: RawLog, id: string): Change => ({
  log: { ...raw, entries: raw.entries.filter(e => e?.id !== id) }, files: [],
  remove: ID.test(id) ? [`photos/${id}/`] : [],
})
/** Leave `guests` out to keep whoever was already coming. */
export function setPlan(raw: RawLog, runId: string, date: string | null, guests?: string[]): Change {
  const who = guests ?? raw.planned.find(p => p?.runId === runId)?.guests
  const planned = raw.planned.filter(p => p?.runId !== runId)
  if (date) planned.push({ runId, date, ...Array.isArray(who) && who.length ? { guests: who } : {} })
  return { log: { ...raw, planned }, files: [], remove: [] }
}
/** Put someone on the board, or give them a new photo. `hash` names the file, so a new photo never shows an old cached one. */
export function putPerson(raw: RawLog, who: { name: string; host?: boolean }, hash?: string): Change {
  const people: any[] = [...raw.people as any[] ?? startPeople()], name = cleanText(who.name, 40), at = people.findIndex(p => sameName(String(p?.name ?? ''), name))
  const slug = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'guest'
  let id = slug; for (let n = 2; at < 0 && people.some(p => p?.id === id); n++) id = `${slug}-${n}`
  const was = at < 0 ? { id, name, ...(who.host && { host: true }) } : people[at], photo = hash && `people/${was.id}-${hash}.jpg`
  const now = { ...was, ...(photo && { photo }) }
  if (at < 0) people.push(now); else people[at] = now
  return { log: { ...raw, people }, files: photo ? [{ path: photo, key: 'face' }] : [], remove: photo && was.photo?.startsWith('people/') && was.photo !== photo ? [was.photo] : [] }
}
/** Off the board, or only without their photo. Runs they came on still name them. */
export function dropPerson(raw: RawLog, name: string, onlyPhoto: boolean): Change {
  const people: any[] = raw.people as any[] ?? startPeople(), is = (p: any) => sameName(String(p?.name ?? ''), name), gone = people.filter(is)
  return {
    log: { ...raw, people: onlyPhoto ? people.map(p => { if (!is(p)) return p; const { photo: _, ...rest } = p; return rest }) : people.filter(p => !is(p)) }, files: [],
    remove: gone.flatMap(p => typeof p.photo === 'string' && p.photo.startsWith('people/') ? [p.photo] : []),
  }
}
export function newEntryId(date: string, runId: string) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789', out: string[] = []
  while (out.length < 4) for (const b of crypto.getRandomValues(new Uint8Array(8))) if (b < 248 && out.length < 4) out.push(abc[b % abc.length])
  return `${date}-${runId}-${out.join('')}`
}
