<script lang="ts">
  // Home: the next run, with its route, who is coming and what you can do with it.
  import type { World } from '../data'
  import type { Run } from '../types'
  import Done from '../upload/Done.svelte'
  import Coming from './Coming.svelte'
  import { dayMonth, lineName, lineStyle, plannedDate, runKm, runName } from './helpers'
  import RoutePreview from './RoutePreview.svelte'
  let { world, run, done = false, fill = false }: { world: World; run: Run; done?: boolean; /** Nothing follows it, so beside the map it takes all the height there is. */ fill?: boolean } = $props()
  const line = $derived(world.line.get(run.line)!), date = $derived(plannedDate(world, run.id))
  const geo = $derived(fetch(`geo/${run.id}.json`).then(r => r.ok ? r.json() : null).catch(() => null) as Promise<{ line: [number, number][] } | null>)
  const entry = $derived(done ? world.log.entries.filter(e => e.runId === run.id).sort((a, b) => a.date.localeCompare(b.date)).at(-1) : undefined)
  // Beside the map, the route takes the height that is left, so the buttons are never cut off. While people are being picked the buttons are away, and it holds still.
  let card: HTMLElement, head: HTMLElement, foot: HTMLElement, room = $state(999)
  $effect(() => {
    const stage = card.closest('main')?.parentElement; if (!stage) return
    const ro = new ResizeObserver(() => {
      const acts = foot.querySelector('.mark .acts'); if (!acts) return
      // Up to the buttons, with a line to spare for what may be said under them, so saying it moves nothing.
      const left = stage.clientHeight - 24 - card.offsetTop - head.offsetHeight - (acts.getBoundingClientRect().bottom - foot.getBoundingClientRect().top) - 36
      room = fill || left < 136 ? left : left - 36
    })
    for (const el of [stage, head, foot]) ro.observe(el)
    return () => ro.disconnect()
  })
</script>
<article class="on-line" bind:this={card} style="{lineStyle(line)};--room:{room}px">
  <header bind:this={head}>
    <p>{done && entry ? `Done, ${dayMonth(entry.date)}` : date ? `Next run, ${dayMonth(date)}` : 'Next run'}</p>
    <h2>{runName(world, run)}</h2>
    <p>{lineName(line)}, {runKm(world, run)} km</p>
  </header>
  {#await geo then g}{#if g}<div class={["map", fill && "fill", room < 100 && "none"]}><RoutePreview {world} {run} route={g.line} bare /></div>{/if}{/await}
  <div class="foot" bind:this={foot}><Coming {world} {run} {entry}><Done {world} {run} more="#/run/{run.id}" card gpx asks={false} /></Coming></div>
</article>
<style>
  article { border-radius: 28px; overflow: clip; background: var(--line); color: var(--on-line) }
  header { padding: 1.25rem 1.4rem 1.1rem } h2 { margin: .15rem 0 .4rem; font-size: clamp(1.9rem, 8vw, 2.3rem); line-height: 1.02; letter-spacing: -.03em; font-weight: 680 } p { font-weight: 500 }
  .map { position: relative }
  @media (min-width: 760px) { header { padding-inline: 1.2rem } .map > :global(a:first-child) { max-height: var(--room) } .fill > :global(a:first-child) { height: var(--room) } .none > :global(a:first-child) { display: none } .fill.none { height: var(--room) } }
  /* On the colour, quiet things take their tone from the card. */
  .foot { display: grid; gap: 1.2rem; padding: 1.2rem 1.2rem 1.25rem; --soft: var(--tint); --ink: var(--on-line); --page: var(--line); --muted: var(--on-line); --signal: var(--on-line) }
</style>
