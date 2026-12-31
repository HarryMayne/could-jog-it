<script lang="ts">
  import { untrack } from 'svelte'
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import RunList from './RunList.svelte'
  let { world, progress, picked = $bindable(null) }: { world: World; progress: Progress; picked?: string | null } = $props()
  const first = (id: string) => world.log.entries.filter(e => e.runId === id).map(e => e.date).sort()[0] ?? '9'
  // The order is settled when the page opens: a run marked as done stays under the finger, with its Undo.
  const top = untrack(() => new Set(progress.runsDone))
  const runs = $derived([...world.net.runs].sort((a, b) => Number(top.has(b.id)) - Number(top.has(a.id)) || (top.has(a.id) ? first(a.id).localeCompare(first(b.id)) : 0) || a.order - b.order))
</script>
<h1 class="say" tabindex="-1"><b>{progress.runsDone.size}</b> of {runs.length} runs</h1>
<RunList {world} {progress} {runs} photos bind:picked />
