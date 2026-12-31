<script lang="ts">
  // The designed route in small, over London's parks and river. All of it is a link to the big view.
  import type { World } from '../data'
  import { RouteView } from '../route/engine'
  import { loadWide } from '../route/streets'
  import type { Run } from '../types'
  import { lineStyle, runName } from './helpers'
  let { world, run, route }: { world: World; run: Run; route: [number, number][] } = $props()
  let canvas = $state<HTMLCanvasElement>()
  // As tall as the route wants, within reason.
  const shape = $derived.by(() => { let s = 90, n = -90, w = 180, e = -180; for (const [a, o] of route) { s = Math.min(s, a); n = Math.max(n, a); w = Math.min(w, o); e = Math.max(e, o) } return Math.max(.85, Math.min(1.65, (e - w) * .62 / Math.max(n - s, 1e-5))) })
  $effect(() => {
    if (!canvas || route.length < 2) return
    const v = new RouteView(canvas, { route, stops: run.stations.map(s => world.station.get(s)!), inset: { top: 48, right: 46, bottom: 84, left: 46 }, still: true })
    let on = true; const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); loadWide().then(d => { if (on) v.setWide(d) }).catch(() => {}) } }, { rootMargin: '300px' }); io.observe(canvas)
    return () => { on = false; io.disconnect(); v.destroy() }
  })
</script>
<a href="#/route/{encodeURIComponent(run.id)}" aria-label="Look closer at the route, {runName(world, run)}" style="{lineStyle(world.line.get(run.line)!)};aspect-ratio:{shape}"><canvas bind:this={canvas} aria-hidden="true"></canvas><span class="btn plain">Look closer</span></a>
<style>
  a { position: relative; display: block; width: 100%; border-radius: inherit; background: light-dark(var(--soft), var(--page)) }
  canvas { position: absolute; inset: 0; width: 100%; height: 100% }
  .btn { position: absolute; right: 12px; bottom: 12px; min-height: 44px; background: light-dark(var(--page), var(--soft)); color: var(--ink) }
  a:active .btn { scale: .96 } a:focus-visible { outline-offset: -4px }
</style>
