<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import type { Run } from '../types'
  import RunItem from './RunItem.svelte'
  // `first` is open until another run is picked. Only a picked run moves the map.
  let { world, progress, runs, first = null, photos = false, picked = $bindable(null) }: { world: World; progress: Progress; runs: Run[]; first?: string | null; photos?: boolean; picked?: string | null } = $props()
  const open = $derived(runs.some(r => r.id === picked) ? picked : first)
</script>
<ul>{#each runs as run (run.id)}<li><RunItem {world} {progress} {run} {photos} open={open === run.id} ontoggle={() => picked = picked === run.id ? null : run.id} /></li>{/each}</ul>
<style>ul { display: grid; gap: 3px; margin: 0; padding: 0; list-style: none } li:first-child { --r-start: 26px } li:last-child { --r-end: 26px }</style>
