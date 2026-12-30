<script lang="ts">
  import '../lib/ui/ui.css'
  import { tick, untrack } from 'svelte'
  import { SITE } from '../lib/config'
  import type { World } from '../lib/data'
  import { progress } from '../lib/progress'
  import { go } from '../lib/router.svelte'
  import DemoBar from '../lib/ui/DemoBar.svelte'
  import Front from '../lib/ui/Front.svelte'
  import { runName } from '../lib/ui/helpers'
  import TubeMap from '../lib/map/TubeMap.svelte'
  import RunPanel from '../lib/ui/RunPanel.svelte'
  import Sheet, { type Inset, type Stop } from '../lib/ui/Sheet.svelte'
  import StationPanel from '../lib/ui/StationPanel.svelte'
  let { world, page = '', id = '' }: { world: World; page?: string; id?: string } = $props()
  const p = $derived(progress(world.net, world.log))
  const run = $derived(page === 'run' ? world.run.get(id) : undefined), station = $derived(page === 'station' ? world.station.get(id) : undefined)
  const lost = $derived(page !== '' && !run && !station)
  const planned = $derived([...new Set(world.log.planned.map(x => x.runId).filter(r => world.run.has(r) && !p.runsDone.has(r)))])
  let view = $state<'diagram' | 'geographic'>('diagram'), stop = $state<Stop>('half'), inset = $state<Inset>(), scroller = $state<HTMLElement>()
  // Keep the front page where you left it; start every other panel at its top, with its heading focused.
  let key: string | undefined, frontAt = 0
  $effect.pre(() => { const k = page + id; untrack(() => { if (key === '' && k !== '') frontAt = scroller?.scrollTop ?? 0 }) })
  $effect(() => {
    const k = page + id; if (k === key) return
    const first = key === undefined; key = k
    if (first) return
    if (stop === 'peek') stop = 'half'
    tick().then(() => { scroller?.scrollTo(0, k === '' ? frontAt : 0); if (k !== '') scroller?.querySelector('h1')?.focus({ preventScroll: true }) })
  })
</script>
<svelte:head><title>{run ? `${runName(world, run)} - ${SITE.name}` : station ? `${station.name} - ${SITE.name}` : SITE.name}</title></svelte:head>
<div class="app">
  <DemoBar />
  <div class="stage">
    <Sheet bind:stop bind:inset bind:scroller label={run || station ? 'Details' : SITE.name}>
      <div class="pad">
        {#if page !== ''}<a class="link tap back" href="#/">Back to all runs</a>{/if}
        {#if run}{#key run.id}<RunPanel {world} progress={p} {run} />{/key}
        {:else if station}{#key station.id}<StationPanel {world} progress={p} {station} />{/key}
        {:else if lost}<h1 tabindex="-1">Nothing at this stop</h1><p>That link does not match a run or a station.</p>
        {:else}<div class="front"><Front {world} progress={p} /></div>{/if}
      </div>
    </Sheet>
    <div class="map"><TubeMap {world} progress={p} bind:view selectedRun={run?.id ?? null} selectedStation={station?.id ?? null} {planned} {inset} onrun={(r: string) => go(`/run/${r}`)} onstation={(s: string) => go(`/station/${s}`)} /></div>
    <div class="views" role="group" aria-label="Map style"><button aria-pressed={view === 'diagram'} onclick={() => view = 'diagram'}>Diagram</button><button aria-pressed={view === 'geographic'} onclick={() => view = 'geographic'}>Real map</button></div>
  </div>
</div>
<style>
  .app { position: fixed; inset: 0; height: 100dvh; display: flex; flex-direction: column; overflow: clip }
  .stage { position: relative; flex: 1; min-height: 0; overflow: clip } .map { position: absolute; inset: 0; z-index: 0 }
  .pad { padding: 1.6rem 1.6rem 1rem } .front { display: grid; gap: 1.9rem } .front > :global(*) { min-width: 0 }
  .back { margin: -.7rem 0 .5rem }
  .views { position: absolute; z-index: 1; top: 12px; right: 12px; display: flex; border: 2px solid var(--ink); border-radius: 6px; overflow: hidden; background: var(--card) }
  .views button { min-height: 44px; padding: 0 .9rem; border: 0; background: none; font-family: var(--display); cursor: pointer } .views button[aria-pressed=true] { background: var(--ink); color: var(--card) } .views button:focus-visible { outline-offset: -4px }
  @media (max-width: 759px) { .pad { padding: .7rem 1.1rem 1rem } .back { margin-top: 0 } }
</style>
