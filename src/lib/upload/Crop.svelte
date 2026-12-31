<script lang="ts">
  // Drag to move, pinch, scroll or press + and - to zoom. The circle is what gets kept.
  import type { Crop } from './photos'
  let { src, w, h, crop = $bindable() }: { src: string; w: number; h: number; crop?: Crop } = $props()
  // svelte-ignore state_referenced_locally
  let zoom = $state(crop ? Math.min(w, h) / crop.side : 1), cx = $state(crop ? crop.x + crop.side / 2 : w / 2), cy = $state(crop ? crop.y + crop.side / 2 : Math.min(w, h) / 2 + Math.max(0, h - w) * .3), size = $state(1)
  const least = $derived(Math.min(w, h)), side = $derived(least / zoom), k = $derived(size / side)
  const hold = (v: number, max: number) => Math.max(side / 2, Math.min(max - side / 2, v))
  const x = $derived(hold(cx, w) - side / 2), y = $derived(hold(cy, h) - side / 2)
  $effect(() => { crop = { x, y, side } })
  function scale(by: number) { cx = x + side / 2; cy = y + side / 2; zoom = Math.max(1, Math.min(6, zoom * by)) }
  function move(dx: number, dy: number) { cx = hold(x + side / 2 - dx / k, w); cy = hold(y + side / 2 - dy / k, h) }
  const at = new Map<number, { x: number; y: number }>()
  const gap = () => { const [a, b] = [...at.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
  function down(e: PointerEvent) { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); at.set(e.pointerId, { x: e.clientX, y: e.clientY }) }
  function drag(e: PointerEvent) {
    const was = at.get(e.pointerId); if (!was) return
    const before = at.size === 2 ? gap() : 0
    at.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (before) scale(gap() / before)
    move((e.clientX - was.x) / at.size, (e.clientY - was.y) / at.size)
  }
  const up = (e: PointerEvent) => { at.delete(e.pointerId) }
  function key(e: KeyboardEvent) {
    const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]
    if (step) move(-step[0], -step[1]); else if (e.key === '+' || e.key === '=') scale(1.1); else if (e.key === '-') scale(1 / 1.1); else return
    e.preventDefault()
  }
  // Wheel and touch have to be stopped from scrolling the sheet behind.
  function still(el: HTMLElement) {
    const wheel = (e: WheelEvent) => { e.preventDefault(); scale(Math.exp(-e.deltaY / 300)) }, touch = (e: TouchEvent) => { e.stopPropagation(); if (e.cancelable) e.preventDefault() }
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('touchstart', touch, { passive: false }); el.addEventListener('touchmove', touch, { passive: false })
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('touchstart', touch); el.removeEventListener('touchmove', touch) }
  }
</script>
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div class="crop" role="application" aria-label="Crop the photo. Arrow keys move it, plus and minus zoom." tabindex="0" bind:clientWidth={size} {@attach still}
  onpointerdown={down} onpointermove={drag} onpointerup={up} onpointercancel={up} onkeydown={key}>
  <img {src} alt="" draggable="false" style="width:{w * k}px;height:{h * k}px;transform:translate({-x * k}px,{-y * k}px)" />
</div>
<style>
  .crop { position: relative; width: min(100%, 220px); aspect-ratio: 1; border-radius: 50%; overflow: hidden; background: var(--soft); cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none } .crop:active { cursor: grabbing }
  img { position: absolute; top: 0; left: 0; max-width: none; transform-origin: 0 0; pointer-events: none }
</style>
