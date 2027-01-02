<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import { untrack } from 'svelte'
  import { drafts, just, waitingRun } from '../upload/outbox.svelte'
  import { today } from '../upload/names'
  import { dayMonth, nextRun, plannedDate, shots, stName, type Shot } from './helpers'
  import NextCard from './NextCard.svelte'
  import Snap from './Snap.svelte'
  import Viewer from './Viewer.svelte'
  let { world, progress }: { world: World; progress: Progress } = $props()
  const next = $derived(nextRun(world, progress)?.run)
  const done = $derived(world.log.entries.filter(e => world.run.has(e.runId)).sort((a, b) => b.date.localeCompare(a.date)))
  const wall = $derived(done.flatMap(e => shots(world.run.get(e.runId)!, e).reverse()))
  let open = $state<number | null>(null)
  /** One piece for each run, the finished ones first. */
  const pieces = $derived([...world.net.runs].sort((a, b) => progress.place.get(a.id)! - progress.place.get(b.id)!))
  /** Twelfths of the width: four in a row, and what is left over goes first and larger, so the wall is always a full block. */
  const first = (n: number) => [[], n > 1 ? [6, 6, 4, 4, 4] : [12], [6, 6], [4, 4, 4]][n % 4]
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
  /** With no day set for the next run, the newest run's selfies come first. */
  const early = $derived(card && card.id !== held && !plannedDate(world, card.id) ? Math.min(8, wall.filter(p => p.entry === wall[0].entry).length) : 0)
  $effect(() => { const id = card?.id, over = !!id && id === held && progress.runsDone.has(id); untrack(() => { shown = id; if (over && !just[id]) just[id] = { id: latest(id)!.id, quiet: true } }) })
</script>
<h1 class="say" tabindex="-1"><b>{progress.stations.size}</b> of {progress.stationsTotal} stations<br /><b>{whole(progress.kmDone)}</b> of {whole(progress.kmTotal)} km</h1>
<a class="runs" href="#/runs" aria-label="{progress.runsDone.size} of {world.net.runs.length} runs done">{#each pieces as r (r.id)}<i class:on={progress.runsDone.has(r.id)} style="--line:{world.line.get(r.line)!.color}"></i>{/each}</a>
{#if early}{@render block(wall.slice(0, early), 0)}{/if}
{#if card}{#key card.id}<div class:after={early}><NextCard {world} run={card} done={card.id === held && !!latest(card.id)} fill={!wall.length} /></div>{/key}{/if}
{#if wall.length > early}{@render block(wall.slice(early), early)}{/if}
{#snippet block(some: Shot[], from: number)}{@const lead = first(some.length)}<div class="wall" class:top={early && !from}>{#each some as p, n (p.entry.id + p.photo.src)}<button onclick={() => open = from + n} style="grid-column:span {lead[n] ?? 3}" aria-label="Open photo: {p.loose ? 'Near ' : ''}{stName(world, p.run.stations[Math.floor(p.at)])}, {dayMonth(p.entry.date)}"><Snap photo={p.photo} alt="" /></button>{/each}</div>{/snippet}
{#if open !== null}<Viewer {world} shots={wall} start={open} dated onclose={() => open = null} />{/if}
<style>
  .say { font-size: clamp(2.1rem, 9.2vw, 2.6rem); line-height: 1.06; font-variant-numeric: tabular-nums }
  /* As tall as a finger, though what shows is thinner. */
  .runs { display: flex; gap: 2px; margin: -1.1rem 0 0; padding: 17px 0 } .runs i { flex: 1; height: 12px; background: var(--unrun) } .runs .on { background: var(--line) } .runs i:first-child { border-radius: 6px 0 0 6px } .runs i:last-child { border-radius: 0 6px 6px 0 }
  .after { margin-top: 1.2rem }
  .wall { display: grid; grid-template-columns: repeat(12, 1fr); gap: 3px; margin-top: 1.2rem; border-radius: 26px; overflow: hidden } .top { margin-top: 0 }
  .wall button { min-width: 0; padding: 0; border: 0; background: none; overflow: hidden; cursor: zoom-in } .wall button:focus-visible { outline-offset: -4px } .wall :global(img), .wall :global(.broken) { aspect-ratio: 1; border-radius: 0; transition: scale .5s var(--spring) } .wall button:hover :global(img) { scale: 1.06 }
  /* Beside the map, a little shorter, so the buttons of the card below are on the screen. */
  @media (min-width: 760px) { .top :global(img), .top :global(.broken) { aspect-ratio: 1.22 } }
</style>
