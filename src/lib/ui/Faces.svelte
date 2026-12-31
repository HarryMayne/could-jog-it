<script lang="ts">
  // Everybody, to tap. With `picked` they are chosen; with `panel` one of them opens in place, under their row, and so does `add` under the + tile.
  // With `onarrange`, unless `fixed`, they can be moved: hold and drag, drag with a mouse, or Alt and the arrow keys.
  import { onDestroy, tick, type Snippet } from 'svelte'
  import { reveal, runCount, sameName, type Face } from '../people'
  import Portrait from './Portrait.svelte'
  /** On its way to the photo repo: being saved, losing its photo, or leaving the board. */
  type Mark = 'busy' | 'photo' | 'gone'
  let { faces, picked, open = null, onpick, onnew, panel, add, adding = false, marks, onarrange, fixed = false, onlift }: { faces: Face[]; picked?: string[]; open?: string | null; onpick: (f: Face) => void; onnew?: () => void; panel?: Snippet<[Face]>; add?: Snippet; adding?: boolean; marks?: Map<string, Mark>; onarrange?: (names: string[], moved: string) => void; fixed?: boolean; onlift?: () => void } = $props()
  const on = (f: Face) => !!picked?.some(n => sameName(n, f.name))
  // When one closes as another opens, the face that was tapped stays under the finger.
  let grid: HTMLElement, held: { el: Element; top: number } | undefined
  const hold = (el: Element) => { held = { el, top: el.getBoundingClientRect().top } }
  $effect(() => {
    void open; void adding; if (!panel) return
    if (held) grid.closest('.scroll')?.scrollBy({ top: held.el.getBoundingClientRect().top - held.top, behavior: 'instant' }); held = undefined
    const on = grid.querySelector('[aria-expanded=true]'); if (on) reveal(on.nextElementSibling ?? on, on)
  })

  // While somebody is moving, only the CSS order changes: a phone loses the finger if the element itself is moved.
  let order = $state.raw<string[]>(), lifted = $state<string>(), told = $state('')
  const names = $derived(order ?? faces.map(f => f.name)), rank = $derived(new Map(names.map((n, i) => [n, i])))
  const tiles = () => [...grid.querySelectorAll<HTMLElement>(':scope > [data-face]')]
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const slide = (el: Element, x: number, y: number) => { if ((x || y) && !still()) el.animate({ translate: [`${x}px ${y}px`, '0px 0px'] }, { duration: 320, easing: 'cubic-bezier(.2, .9, .3, 1)', composite: 'add' }) }
  let spots = new Map<HTMLElement, [number, number]>()
  const movers = () => [...grid.querySelectorAll<HTMLElement>(':scope > button')]
  $effect.pre(() => { void names; if (onarrange && grid) spots = new Map(movers().map(el => [el, [el.offsetLeft, el.offsetTop]])) })
  $effect(() => { void names; if (onarrange) for (const el of movers()) { const s = spots.get(el); if (s && el !== drag?.el) slide(el, s[0] - el.offsetLeft, s[1] - el.offsetTop) } })
  function put(name: string, to: number) { const l = names.filter(n => n !== name); l.splice(Math.max(0, Math.min(l.length, to)), 0, name); if (l.join('\n') !== names.join('\n')) order = l }
  async function settle(name: string) {
    const l = order; if (!l) return
    if (l.join('\n') !== faces.map(f => f.name).join('\n')) onarrange!(l, name)
    const el = document.activeElement
    order = undefined; await tick()
    if (el instanceof HTMLElement && el.matches('[data-face]') && document.activeElement !== el) el.focus({ preventScroll: true })
  }

  interface Drag { el: HTMLElement; name: string; id: number; touch: boolean; x0: number; y0: number; x: number; y: number; dx: number; dy: number; up: boolean; moved: boolean; timer: number; frame: number }
  let drag: Drag | undefined, dropped = false
  function down(e: PointerEvent, f: Face) {
    dropped = false
    if (drag && !e.isPrimary) return end(false)
    if (!onarrange || fixed || e.button || !e.isPrimary) return
    clearTimeout(keys); if (order) settle(keyed)
    const el = e.currentTarget as HTMLElement, r = el.getBoundingClientRect(), touch = e.pointerType !== 'mouse'
    drag = { el, name: f.name, id: e.pointerId, touch, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, up: false, moved: false, timer: touch ? window.setTimeout(lift, 350) : 0, frame: 0 }
  }
  async function lift() {
    const d = drag; if (!d) return
    d.up = true; lifted = d.name; order = names
    if (open !== null) { hold(d.el); onlift?.() }
    if (d.touch) navigator.vibrate?.(10)
    await tick(); if (drag === d) d.frame = requestAnimationFrame(step)
  }
  function move(e: PointerEvent) {
    const d = drag; if (!d || e.pointerId !== d.id) return
    d.x = e.clientX; d.y = e.clientY
    const far = Math.hypot(d.x - d.x0, d.y - d.y0) > (d.up || !d.touch ? 5 : 9)
    if (!d.up) { if (far) { if (d.touch) end(false); else { d.moved = true; lift() } } }
    else if (far) d.moved = true
  }
  function step() {
    const d = drag; if (!d?.up) return
    // Near the top or bottom of the sheet, it scrolls.
    const s = grid.closest('.scroll'), b = s?.getBoundingClientRect(), low = Math.min(b?.bottom ?? innerHeight, innerHeight)
    if (s && b && d.moved) { const by = d.y > low - 56 ? 1 : d.y < b.top + 40 ? -1 : 0; if (by) s.scrollTop += by * 7 }
    place(d)
    const cx = d.x - d.dx + d.el.offsetWidth / 2, cy = d.y - d.dy + d.el.offsetWidth / 2, g = grid.getBoundingClientRect()
    if (d.moved) {
      const near = tiles().map(el => ({ el, off: Math.hypot(g.left + el.offsetLeft + el.offsetWidth / 2 - cx, g.top + el.offsetTop + el.offsetWidth / 2 - cy) })).sort((a, b) => a.off - b.off)[0]
      if (near.el !== d.el) put(d.name, rank.get(near.el.dataset.face!) ?? names.length)
    }
    d.frame = requestAnimationFrame(step)
  }
  /** Where the finger is, less where the layout has put it. */
  function place(d: Drag) { const g = grid.getBoundingClientRect(); d.el.style.translate = `${d.x - d.dx - g.left - d.el.offsetLeft}px ${d.y - d.dy - g.top - d.el.offsetTop}px` }
  function end(keep: boolean) {
    const d = drag; if (!d) return
    clearTimeout(d.timer); cancelAnimationFrame(d.frame); drag = undefined
    if (!d.up) return
    const [x, y] = d.el.style.translate.split(' ').map(parseFloat); d.el.style.translate = ''; slide(d.el, x || 0, y || 0)
    lifted = undefined; dropped = d.moved
    if (keep) settle(d.name); else order = undefined
  }
  // Once a face is up, the finger moves it and nothing scrolls.
  const grip = (el: HTMLElement) => { const t = (e: TouchEvent) => { if (drag?.up) { e.stopPropagation(); if (e.cancelable) e.preventDefault() } }; el.addEventListener('touchmove', t, { passive: false }); return () => el.removeEventListener('touchmove', t) }

  let keys = 0, keyed = ''
  function key(e: KeyboardEvent, f: Face) {
    const row = getComputedStyle(grid).gridTemplateColumns.split(' ').length, by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -row, ArrowDown: row }[e.key]
    if (!by || !e.altKey || !onarrange || fixed || drag) return
    e.preventDefault(); clearTimeout(keys); keyed = f.name
    if (open !== null) onlift?.()
    const to = rank.get(f.name)! + by; if (to >= 0 && to < names.length) put(f.name, to)
    told = `${f.name}, ${rank.get(f.name)! + 1} of ${names.length}`
    reveal(e.currentTarget as Element); keys = window.setTimeout(() => settle(keyed), 700)
  }
  onDestroy(() => { clearTimeout(keys); if (drag) end(false); else if (order) onarrange?.(order, keyed) })
