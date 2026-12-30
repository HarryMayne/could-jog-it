<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import type { Run } from '../types'
  import { duration, isWhole, lineName, lineStyle, list, longDate, n1, plannedDate, runName, status, stName, stretch } from './helpers'
  import EmptyStrip from './EmptyStrip.svelte'
  import Gpx from './Gpx.svelte'
  import Invite from './Invite.svelte'
  import PhotoStrips from './PhotoStrips.svelte'
  import RoutePreview from './RoutePreview.svelte'
  import { PEOPLE } from '../config'
  let { world, progress, run }: { world: World; progress: Progress; run: Run } = $props()
  const line = $derived(world.line.get(run.line)!), info = $derived(world.routes[run.id]), s = $derived(status(world, progress, run.id))
  const entries = $derived(world.log.entries.filter(e => e.runId === run.id).sort((a, b) => b.date.localeCompare(a.date)))
  const date = $derived(plannedDate(world, run.id)), next = $derived(date && s !== 'done' && !entries.some(e => e.date >= date) ? date : undefined)
  const geo = $derived(fetch(`geo/${run.id}.json`).then(r => r.ok ? r.json() : null).catch(() => null) as Promise<{ km: number; ascent: number; line: [number, number][] } | null>)
  const visited = $derived(new Set(entries.flatMap(e => e.done.flatMap(([a, b]) => run.stations.slice(Math.min(a, b), Math.max(a, b) + 1)))))
</script>
<article style={lineStyle(line)}>
  <header>
    <p class="line">{lineName(line)}</p>
    <h1 tabindex="-1">{runName(world, run)}</h1>
    {#if info?.title}<p class="title">{info.title}</p>{/if}
  </header>
  <p class="facts"><span><b>{n1(info?.km ?? run.straightKm)}</b> km{#if !info}, station to station{/if}</span>{#if info}<span><b>{Math.round(info.ascent)}</b> m climb</span>{/if}<span><b>{run.stations.length}</b> stations</span></p>
  {#if next}<p class="when">{s === 'part' ? 'The rest is planned for' : 'Planned for'} {longDate(next)}</p>{:else if s === 'part'}<p class="when">Part done, no date for the rest yet</p>{/if}

  {#each entries as e (e.id)}
    <section class="ran">
      <h2>{s !== 'done' || entries.length > 1 ? `Run ${progress.number.get(e.id)}, ` : 'Run on '}{longDate(e.date)}</h2>
      <p>{list([...PEOPLE, ...e.guests.map(g => g.name)])}{#if e.km || e.minutes}{' ran '}{[e.km && `${n1(e.km)} km`, e.minutes && `${e.km ? 'in ' : 'for '}${duration(e.minutes)}`].filter(Boolean).join(' ')}{/if}.{#if !e.done.some(([a, b]) => isWhole(run, a, b))}{' '}They covered {list(e.done.map(([a, b]) => stretch(world, run, a, b)))}.{/if}</p>
      {#each e.guests.filter(g => !isWhole(run, g.from, g.to)) as g}<p class="guest">{g.name} ran {stretch(world, run, g.from, g.to)}.</p>{/each}
      {#if e.photos.length}<PhotoStrips {world} {run} entry={e} note={e.note} />{:else}{#if e.note}<p class="hand note">{e.note}</p>{/if}<p class="quiet">No photos from this one.</p>{/if}
      <a class="link tap" href="#/card/{encodeURIComponent(e.id)}">Make a share image</a>
    </section>
  {/each}

  <section>
    <h2>The route</h2>
    <div class="route">
      <div>{#if info?.blurb}<p>{info.blurb}</p>{/if}
        {#if info?.highlights?.length}<h3>Look out for</h3><ul>{#each info.highlights as h}<li>{h}</li>{/each}</ul>{/if}
        {#if info?.warnings?.length}<h3>Careful</h3><ul>{#each info.warnings as h}<li>{h}</li>{/each}</ul>{/if}</div>
    </div>
    {#await geo}<div class="wait"></div>{:then g}
      {#if g}<RoutePreview {world} {run} route={g.line} /><div class="gpx"><Gpx id={run.id} /></div>{:else}<p>The street route has not been drawn yet. The GPX will be here once it has.</p>{/if}
    {/await}
  </section>
  {#if s !== 'done'}
    <section class="join">{#if !entries.length}<EmptyStrip {world} {run} />{/if}
      <div><h2>{entries.length ? 'Join the rest of it' : 'This strip is empty'}</h2><p>{entries.length ? 'There is still some of this one left to run.' : 'There is room in the photos for one more. Send someone a link to the stretch you want them for.'}</p></div></section>
  {/if}
  <div class="row"><Invite {world} {run} /></div>
  <section>
    <h2>Stations</h2>
    <ol>{#each run.stations as id}<li class:got={visited.has(id)}><a href="#/station/{id}">{stName(world, id)}</a></li>{/each}</ol>
  </section>
</article>
<style>
  article { display: grid; gap: 1.6rem } article > * { min-width: 0 }
  header { border-left: 12px solid var(--line); padding-left: .9rem }
  h1 { font-size: clamp(1.7rem, 7vw, 2.1rem); outline-offset: 6px; overflow-wrap: break-word } h1:focus { outline: none }
  h2 { font-size: 1.35rem; margin-bottom: .5rem } h3 { font-size: 1.02rem; margin: .8rem 0 .2rem }
  p { margin: 0 } .line { color: var(--muted) } .title { margin-top: .3rem }
  .facts { display: flex; flex-wrap: wrap; gap: .2rem 1.4rem } .facts b { font: 400 1.5rem/1 var(--display) }
  .when { font-family: var(--display); margin-top: -.9rem }
  .guest { margin-top: .2rem } .note { margin-top: .8rem; rotate: -1deg; max-width: 24ch; font-size: 1.9rem }
  .route { margin-bottom: 1rem } ul { margin: 0; padding-left: 1.1rem }
  .gpx { margin-top: 1rem } .wait { aspect-ratio: 4/3; background: var(--page); border-radius: 6px }
  .join { display: flex; gap: 1.3rem; align-items: center; padding-top: .6rem }
  ol { list-style: none; margin: 0; padding: 0 }
  li a { display: flex; align-items: center; min-height: 44px; padding-left: 30px; color: inherit; text-decoration: none } li a:hover { text-decoration: underline; text-underline-offset: .2em }
  ol li { position: relative } ol li::before { content: ''; position: absolute; left: 6px; top: 0; bottom: 0; width: 6px; background: var(--unrun) }
  ol li.got::before { background: var(--line) }
  ol li:first-child::before { top: 50% } ol li:last-child::before { bottom: 50% }
  ol li::after { content: ''; position: absolute; left: 2px; top: 50%; width: 14px; height: 14px; margin-top: -7px; box-sizing: border-box; border: 3px solid var(--ink); border-radius: 50%; background: var(--card); pointer-events: none }
</style>
