// What the form knows without being on a page: reading what was typed, checking it, and carrying on a draft of a run that has been changed since.
import { sameName } from '../people'
import type { Entry } from '../types'
import { cleanText, isDate, join, type DraftEntry, type DraftPhoto } from './log'
import type { Exif } from './photos'
import type { Why } from './suggest'

export interface Item { key?: string; src?: string; w: number; h: number; station: string; caption: string; by?: string; auto: boolean; why?: Why; exif: Exif; file?: string; /** What the prepared photo is made of, to know it again. */ hash?: string }
export interface Part { from: number; to: number }
export interface FormGuest extends Part { name: string; whole: boolean }
export interface Form { id: string; runId: string; date: string; km: string; hours: string; mins: string; parts: Part[]; guests: FormGuest[]; note: string; photos: Item[] }
type Stretch = [number, number]
const NOTE = 2000, CAPTION = 200

export function blank(e: Entry): Form {
  const lo = Math.min(...e.done.flat()), hi = Math.max(...e.done.flat())
  return {
    id: e.id, runId: e.runId, date: e.date, km: e.km ? String(e.km) : '', hours: e.minutes && e.minutes >= 60 ? String(Math.floor(e.minutes / 60)) : '', mins: e.minutes ? String(Math.round(e.minutes % 60)) : '',
    parts: e.done.map(([from, to]) => ({ from, to })),
    guests: e.guests.map(g => ({ ...g, whole: g.from <= lo && g.to >= hi })), note: e.note ?? '',
    photos: e.photos.map(p => ({ src: p.src, w: p.w, h: p.h, station: p.station ?? '', caption: p.caption ?? '', by: p.by, auto: false, exif: {} })),
  }
}

// Reading. Nothing typed is undefined, and NaN is something that could mean more than one thing, or nothing.
const NUM = '(\\d+(?:[.,]\\d*)?|[.,]\\d+)', num = (s: string) => Number(s.replace(',', '.'))
export function kilometres(s: string): number | undefined {
  if (!s.trim()) return undefined
  const m = new RegExp(`^${NUM}\\s*(?:km|kms|k)?$`, 'i').exec(s.trim()), n = m ? num(m[1]) : NaN
  return n > 500 ? NaN : n === 0 ? undefined : n
}
/** Minutes in all. Either box can hold the whole time: "1h 5", or "36:12" under Minutes. */
export function minutesOf(hours: string, mins: string): number | undefined {
  const h = hours.trim(), m = mins.trim(), plain = new RegExp(`^${NUM}$`)
  const units = new RegExp(`^(?:${NUM}\\s*(?:h|hrs?|hours?))?\\s*(?:${NUM}\\s*(m|mins?|minutes?)?)?$`, 'i'), clock = /^(\d{1,3}):(\d\d)(?::(\d\d))?$/
  /** In minutes, and whether it speaks for the other box too. */
  const box = (s: string, inHours: boolean): [number, boolean] => {
    if (!s) return [0, false]
    if (plain.test(s)) return [num(s) * (inHours ? 60 : 1), false]
    const c = clock.exec(s)
    if (c) {
      const [a, b] = [+c[1], +c[2]]; if (b > 59 || +(c[3] ?? 0) > 59) return [NaN, true]
      if (c[3]) return [a * 60 + b + +c[3] / 60, true]
      // 1:05 under Hours is an hour and five minutes, and 36:12 under Minutes is 36 minutes. The other way round it could be either.
      return inHours ? [a < 10 ? a * 60 + b : NaN, true] : [a >= 10 || h ? a + b / 60 : NaN, false]
    }
    const u = units.exec(s); if (!u || !u[1] && !u[3]) return [NaN, true]
    const part = u[2] ? num(u[2]) : 0
    return [u[1] && part >= 60 ? NaN : (u[1] ? num(u[1]) * 60 : 0) + part, inHours ? !!u[2] : !!u[1]]
  }
  const [a, all] = box(h, true), [b, also] = box(m, false), sum = a + b
  if (isNaN(sum) || all && b || also && a || a > 18_000 || sum > 18_000) return NaN
  return Math.round(sum) || undefined
}
/** A keyboard gives 27 as the year 27. */
export const fullYear = (d: string) => /^00\d\d-/.test(d) ? '20' + d.slice(2) : d

export const spans = (parts: Part[]) => parts.map((p): Stretch => [Math.min(p.from, p.to), Math.max(p.from, p.to)])
/** The parts of a run, `end` stations on, that none of these cover. */
export function gaps(done: Stretch[], end: number): Stretch[] {
  const got = new Set(done.flatMap(([a, b]) => Array.from({ length: Math.abs(b - a) }, (_, i) => Math.min(a, b) + i))), out: Stretch[] = []
  for (let i = 0; i < end; i++) if (!got.has(i)) { const last = out.at(-1); if (last?.[1] === i) last[1] = i + 1; else out.push([i, i + 1]) }
  return out
}

/** Why a run cannot be planned for this day. */
export const planProblem = (d: string, today: string) => !isDate(d) ? 'Choose a date.' : d < today ? 'That date has passed.' : ''

