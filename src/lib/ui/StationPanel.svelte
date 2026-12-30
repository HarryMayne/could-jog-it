<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import type { Station } from '../types'
  import { lineName, lineStyle, shortDate, shots } from './helpers'
  import RunRow from './RunRow.svelte'
  import Snap from './Snap.svelte'
  import Viewer from './Viewer.svelte'
  let { world, progress, station }: { world: World; progress: Progress; station: Station } = $props()
  const runs = $derived(world.net.runs.filter(r => r.stations.includes(station.id)).sort((a, b) => a.order - b.order))
  const entries = $derived(world.log.entries.filter(e => world.run.has(e.runId)).sort((a, b) => a.date.localeCompare(b.date)))
  const visits = $derived(entries.filter(e => { const r = world.run.get(e.runId)!; return e.done.some(([a, b]) => r.stations.slice(Math.min(a, b), Math.max(a, b) + 1).includes(station.id)) }))
  const pics = $derived(entries.flatMap(e => shots(world.run.get(e.runId)!, e).filter(s => s.photo.station === station.id)))
  let open = $state<number | null>(null)
</script>
<article>
  <header><h1 tabindex="-1">{station.name}</h1>
    <ul class="lines">{#each station.lines as id}{@const l = world.line.get(id)!}<li style={lineStyle(l)}>{lineName(l)}</li>{/each}</ul></header>
  <section>
    {#if pics.length}
      <h2>{pics.length === 1 ? 'One photo here' : `${pics.length} photos here`}</h2>
      <div class="pics">{#each pics as s, i}{@const l = world.line.get(s.run.line)!}<figure style="{lineStyle(l)};rotate:{[-1.6, 1.2, -.6][i % 3]}deg"><Snap photo={s.photo} alt="{station.name}, {lineName(l)}, {shortDate(s.entry.date)}" onopen={() => open = i} /><figcaption>{lineName(l)}<br />{shortDate(s.entry.date)}</figcaption></figure>{/each}</div>
    {:else if visits.length}<p>Run through on {shortDate(visits[0].date)}, but nobody took a photo.</p>
    {:else}<p>Not here yet. {runs.length === 1 ? 'One run comes' : `${runs.length} runs come`} through, so there will be {runs.length === 1 ? 'a photo' : 'photos'} here eventually.</p>{/if}
  </section>
  <section><h2>{runs.length === 1 ? 'The run through here' : 'Runs through here'}</h2><ul class="runs">{#each runs as run}<li><RunRow {world} {progress} {run} /></li>{/each}</ul></section>
</article>
{#if open !== null}<Viewer {world} shots={pics} start={open} dated onclose={() => open = null} />{/if}
<style>
  article { display: grid; gap: 1.6rem } article > * { min-width: 0 } h1 { font-size: clamp(1.7rem, 7vw, 2.1rem); overflow-wrap: break-word } h1:focus { outline: none } h2 { font-size: 1.35rem; margin-bottom: .5rem } p { margin: 0 }
  ul { list-style: none; margin: 0; padding: 0 } .lines { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .7rem } .lines li { padding: .2rem .6rem; border-radius: 3px; background: var(--line); color: var(--on-line) }
  .runs { margin: 0 -.3rem }
  .pics { display: flex; flex-wrap: wrap; gap: 1.6rem 1.1rem; padding-top: .8rem }
  figure { position: relative; margin: 0; flex: 0 1 calc(50% - .55rem); max-width: 205px; padding: 9px 9px 6px; background: var(--line); color: var(--on-line); box-shadow: 0 1px 2px rgb(16 20 46 / .35), 0 5px 10px rgb(16 20 46 / .16) }
  figure::before { content: ''; position: absolute; z-index: 1; top: -10px; left: 50%; width: 58px; height: 20px; translate: -50% 0; rotate: 3deg; background: var(--tape); opacity: .88 }
  figcaption { padding: 6px 0 4px; font: 400 .95rem/1.25 var(--display); text-align: center }
</style>
