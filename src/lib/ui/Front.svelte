<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import { untrack } from 'svelte'
  import { drafts, just, waitingRun } from '../upload/outbox.svelte'
  import { today } from '../upload/names'
  import { dayMonth, nextRun, shots, stName } from './helpers'
  import NextCard from './NextCard.svelte'
  import Snap from './Snap.svelte'
  let { world, progress }: { world: World; progress: Progress } = $props()
  const next = $derived(nextRun(world, progress)?.run)
  const done = $derived(world.log.entries.filter(e => world.run.has(e.runId)).sort((a, b) => b.date.localeCompare(a.date)))
  const wall = $derived(done.flatMap(e => shots(world.run.get(e.runId)!, e).reverse()))
  const whole = (km: number) => Math.round(km).toLocaleString('en-GB')
  const latest = (id: string) => done.find(e => e.runId === id)
  // A run just marked as done here stays, with its Undo, until the page is left. So does one with something still to send, and one the other phone marks while it is showing.
  const before = untrack(() => Object.keys(just)), marked = $derived(Object.keys(just).filter(id => !before.includes(id)).at(-1))
  // Photos can be for a run that the other phone has taken back.
  const unsent = $derived(done.find(e => drafts[e.id]?.photos)?.runId ?? Object.values(drafts).find(d => d?.photos && world.run.has(d.run))?.run ?? waitingRun())
  // The day itself is when the selfies get added.
  const bare = $derived(done.find(e => e.date === today() && !e.photos.length && progress.runsDone.has(e.runId))?.runId)
  let shown = $state<string>()
  const recent = (id: string) => Date.now() - Date.parse(latest(id)!.date) < 2 * 86_400_000
  const held = $derived(marked ?? unsent ?? (shown && progress.runsDone.has(shown) && recent(shown) ? shown : bare)), card = $derived(held ? world.run.get(held) : next)
  $effect(() => { const id = card?.id, over = !!id && id === held && progress.runsDone.has(id); untrack(() => { shown = id; if (over && !just[id]) just[id] = { id: latest(id)!.id, quiet: true } }) })
</script>
<h1 class="say" tabindex="-1"><b>{progress.stations.size}</b> of {progress.stationsTotal} stations<br /><b>{whole(progress.kmDone)}</b> of {whole(progress.kmTotal)} km</h1>
{#if card}{#key card.id}<NextCard {world} run={card} done={card.id === held && !!latest(card.id)} fill={!wall.length} />{/key}{/if}
{#if wall.length}<div class="wall">{#each wall as p (p.entry.id + p.photo.src)}<a href="#/run/{p.run.id}" aria-label="{p.loose ? 'Near ' : ''}{stName(world, p.run.stations[Math.floor(p.at)])}, {dayMonth(p.entry.date)}"><Snap photo={p.photo} alt="" /></a>{/each}</div>{/if}
<style>
  .say { font-size: clamp(2.1rem, 9.2vw, 2.7rem); line-height: 1.06; font-variant-numeric: tabular-nums }
  .wall { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; margin-top: 1.2rem; border-radius: 26px; overflow: hidden }
  .wall a { overflow: hidden } .wall a:focus-visible { outline-offset: -4px } .wall :global(img), .wall :global(.broken) { aspect-ratio: 1; border-radius: 0; transition: scale .5s var(--spring) } .wall a:hover :global(img) { scale: 1.06 }
</style>
