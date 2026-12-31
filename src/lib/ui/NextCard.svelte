<script lang="ts">
  // Home: the next run, with its route, who is coming and what you can do with it.
  import type { World } from '../data'
  import type { Run } from '../types'
  import Done from '../upload/Done.svelte'
  import Coming from './Coming.svelte'
  import { dayMonth, lineName, lineStyle, plannedDate, runKm, runName } from './helpers'
  import RoutePreview from './RoutePreview.svelte'
  let { world, run, done = false }: { world: World; run: Run; done?: boolean } = $props()
  const line = $derived(world.line.get(run.line)!), date = $derived(plannedDate(world, run.id))
  const geo = $derived(fetch(`geo/${run.id}.json`).then(r => r.ok ? r.json() : null).catch(() => null) as Promise<{ line: [number, number][] } | null>)
  const entry = $derived(done ? world.log.entries.filter(e => e.runId === run.id).sort((a, b) => a.date.localeCompare(b.date)).at(-1) : undefined)
</script>
<article class="on-line" style={lineStyle(line)}>
  <header>
    <p>{done ? 'Done' : date ? `Next run, ${dayMonth(date)}` : 'Next run'}</p>
    <h2>{runName(world, run)}</h2>
    <p>{lineName(line)}, {runKm(world, run)} km</p>
  </header>
  {#await geo then g}{#if g}<div class="map"><RoutePreview {world} {run} route={g.line} bare /></div>{/if}{/await}
  <div class="foot"><Coming {world} {run} {entry}><Done {world} {run} more="#/run/{run.id}" card gpx asks={false} /></Coming></div>
</article>
<style>
  article { border-radius: 28px; overflow: clip; background: var(--line); color: var(--on-line) }
  header { padding: 1.25rem 1.4rem 1.1rem } h2 { margin: .15rem 0 .4rem; font-size: clamp(1.9rem, 8vw, 2.3rem); line-height: 1.02; letter-spacing: -.03em; font-weight: 680 } p { font-weight: 500 }
  .map { position: relative }
  /* On a short laptop screen the map gives way, so the buttons are never cut off. */
  @media (min-width: 760px) and (max-height: 900px) { .map > :global(a:first-child) { height: max(120px, 100dvh - 654px) } }
  @media (min-width: 760px) and (max-height: 770px) { .map { display: none } }
  /* On the colour, quiet things take their tone from the card. */
  .foot { display: grid; gap: 1.2rem; padding: 1.2rem 1.2rem 1.25rem; --soft: var(--tint); --ink: var(--on-line); --page: var(--line); --muted: var(--on-line); --signal: var(--on-line) }
</style>
