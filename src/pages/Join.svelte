<script lang="ts">
  import '../lib/ui/ui.css'
  import { SITE } from '../lib/config'
  import type { World } from '../lib/data'
  import { progress } from '../lib/progress'
  import DemoBar from '../lib/ui/DemoBar.svelte'
  import Gpx from '../lib/ui/Gpx.svelte'
  import { cleanName, cleanStretch, lineName, lineStyle, list, longDate, plannedDate, share, stretch } from '../lib/ui/helpers'
  import TubeMap from '../lib/map/TubeMap.svelte'
  import Sheet, { type Inset } from '../lib/ui/Sheet.svelte'
  let { world, id, query }: { world: World; id: string; query: URLSearchParams } = $props()
  const run = $derived(world.run.get(id)), names = $derived(list([...new Set(query.getAll('name').map(cleanName).filter(Boolean))].slice(0, 12))), bit = $derived(run ? cleanStretch(run, query.get('from'), query.get('to')) : [0, 0] as [number, number])
  const line = $derived(run && world.line.get(run.line)!), date = $derived(run && plannedDate(world, run.id))
  const where = $derived(run ? stretch(world, run, ...bit) : '')
  // Only their stretch is coloured in on the map.
  const p = $derived(progress(world.net, { version: 1, planned: [], entries: run ? [{ id: 'invite', runId: run.id, date: '', done: [bit], guests: [], photos: [] }] : [] }))
  const geo = $derived(run && fetch(`geo/${run.id}.json`).then(r => r.ok ? r.json() : null).then(Boolean).catch(() => false))
  let inset = $state<Inset>(), said = $state('')
  async function yes() {
    const r = await share({ text: `I'm in. ${where} on the ${lineName(line!)}${date ? `, ${longDate(date)}` : ''}.` })
    said = r === 'copied' ? 'Copied' : r === 'failed' ? 'Could not copy' : ''
  }
</script>
<svelte:head><title>{run ? `Run a bit of the ${lineName(line!)}` : 'Invitation'} - {SITE.name}</title><meta name="robots" content="noindex" /></svelte:head>
<div class="app"><DemoBar />
  <div class="stage">
    <Sheet bind:inset label="Invitation"><div class="pad">
      {#if run && line}
        <article class="on-line" style={lineStyle(line)}>
          <h1>{names ? `${names}, run` : 'Run'} {where} with us</h1>
          {#if date}<p class="when">{longDate(date)}</p>{/if}
          <div class="row"><button class="btn" onclick={yes}>{said || 'Send a yes'}</button>{#await geo then has}{#if has}<Gpx id={run.id} />{/if}{/await}</div>
        </article>
      {:else}<h1 class="lost">This invitation does not match a run</h1><a class="btn" href="#/">See the map</a>{/if}
    </div></Sheet>
    <div class="map"><TubeMap {world} progress={p} selectedRun={run?.id ?? null} part={bit} {inset} /></div>
  </div></div>
<style>
  .app { position: fixed; inset: 0; height: 100dvh; display: flex; flex-direction: column; overflow: clip } .stage { position: relative; flex: 1; min-height: 0; overflow: clip } .map { position: absolute; inset: 0; z-index: 0 }
  .pad { padding: 1.4rem }
  article { padding: 1.6rem 1.5rem; border-radius: 28px; background: var(--line); color: var(--on-line) }
  h1 { font-size: clamp(2.2rem, 9.6vw, 2.9rem); line-height: 1; letter-spacing: -.035em; font-weight: 680; overflow-wrap: break-word } .lost { margin: .6rem 0 1.4rem }
  .when { margin-top: .9rem; font-size: 1.25rem; font-weight: 500 } .row { margin-top: 1.5rem }
  @media (max-width: 759px) { .pad { padding: .6rem .8rem 1rem } }
</style>
