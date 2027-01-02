<script lang="ts">
  import { pathOf, ranOf, wayOf, type World } from '../data'
  import type { Progress } from '../progress'
  import type { Entry, Run } from '../types'
  import { allDay, covered, duration, isWhole, lineName, lineStyle, list, longDate, n1, plannedDate, runKm, runName, shots, status, stName, stretch } from './helpers'
  import Done from '../upload/Done.svelte'
  import Coming from './Coming.svelte'
  import CardButton from './CardButton.svelte'
  import Gpx from './Gpx.svelte'
  import RoutePreview from './RoutePreview.svelte'
  import Snap from './Snap.svelte'
  import Viewer from './Viewer.svelte'
  let { world, progress, run, back, inviting = false }: { world: World; progress: Progress; run: Run; back: string; inviting?: boolean } = $props()
  const line = $derived(world.line.get(run.line)!), info = $derived(world.routes[run.id]), s = $derived(status(world, progress, run.id))
  const entries = $derived(world.log.entries.filter(e => e.runId === run.id).sort((a, b) => a.date.localeCompare(b.date)))
  const date = $derived(plannedDate(world, run.id)), next = $derived(date && s !== 'done' && !entries.some(e => e.date >= date) ? date : undefined)
  const geo = $derived(wayOf(world, run).catch(() => null)), ran = $derived(ranOf(world, run))
  /** What was typed in, or else what the watch said. */
  const went = (e: Entry) => e.km ?? (ran?.entry.id === e.id ? ran.km : undefined)
  const been = $derived(covered(run, entries)), pics = $derived(entries.flatMap(e => shots(run, e)))
  const place = (p: { at: number; loose: boolean }) => (p.loose ? 'Near ' : '') + stName(world, run.stations[Math.floor(p.at)])
  /** A number stays on the same line as its unit. */
  const whole = (t: string) => t.replaceAll(' ', '\u00a0')
  let open = $state<number | null>(null)
</script>
<article style={lineStyle(line)}>
  <header class="on-line">
    <div class="ends"><a class="btn plain" href={back}>Close</a><CardButton {world} {run} /></div>
    <h1 tabindex="-1">{runName(world, run)}</h1>
    <p>{whole(`Run ${progress.place.get(run.id)}`)}, {lineName(line)}, {whole(`${runKm(world, run)} km`)}, {whole(`${run.stations.length} stations`)}</p>
    {#each entries as e (e.id)}<p><b>{longDate(e.date)}</b>{went(e) || e.minutes ? `, ${[went(e) && whole(`${n1(went(e)!)} km`), e.minutes && `${went(e) ? 'in ' : ''}${whole(duration(e.minutes))}`].filter(Boolean).join(' ')}` : ''}{#if e.done.length && !e.done.some(([a, b]) => isWhole(run, a, b))}, {list(e.done.map(([a, b]) => stretch(world, run, a, b)))}{/if}{#if e.guests.length}, with {list(e.guests.map(g => allDay(e, g) ? g.name : `${g.name} from ${stretch(world, run, g.from, g.to)}`))}{/if}</p>{/each}
    {#if next}<p>Planned for <b>{longDate(next)}</b></p>{:else if !entries.length}<!-- Room for its date, so marking it as done moves nothing. --><p aria-hidden="true">&nbsp;</p>{/if}
  </header>
  <div class="mark"><Done {world} {run} /></div>
  {#await geo}<div class="row do" style="height:48px"></div>{:then g}{#if g}<div class="row do"><Gpx id={pathOf(world, run)} /></div>{/if}{/await}
  {#if s !== 'done'}<div class="who"><Coming {world} {run} start={inviting} parts /></div>{/if}
  {#if s !== 'done' && info?.warnings?.length}<ul>{#each info.warnings as w}<li>{w}</li>{/each}</ul>{/if}
  {#if s !== 'done'}{@render route()}{/if}
  {#each entries as e (e.id)}{#if e.note}<p class="note">{e.note}</p>{/if}{/each}
  {#if pics.length}
    <ol class="grid">{#each pics as p, n}<li><Snap photo={p.photo} alt={place(p)} onopen={() => open = n} />{#if !p.loose || p.photo.caption}<span>{#if !p.loose}<b>{place(p)}</b>{#if p.photo.caption}<br />{/if}{/if}{p.photo.caption}</span>{/if}</li>{/each}</ol>
  {/if}
  {#if !pics.length || s !== 'done'}
    <ol class="stops">{#each run.stations as id, i}<li class:on={been.has(i) && been.has(i + 1)} class:been={been.has(i)}><a href="#/station/{id}">{stName(world, id)}</a></li>{/each}</ol>
  {/if}
  {#if s === 'done'}{@render route()}{/if}
</article>
{#snippet route()}{#await geo then g}{#if g}<div class="route"><RoutePreview {world} {run} route={g.line} shots={ran && shots(run, ran.entry)} /></div>{/if}{/await}{/snippet}
{#if open !== null}<Viewer {world} shots={pics} start={open} onclose={() => open = null} />{/if}
<style>
  header { padding: 1rem 1.2rem 1.4rem 1.4rem; border-radius: 28px; background: var(--line); color: var(--on-line) }
  .ends { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .5rem; margin-left: -.35rem }
  h1 { margin: 1.4rem 0 .6rem; font-size: clamp(1.9rem, 8.4vw, 2.5rem); line-height: 1; letter-spacing: -.03em; font-weight: 680; overflow-wrap: break-word } h1:focus { outline: none }
  header p { overflow-wrap: anywhere } header p + p { margin-top: .25rem } .note { white-space: pre-line; overflow-wrap: anywhere; margin-top: 1.2rem; font-size: 1.3rem; line-height: 1.25 } .mark { margin-top: .8rem } .do { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; margin-top: .5rem } .do > :global(.btn) { min-width: 0; padding-inline: .3rem } .do > :global(:only-child) { grid-column: 1 / -1 } .mark:has(:global(.came)) + .do { margin-top: 1.3rem } .who { margin-top: 1.4rem }
  ol { list-style: none; margin: 1.4rem 0 1.8rem; padding: 0 }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.2rem .7rem } .grid span { display: block; margin-top: .4rem; line-height: 1.25 }
  .grid li:first-child:nth-last-child(odd) { grid-column: 1 / -1 } /* never one alone beside a gap */
  .grid :global(img), .grid :global(.broken) { aspect-ratio: 1; border-radius: 22px }
  .stops li { position: relative; padding-left: 40px }
  .stops li::before { content: ''; position: absolute; left: 8px; top: 50%; height: 100%; width: 8px; background: var(--unrun); background: color-mix(in oklab, var(--line) 34%, var(--page)) } .stops .on::before { background: var(--line) } .stops li:last-child::before { display: none }
  .stops li::after { content: ''; position: absolute; left: 0; top: 50%; width: 24px; height: 24px; margin-top: -12px; border: 5px solid var(--ink); border-radius: 50%; background: var(--page) } .stops .been::after { background: var(--line) }
  .stops a { display: flex; align-items: center; min-height: 46px; color: inherit; font-size: 1.15rem; font-weight: 500; line-height: 1.15; text-decoration: none }
  .route { margin-top: .8rem; border-radius: 24px; overflow: hidden; background: var(--soft) }
  ul { margin: 1.4rem 0 0; padding-left: 1.2rem } ul li + li { margin-top: .4rem }
</style>
