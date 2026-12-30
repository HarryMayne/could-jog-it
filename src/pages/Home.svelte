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
  import Sheet, { type Inset, type Stop } from '../lib/ui/Sheet.svelte'
  import StationPanel from '../lib/ui/StationPanel.svelte'
  let { world, page = '', id = '', query }: { world: World; page?: string; id?: string; query: URLSearchParams } = $props()
  const p = $derived(progress(world.net, world.log))
  const run = $derived(page === 'run' ? world.run.get(id) : undefined), station = $derived(page === 'station' ? world.station.get(id) : undefined)
  const list = $derived(page === 'runs' || page === 'guests'), lost = $derived(page !== '' && !run && !station && !list)
  const planned = $derived([...new Set(world.log.planned.map(x => x.runId).filter(r => world.run.has(r) && !p.runsDone.has(r)))])
  let view = $state<'diagram' | 'geographic'>('diagram'), stop = $state<Stop>('half'), inset = $state<Inset>(), scroller = $state<HTMLElement>(), pages = $state<HTMLElement>(), at = $state<number | null>(null)
  // Close goes back to wherever the run was opened from. Each list keeps its place; every other panel starts at its top.
  let back = $state('#/'), key: string | undefined, from = '', frontAt = 0, listAt = 0
  $effect.pre(() => { const k = page + id; untrack(() => { if (key === undefined || k === key) return; if (from === '') frontAt = scroller?.scrollTop ?? 0; else if (from === 'runs' || from === 'guests') listAt = pages?.scrollTop ?? 0 }) })
  $effect(() => {
    const k = page + id, to = page; if (k === key) return
    const first = key === undefined, was = from; key = k; from = to
    if (to === '' || to === 'runs' || to === 'guests') back = '#/' + to
    at = null
    if (first) return
    if (stop === 'peek') stop = 'half'
    tick().then(() => {
      if (to === 'runs' || to === 'guests') { pages?.scrollTo(0, was === 'run' || was === 'station' ? listAt : 0); pages?.querySelector('h1')?.focus({ preventScroll: true }) }
      else { scroller?.scrollTo(0, k === '' ? frontAt : 0); if (k !== '') scroller?.querySelector('h1')?.focus({ preventScroll: true }) }
    })
  })
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && (run || station) && !document.querySelector('dialog[open]')) location.hash = back.slice(1) }
</script>
<svelte:window onkeydown={esc} />
<svelte:head><title>{run ? `${runName(world, run)}, ${SITE.name}` : station ? `${station.name}, ${SITE.name}` : SITE.name}</title></svelte:head>
<div class="app">
  <DemoBar />
  <div class="stage">
    <!-- The map stays alive under the list pages, so coming back is instant. -->
    <div class="under" inert={list}>
      <Sheet bind:stop bind:inset bind:scroller label={run || station ? 'Details' : SITE.name}>
        <div class="pad">
          {#if run}{#key run.id}<RunPanel {world} progress={p} {run} {back} {scroller} inviting={query.has('invite')} onat={i => at = i} />{/key}
          {:else if station}{#key station.id}<StationPanel {world} progress={p} {station} {back} />{/key}
          {:else if lost}<h1 tabindex="-1">That link does not match a run or a station</h1><p class="row"><a class="btn" href="#/">See the map</a></p>
          {:else}<Front {world} progress={p} />{/if}
        </div>
      </Sheet>
      <div class="map"><TubeMap {world} progress={p} bind:view selectedRun={run?.id ?? null} selectedStation={station?.id ?? null} {at} {planned} {inset} onrun={(r: string) => go(`/run/${r}`)} onstation={(s: string) => go(`/station/${s}`)} /></div>
      <div class="views" role="group" aria-label="Map style"><button aria-pressed={view === 'diagram'} onclick={() => view = 'diagram'}>Diagram</button><button aria-pressed={view === 'geographic'} onclick={() => view = 'geographic'}>Real map</button><i></i></div>
    </div>
    {#if list}<main class="pages" bind:this={pages}>{#if page === 'runs'}<RunsList {world} progress={p} />{:else}<Guests {world} progress={p} />{/if}</main>{/if}
  </div>
</div>
<style>
  .app { position: fixed; inset: 0; height: 100dvh; display: flex; flex-direction: column; overflow: clip }
  .stage { position: relative; flex: 1; min-height: 0; overflow: clip } .under { position: absolute; inset: 0 } .map { position: absolute; inset: 0; z-index: 0 }
  .pages { position: absolute; inset: 0; z-index: 3; overflow: auto; background: var(--page) }
  .pad { padding: 1.2rem 1.5rem 2rem } .pad > h1 { margin: 2rem 0 1.2rem; font-size: 2rem }
  .views { position: absolute; z-index: 1; top: 16px; right: 16px; display: grid; grid-template-columns: 1fr 1fr; padding: 4px; border-radius: 99px; background: var(--page); box-shadow: 0 2px 14px rgb(18 19 23 / .17) }
  .views button { position: relative; z-index: 1; min-height: 44px; padding: 0 1.2rem; border: 0; border-radius: 99px; background: none; font-weight: 600; white-space: nowrap; cursor: pointer; transition: color .3s } .views button[aria-pressed=true] { color: var(--page) }
  .views i { position: absolute; inset: 4px 50% 4px 4px; border-radius: 99px; background: var(--ink); transition: translate .55s var(--spring) } .views button:nth-child(2)[aria-pressed=true] ~ i { translate: 100% }
  @media (max-width: 759px) { .pad { padding: .2rem 1.1rem 1.4rem } .views { top: 10px; right: 10px } }
</style>
