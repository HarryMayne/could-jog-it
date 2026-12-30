<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import Footer from './Footer.svelte'
  import RunRow from './RunRow.svelte'
  import Top from './Top.svelte'
  let { world, progress }: { world: World; progress: Progress } = $props()
  const first = (id: string) => world.log.entries.filter(e => e.runId === id).map(e => e.date).sort()[0] ?? '9'
  const runs = $derived([...world.net.runs].sort((a, b) => Number(progress.runsDone.has(b.id)) - Number(progress.runsDone.has(a.id)) || (progress.runsDone.has(a.id) ? first(a.id).localeCompare(first(b.id)) : 0) || a.order - b.order))
</script>
<div class="wide">
  <Top at="runs" />
  <p class="say"><b>{progress.runsDone.size}</b> of {runs.length} runs</p>
  <ul>{#each runs as run (run.id)}<li><RunRow {world} {progress} {run} dots /></li>{/each}</ul>
  <Footer />
</div>
<style>
  .say { margin: 2rem 0 1.7rem }
  ul { display: grid; gap: 3px; margin: 0; padding: 0; list-style: none } li { --r: 8px } li:first-child { --r-start: 26px } li:last-child { --r-end: 26px }
</style>
