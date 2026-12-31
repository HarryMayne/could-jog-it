// The files drawn under the route: London's streets in squares from tools/route-streets, fetched as they come into view, and the wide view of London the main map uses.
import { decode, wx, wy } from './geo'
/** 0 main road, 1 lesser main road, 2 street, 3 service road or track, 4 path, 5 steps, 6 river or canal, 7 stream */
export interface Way { c: number; name: string; p: Float64Array; box: Box }
export interface Area { water: boolean; rings: Float64Array[]; box: Box }
/** A park or lake's name, at the middle of its widest part, and how many metres wide it is there. */
export interface Label { name: string; x: number; y: number; wide: number }
export interface Streets { ways: Way[]; areas: Area[]; labels: Label[] }
/** Squares are web Mercator tiles at this zoom, about 1.5 km across in London. */
export const CELL = 14
/** The main roads of all London, and which squares there are. */
export interface Main extends Streets { cells: Set<string> }
export type Box = [number, number, number, number]
export interface Wide { areas: Area[]; rivers: { width: number; p: Float64Array; box: Box }[] }
interface File { v: number; cells?: string[]; names: string[]; lines: [number, number, string][]; areas: [number, string[]][]; labels: [number, string, number][] }

const box = (p: Float64Array): Box => { const b: Box = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 1]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 1]) } return b }
const get = async (u: string) => { const r = await fetch(u, { signal: AbortSignal.timeout(25000) }); if (!r.ok) throw Object.assign(new Error(`${u}: ${r.status}`), { status: r.status }); return r.json() }
export function readStreets(f: File): Streets {
  return {
    ways: f.lines.map(([c, n, s]) => { const p = decode(s); return { c, name: f.names[n] ?? '', p, box: box(p) } }),
    areas: f.areas.map(([w, rings]) => { const r = rings.map(decode); return { water: w === 1, rings: r, box: box(r[0]) } }),
    labels: f.labels.map(([n, s, wide]) => { const [x, y] = decode(s); return { name: f.names[n] ?? '', x, y, wide } }),
  }
}
let main: Promise<Main> | undefined
export const loadMain = () => main ??= get('streets/main.json').then((f: File) => ({ ...readStreets(f), cells: new Set(f.cells) })).catch(e => { main = undefined; throw e })
export const loadCell = (id: string): Promise<Streets> => get(`streets/${id}.json`).then(readStreets)
let wide: Promise<Wide> | undefined
export const loadWide = () => wide ??= get('data/london.json').then(d => {
  const out: Wide = { areas: [], rivers: [] }, flat = (c: number[][]) => Float64Array.from(c.flatMap(([o, a]) => [wx(o), wy(a)]))
  for (const { properties: q, geometry: g } of d.features) {
    if (q.kind === 'park' || q.kind === 'water') for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) { const rings = poly.map(flat); out.areas.push({ water: q.kind === 'water', rings, box: box(rings[0]) }) }
    if (q.kind === 'river' || q.kind === 'canal') for (const l of g.type === 'LineString' ? [g.coordinates] : g.coordinates) { const p = flat(l); out.rivers.push({ width: q.width, p, box: box(p) }) }
  }
  return out
}).catch(e => { wide = undefined; throw e })
