<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import { untrack } from 'svelte'
  import { marked } from '../upload/Done.svelte'
  import { dayMonth, nextRun, shots, stName } from './helpers'
  import RunList from './RunList.svelte'
  import Snap from './Snap.svelte'
  let { world, progress, picked = $bindable(null) }: { world: World; progress: Progress; picked?: string | null } = $props()
  const next = $derived(nextRun(world, progress)?.run)
  const done = $derived(world.log.entries.filter(e => world.run.has(e.runId)).sort((a, b) => b.date.localeCompare(a.date)))
  const wall = $derived(done.flatMap(e => shots(world.run.get(e.runId)!, e).reverse()))
  const due = $derived([...next ? [next] : [], ...[...world.net.runs].sort((a, b) => a.order - b.order).filter(r => r.id !== next?.id && !progress.runsDone.has(r.id))].slice(0, wall.length ? 4 : 7))
  // A run just marked as done here keeps its place, open, until another is opened or the page is left.
  let seen = $state(untrack(marked)), was: string[] = []
  const held = $derived(marked().filter(id => !seen.includes(id)).at(-1))
  $effect(() => { if (held && picked && picked !== held) seen = [...seen, held] })
  const soon = $derived.by(() => { const k = held && (!picked || picked === held) && !due.some(r => r.id === held) ? world.run.get(held) : undefined; return k ? due.toSpliced(Math.max(0, untrack(() => was.indexOf(k.id))), 0, k) : due })
  $effect(() => { was = soon.map(r => r.id) })
</script>
<h1 class="say" tabindex="-1"><b>{progress.stations.size}</b> of {progress.stationsTotal} stations</h1>
<RunList {world} {progress} runs={soon} first={held ?? next?.id} bind:picked />
{#if wall.length}<div class="wall">{#each wall as p (p.entry.id + p.photo.src)}<a href="#/run/{p.run.id}" aria-label="{p.loose ? 'Near ' : ''}{stName(world, p.run.stations[Math.floor(p.at)])}, {dayMonth(p.entry.date)}"><Snap photo={p.photo} alt="" /></a>{/each}</div>{/if}
<style>
  .wall { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; margin-top: 1.2rem; border-radius: 26px; overflow: hidden }
  .wall a { overflow: hidden } .wall a:focus-visible { outline-offset: -4px } .wall :global(img), .wall :global(.broken) { aspect-ratio: 1; border-radius: 0; transition: scale .5s var(--spring) } .wall a:hover :global(img) { scale: 1.06 }
</style>
