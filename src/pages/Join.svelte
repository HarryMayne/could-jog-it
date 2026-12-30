<script lang="ts">
  import '../lib/ui/ui.css'
  import { PEOPLE, SITE } from '../lib/config'
  import type { World } from '../lib/data'
  import { progress } from '../lib/progress'
  import DemoBar from '../lib/ui/DemoBar.svelte'
  import Footer from '../lib/ui/Footer.svelte'
  import Gpx from '../lib/ui/Gpx.svelte'
  import { cleanName, cleanStretch, isWhole, lineName, lineStyle, longDate, n1, plannedDate, share, stName, stretch, stretchKm } from '../lib/ui/helpers'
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
        <h1 style={lineStyle(line)}>{name ? `${name}, come` : 'Come'} and run {whole && run.stations.length < 4 ? '' : 'a bit of '}the <span>{lineName(line)}</span></h1>
        <p class="lead">{PEOPLE.join(' and ')} are running every Tube, DLR, Overground and Elizabeth line, with a selfie at every station. They would like you in some of the photos.</p>
        <div class="ask"><h2>{whole ? `All of it, ${where}` : where}</h2><p>About {n1(stretchKm(world, run, ...bit))} km, {bit[1] - bit[0] + 1} stations</p><p>{date ? longDate(date) : 'No date yet, so you can help pick one'}</p></div>
        <div><p>Message {PEOPLE.join(' or ')} to say yes. They will tell you where and when to meet.</p><div class="row"><button class="btn" onclick={yes}>Send a yes</button><span role="status">{said}</span></div></div>
        <section><h2>Your stations</h2><ol style={lineStyle(line)}>{#each run.stations.slice(bit[0], bit[1] + 1) as s}<li>{stName(world, s)}</li>{/each}</ol></section>
        {#await geo then has}{#if has}<section><h2>The route</h2>{#if !whole}<p class="gap">This is the whole run. Join it at {stName(world, run.stations[bit[0]])}.</p>{/if}{#if world.routes[run.id]?.warnings?.length}<ul>{#each world.routes[run.id].warnings as warning}<li>{warning}</li>{/each}</ul>{/if}<Gpx id={run.id} /></section>{/if}{/await}
        <p class="row"><a class="link tap" href="#/run/{run.id}">See the whole run</a><a class="link tap" href="#/">What is this?</a></p>
      {:else}<h1>This invitation does not match a run</h1><p>The link may have been cut short. Ask for it again, or look at the map.</p><a class="btn" href="#/">See the map</a>{/if}
      <Footer />
    </div></Sheet>
    <div class="map"><TubeMap {world} progress={p} selectedRun={run?.id ?? null} {inset} /></div>
  </div></div>
<style>
  .app { position: fixed; inset: 0; height: 100dvh; display: flex; flex-direction: column; overflow: clip } .stage { position: relative; flex: 1; min-height: 0; overflow: clip } .map { position: absolute; inset: 0; z-index: 0 }
  .pad { padding: 1.6rem; display: grid; gap: 1.5rem } .pad > * { min-width: 0 } p { margin: 0 }
  h1 { font-size: clamp(1.9rem, 8.5vw, 2.7rem); overflow-wrap: anywhere } h1 span { background: var(--line); color: var(--on-line); padding: 0 .2em; box-decoration-break: clone; -webkit-box-decoration-break: clone } h2 { font-size: 1.35rem; margin-bottom: .3rem }
  .lead { font-size: 1.05rem } .row { margin-top: .7rem } .gap { margin-bottom: .8rem }
  .ask { position: relative; padding: 1.2rem 1rem .9rem; background: var(--page); rotate: -.6deg } .ask::before { content: ''; position: absolute; top: -10px; left: 24px; width: 70px; height: 21px; rotate: -4deg; background: var(--tape); opacity: .9 }
  ol { list-style: none; margin: 0; padding: 0 0 0 1rem; border-left: 8px solid var(--line) } li { padding: .3rem 0 }
  @media (max-width: 759px) { .pad { padding: .9rem 1.1rem 1rem } }
</style>
