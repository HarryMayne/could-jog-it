<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import type { Run } from '../types'
  import RunItem from './RunItem.svelte'
  import { hold } from './hold'
  // Only a picked run moves the map.
  let { world, progress, runs, photos = false, picked = $bindable(null) }: { world: World; progress: Progress; runs: Run[]; photos?: boolean; picked?: string | null } = $props()
  let ul: HTMLElement, last = { id: '', at: 0 }
  const row = (id: string | null) => ul.children[runs.findIndex(r => r.id === id)] as HTMLElement | undefined
  /** Opened at the very bottom, it would have nothing to press: bring up the first row of buttons, but never lose the name. */
  function show(id: string) {
    const me = row(id), s = me?.closest('.scroll'), b = me?.querySelector('.acts .btn'); if (!me || !s || !b) return
    const box = s.getBoundingClientRect(), by = Math.min(b.getBoundingClientRect().bottom - Math.min(box.bottom, innerHeight) + 14, me.getBoundingClientRect().top - box.top - 8)
    if (by >= 1) s.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
  /** The tapped run stays under the finger as the open one above it closes. Near the top of the list there is no room for that: this is how far it has to go, with its first buttons in view. */
  function slide(me: HTMLElement, from?: HTMLElement) {
    const s = me.closest('.scroll'), more = from?.querySelector<HTMLElement>('.more')?.parentElement; if (!s || !from || !more || from.offsetTop > me.offsetTop) return 0
    const lack = from.querySelector('button')!.offsetHeight - 54 + more.offsetHeight - s.scrollTop; if (lack <= 0) return 0
    const box = s.getBoundingClientRect(), r = me.getBoundingClientRect(), b = from.querySelector('.acts .btn'), deep = b ? b.getBoundingClientRect().bottom - more.getBoundingClientRect().top : 0
    return Math.max(lack, Math.min(r.bottom + 49 + deep - Math.min(box.bottom, innerHeight) + 14, r.top - box.top - 8))
  }
  function toggle(id: string, el: Element) {
    // The second half of a double tap.
    const now = performance.now(), twice = last.id === id && now - last.at < 450; last = { id, at: now }; if (twice) return
    const to = picked === id ? null : id
    hold(el, 480, () => { if (to && picked === to) show(to) }, to ? slide(row(id)!, row(picked)) : 0)
    picked = to
  }
</script>
<ul bind:this={ul}>{#each runs as run (run.id)}<li><RunItem {world} {progress} {run} {photos} open={picked === run.id} ontoggle={el => toggle(run.id, el)} /></li>{/each}</ul>
<style>ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; margin: 0; padding: 0; list-style: none } li:first-child { --r-start: 26px } li:last-child { --r-end: 26px }</style>
