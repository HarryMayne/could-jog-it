<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import { dayMonth, lineStyle, nextRun, runKm, runName, shots, stName } from './helpers'
  import Footer from './Footer.svelte'
  import RunRow from './RunRow.svelte'
  import Snap from './Snap.svelte'
  import Top from './Top.svelte'
  let { world, progress }: { world: World; progress: Progress } = $props()
  const next = $derived(nextRun(world, progress))
  const done = $derived(world.log.entries.filter(e => world.run.has(e.runId)).sort((a, b) => b.date.localeCompare(a.date)))
  const wall = $derived(done.flatMap(e => shots(world.run.get(e.runId)!, e).reverse()))
  // Until there are photos to show, the runs coming up take their place.
  const soon = $derived(wall.length ? [] : [...world.net.runs].sort((a, b) => a.order - b.order).filter(r => r.id !== next?.run.id).slice(0, 6))
</script>
<Top at="" />
<p class="say"><b>{progress.stations.size}</b> of {progress.stationsTotal} stations</p>
{#if next}
  <a class="next" href="#/run/{next.run.id}" style={lineStyle(world.line.get(next.run.line)!)}><span>Next{next.date ? `, ${dayMonth(next.date)}` : ''}</span><strong>{runName(world, next.run)}</strong><i aria-hidden="true"></i><span>{runKm(world, next.run)} km</span></a>
{/if}
{#if wall.length}
  <div class="wall">{#each wall as p (p.entry.id + p.photo.src)}<a href="#/run/{p.run.id}" aria-label="{p.loose ? 'Near ' : ''}{stName(world, p.run.stations[Math.floor(p.at)])}, {dayMonth(p.entry.date)}"><Snap photo={p.photo} alt="" /></a>{/each}</div>
{:else}<ul class="rows">{#each soon as run (run.id)}<li><RunRow {world} {progress} {run} /></li>{/each}</ul>{/if}
<Footer />
<style>
  .say { margin: 2rem 0 1.7rem }
  .next { display: grid; padding: 1.35rem 1.5rem; border-radius: 28px; background: var(--line); color: var(--on-line); font-weight: 500; text-decoration: none; transition: scale .35s var(--spring) } .next:active { scale: .98 }
  .next strong { margin-top: .35rem; font-size: 1.7rem; line-height: 1.1; letter-spacing: -.02em; text-wrap: balance }
  .next i { height: 16px; margin: 1.25rem 0 .85rem; background: radial-gradient(circle at 8px 8px, var(--line) 4px, var(--on-line) 4.5px 8px, #0000 8.5px) 0 0/16px 16px no-repeat, radial-gradient(circle at 8px 8px, var(--line) 4px, var(--on-line) 4.5px 8px, #0000 8.5px) 100% 0/16px 16px no-repeat, linear-gradient(var(--on-line), var(--on-line)) 50% 50%/calc(100% - 24px) 5px no-repeat }
  .wall { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; margin-top: 1.4rem; border-radius: 26px; overflow: hidden }
  .wall a { overflow: hidden } .wall a:focus-visible { outline-offset: -4px } .wall :global(img), .wall :global(.broken) { aspect-ratio: 1; border-radius: 0; transition: scale .5s var(--spring) } .wall a:hover :global(img) { scale: 1.06 }
  .rows { display: grid; gap: 3px; margin: 3px 0 0; padding: 0; list-style: none } .rows li { --r: 8px } .rows li:last-child { --r-end: 26px }
  .next:has(+ .rows) { border-radius: 28px 28px 8px 8px }
</style>
