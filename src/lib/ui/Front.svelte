<script lang="ts">
  import { SITE } from '../config'
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import { lineColor, lineName, longDate, n1, nextRun, runName, shortDate } from './helpers'
  import EmptyStrip from './EmptyStrip.svelte'
  import Footer from './Footer.svelte'
  import Guests from './Guests.svelte'
  import PhotoStrips from './PhotoStrips.svelte'
  import RunsList from './RunsList.svelte'
  let { world, progress }: { world: World; progress: Progress } = $props()
  const next = $derived(nextRun(world, progress)), runs = $derived([...world.net.runs].sort((a, b) => a.order - b.order))
  const latest = $derived([...world.log.entries].filter(e => world.run.has(e.runId)).sort((a, b) => b.date.localeCompare(a.date))[0])
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' })
  const state = (id: string) => progress.runsDone.has(id) ? 'done' : progress.runsStarted.has(id) ? 'part' : ''
</script>
<header>
  <h1 tabindex="-1">{SITE.name}</h1>
  <p class="tag">{SITE.tagline}</p>
  <p class="score"><span class="big"><b>{progress.kmDone && progress.kmDone < 10 ? n1(progress.kmDone) : Math.round(progress.kmDone)}</b> of {Math.round(progress.kmTotal)} km</span><span><b>{progress.stations.size}</b> of {progress.stationsTotal} stations</span><span><b>{progress.runsDone.size}</b> of {runs.length} runs</span></p>
  <!-- Every run in order, as wide as it is long -->
  <div class="bar" aria-hidden="true">{#each runs as r}<i class={state(r.id)} style="flex-grow:{r.straightKm + 1.5};--line:{lineColor(world.line.get(r.line)!)}"></i>{/each}</div>
</header>
<p class="about">Harry and Hal are running every Tube, DLR, Overground and Elizabeth line, with a selfie at every station. The map fills in as they go.</p>

{#if next}{@const line = world.line.get(next.run.line)!}
  <section class="next"><EmptyStrip {world} run={next.run} />
    <div><h2>{world.log.entries.length ? 'Next up' : 'The first strip'}</h2>
      <p class="name">{runName(world, next.run)}</p><p>{lineName(line)}, {n1(world.routes[next.run.id]?.km ?? next.run.straightKm)} km</p><p>{next.date ? longDate(next.date) : 'No date yet'}</p>
      <a class="btn" href="#/run/{next.run.id}">See the run</a></div></section>
{/if}
<nav aria-label="Sections"><button class="link" onclick={() => jump('runs')}>Runs</button><button class="link" onclick={() => jump('guests')}>Guests</button><a class="link" href="#/poster">Poster</a><a class="link" href="#/add">Add a run</a></nav>
{#if latest}{@const run = world.run.get(latest.runId)!}
  <section><h2>Latest run</h2><p><a class="link" href="#/run/{run.id}">{runName(world, run)}</a>, {shortDate(latest.date)}</p>
    {#if latest.photos.length}<PhotoStrips {world} {run} entry={latest} limit={3} />{/if}</section>
{/if}
<RunsList {world} {progress} />
<Guests {world} inviteTo={next?.run.id} />
<Footer />
<style>
  h1 { font-size: clamp(2.5rem, 11vw, 3.3rem); letter-spacing: -.01em; line-height: 1 } h1:focus { outline: none } h2 { font-size: 1.6rem; margin-bottom: .4rem }
  p { margin: 0 } .tag { margin-top: .35rem; font-size: 1.05rem; line-height: 1.35; text-wrap: balance } .about { margin-top: -.6rem }
  .score { display: flex; flex-wrap: wrap; align-items: baseline; gap: .1rem .9rem; margin-top: .9rem } .score b { font: 400 1.15em/1 var(--display) } .big { font-size: 1.35rem }
  .bar { display: flex; gap: 2px; height: 14px; margin-top: .55rem } .bar i { flex: 1 1 0; background: var(--unrun); position: relative; overflow: hidden } .bar .done { background: var(--line) } .bar .part::after { content: ''; position: absolute; inset: 0 50% 0 0; background: var(--line) }
  nav { display: flex; flex-wrap: wrap; gap: 0 1.3rem; margin: -.8rem 0 } nav > * { display: inline-flex; align-items: center; min-height: 44px; padding: 0; border: 0; background: none; font: 400 1.05rem var(--display); text-decoration: underline; cursor: pointer }
  .next { display: flex; gap: 1.4rem; align-items: center; padding-top: .7rem } .next p { line-height: 1.4 } .name { font: 400 1.15rem/1.25 var(--display) } .next .btn { margin-top: .8rem }
  @media (max-width: 420px) { .score { gap: .1rem .7rem; font-size: .95rem } .big { font-size: 1.25rem } }
</style>
