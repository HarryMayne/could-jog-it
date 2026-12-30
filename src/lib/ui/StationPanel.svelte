<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import type { Station } from '../types'
  import { dayMonth, lineName, lineStyle, shots } from './helpers'
  import RunRow from './RunRow.svelte'
  import Snap from './Snap.svelte'
  import Viewer from './Viewer.svelte'
  let { world, progress, station, back }: { world: World; progress: Progress; station: Station; back: string } = $props()
  const runs = $derived(world.net.runs.filter(r => r.stations.includes(station.id)).sort((a, b) => a.order - b.order))
  const entries = $derived(world.log.entries.filter(e => world.run.has(e.runId)).sort((a, b) => a.date.localeCompare(b.date)))
  const pics = $derived(entries.flatMap(e => shots(world.run.get(e.runId)!, e).filter(s => s.photo.station === station.id)))
  let open = $state<number | null>(null)
</script>
<article>
  <a class="btn plain" href={back}>Close</a>
  <h1 tabindex="-1">{station.name}</h1>
  {#if pics.length}<div class="pics">{#each pics as s, i}{@const l = world.line.get(s.run.line)!}<figure><Snap photo={s.photo} alt="{station.name}, {lineName(l)}" onopen={() => open = i} /><figcaption>{lineName(l)}, {dayMonth(s.entry.date)}</figcaption></figure>{/each}</div>{/if}
  <ul>{#each runs as run (run.id)}<li style={lineStyle(world.line.get(run.line)!)}><RunRow {world} {progress} {run} /></li>{/each}</ul>
</article>
{#if open !== null}<Viewer {world} shots={pics} start={open} dated onclose={() => open = null} />{/if}
<style>
  h1 { margin: 2.3rem 0 1.4rem; font-size: clamp(2.2rem, 9.6vw, 3rem); line-height: 1; letter-spacing: -.035em; font-weight: 680; overflow-wrap: break-word } h1:focus { outline: none }
  .pics { display: grid; gap: 1.2rem; margin-bottom: 1.8rem } figure { margin: 0 } figcaption { margin-top: .5rem; font-weight: 500 }
  ul { display: grid; gap: 3px; margin: 0; padding: 0; list-style: none } li { --r: 8px } li:first-child { --r-start: 26px } li:last-child { --r-end: 26px }
</style>
