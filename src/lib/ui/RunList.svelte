<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import type { Run } from '../types'
  import RunItem from './RunItem.svelte'
  // `first` is open until another run is picked. Only a picked run moves the map.
  let { world, progress, runs, first = null, photos = false, picked = $bindable(null) }: { world: World; progress: Progress; runs: Run[]; first?: string | null; photos?: boolean; picked?: string | null } = $props()
  const open = $derived(runs.some(r => r.id === picked) ? picked : first)
  // An opened run may grow past the bottom of the screen, or slide off the top as the one above it closes. Keep all of it in view while it grows, unless a finger takes over.
  let ul: HTMLElement
  function follow(id: string) {
    const li = ul.children[runs.findIndex(r => r.id === id)], s = li?.closest('.scroll'); if (!s) return
    const until = performance.now() + 600, stop = new AbortController()
    for (const e of ['touchstart', 'wheel', 'keydown']) s.addEventListener(e, () => stop.abort(), { passive: true, signal: stop.signal })
    const step = () => {
      if (stop.signal.aborted || !li.isConnected || picked !== id) return stop.abort()
      const box = s.getBoundingClientRect(), r = li.getBoundingClientRect(), up = r.top - box.top - 8, down = r.bottom - Math.min(box.bottom, innerHeight) + 14
      const by = up < 0 && down < 0 ? up : down > 0 ? Math.min(down, up + 28) : 0 // a tall one gives up its top margin, not its buttons
      if (Math.abs(by) >= 1) s.scrollTop += by
      if (performance.now() < until) requestAnimationFrame(step); else stop.abort()
    }
    requestAnimationFrame(step)
  }
  function toggle(id: string) { picked = picked === id ? null : id; if (picked) follow(id) }
</script>
<ul bind:this={ul}>{#each runs as run (run.id)}<li><RunItem {world} {progress} {run} {photos} open={open === run.id} ontoggle={() => toggle(run.id)} /></li>{/each}</ul>
<style>ul { display: grid; gap: 3px; margin: 0; padding: 0; list-style: none } li:first-child { --r-start: 26px } li:last-child { --r-end: 26px }</style>
