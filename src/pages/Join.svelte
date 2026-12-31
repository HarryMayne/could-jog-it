<script lang="ts">
  import '../lib/ui/ui.css'
  import { PEOPLE, SITE } from '../lib/config'
  import type { World } from '../lib/data'
  import { progress } from '../lib/progress'
  import DemoBar from '../lib/ui/DemoBar.svelte'
  import { cleanName, cleanStretch, lineName, lineStyle, list, longDate, n1, plannedDate, share, stretch, stretchKm } from '../lib/ui/helpers'
  import TubeMap from '../lib/map/TubeMap.svelte'
  import { board, sameName } from '../lib/people'
  import Portrait from '../lib/ui/Portrait.svelte'
  import RoutePreview from '../lib/ui/RoutePreview.svelte'
  import Sheet, { type Inset } from '../lib/ui/Sheet.svelte'
  let { world, id, query }: { world: World; id: string; query: URLSearchParams } = $props()
  const run = $derived(world.run.get(id)), invited = $derived([...new Set(query.getAll('name').map(cleanName).filter(Boolean))].slice(0, 12)), names = $derived(list(invited)), bit = $derived(run ? cleanStretch(run, query.get('from'), query.get('to')) : [0, 0] as [number, number])
  const line = $derived(run && world.line.get(run.line)!), date = $derived(run && plannedDate(world, run.id))
  const where = $derived(run ? stretch(world, run, ...bit) : '')
  // Only their stretch is coloured in on the map.
  const p = $derived(progress(world.net, { version: 1, planned: [], entries: run ? [{ id: 'invite', runId: run.id, date: '', done: [bit], guests: [], photos: [] }] : [] }))
  const geo = $derived(run && fetch(`geo/${run.id}.json`).then(r => r.ok ? r.json() : null).catch(() => null) as Promise<{ line: [number, number][] } | null>)
  const faces = $derived(board(world.log, world.run)), who = $derived([...PEOPLE, ...invited].filter((n, i, all) => all.findIndex(x => sameName(x, n)) === i).map(n => faces.find(f => sameName(f.name, n)) ?? { name: n, photo: undefined }))
  let inset = $state<Inset>(), said = $state('')
  async function yes() {
    const r = await share({ text: `I'm in. ${where} on the ${lineName(line!)}${date ? `, ${longDate(date)}` : ''}.` })
    said = r === 'copied' ? 'Copied' : r === 'failed' ? 'Could not copy' : ''
  }
</script>
<svelte:window onscroll={() => { if (scrollY) scrollTo(0, 0) }} />
<svelte:head><title>{run ? `Run a bit of the ${lineName(line!)}` : 'Invitation'} - {SITE.name}</title><meta name="robots" content="noindex" /></svelte:head>
<div class="app"><DemoBar />
  <div class="stage">
    <Sheet bind:inset label="Invitation"><div class="pad">
      {#if run && line}
        <article class="on-line" style={lineStyle(line)}>
          <header>
            <h1>{names ? `${names}, do` : 'Do'} you accept the challenge?</h1>
            <p><strong>{where}</strong>{#if date}<br />{longDate(date)}{/if}<br />{lineName(line)}, {n1(stretchKm(world, run, ...bit))} km</p>
          </header>
          {#await geo then g}{#if g}<div class="route"><RoutePreview {world} {run} route={g.line} bare /><a class="btn plain" href="gpx/{run.id}.gpx" download="could-jog-it-{run.id}.gpx">Download GPX</a></div>{/if}{/await}
          <div class="foot">
            <div class="people">{#each who as f (f.name)}<span><Portrait name={f.name} photo={f.photo} /><b>{f.name}</b></span>{/each}</div>
            <p>Harry and Hal are running every Tube, DLR, Overground and Elizabeth line, with a selfie at every station.</p>
            <div class="acts"><button class="btn" aria-live="polite" onclick={yes}>{said || 'I accept'}</button><a class="btn plain" href="#/runs">See every run</a></div>
          </div>
        </article>
      {:else}<h1 class="lost">This invitation does not match a run</h1><a class="btn" href="#/">See the map</a>{/if}
    </div></Sheet>
    <div class="map"><TubeMap {world} progress={p} selectedRun={run?.id ?? null} part={bit} {inset} /></div>
  </div></div>
<style>
  .app { position: absolute; inset: 0 0 auto; height: calc(100dvh + var(--under)); padding-bottom: var(--under); display: flex; flex-direction: column; overflow: clip; touch-action: pan-x pan-y } .stage { position: relative; flex: 1; min-height: 0 } .map { position: absolute; inset: 0; z-index: 0; overflow: clip }
  .pad { padding: 1.4rem }
  article { border-radius: 28px; overflow: clip; background: var(--line); color: var(--on-line) }
  h1 { font-size: clamp(2.2rem, 9.6vw, 2.9rem); line-height: 1; letter-spacing: -.035em; font-weight: 680; overflow-wrap: break-word } .lost { margin: .6rem 0 1.4rem }
  header { padding: 1.4rem 1.4rem 1.2rem } header p { margin-top: .9rem; font-size: 1.125rem; font-weight: 500; line-height: 1.4 } strong { font-weight: 680 }
  .route { position: relative } .route > .btn { position: absolute; right: 12px; bottom: 12px; min-height: 44px; background: light-dark(var(--page), var(--soft)); color: var(--ink) }
  .foot { display: grid; gap: 1.2rem; padding: 1.2rem 1.4rem 1.4rem; --soft: color-mix(in oklab, var(--on-line) 17%, var(--line)) } .foot p { font-weight: 500; line-height: 1.4 }
  .people { display: flex; flex-wrap: wrap; gap: .7rem 1rem } .people > span { display: grid; justify-items: center; gap: .35rem; width: 60px; line-height: 1.2 } .people b { max-width: 76px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500 }
  .acts { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem } .acts > .btn { min-height: 52px; padding-inline: .6rem }
  @media (max-width: 759px) { .pad { padding: .6rem .8rem 1rem } }
</style>