</script>
<svelte:window onpointermove={move} onpointerup={e => { if (e.pointerId === drag?.id) end(true) }} onpointercancel={e => { if (e.pointerId === drag?.id) end(false) }} onkeydown={e => { if (e.key === 'Escape' && drag?.up) { e.stopPropagation(); end(false); dropped = true } }} />
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class={["faces", panel && "big", onarrange && "moves", lifted && "lifting"]} bind:this={grid} {@attach grip} oncontextmenu={e => { if (drag?.touch) e.preventDefault() }}>
  {#each faces as f (f.name)}{@const mark = marks?.get(f.name)}
    <button type="button" data-face={f.name} style:order={onarrange ? rank.get(f.name) ?? 998 : undefined} class={{ on: on(f) || open === f.name, up: lifted === f.name, gone: mark === 'gone' }} aria-pressed={picked ? on(f) : undefined} aria-expanded={panel ? open === f.name : undefined} aria-busy={mark ? true : undefined} aria-keyshortcuts={onarrange ? 'Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown' : undefined}
      onpointerdown={e => down(e, f)} onkeydown={e => key(e, f)} onclick={e => { if (dropped) { dropped = false; return } hold(e.currentTarget); onpick(f) }}>
      <Portrait name={f.name} photo={f.photo} busy={mark === 'busy'} leaving={mark === 'photo'} /><strong>{f.name}</strong>{#if panel && runCount(f)}<span>{runCount(f)} {runCount(f) === 1 ? 'run' : 'runs'}</span>{/if}
    </button>
    {#if panel && open === f.name}<div class="panel" style:order={onarrange ? rank.get(f.name) ?? 998 : undefined}>{@render panel(f)}</div>{/if}
  {/each}
  {#if onnew}<button type="button" class={["new", { on: adding }]} aria-label="New member" aria-expanded={add ? adding : undefined} onclick={e => { hold(e.currentTarget); onnew() }}><Portrait name="+" /><strong>New</strong></button>{/if}
  {#if add && adding}<div class="panel last">{@render add()}</div>{/if}
</div>
{#if onarrange}<p class="sr" aria-live="assertive">{told}</p>{/if}
<style>
  .faces { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); grid-auto-flow: dense; gap: 1rem .8rem } /* Three across on a phone, more where there is room. */ .big { grid-template-columns: repeat(auto-fill, minmax(min((100% - 2.2rem) / 3 - 1px, 130px), 1fr)); gap: 1.4rem 1.1rem; overflow-anchor: none }
  /* On a phone held sideways or a narrow window, more faces rather than bigger ones. */
  @media (min-width: 560px) and (max-width: 759px) { .big { grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)) } }
  button { display: grid; align-content: start; justify-items: center; gap: .1rem; min-width: 0; padding: 0; border: 0; border-radius: 20px; background: none; color: inherit; line-height: 1.2; text-align: center; cursor: pointer; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
  button > :global(.portrait) { margin-bottom: .45rem; transition: box-shadow .2s, scale .3s var(--spring) } button:active > :global(.portrait) { scale: .95 }
  .on > :global(.portrait) { box-shadow: 0 0 0 3px var(--page), 0 0 0 7px var(--ink) }
  strong { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; max-width: 100%; overflow-wrap: anywhere; font-size: 1rem; font-weight: 500 } .on strong { font-weight: 680 } .big strong { max-width: calc(100% + .8rem); margin-inline: -.4rem; font-size: 1.1rem; font-weight: 600 }
  .panel { grid-column: 1 / -1; min-width: 0; padding: .2rem 0 .9rem }
  .moves { position: relative } .moves > .new, .moves > .last { order: 999 } .moves > button { transition: opacity .6s }
  .moves > .on[aria-busy] > :global(.portrait:has(svg)) { box-shadow: none }
  .moves > .gone { opacity: .3 }
  .moves > .up { position: relative; z-index: 3; cursor: grabbing } .moves > .up > :global(.portrait) { scale: 1.12 } .lifting { cursor: grabbing }
</style>
