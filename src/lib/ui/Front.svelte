<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import { untrack } from 'svelte'
  import { marked } from '../upload/Done.svelte'
  import { dayMonth, nextRun, shots, stName } from './helpers'
  import NextCard from './NextCard.svelte'
  import Snap from './Snap.svelte'
  let { world, progress }: { world: World; progress: Progress } = $props()
  const next = $derived(nextRun(world, progress)?.run)
  const done = $derived(world.log.entries.filter(e => world.run.has(e.runId)).sort((a, b) => b.date.localeCompare(a.date)))
  const wall = $derived(done.flatMap(e => shots(world.run.get(e.runId)!, e).reverse()))
  const whole = (km: number) => Math.round(km).toLocaleString('en-GB')
  // A run just marked as done here stays, with its Undo, until the page is left.
  const before = untrack(marked), held = $derived(marked().filter(id => !before.includes(id)).at(-1)), card = $derived(held ? world.run.get(held) : next)
</script>
<h1 class="say" tabindex="-1"><b>{progress.stations.size}</b> of {progress.stationsTotal} stations<br /><b>{whole(progress.kmDone)}</b> of {whole(progress.kmTotal)} km</h1>
{#if card}{#key card.id}<NextCard {world} run={card} done={card.id === held && world.log.entries.some(e => e.runId === held)} />{/key}{/if}
{#if wall.length}<div class="wall">{#each wall as p (p.entry.id + p.photo.src)}<a href="#/run/{p.run.id}" aria-label="{p.loose ? 'Near ' : ''}{stName(world, p.run.stations[Math.floor(p.at)])}, {dayMonth(p.entry.date)}"><Snap photo={p.photo} alt="" /></a>{/each}</div>{/if}
<style>
  .say { font-size: clamp(2.1rem, 9.2vw, 2.7rem); line-height: 1.06; font-variant-numeric: tabular-nums }
  .wall { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; margin-top: 1.2rem; border-radius: 26px; overflow: hidden }
  .wall a { overflow: hidden } .wall a:focus-visible { outline-offset: -4px } .wall :global(img), .wall :global(.broken) { aspect-ratio: 1; border-radius: 0; transition: scale .5s var(--spring) } .wall a:hover :global(img) { scale: 1.06 }
</style>
