// The board: who there is, and what they have come along to.
import { GUESTS, PEOPLE } from './config'
import type { World } from './data'
import { doneSteps } from './print/shared'
import type { Entry, Guest, Log, Person, Run } from './types'
import { isWhole, list, plannedDate, stretch } from './ui/helpers'
import { today } from './upload/names'
export interface Did { entry: Entry; run: Run; guest: Guest }
/** `saved` is false for someone who is only a name on a run. */
export interface Face extends Person { did: Did[]; saved: boolean }
/** An accent can be typed as one letter or as two. */
const plain = (n: string) => n.normalize('NFC').trim().toLowerCase()
export const sameName = (a: string, b: string) => plain(a) === plain(b)
export const startPeople = (): Person[] => GUESTS.map(name => ({ id: name.toLowerCase(), name }))

/** The board in its own order, then anyone a run names who is not on it. Until both hosts are on the board they come first. */
export function board(log: Log, runs: Map<string, Run>): Face[] {
  const people = log.people ?? startPeople(), isHost = (n: string) => PEOPLE.some(h => sameName(h, n)), out: Face[] = []
  for (const name of PEOPLE) out.push({ ...people.find(p => sameName(p.name, name)) ?? { id: name.toLowerCase(), name }, host: true, did: [], saved: true })
  const placed = PEOPLE.every(h => people.some(p => sameName(p.name, h)))
  for (const p of people) if (!isHost(p.name)) out.push({ ...p, host: false, did: [], saved: true })
  if (placed) { const at = (f: Face) => people.findIndex(p => sameName(p.name, f.name)); out.sort((a, b) => at(a) - at(b)) }
  for (const entry of [...log.entries].sort((a, b) => a.date.localeCompare(b.date))) {
    const run = runs.get(entry.runId); if (!run) continue
    for (const guest of entry.guests) {
      let f = out.find(f => sameName(f.name, guest.name))
      if (!f) out.push(f = { id: `name:${guest.name}`, name: guest.name, host: false, did: [], saved: false })
      f.did.push({ entry, run, guest })
    }
  }
  return out
}
/** Scroll the sheet just enough to show `el`, without losing the top of `from`. The sheet can hang below the screen or behind the keyboard, so scrollIntoView is not enough. */
export function reveal(el: Element, from = el) {
  const s = el.closest('.scroll'); if (!s) return el.scrollIntoView({ block: 'nearest' })
  const box = s.getBoundingClientRect(), v = visualViewport, floor = v ? v.offsetTop + v.height : innerHeight, up = from.getBoundingClientRect().top - box.top - 12, down = el.getBoundingClientRect().bottom - Math.min(box.bottom, floor) + 14
  const by = up < 0 ? up : down > 0 ? Math.min(down, up) : 0
  if (by) s.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
export const runCount = (f: Face) => new Set(f.did.map(d => d.run.id)).size
/** Where an invited stretch stands: already run, its day gone by, or still to come, with a date if there is one. */
export type Standing = { ran: Entry } | { missed: string } | { date?: string }
/** `on` is the day in the link: empty if there was none, null in older links. The log knows better, once it is here. */
export function standing(world: World, run: Run, [a, b]: [number, number], on: string | null, known = true): Standing {
  const now = today(), day = on && /^\d{4}-\d\d-\d\d$/.test(on) && !isNaN(Date.parse(on)) ? on : undefined
  if (!known) return day && day < now ? { missed: day } : { date: day }
  const did = world.log.entries.filter(e => e.runId === run.id).sort((x, y) => x.date.localeCompare(y.date)), ran = did.find((_, i) => { const s = doneSteps(...did.slice(0, i + 1)); for (let k = a; k < b; k++) if (!s.has(k)) return false; return true })
  if (ran) return { ran }
  const date = plannedDate(world, run.id); if (date) return { date }
  const then = day && did.find(e => e.date === day && e.done.some(([x, y]) => Math.min(x, y) < b && Math.max(x, y) > a)); if (then) return { ran: then }     // some of it, that day
  if (day) return day < now ? { missed: day } : {}
  // Part of the run may have been done on its day, with this part still to come.
  const last = on === null ? world.log.planned.filter(p => p.runId === run.id).map(p => p.date).sort().at(-1) : undefined
  return last && !did.some(e => e.date >= last) ? { missed: last } : {}
}
/** What gets sent. Each guest is their own `name`, so one link can greet several. The day goes too, so it shows before the log has arrived. */
export function invitation(world: World, run: Run, names: string[], from = 0, to = run.stations.length - 1) {
  const a = Math.min(from, to), b = Math.max(from, to), q = new URLSearchParams(names.map(n => ['name', n]))
  if (!isWhole(run, a, b)) { q.set('from', String(a)); q.set('to', String(b)) }
  const date = plannedDate(world, run.id); if (date || world.log.planned.some(p => p.runId === run.id)) q.set('on', date ?? '')
  return { title: 'Could Jog It', text: `${names.length ? list(names) + ', come' : 'Come'} and run ${stretch(world, run, a, b)} with us.`, url: `${location.origin}${location.pathname}${location.search}#/join/${encodeURIComponent(run.id)}${q.size ? '?' + q : ''}` }
}
