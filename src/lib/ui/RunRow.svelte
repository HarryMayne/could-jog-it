<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import type { Run } from '../types'
  import { covered, dayMonth, lineName, lineStyle, plannedDate, runKm, runName, shots, spread, status } from './helpers'
  import Snap from './Snap.svelte'
  let { world, progress, run, dots = false }: { world: World; progress: Progress; run: Run; dots?: boolean } = $props()
  const line = $derived(world.line.get(run.line)!), s = $derived(status(world, progress, run.id)), entries = $derived(world.log.entries.filter(e => e.runId === run.id))
  const been = $derived(covered(run, entries)), pics = $derived(dots ? spread(entries.flatMap(e => shots(run, e)), 8) : [])
  const date = $derived(s === 'planned' ? plannedDate(world, run.id) : undefined)
</script>
<a href="#/run/{run.id}" class:done={s === 'done'} class:dots style={lineStyle(line)}>
  <i class="key" aria-hidden="true"></i>
  <strong>{runName(world, run)}<span class="sr">, {lineName(line)}{s === 'done' ? ', done' : s === 'part' ? ', part done' : ''}</span></strong>
  <span class="km">{date && dots ? dayMonth(date) : `${runKm(world, run)} km`}</span>
  {#if dots}<span class="stops" aria-hidden="true">{#if s === 'done' && pics.length}{#each pics as p}<span class="pic"><Snap photo={p.photo} alt="" /></span>{/each}{:else}{#each run.stations as _, i}<i class:been={been.has(i)}></i>{/each}{/if}</span>{/if}
</a>
<style>
  a { display: grid; grid-template-columns: 14px 1fr auto; gap: .8rem; align-items: center; min-height: 54px; padding: .7rem 1.2rem; border-radius: var(--r-start, var(--r, 8px)) var(--r-start, var(--r, 8px)) var(--r-end, var(--r, 8px)) var(--r-end, var(--r, 8px)); background: var(--soft); color: inherit; text-decoration: none; transition: scale .3s var(--spring) }
  a:active { scale: .985 }
  strong { font-weight: 500; line-height: 1.2 } .done strong { font-weight: 650 }
  .km { font-variant-numeric: tabular-nums; white-space: nowrap }
  .key { width: 14px; height: 14px; border-radius: 50%; background: var(--line) }
  .done { background: var(--line); color: var(--on-line) } .done .key { background: var(--on-line) }
  .dots { grid-template-columns: 300px 78px 1fr } .dots .key { display: none } .dots .km { text-align: right }
  .stops { display: flex; flex-wrap: wrap; gap: 3px; padding-left: .6rem } .stops i { width: 13px; height: 13px; border-radius: 50%; background: color-mix(in oklab, var(--line) 34%, var(--page)) } .stops .been { background: var(--line) } .done .stops i { background: var(--on-line) }
  .pic { width: 40px; height: 40px; border-radius: 10px; overflow: hidden } .pic :global(img), .pic :global(.broken) { height: 40px; aspect-ratio: 1; border-radius: 0; font-size: 0 }
  @media (max-width: 759px) { .dots { grid-template-columns: 1fr auto; row-gap: .6rem } .stops { grid-column: 1 / -1; padding: 0 } a { padding-inline: 1rem } }
</style>
