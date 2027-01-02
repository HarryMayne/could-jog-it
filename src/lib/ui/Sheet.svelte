<script lang="ts" module>
  export interface Inset { top: number; right: number; bottom: number; left: number }
  export type Stop = 'peek' | 'half' | 'full'
  /** The keyboard leaves no room for the sheet: a phone on its side, or Safari's Page Zoom. */
  let tight = false
  /** The page never scrolls itself. When it is tight, only Safari can bring up the line being typed, so it may. */
  export const still = () => { if (scrollY && !tight) scrollTo(0, 0) }
</script>
<script lang="ts">
  // A panel beside the map on a wide screen; a draggable sheet over it on a phone.
  import { tick, type Snippet } from 'svelte'
  let { children, top, stop = $bindable('half'), inset = $bindable(), scroller = $bindable(), label }: { children: Snippet; top?: Snippet; stop?: Stop; inset?: Inset; scroller?: HTMLElement; label: string } = $props()
  let vw = $state(innerWidth), vh = $state(innerHeight), sheet: HTMLElement,  dragY = $state<number | null>(null)
  const phone = $derived(vw < 760)
  const PEEK = 200, UNDER = 120 // the same as --under in app.css
  // The stage, not the window: the demo bar takes some of the height.
  $effect(() => { const el = sheet.parentElement!, ro = new ResizeObserver(() => { vh = el.clientHeight }); ro.observe(el); return () => ro.disconnect() })
  const shown = $derived<Record<Stop, number>>({ peek: PEEK, half: Math.round(vh * .6), full: vh - 70 })
  const height = $derived(dragY ?? shown[stop])
  $effect(() => { inset = phone ? { top: 64, right: 0, bottom: shown[stop], left: 0 } : { top: 20, right: 20, bottom: 20, left: Math.max(408, Math.min(460, vw * .44)) + 26 } })
  const order: Stop[] = ['peek', 'half', 'full']
  function settle(v: number) {
    const h = dragY ?? shown[stop]
    // A flick goes one stop on; otherwise the nearest stop wins.
    stop = Math.abs(v) > .45 ? (v < 0 ? order.find(s => shown[s] > h) ?? 'full' : order.findLast(s => shown[s] < h) ?? 'peek') : order.reduce((a, b) => Math.abs(shown[b] - h) < Math.abs(shown[a] - h) ? b : a)
    dragY = null
  }
  let moved = false
  /** `slack` is how far a finger may stray and still be tapping. */
  function grip(e: PointerEvent, slack = 5) {
    if (!phone || e.button || !e.isPrimary) return
    const y0 = e.clientY, h0 = height, t = e.currentTarget as HTMLElement; let y = y0, at = e.timeStamp, v = 0; moved = false
    const move = (m: PointerEvent) => { if (m.pointerId !== e.pointerId) return; if (!moved && Math.abs(m.clientY - y0) > slack) { moved = true; t.setPointerCapture(e.pointerId) } if (!moved) return; v = .6 * v + .4 * (m.clientY - y) / Math.max(1, m.timeStamp - at); y = m.clientY; at = m.timeStamp; dragY = Math.max(PEEK - 30, Math.min(shown.full, h0 + y0 - y)) }
    const up = (u: PointerEvent) => { if (u.pointerId !== e.pointerId) return; t.removeEventListener('pointermove', move); t.removeEventListener('pointerup', up); t.removeEventListener('pointercancel', up); if (moved) settle(v) }
    t.addEventListener('pointermove', move); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up)
  }
  /** The name and the tabs pull the sheet too. What was pulled was not tapped. */
  const pulled = (e: MouseEvent) => { if (moved && e.detail) { e.preventDefault(); e.stopPropagation() } moved = false }
  const tap = () => { if (moved) { moved = false; return } stop = stop === 'peek' ? 'half' : stop === 'half' ? 'full' : 'half' }
  // The content scrolls at half height, so the map stays in view. Pulling down from the top, or up from the lowest stop, moves the sheet.
  $effect(() => {
    const el = scroller; if (!el || !phone) return
    let x0 = 0, y0 = 0, h0 = 0, y = 0, at = 0, v = 0, mode: 'none' | 'drag' | 'native' = 'none'
    const start = (e: TouchEvent) => { const t = e.touches[0]; x0 = t.clientX; y0 = y = t.clientY; h0 = shown[stop]; at = e.timeStamp; v = 0; mode = e.touches.length > 1 ? 'native' : 'none' }
    const move = (e: TouchEvent) => {
      const t = e.touches[0], dx = t.clientX - x0, dy = t.clientY - y0
      if (mode === 'none') { if (Math.hypot(dx, dy) < 6) return; mode = Math.abs(dx) > Math.abs(dy) ? 'native' : el.scrollTop <= 0 && dy > 0 || (stop === 'peek' && dy < 0) ? 'drag' : 'native' }
      if (mode !== 'drag') return
      if (e.cancelable) e.preventDefault()
      v = .6 * v + .4 * (t.clientY - y) / Math.max(1, e.timeStamp - at); y = t.clientY; at = e.timeStamp
      dragY = Math.max(PEEK - 30, Math.min(shown.full, h0 - dy))
    }
    const end = () => { if (mode === 'drag') settle(v); mode = 'none' }
    el.addEventListener('touchstart', start, { passive: true }); el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', end); el.addEventListener('touchcancel', end)
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end) }
  })
  // A phone keyboard covers the page without resizing it. While someone types, the sheet opens fully, gets room to scroll past the keyboard, and keeps the box and its buttons above it.
  let keys = $state(0)
  /** How much of the scroller is off the bottom of the screen or behind the keyboard. */
  const low = $derived(shown.full - shown[stop] + keys + UNDER)
  async function clear() {
    const v = visualViewport, el = document.activeElement as HTMLElement | null
    if (!v || !scroller) { keys = 0; return }
    const typing = !!el && scroller.contains(el) && el.matches('textarea, input:not([type=file], [type=checkbox], [type=radio], [type=range])'), page = document.documentElement
    // Page Zoom changes the scale as well, but only a pinch makes the view narrower than the page. innerHeight is wrong for a moment at the first keyboard after Safari opens.
    const hidden = v.width < page.clientWidth * .95 ? 0 : Math.round(page.clientHeight - v.height), up = typing && hidden > 120
    tight = up && v.height < 250; keys = up && phone && !tight ? hidden : 0
    if (!keys) return still()
    stop = 'full'
    await tick()
    if (window.scrollY || v.offsetTop) window.scrollTo(0, 0)
    // Measured from the scroller, so it holds while the sheet is still sliding up.
    const top = el!.getBoundingClientRect().top - scroller.getBoundingClientRect().top, room = scroller.clientHeight - UNDER - keys
    if (top < 8 || top + el!.offsetHeight + 130 > room) scroller.scrollTop += top - 16
  }
  // The first keyboard after Safari opens is measured wrong, and put right without a word, so look again until it is seen.
  let looks: ReturnType<typeof setTimeout>[] = []
  const late = () => { if (!keys) clear() }, again = () => { looks.forEach(clearTimeout); looks = phone ? [350, 700, 1200].map(t => setTimeout(late, t)) : [] }
  $effect(() => { const v = visualViewport; v?.addEventListener('resize', clear); v?.addEventListener('scroll', late); return () => { v?.removeEventListener('resize', clear); v?.removeEventListener('scroll', late); looks.forEach(clearTimeout); tight = false } })
  // Tabbing to something below the fold brings the sheet up with it.
  function focus(e: FocusEvent) { clear(); again(); const t = e.target as HTMLElement; if (phone && stop !== 'full' && t.matches(':focus-visible') && t.getBoundingClientRect().bottom > innerHeight) stop = 'full' }
