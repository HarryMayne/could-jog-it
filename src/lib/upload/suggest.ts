// Which station is each photo at? A guess for a person to check, worked out on the phone.
import { km } from '../progress'
import type { Station } from '../types'
import type { Exif } from './photos'
const NEAR_KM = 0.3
export type Why = 'place' | 'time' | 'route'
/**
 * `stops` are the stations of the stretch that was run, in route order. `photos` are in the order picked.
 * A location within 300 m of a stop settles it. A location further away is along the way.
 * No location: placed by time between the photos either side, in whichever direction they were going.
 */
export function suggest(stops: Station[], photos: Exif[], backwards = false): { station?: string; why: Why }[] {
  const out: { station?: string; why: Why }[] = photos.map(() => ({ why: 'route' }))
  if (!stops.length) return out
  // Time order. A photo with no time stays next to the one picked before it.
  let last = -Infinity
  const seq = photos.map((p, i) => { last = p.time ?? last; return { i, t: last, p, at: undefined as number | undefined } }).sort((a, b) => a.t === b.t ? a.i - b.i : a.t - b.t)
  let prev: number | undefined
  for (const s of seq) {
    if (s.p.lat === undefined || s.p.lon === undefined) continue
    const here = { lat: s.p.lat, lon: s.p.lon }
    let best = 0
    stops.forEach((x, i) => { if (km(here, x) < km(here, stops[best])) best = i })
    if (km(here, stops[best]) > NEAR_KM) continue
    // The Circle passes some stations twice: take the visit nearest to the photo before.
    if (prev !== undefined) stops.forEach((x, i) => { if (x.id === stops[best].id && Math.abs(i - prev!) < Math.abs(best - prev!)) best = i })
    s.at = prev = best
    out[s.i] = { station: stops[best].id, why: 'place' }
  }
  const known = seq.filter(s => s.at !== undefined), loose = seq.filter(s => s.p.lat === undefined)
  const way = known.length > 1 && known[0].at !== known.at(-1)!.at ? Math.sign(known.at(-1)!.at! - known[0].at!) : backwards ? -1 : 1
  const inRange = (i: number) => i >= 0 && i < stops.length
  for (let i = 0; i < loose.length;) {
    // One group of unplaced photos between the same two placed ones.
    const pos = seq.indexOf(loose[i]), before = seq.slice(0, pos).findLast(s => s.at !== undefined), after = seq.slice(pos).find(s => s.at !== undefined)
    const group = loose.slice(i).filter(s => { const q = seq.indexOf(s); return !after || q < seq.indexOf(after) }); i += group.length
    const put = (s: (typeof seq)[number], at: number) => { if (inRange(at)) out[s.i] = { station: stops[at].id, why: 'time' } }
    if (before && after) {
      const gap = (after.at! - before.at!), step = Math.sign(gap), room = Math.abs(gap) - 1
      if (room < 1) { group.forEach(s => put(s, before.at!)); continue }
      if (group.length >= room) { group.forEach((s, k) => put(s, before.at! + step * (1 + Math.floor(k * room / group.length)))); continue }
      let low = 1
      group.forEach((s, k) => {
        const f = after.t > before.t ? (s.t - before.t) / (after.t - before.t) : (k + 1) / (group.length + 1)
        const n = Math.max(low, Math.min(room - (group.length - 1 - k), Math.round(f * (room + 1))))
        low = n + 1; put(s, before.at! + step * n)
      })
    } else if (before) group.forEach((s, k) => put(s, before.at! + way * (k + 1)))
    else if (after) group.forEach((s, k) => put(s, after.at! - way * (group.length - k)))
    else group.forEach((s, k) => put(s, way > 0 ? k : stops.length - 1 - k))
  }
  return out
}