/** Why it cannot be saved. */
export function problem(f: Form, last: string): string {
  const date = fullYear(f.date), done = spans(f.parts)
  if (!isDate(date)) return 'Choose the date.'
  if (date < FIRST) return 'The date needs to be in 2026 or later.'
  if (date > last) return 'That date has not happened yet.'
  if (Number.isNaN(kilometres(f.km))) return 'The distance needs to be a number of kilometres.'
  if (Number.isNaN(minutesOf(f.hours, f.mins))) return 'The time needs to be hours and minutes, in numbers.'
  if (!done.length) return 'Add the stretch you ran.'
  if (done.some(([a, b]) => a === b)) return 'A stretch starts and ends at the same station. Change one end.'
  if (f.guests.some(g => !g.name.trim())) return 'Someone has no name. Add it or remove them.'
  for (const g of f.guests) if (!g.whole) {
    const [[a, b]] = spans([g])
    if (a === b) return 'Someone’s stretch starts and ends at the same station. Change one end.'
    if (!done.some(([x, y]) => a >= x && a < y) || !done.some(([x, y]) => b > x && b <= y)) return `${g.name}’s stretch is outside the one you ran. Change one of them.`
  }
  const long = (s: string) => [...cleanText(s, 1e5)].length
  if (long(f.note) > NOTE) return 'The note is too long. Shorten it.'
  if (f.photos.some(p => long(p.caption) > CAPTION)) return 'A caption is too long. Shorten it.'
  return ''
}
export const FIRST = '2026-01-01'
/** Whether the trouble is in something that shows before More is tapped. */
export const plainly = (f: Form, last: string) => { const d = fullYear(f.date); return !isDate(d) || d < FIRST || d > last || f.parts.some(p => p.from === p.to) }

export function toEntry(f: Form): DraftEntry {
  const done = spans(f.parts), lo = Math.min(...done.flat()), hi = Math.max(...done.flat())
  return {
    id: f.id, runId: f.runId, date: fullYear(f.date), km: kilometres(f.km), minutes: minutesOf(f.hours, f.mins), done,
    guests: f.guests.map(g => ({ name: cleanText(g.name, 40), from: g.whole ? lo : Math.min(g.from, g.to), to: g.whole ? hi : Math.max(g.from, g.to) })),
    note: cleanText(f.note, NOTE) || undefined,
    photos: f.photos.map((p): DraftPhoto => {
      const x = { w: p.w, h: p.h, station: p.station || undefined, caption: cleanText(p.caption, CAPTION) || undefined, by: p.by }
      return p.key ? { ...x, key: p.key } : { ...x, src: p.src! }
    }),
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
/**
 * A draft carried on after its run was changed elsewhere. What it left alone follows the run. Where both changed, the saved value shows,
 * and typed words are put after the saved ones. `base` is what the form is to be compared with from now on; `clash` says that both had changed something.
 */
export function rebase(f: Form, base: Entry, now: Entry): { form: Form; base: Entry; clash: boolean } {
  const b = blank(base), t = blank(now); let clash = false
  const pick = <T>(was: T, mine: T, saved: T, both: () => T = () => saved): T => { if (same(was, mine)) return saved; if (same(was, saved) || same(mine, saved)) return mine; clash = true; return both() }
  const time = (x: Form) => [x.hours, x.mins], [hours, mins] = pick(time(b), time(f), time(t)), key = (x: Form) => spans(x.parts).sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const mine = key(f), parts = same(pick(key(b), mine, key(t)), mine) ? f.parts : f.parts.every(p => p.from > p.to) ? t.parts.map(p => ({ from: p.to, to: p.from })).reverse() : t.parts
  const part = (g?: FormGuest) => g && (g.whole ? 'all' : spans([g])[0]), named = (x: Form, n: string) => x.guests.find(g => sameName(g.name, n))
  const guests = [...f.guests, ...t.guests.filter(g => !named(f, g.name))].flatMap(({ name }) => {
    const [x, y, z] = [named(b, name), named(f, name), named(t, name)], p = pick(part(x), part(y), part(z), () => part(z) ?? part(y))
    return p === undefined ? [] : [same(p, part(y)) ? y! : z!]
  })
  const at = (l: { src?: string }[], src?: string) => src ? l.findIndex(p => p.src === src) : -1
  // One taken off elsewhere since is gone here too. Out of the base as well, so that this never counts as taking it off.
  const gone = (p: { src?: string }) => at(b.photos, p.src) >= 0 && at(t.photos, p.src) < 0
  const photos = f.photos.filter(p => !gone(p)).map(p => {
    const x = b.photos[at(b.photos, p.src)], z = t.photos[at(t.photos, p.src)]
    return x && z ? { ...p, station: pick(x.station, p.station, z.station), caption: pick(x.caption, p.caption, z.caption, () => join(x.caption, p.caption, z.caption, ' ')) } : p
  })
  const form = { ...f, date: pick(b.date, f.date, t.date), km: pick(b.km, f.km, t.km), hours, mins, parts, guests, photos, note: pick(b.note, f.note, t.note, () => join(b.note, f.note, t.note, '\n\n')) }
  // Photos come and go when it is saved, so the form is still compared with the ones it was opened with.
  return { form, clash, base: { ...now, photos: base.photos.filter(p => !gone(p)).map(p => now.photos[at(now.photos, p.src)] ?? p) } }
}

/** Files that did not become photos. `other` ones never were. */
export interface Bad { name: string; hint?: string; other?: boolean }
export function unread(bad: Bad[]): string {
  const short = (n: string) => n.length > 28 ? `${n.slice(0, 16)}…${n.slice(-9)}` : n || 'A file'
  const list = (l: Bad[]) => { const n = l.map(x => short(x.name)), first = n.length > 4 ? [...n.slice(0, 3), `${n.length - 3} more`] : n; return first.length > 1 ? `${first.slice(0, -1).join(', ')} and ${first.at(-1)}` : first[0] }
  const shut = bad.filter(x => !x.other), not = bad.filter(x => x.other)
  return [shut.length && `${list(shut)} could not be opened.`, not.length && `${list(not)} ${not.length > 1 ? 'are not photos' : 'is not a photo'}.`, ...new Set(bad.map(x => x.hint))].filter(Boolean).join(' ')
}
