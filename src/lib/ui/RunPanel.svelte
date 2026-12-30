<script lang="ts">
  import { untrack } from 'svelte'
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import type { Run } from '../types'
  import { covered, duration, isWhole, lineName, lineStyle, list, longDate, n1, plannedDate, runKm, runName, shots, status, stName, stretch } from './helpers'
  import Gpx from './Gpx.svelte'
  import Invite from './Invite.svelte'
  import RoutePreview from './RoutePreview.svelte'
  import Snap from './Snap.svelte'
  import Viewer from './Viewer.svelte'
  let { world, progress, run, back, scroller, inviting = false, onat }: { world: World; progress: Progress; run: Run; back: string; scroller?: HTMLElement; inviting?: boolean; onat: (at: number | null) => void } = $props()
  const line = $derived(world.line.get(run.line)!), info = $derived(world.routes[run.id]), s = $derived(status(world, progress, run.id))
  const entries = $derived(world.log.entries.filter(e => e.runId === run.id).sort((a, b) => a.date.localeCompare(b.date)))
  const date = $derived(plannedDate(world, run.id)), next = $derived(date && s !== 'done' && !entries.some(e => e.date >= date) ? date : undefined)
  const geo = $derived(fetch(`geo/${run.id}.json`).then(r => r.ok ? r.json() : null).catch(() => null) as Promise<{ line: [number, number][] } | null>)
  const been = $derived(covered(run, entries)), pics = $derived(entries.flatMap(e => shots(run, e)))
  const place = (p: { at: number; loose: boolean }) => (p.loose ? 'Near ' : '') + stName(world, run.stations[Math.floor(p.at)])
  let open = $state<number | null>(null), here = $state<number | null>(null), stops: HTMLElement | undefined = $state(), line2: HTMLElement | undefined = $state()

  // Reading down the photos, or the stations if there are none, walks the map along the line.
  $effect(() => {
    const el = scroller, ol = stops ?? line2; if (!el || !ol) return
    let raf = 0
    const look = () => {
      raf = 0
      const box = el.getBoundingClientRect(), low = Math.min(box.bottom, innerHeight), y = box.top + (low - box.top) * .42, r = ol.getBoundingClientRect()
      let now: number | null = null
      if (el.scrollTop > 30 && r.top < y && r.bottom > box.top + 60) { let best = 1e9; [...ol.children].forEach((li, i) => { const q = li.getBoundingClientRect(), d = Math.max(q.top - y, y - q.bottom, 0); if (d < best) { best = d; now = +((li as HTMLElement).dataset.at ?? i) } }) }
      if (now !== untrack(() => here)) { here = now; onat(now) }
    }
    const on = () => { raf ||= requestAnimationFrame(look) }
    el.addEventListener('scroll', on, { passive: true })
    return () => { el.removeEventListener('scroll', on); cancelAnimationFrame(raf) }
  })
