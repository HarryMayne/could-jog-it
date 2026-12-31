<script lang="ts">
  import '../lib/ui/ui.css'
  import { tick, untrack } from 'svelte'
  import { SITE } from '../lib/config'
  import type { World } from '../lib/data'
  import { progress } from '../lib/progress'
  import { go } from '../lib/router.svelte'
  import DemoBar from '../lib/ui/DemoBar.svelte'
  import Front from '../lib/ui/Front.svelte'
  import Guests from '../lib/ui/Guests.svelte'
  import { runName } from '../lib/ui/helpers'
  import TubeMap from '../lib/map/TubeMap.svelte'
  import RunPanel from '../lib/ui/RunPanel.svelte'
  import RunsList from '../lib/ui/RunsList.svelte'
  import Top from '../lib/ui/Top.svelte'
  import Sheet, { type Inset, type Stop } from '../lib/ui/Sheet.svelte'
  import StationPanel from '../lib/ui/StationPanel.svelte'
  let { world, page = '', id = '', query }: { world: World; page?: string; id?: string; query: URLSearchParams } = $props()
  const p = $derived(progress(world.net, world.log, world.routes))
  const run = $derived(page === 'run' ? world.run.get(id) : undefined), station = $derived(page === 'station' ? world.station.get(id) : undefined)
  const planned = $derived([...new Set(world.log.planned.map(x => x.runId).filter(r => world.run.has(r) && !p.runsDone.has(r)))])
  let view = $state<'diagram' | 'geographic'>('diagram'), stop = $state<Stop>('half'), inset = $state<Inset>(), scroller = $state<HTMLElement>(), picked = $state<string | null>(null)
  // Close goes back to wherever the run was opened from, at the same place in the list. Other panels start at their top.
  let back = $state('#/'), key: string | undefined
  const places = new Map<string, number>()
  $effect.pre(() => { const k = page + id; untrack(() => { if (key !== undefined && k !== key) places.set(key, scroller?.scrollTop ?? 0) }) })
  $effect(() => {
    const k = page + id, to = page; if (k === key) return
    const was = key; key = k
    untrack(() => {
      const main = to === '' || to === 'runs' || to === 'members', deep = was?.startsWith('run') && was !== 'runs' || was?.startsWith('station')
      if (main) back = '#/' + to
      picked = null
      if (was === undefined) return
      if (stop === 'peek') stop = 'half'
      tick().then(() => { scroller?.scrollTo(0, main && deep ? places.get(k) ?? 0 : 0); if (!main) scroller?.querySelector('h1')?.focus({ preventScroll: true }) })
    })
  })
  const still = () => { if (scrollY) scrollTo(0, 0) }
  $effect(still)
  const esc = (e: KeyboardEvent) => { if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return; if (run || station) location.hash = back.slice(1); else picked = null }
</script>
<!-- The page runs on under Safari's toolbar, so it is a little taller than the screen. It must never scroll itself. -->
<svelte:window onkeydown={esc} onscroll={still} />
<svelte:head><title>{run ? `${runName(world, run)}, ${SITE.name}` : station ? `${station.name}, ${SITE.name}` : SITE.name}</title></svelte:head>
<div class="app">
  <DemoBar />
  <div class="stage">
    <Sheet bind:stop bind:inset bind:scroller label={SITE.name}>
      {#snippet top()}<Top at={page} onagain={() => { picked = null; if (stop === 'peek') stop = 'half'; scroller?.scrollTo(0, 0) }} />{/snippet}
      <div class="pad">
        {#if run}{#key run.id}<RunPanel {world} progress={p} {run} {back} inviting={query.has('invite')} />{/key}
        {:else if station}{#key station.id}<StationPanel {world} progress={p} {station} {back} bind:picked />{/key}
        {:else if page === 'runs'}<RunsList {world} progress={p} bind:picked />
        {:else if page === 'members'}<Guests {world} progress={p} />
        {:else if page}<h1 tabindex="-1">That link does not match a run or a station</h1><p class="row"><a class="btn" href="#/">See the map</a></p>
        {:else}<Front {world} progress={p} />{/if}
      </div>
    </Sheet>
    <div class="map"><TubeMap {world} progress={p} bind:view selectedRun={run?.id ?? picked} selectedStation={station?.id ?? null} {planned} {inset} onrun={(r: string) => go(`/run/${r}`)} onstation={(s: string) => go(`/station/${s}`)} /></div>
    <div class="views" role="group" aria-label="Map style"><button aria-pressed={view === 'diagram'} onclick={() => view = 'diagram'}>Diagram</button><button aria-pressed={view === 'geographic'} onclick={() => view = 'geographic'}>Real map</button><i></i></div>
  </div>
</div>
<style>
  /* Not fixed: Safari cuts fixed things off above its toolbar and paints the rest a flat colour. Pinching belongs to the map alone, or a page zoomed from the sheet cannot be zoomed back. */
  .app { position: absolute; inset: 0 0 auto; height: calc(100dvh + var(--under)); padding-bottom: var(--under); display: flex; flex-direction: column; overflow: clip; touch-action: pan-x pan-y }
  .stage { position: relative; flex: 1; min-height: 0 } .map { position: absolute; inset: 0; z-index: 0; overflow: clip }
  .pad { padding: .2rem 1rem 1.2rem } .pad > h1 { margin: 2rem 0 1.2rem; font-size: 2rem }
  .views { position: absolute; z-index: 1; top: 16px; right: 16px; display: grid; grid-template-columns: 1fr 1fr; padding: 4px; border-radius: 99px; background: var(--page); box-shadow: 0 2px 14px rgb(18 19 23 / .17) }
  .views button { position: relative; z-index: 1; min-height: 44px; padding: 0 1.2rem; border: 0; border-radius: 99px; background: none; font-weight: 600; white-space: nowrap; cursor: pointer; transition: color .3s } .views button[aria-pressed=true] { color: var(--page) }
  .views i { position: absolute; inset: 4px 50% 4px 4px; border-radius: 99px; background: var(--ink); transition: translate .55s var(--spring) } .views button:nth-child(2)[aria-pressed=true] ~ i { translate: 100% }
  @media (max-width: 759px) { .pad { padding-inline: .8rem } .views { top: 10px; right: 10px } }
</style>