</script>
<svelte:window bind:innerWidth={vw} />
<main bind:this={sheet} class:phone class:dragging={dragY !== null} aria-label={label} style={phone ? `height:${shown.full + UNDER}px;transform:translateY(${shown.full - height}px)` : ''} onfocusin={focus}>
  {#if phone}<button class="grip" onpointerdown={e => grip(e)} onclick={tap} aria-label={stop === 'full' ? 'Show more of the map' : 'Show more of the panel'}><span></span></button>{/if}
  {#if top}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="top" onpointerdown={e => grip(e, 12)} onclickcapture={pulled} ondragstart={e => { if (phone) e.preventDefault() }}>{@render top()}</div>
  {/if}
  <div class="scroll" bind:this={scroller} style={phone ? `padding-bottom:${low}px;scroll-padding-bottom:${low}px` : ''}>{@render children()}</div>
</main>
<style>
  main { position: absolute; z-index: 2; inset: 12px auto 12px 12px; width: clamp(408px, 44vw, 460px); border-radius: 28px; background: var(--page); box-shadow: 0 2px 24px rgb(18 19 23 / .15); display: flex; flex-direction: column; overflow: clip }
  /* In the dark a shadow does not show, so the panel is a shade lighter than the map. */
  @media (prefers-color-scheme: dark) { main:not(.phone) { --page: color-mix(in oklab, var(--card), var(--unrun) 22%); --soft: color-mix(in oklab, var(--card), var(--unrun) 58%) } }
  .scroll { flex: 1; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none }
  .phone { inset: auto 0 calc(-1 * var(--under)); width: auto; border-radius: 28px 28px 0 0; overflow: visible; box-shadow: 0 -4px 24px rgb(18 19 23 / .14); transition: transform .4s cubic-bezier(.2, 1.1, .3, 1); will-change: transform }
  .phone.dragging { transition: none }
  .grip { flex: none; height: 26px; margin-bottom: -4px; border: 0; background: none; display: grid; place-items: center; cursor: grab; touch-action: none; border-radius: 28px; position: relative; z-index: 1 }
  .top { flex: none } .phone .top { touch-action: none }
  .grip::after { content: ''; position: absolute; inset: -10px 0 -8px }
  .grip span { width: 40px; height: 5px; border-radius: 3px; background: var(--unrun) }
</style>