</script>
<article style={lineStyle(line)}>
  <header class="on-line">
    <div class="ends"><a class="btn plain" href={back}>Close</a>{#if entries.length}<a class="btn plain" href="#/card/{encodeURIComponent(entries.at(-1)!.id)}">Share</a>{/if}</div>
    <h1 tabindex="-1">{runName(world, run)}</h1>
    <p>{lineName(line)}, {runKm(world, run)} km, {run.stations.length} stations</p>
    {#each entries as e (e.id)}<p><b>{longDate(e.date)}</b>{e.km || e.minutes ? `, ${[e.km && `${n1(e.km)} km`, e.minutes && `${e.km ? 'in ' : ''}${duration(e.minutes)}`].filter(Boolean).join(' ')}` : ''}{#if !e.done.some(([a, b]) => isWhole(run, a, b))}, {list(e.done.map(([a, b]) => stretch(world, run, a, b)))}{/if}{#if e.guests.length}, with {list(e.guests.map(g => isWhole(run, g.from, g.to) ? g.name : `${g.name} from ${stretch(world, run, g.from, g.to)}`))}{/if}</p>{/each}
    {#if next}<p>{entries.length ? 'Next, ' : ''}<b>{longDate(next)}</b></p>{/if}
  </header>
  {#await geo then g}{#if g || s !== 'done'}<div class="row do">{#if g}<Gpx id={run.id} />{/if}{#if s !== 'done'}<Invite {world} {run} start={inviting} />{/if}</div>{/if}{/await}
  {#each entries as e (e.id)}{#if e.note}<p class="note">{e.note}</p>{/if}{/each}
  {#if pics.length}
    <ol class="grid" bind:this={stops}>{#each pics as p, n}<li data-at={Math.floor(p.at)} class:here={here === Math.floor(p.at)}><Snap photo={p.photo} alt={place(p)} onopen={() => open = n} /><span><b>{place(p)}</b>{#if p.photo.caption}<br />{p.photo.caption}{/if}</span></li>{/each}</ol>
  {/if}
  {#if !pics.length || s !== 'done'}
    <ol class="stops" bind:this={line2}>{#each run.stations as id, i}<li class:on={been.has(i) && been.has(i + 1)} class:been={been.has(i)}><a href="#/station/{id}">{stName(world, id)}</a></li>{/each}</ol>
  {/if}
  {#await geo then g}{#if g}<div class="route"><RoutePreview {world} {run} route={g.line} /></div>{/if}{/await}
  {#if info?.warnings?.length}<ul>{#each info.warnings as w}<li>{w}</li>{/each}</ul>{/if}
</article>
{#if open !== null}<Viewer {world} shots={pics} start={open} onclose={() => open = null} />{/if}
<style>
  header { padding: 1rem 1.2rem 1.4rem 1.4rem; border-radius: 28px; background: var(--line); color: var(--on-line) }
  .ends { display: flex; justify-content: space-between; gap: .5rem; margin-left: -.35rem }
  h1 { margin: 1.4rem 0 .6rem; font-size: clamp(1.9rem, 8.4vw, 2.5rem); line-height: 1; letter-spacing: -.03em; font-weight: 680; overflow-wrap: break-word } h1:focus { outline: none }
  header p + p { margin-top: .25rem } .note { margin-top: 1.2rem; font-size: 1.3rem; line-height: 1.25 } .do { margin-top: .8rem } @media (max-width: 420px) { .do > :global(.btn) { padding-inline: 1.15rem } }
  ol { list-style: none; margin: 1.4rem 0 1.8rem; padding: 0 }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.2rem .7rem } .grid span { display: block; margin-top: .4rem; line-height: 1.25 }
  .grid :global(img), .grid :global(.broken) { aspect-ratio: 1; border-radius: 22px } .grid :global(img) { transition: box-shadow .25s } .grid .here :global(img) { box-shadow: 0 0 0 2px var(--page), 0 0 0 5px var(--line) }
  .stops li { position: relative; padding-left: 40px }
  .stops li::before { content: ''; position: absolute; left: 8px; top: 50%; height: 100%; width: 8px; background: color-mix(in oklab, var(--line) 34%, var(--page)) } .stops .on::before { background: var(--line) } .stops li:last-child::before { display: none }
  .stops li::after { content: ''; position: absolute; left: 0; top: 50%; width: 24px; height: 24px; margin-top: -12px; border: 5px solid var(--ink); border-radius: 50%; background: var(--page) } .stops .been::after { background: var(--line) }
  .stops a { display: flex; align-items: center; min-height: 46px; color: inherit; font-size: 1.15rem; font-weight: 500; line-height: 1.15; text-decoration: none }
  .route { border-radius: 24px; overflow: hidden; background: var(--soft) }
  ul { margin: 1.4rem 0 0; padding-left: 1.2rem } ul li + li { margin-top: .4rem }
</style>
