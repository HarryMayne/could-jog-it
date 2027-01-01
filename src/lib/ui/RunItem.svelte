<script lang="ts">
  // One run in a list. It opens in place: grey row to line-coloured card and back.
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import type { Run } from '../types'
  import { covered, dayMonth, lineName, lineStyle, nextRun, plannedDate, runKm, runName, shots, spread, status } from './helpers'
  import Done from '../upload/Done.svelte'
  import Snap from './Snap.svelte'
  let { world, progress, run, open, photos = false, ontoggle }: { world: World; progress: Progress; run: Run; open: boolean; photos?: boolean; /** Given what was tapped. */ ontoggle: (el: Element) => void } = $props()
  const line = $derived(world.line.get(run.line)!), s = $derived(status(world, progress, run.id)), entries = $derived(world.log.entries.filter(e => e.runId === run.id).sort((a, b) => a.date.localeCompare(b.date)))
  const been = $derived(covered(run, entries)), n = $derived(run.stations.length), part = $derived(s === 'part' ? [...run.stations.keys()].slice(1).filter(i => been.has(i) && been.has(i - 1)).length / (n - 1) : 0)
  const pics = $derived(photos ? spread(entries.flatMap(e => shots(run, e)), 8) : [])
  const date = $derived(s === 'done' ? entries.at(-1)!.date : plannedDate(world, run.id)), next = $derived(nextRun(world, progress)?.run.id === run.id)
  const when = $derived(next ? `Next run${date ? `, ${dayMonth(date)}` : ''}` : !date ? '' : s === 'done' ? `Done, ${dayMonth(date)}` : `Planned for ${dayMonth(date)}`)
  // What is inside stays until the fold has shut, or the list would jump by its height.
  let inside = $state(false)
  $effect.pre(() => { if (open) { inside = true; return } const t = setTimeout(() => inside = false, 420); return () => clearTimeout(t) })
</script>
<div class="item" class:open class:done={s === 'done'} class:part={part > 0} style="{lineStyle(line)};--part:{part * 100}%">
  <button aria-expanded={open} onclick={e => ontoggle(e.currentTarget)}>
    <b class="key"><span class="sr">Run </span>{progress.place.get(run.id)}</b>
    <span class="title"><!-- Always there when open, so marking the run as done moves nothing. --><span class="fold" aria-hidden={!when}><span>{when || `Run ${progress.place.get(run.id)}`}</span></span><strong>{runName(world, run)}</strong><span class="sr">, {lineName(line)}{s === 'done' ? ', done' : s === 'part' ? ', part done' : ''}</span></span>
    <span class="km">{runKm(world, run)} km</span>
  </button>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  {#if pics.length}<div class="pics" aria-hidden="true" onclick={e => { if (!open) ontoggle(e.currentTarget) }}>{#each pics as p (p.photo.src)}<Snap photo={p.photo} alt="" />{/each}</div>{/if}
  <div class="fold" inert={!open}><div class="more">
    <div class="track" aria-hidden="true">{#each run.stations as _, i}<i class:end={i === 0 || i === n - 1} class:been={s === 'done' || !entries.length || been.has(i)}></i>{/each}</div>
    {#if open || inside}<div class="acts on-line"><Done {world} {run} more="#/run/{run.id}" card gpx /></div>{/if}
  </div></div>
</div>
<style>
  .item { --bg: var(--soft); --fg: var(--ink); border-radius: var(--r-start, 0) var(--r-start, 0) var(--r-end, 0) var(--r-end, 0); background: var(--bg); color: var(--fg); overflow: clip; transition: background .3s, color .2s }
  .done, .open { --bg: var(--line); --fg: var(--on-line) }
  /* Part done: the row is filled as far as they have got. */
  .part:not(.open) { background: var(--soft); background: linear-gradient(90deg, color-mix(in oklab, var(--line) 34%, var(--soft)) var(--part), var(--soft) var(--part)) }
  button { display: grid; grid-template-columns: 32px 1fr auto; gap: .8rem; align-items: center; width: 100%; min-height: 54px; padding: .7rem 1.2rem; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; border-radius: 26px; transition: padding .4s var(--spring), grid-template-columns .4s var(--spring), gap .4s var(--spring) } button:focus-visible { outline-offset: -5px }
  .key { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: var(--line); color: var(--on-line); font-size: 1rem; font-weight: 650; line-height: 1; font-variant-numeric: tabular-nums; transition: opacity .2s, scale .3s; justify-self: center } .done .key { background: var(--on-line); color: var(--line) }
  strong { display: block; font-size: 1rem; font-weight: 500; line-height: 1.2; text-wrap: balance; transition: font-size .4s var(--spring) } .done strong { font-weight: 650 }
  .km { font-variant-numeric: tabular-nums; white-space: nowrap }
  .open button { grid-template-columns: 0 1fr auto; gap: 0 .6rem; padding: 1.25rem 1.4rem .4rem .8rem; align-items: end } .open .key { opacity: 0; scale: 0; width: 0 } .open strong { font-size: 1.6rem; font-weight: 680; line-height: 1.1; letter-spacing: -.02em }
  .open .km { font-weight: 500; line-height: 1.75rem }
  .fold { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .4s var(--spring) } .fold > * { min-height: 0; overflow: clip; opacity: 0; transition: opacity .25s } .open .fold { grid-template-rows: 1fr } .open .fold > * { opacity: 1 }
  .title .fold > * { font-weight: 500; line-height: 1.6 }
  .more { padding: 0 1.1rem } .acts { margin: 0 -.1rem; padding-bottom: 1.1rem }
  .track { display: flex; justify-content: space-between; align-items: center; height: 16px; margin: .8rem .3rem 1.1rem; background: linear-gradient(currentColor, currentColor) 50% / calc(100% - 20px) 5px no-repeat }
  .track i { width: 5px; height: 11px; border-radius: 2px; background: currentColor } .track .end { width: 16px; height: 16px; border: 4px solid; border-radius: 50%; background: var(--line) } .track i:not(.been) { opacity: 1; background: var(--line); height: 5px; width: 3px } .track .end:not(.been) { width: 16px; height: 16px }
  .item:not(.open) .pics { cursor: pointer } .pics { display: flex; gap: 3px; padding: 0 1.2rem .9rem } .pics :global(img), .pics :global(.broken) { width: 100%; aspect-ratio: 1; border-radius: 9px; font-size: 0 } .pics > :global(*) { flex: 0 1 44px; min-width: 0 }
  @media (max-width: 759px) { button { padding-inline: 1rem } }
</style>
