// node tools/schematic/audit.mjs [x0,y0,x1,y1] [--json] [--sch=file.json]
// Checks every name on the diagram as engine.ts draws it. Clean means: clear of track, rings, ticks, the river and other names;
// at most 1 unit from its own ring or mark; nearer to that than to any other station by .4; and square beside, over or under it.
import { readFileSync } from 'node:fs'
import { createScene } from './collision.mjs'
const root = new URL('../../', import.meta.url), read = f => JSON.parse(readFileSync(f)), args = process.argv.slice(2)
const bbox = args.find(s => !s.startsWith('--'))?.split(',').map(Number); if (bbox && (bbox.length !== 4 || bbox.some(n => !Number.isFinite(n)))) throw Error('Expected bbox x0,y0,x1,y1')
const sch = read(args.find(a => a.startsWith('--sch='))?.slice(6) ?? new URL('public/data/schematic.json', root)), net = read(new URL('public/data/network.json', root))
const scene = await createScene(net, sch, { refresh: args.includes('--refresh-metrics') }), labels = scene.labels()
const inside = l => !bbox || l.p.some((_, i) => i % 2 === 0 && l.p[i] >= bbox[0] && l.p[i] <= bbox[2] && l.p[i + 1] >= bbox[1] && l.p[i + 1] <= bbox[3])
const dirty = scene.audit(labels).filter(inside), n = f => dirty.filter(f).length, gaps = labels.map(l => l.gap).sort((a, b) => a - b)
const counts = { dirty: dirty.length, total: labels.filter(inside).length, onTrack: n(r => r.tracks.length), onStation: n(r => r.stations.length), onRiver: n(r => r.river), touching: n(r => r.labels.length), tooFar: n(r => r.far), nearerAnother: n(r => r.nearer), askew: n(r => r.askew), medianGap: Math.round(gaps[gaps.length >> 1] * 100) / 100, widestGap: Math.round(gaps.at(-1) * 100) / 100 }
if (args.includes('--json')) console.log(JSON.stringify({ config: scene.config, counts, longRings: scene.longRings(), dirty }, null, 2))
else {
  for (const r of dirty) console.log(`${r.id} (${r.side}):${r.tracks.length ? ' on track ' + r.tracks : ''}${r.stations.length ? ' on station ' + r.stations : ''}${r.river ? ' on river' : ''}${r.labels.length ? ' touches ' + r.labels : ''}${r.far ? ` too far ${r.gap}` : ''}${r.nearer ? ` as near to ${r.nearer} (own gap ${r.gap})` : ''}${r.askew ? ` slid ${r.slide}` : ''}`)
  console.log('Long rings: ' + (scene.longRings().map(([id, l]) => `${id} ${l.toFixed(1)}`).join(', ') || 'none')); console.log(JSON.stringify(counts))
}
