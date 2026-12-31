// The files drawn under the route: one per run from tools/route-streets, and the wide view of London the main map uses.
import { decode, wx, wy } from './geo'
/** 0 main road, 1 lesser main road, 2 street, 3 service road or track, 4 path, 5 steps, 6 river or canal, 7 stream */
export interface Way { c: number; name: string; p: Float64Array; box: Box }
export interface Area { water: boolean; name: string; rings: Float64Array[]; box: Box }
export interface Streets { reach: number; ways: Way[]; areas: Area[] }
export type Box = [number, number, number, number]
export interface Wide { areas: Area[]; rivers: { width: number; p: Float64Array; box: Box }[] }
interface File { v: number; reach: number; names: string[]; lines: [number, number, string][]; areas: [number, number, string[]][] }

const box = (p: Float64Array): Box => { const b: Box = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 1]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 1]) } return b }
const get = async (u: string) => { const r = await fetch(u); if (!r.ok) throw Object.assign(new Error(`${u}: ${r.status}`), { status: r.status }); return r.json() }
export function readStreets(f: File): Streets {
  return {
    reach: f.reach,
    ways: f.lines.map(([c, n, s]) => { const p = decode(s); return { c, name: f.names[n] ?? '', p, box: box(p) } }),
    areas: f.areas.map(([w, n, rings]) => { const r = rings.map(decode); return { water: w === 1, name: f.names[n] ?? '', rings: r, box: box(r[0]) } }),
  }
}
/** null when this run has no street file yet. */
export async function loadStreets(id: string): Promise<Streets | null> {
  try { return readStreets(await get(`streets/${encodeURIComponent(id)}.json`)) } catch (e) { if ((e as { status?: number }).status === 404) return null; throw e }
}
let wide: Promise<Wide> | undefined
export const loadWide = () => wide ??= get('data/london.json').then(d => {
  const out: Wide = { areas: [], rivers: [] }, flat = (c: number[][]) => Float64Array.from(c.flatMap(([o, a]) => [wx(o), wy(a)]))
  for (const { properties: q, geometry: g } of d.features) {
    if (q.kind === 'park' || q.kind === 'water') for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) { const rings = poly.map(flat); out.areas.push({ water: q.kind === 'water', name: q.name, rings, box: box(rings[0]) }) }
    if (q.kind === 'river' || q.kind === 'canal') for (const l of g.type === 'LineString' ? [g.coordinates] : g.coordinates) { const p = flat(l); out.rivers.push({ width: q.width, p, box: box(p) }) }
  }
  return out
}).catch(e => { wide = undefined; throw e })
