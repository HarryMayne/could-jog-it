<script lang="ts" module>
  export interface Inset { top: number; right: number; bottom: number; left: number }
  export type Stop = 'peek' | 'half' | 'full'
</script>
<script lang="ts">
  // A panel beside the map on a wide screen; a draggable sheet over it on a phone.
  import type { Snippet } from 'svelte'
  let { children, stop = $bindable('half'), inset = $bindable(), scroller = $bindable(), label }: { children: Snippet; stop?: Stop; inset?: Inset; scroller?: HTMLElement; label: string } = $props()
  let vw = $state(innerWidth), vh = $state(innerHeight), sheet: HTMLElement,  dragY = $state<number | null>(null)
  const phone = $derived(vw < 760)
  const PEEK = 186
  // The stage, not the window: the demo bar takes some of the height.
  $effect(() => { const el = sheet.parentElement!, ro = new ResizeObserver(() => { vh = el.clientHeight }); ro.observe(el); return () => ro.disconnect() })
  const shown = $derived<Record<Stop, number>>({ peek: PEEK, half: Math.round(vh * .54), full: vh - 60 })
  const height = $derived(dragY ?? shown[stop])
  $effect(() => { inset = phone ? { top: 64, right: 0, bottom: shown[stop], left: 0 } : { top: 20, right: 20, bottom: 20, left: Math.min(460, vw * .46) + 16 } })
  const order: Stop[] = ['peek', 'half', 'full']
  function settle(v: number) {
    const h = dragY ?? shown[stop]
    // A flick goes one stop on; otherwise the nearest stop wins.
    stop = Math.abs(v) > .45 ? (v < 0 ? order.find(s => shown[s] > h) ?? 'full' : order.findLast(s => shown[s] < h) ?? 'peek') : order.reduce((a, b) => Math.abs(shown[b] - h) < Math.abs(shown[a] - h) ? b : a)
    dragY = null
  }
  let moved = false
  function grip(e: PointerEvent) {
    if (!phone || e.button) return
    const y0 = e.clientY, h0 = height, t = e.currentTarget as HTMLElement; let y = y0, at = e.timeStamp, v = 0; moved = false
    t.setPointerCapture(e.pointerId)
    const move = (m: PointerEvent) => { if (Math.abs(m.clientY - y0) > 5) moved = true; if (!moved) return; v = .6 * v + .4 * (m.clientY - y) / Math.max(1, m.timeStamp - at); y = m.clientY; at = m.timeStamp; dragY = Math.max(PEEK - 30, Math.min(shown.full, h0 + y0 - y)) }
    const up = () => { t.removeEventListener('pointermove', move); t.removeEventListener('pointerup', up); t.removeEventListener('pointercancel', up); if (moved) settle(v) }
    t.addEventListener('pointermove', move); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up)
  }
  const tap = () => { if (moved) { moved = false; return } stop = stop === 'peek' ? 'half' : stop === 'half' ? 'full' : 'half' }
  // The content drags the sheet too, until the sheet is full; then it scrolls, and pulling down from the top drags again.
  $effect(() => {
    const el = scroller; if (!el || !phone) return
    let x0 = 0, y0 = 0, h0 = 0, y = 0, at = 0, v = 0, mode: 'none' | 'drag' | 'native' = 'none'
    const start = (e: TouchEvent) => { const t = e.touches[0]; x0 = t.clientX; y0 = y = t.clientY; h0 = shown[stop]; at = e.timeStamp; v = 0; mode = e.touches.length > 1 ? 'native' : 'none' }
    const move = (e: TouchEvent) => {
      const t = e.touches[0], dx = t.clientX - x0, dy = t.clientY - y0
      if (mode === 'none') { if (Math.hypot(dx, dy) < 6) return; mode = Math.abs(dx) > Math.abs(dy) ? 'native' : stop !== 'full' || (el.scrollTop <= 0 && dy > 0) ? 'drag' : 'native' }
      if (mode !== 'drag') return
      if (e.cancelable) e.preventDefault()
      v = .6 * v + .4 * (t.clientY - y) / Math.max(1, e.timeStamp - at); y = t.clientY; at = e.timeStamp
      dragY = Math.max(PEEK - 30, Math.min(shown.full, h0 - dy))
    }
    const end = () => { if (mode === 'drag') settle(v); mode = 'none' }
    el.addEventListener('touchstart', start, { passive: true }); el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', end); el.addEventListener('touchcancel', end)
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end) }
  })
  // Tabbing to something below the fold brings the sheet up with it.
  function focus(e: FocusEvent) { const t = e.target as HTMLElement; if (phone && stop !== 'full' && t.matches(':focus-visible') && t.getBoundingClientRect().bottom > innerHeight) stop = 'full' }
</script>
<svelte:window bind:innerWidth={vw} />
<main bind:this={sheet} class:phone class:dragging={dragY !== null} aria-label={label} style={phone ? `height:${shown.full}px;transform:translateY(${shown.full - height}px)` : ''} onfocusin={focus}>
  {#if phone}<button class="grip" onpointerdown={grip} onclick={tap} aria-label={stop === 'full' ? 'Show more of the map' : 'Show more of the panel'}><span></span></button>{/if}
  <div class="scroll" bind:this={scroller} style={phone ? `padding-bottom:${shown.full - shown[stop]}px` : ''}>{@render children()}</div>
</main>
<style>
  main { position: absolute; z-index: 2; inset: 0 auto 0 0; width: min(460px, 46vw); background: var(--card); display: flex; flex-direction: column; border-right: 1px solid var(--rule) }
  .scroll { flex: 1; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--rule) transparent }
  .phone { inset: auto 0 0; width: auto; border: 0; border-top: 1px solid var(--rule); border-radius: 14px 14px 0 0; transition: transform .28s cubic-bezier(.2, .8, .3, 1); will-change: transform }
  .phone.dragging { transition: none }
  .grip { flex: none; height: 30px; margin-bottom: -6px; border: 0; background: none; display: grid; place-items: center; cursor: grab; touch-action: none; border-radius: 14px; position: relative; z-index: 1 }
  .grip::after { content: ''; position: absolute; inset: -10px 0 -4px }
  .grip span { width: 44px; height: 5px; border-radius: 3px; background: var(--muted) }
</style>
