<script lang="ts">
  import '../lib/ui/ui.css'
  import { SITE } from '../lib/config'
  import type { World } from '../lib/data'
  import { progress } from '../lib/progress'
  import DemoBar from '../lib/ui/DemoBar.svelte'
  import Footer from '../lib/ui/Footer.svelte'
  import Gpx from '../lib/ui/Gpx.svelte'
  import { cleanName, cleanStretch, isWhole, lineName, lineStyle, longDate, n1, plannedDate, runName, share, stName, stretch, stretchKm } from '../lib/ui/helpers'
  import TubeMap from '../lib/map/TubeMap.svelte'
  import Sheet, { type Inset } from '../lib/ui/Sheet.svelte'
  let { world, id, query }: { world: World; id: string; query: URLSearchParams } = $props()
  const run = $derived(world.run.get(id)), name = $derived(cleanName(query.get('name'))), bit = $derived(run ? cleanStretch(run, query.get('from'), query.get('to')) : [0, 0] as [number, number])
  const line = $derived(run && world.line.get(run.line)!), whole = $derived(!!run && isWhole(run, ...bit)), date = $derived(run && plannedDate(world, run.id))
  const where = $derived(run ? stretch(world, run, ...bit) : '')
  // Only their stretch is coloured in on the map.
  const p = $derived(progress(world.net, { version: 1, planned: [], entries: run ? [{ id: 'invite', runId: run.id, date: '', done: [bit], guests: [], photos: [] }] : [] }))
  const geo = $derived(run && fetch(`geo/${run.id}.json`).then(r => r.ok ? r.json() : null).then(Boolean).catch(() => false))
  let inset = $state<Inset>(), said = $state('')
  async function yes() {
    const r = await share({ text: `I'm in. ${where} on the ${lineName(line!)}${date ? `, ${longDate(date)}` : ''}.` })
    said = r === 'copied' ? 'Copied. Paste it to Harry or Hal.' : r === 'failed' ? 'That did not work here. A normal message is fine.' : ''
  }
</script>
<svelte:head><title>{run ? `Run a bit of the ${lineName(line!)}` : 'Invitation'} - {SITE.name}</title><meta name="robots" content="noindex" /></svelte:head>
<div class="app"><DemoBar />
  <div class="stage">
    <Sheet bind:inset label="Invitation"><div class="pad">
      {#if run && line}
        <article class="on-line" style={lineStyle(line)}>
          <h1>{name ? `${name}, run` : 'Run'} {where} with us</h1>
          <p class="facts"><b>{date ? longDate(date) : 'No date yet'}</b><br />{lineName(line)}, about {n1(stretchKm(world, run, ...bit))} km</p>
          <button class="btn yes" onclick={yes}>Send a yes</button>
          <p class="said" role="status">{said}</p>
          <ol>{#each run.stations.slice(bit[0], bit[1] + 1) as s}<li>{stName(world, s)}</li>{/each}</ol>
          {#await geo then has}{#if has}<Gpx id={run.id} />{#if !whole}<p class="covers">The file covers all of {runName(world, run)}.</p>{/if}{#if world.routes[run.id]?.warnings?.length}<ul>{#each world.routes[run.id].warnings as warning}<li>{warning}</li>{/each}</ul>{/if}{/if}{/await}
        </article>
        <p class="row"><a class="btn plain" href="#/run/{run.id}">{whole ? 'See the run' : 'See the whole run'}</a><a class="btn plain" href="#/">See the map</a></p>
      {:else}<h1 class="lost">This invitation does not match a run</h1><a class="btn" href="#/">See the map</a>{/if}
      <Footer />
    </div></Sheet>
    <div class="map"><TubeMap {world} progress={p} selectedRun={run?.id ?? null} part={bit} {inset} /></div>
  </div></div>
<style>
  .app { position: fixed; inset: 0; height: 100dvh; display: flex; flex-direction: column; overflow: clip } .stage { position: relative; flex: 1; min-height: 0; overflow: clip } .map { position: absolute; inset: 0; z-index: 0 }
  .pad { padding: 1.4rem }
  article { padding: 1.6rem 1.5rem; border-radius: 28px; background: var(--line); color: var(--on-line) }
  h1 { font-size: clamp(2.2rem, 9.6vw, 2.9rem); line-height: 1; letter-spacing: -.035em; font-weight: 680; overflow-wrap: break-word } .lost { margin: .6rem 0 1.4rem }
  .facts { margin: 1.1rem 0 1.3rem; font-size: 1.15rem }
  .yes { width: 100%; min-height: 56px; font-size: 1.15rem }
  .said { margin-top: .7rem; font-weight: 500 } .said:empty { display: none }
  ol { list-style: none; margin: 1.7rem 0 1.2rem; padding: 0 }
  ol li { position: relative; display: flex; align-items: center; min-height: 44px; padding-left: 40px; font-size: 1.25rem; font-weight: 600; line-height: 1.15 }
  ol li::before { content: ''; position: absolute; left: 8px; top: 50%; height: 100%; width: 8px; background: var(--on-line) } ol li:last-child::before { display: none }
  ol li::after { content: ''; position: absolute; left: 0; top: calc(50% - 12px); width: 24px; height: 24px; border: 5px solid var(--on-line); border-radius: 50%; background: var(--line) }
  .covers { margin-top: .8rem } ul { margin: .8rem 0 0; padding-left: 1.2rem } ul li + li { margin-top: .4rem }
  .row { margin-top: 1.2rem }
  @media (max-width: 759px) { .pad { padding: .6rem .8rem 1rem } }
</style>
