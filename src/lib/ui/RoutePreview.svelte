<script lang="ts">
  // The designed route on a plain sketch map, with the Tube lines nearby in grey for bearings.
  import type { World } from '../data'
  import type { Run } from '../types'
  import { lineStyle, runName, stName } from './helpers'
  let { world, run, route }: { world: World; run: Run; route: [number, number][] } = $props()
  const v = $derived.by(() => {
    const stops = run.stations.map(id => world.station.get(id)!), pts = [...route, ...stops.map(s => [s.lat, s.lon] as [number, number])]
    let s = 90, n = -90, w = 180, e = -180
    for (const [a, o] of pts) { s = Math.min(s, a); n = Math.max(n, a); w = Math.min(w, o); e = Math.max(e, o) }
    const k = Math.cos((s + n) / 2 * Math.PI / 180), W = 400, pad = 44, gw = Math.max((e - w) * k, 1e-4), gh = Math.max(n - s, 1e-4)
    const H = Math.max(190, Math.min(380, (W - 2 * pad) * gh / gw + 2 * pad)), z = Math.min((W - 2 * pad) / gw, (H - 2 * pad) / gh)
    const xy = (a: number, o: number): [number, number] => [W / 2 + (o - (w + e) / 2) * k * z, H / 2 - (a - (s + n) / 2) * z]
    const d = (ps: [number, number][]) => ps.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
    const near = world.net.lines.flatMap(l => l.edges).map(ed => ed.map(id => { const q = world.station.get(id)!; return xy(q.lat, q.lon) })).filter(ed => ed.some(([x, y]) => x > -80 && x < W + 80 && y > -80 && y < H + 80)).map(d).join('')
    return { W, H, path: d(route.map(([a, o]) => xy(a, o))), near, dots: stops.map(q => ({ id: q.id, p: xy(q.lat, q.lon) })) }
  })
</script>
<svg viewBox="0 0 {v.W} {v.H}" role="img" aria-label="Sketch of the route, {runName(world, run)}" style={lineStyle(world.line.get(run.line)!)}>
  <path class="near" d={v.near} /><path class="under" d={v.path} /><path class="route" d={v.path} />
  {#each v.dots as { p }}<circle cx={p[0]} cy={p[1]} r={v.dots.length > 20 ? 3.5 : 5} />{/each}
  {#each [v.dots[0], v.dots[v.dots.length - 1]] as { id, p }, i}
    <text x={Math.max(8, Math.min(v.W - 8, p[0]))} y={p[1] + (p[1] > v.dots[i ? 0 : v.dots.length - 1].p[1] ? 24 : -14)} text-anchor={p[0] < 110 ? 'start' : p[0] > v.W - 110 ? 'end' : 'middle'}>{stName(world, id)}</text>{/each}
</svg>
<style>
  svg { display: block; width: 100%; height: auto; background: var(--page); border-radius: 6px }
  path { fill: none; stroke-linejoin: round; stroke-linecap: round }
  .near { stroke: var(--unrun); stroke-width: 2; opacity: .7 } .under { stroke: var(--card); stroke-width: 9 } .route { stroke: var(--line); stroke-width: 4.5 }
  circle { fill: var(--card); stroke: var(--ink); stroke-width: 2.5 }
  text { font: 400 14px var(--display); fill: var(--ink); paint-order: stroke; stroke: var(--page); stroke-width: 5px; stroke-linejoin: round }
</style>
