<script lang="ts">
  // The designed route in small, over London's parks and river. All of it is a link to the big view.
  import { photoUrl, type World } from '../data'
  import { RouteView } from '../route/engine'
  import { passes, track, wx, wy } from '../route/geo'
  import { loadWide } from '../route/streets'
  import type { Run } from '../types'
  import { lineStyle, runName, type Shot } from './helpers'
  let { world, run, route, bare = false, part, shots }: { world: World; run: Run; route: [number, number][]; /** Only the map: wider, and with no button of its own. */ bare?: boolean; /** Indexes into run.stations: only this stretch is drawn strongly. */ part?: [number, number]; /** Photos to show on it. */ shots?: Shot[] } = $props()
  let canvas = $state<HTMLCanvasElement>()
  const some = $derived(part && (part[0] > 0 || part[1] < run.stations.length - 1) ? part : undefined)
  const stops = $derived(run.stations.map(s => world.station.get(s)!)), mine = $derived(some ? stops.slice(some[0], some[1] + 1) : stops)
  const metres = $derived.by((): [number, number] | undefined => { if (!some || route.length < 2) return; const at = passes(track(route), stops.map(s => [wx(s.lon), wy(s.lat)])); return [at[some[0]], at[some[1]]] })
  // As tall as the route wants, within reason.
  const shape = $derived.by(() => { let s = 90, n = -90, w = 180, e = -180; for (const [a, o] of some ? mine.map(s => [s.lat, s.lon]) : route) { s = Math.min(s, a); n = Math.max(n, a); w = Math.min(w, o); e = Math.max(e, o) } return Math.max(bare ? 1.35 : .85, Math.min(1.65, (e - w) * .62 / Math.max(n - s, 1e-5))) })
  $effect(() => {
    if (!canvas || route.length < 2) return
    const v = new RouteView(canvas, { route, stops: mine, part: metres, inset: bare ? canvas.clientHeight < 160 ? { top: 20, right: 44, bottom: 20, left: 44 } : { top: 34, right: 44, bottom: 72, left: 44 } : { top: 48, right: 46, bottom: 84, left: 46 }, still: true, photos: shots?.map(s => ({ src: photoUrl(s.photo.src), at: s.at })) })
    let on = true; const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); loadWide().then(d => { if (on) v.setWide(d) }).catch(() => {}) } }, { rootMargin: '300px' }); io.observe(canvas)
    return () => { on = false; io.disconnect(); v.destroy() }
  })
</script>
<a href="#/route/{encodeURIComponent(run.id)}" aria-label="Look closer at the route, {runName(world, run)}" style="{lineStyle(world.line.get(run.line)!)};aspect-ratio:{shape}"><canvas bind:this={canvas} aria-hidden="true"></canvas>{#if !bare}<span class="btn plain">Look closer</span>{/if}</a>
<style>
  a { position: relative; display: block; width: 100%; border-radius: inherit; background: light-dark(var(--soft), var(--page)) }
  canvas { position: absolute; inset: 0; width: 100%; height: 100% }
  .btn { position: absolute; right: 12px; bottom: 12px; min-height: 44px; background: light-dark(var(--page), var(--soft)); color: var(--ink) }
  a:active .btn { scale: .96 } a:focus-visible { outline-offset: -4px }
</style>
