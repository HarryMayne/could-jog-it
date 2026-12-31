<script lang="ts">
  import { onMount } from 'svelte'
  import { photoUrl, type World } from '../data'
  import { lineName, lineStyle, shortDate, stName, type Shot } from './helpers'
  let { world, shots, start, onclose, dated = false }: { world: World; shots: Shot[]; start: number; onclose: () => void; dated?: boolean } = $props()
  let dlg: HTMLDialogElement, track: HTMLElement
  // svelte-ignore state_referenced_locally
  let cur = $state(start), aim = start, timer = 0, ready = false
  const s = $derived(shots[cur]), line = $derived(world.line.get(s.run.line)!), last = $derived(s.run.stations.length - 1)
  const name = (x: Shot) => x.loose ? (x.at % 1 ? `Between ${stName(world, x.run.stations[Math.floor(x.at)])} and ${stName(world, x.run.stations[Math.ceil(x.at)])}` : `Near ${stName(world, x.run.stations[x.at])}`) : stName(world, x.run.stations[x.at])
  const withPhoto = $derived(new Set(shots.filter(x => x.entry === s.entry && !x.loose).map(x => x.at)))
  function to(i: number) { aim = Math.max(0, Math.min(shots.length - 1, i)); track.scrollTo({ left: aim * track.clientWidth, behavior: Math.abs(aim - cur) > 3 || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }) }
  function scrolled() { if (!ready) return; cur = Math.max(0, Math.min(shots.length - 1, Math.round(track.scrollLeft / track.clientWidth))); clearTimeout(timer); timer = window.setTimeout(() => aim = cur, 160) }
  function key(e: KeyboardEvent) { const k = { ArrowRight: aim + 1, ArrowLeft: aim - 1, Home: 0, End: shots.length - 1 }[e.key]; if (k !== undefined) { e.preventDefault(); to(k) } }
  let shut = false
  const close = () => { if (!shut) { shut = true; history.back() } }   // opening added a history step, so the phone's back button closes the photo and not the page
  // With a mouse, a click beside the photo closes it, as beside a card. A finger there is usually swiping.
  const beside = (e: MouseEvent) => { if (matchMedia('(hover: hover)').matches && !(e.target as Element).closest('.print, .words')) close() }
  let broken = $state<Record<string, boolean>>({})
  /** How tall each caption is: its photo gives it that much room. */
  let caps = $state<number[]>([])
  onMount(() => {
    dlg.showModal(); dlg.tabIndex = -1; dlg.focus({ preventScroll: true }) // not its first button: Safari would draw a ring round it
    history.pushState({ viewer: true }, '')
    const pop = () => { dlg.close(); onclose() } // closing it first gives the keyboard its place back
   ; addEventListener('popstate', pop)
    const place = () => track.scrollTo({ left: cur * track.clientWidth, behavior: 'instant' }); place(); ready = true
    const ro = new ResizeObserver(place); ro.observe(track)
    return () => { removeEventListener('popstate', pop); ro.disconnect() }
  })
</script>
<svelte:window onkeydown={key} />
<dialog bind:this={dlg} oncancel={e => { e.preventDefault(); close() }} aria-label="Photos" style={lineStyle(line)}>
  <header><p aria-live="polite"><b>{name(s)}</b><span>{dated ? `${lineName(line)}, ${shortDate(s.entry.date)}` : `Photo ${cur + 1} of ${shots.length}`}</span></p><button class="btn plain" onclick={close}>Close</button></header>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div class="track" bind:this={track} onscroll={scrolled} onclick={beside} tabindex="0" role="group" aria-label="Photos">
    {#each shots as x, i}
      <figure aria-hidden={i !== cur}>
        {#if Math.abs(i - cur) < 3}<div class="print" style="--w:{x.photo.w};--h:{x.photo.h};--cap:{x.photo.caption ? caps[i] ?? 56 : 0}px">{#if broken[x.photo.src]}<span class="broken">This photo did not load</span>{:else}<img src={photoUrl(x.photo.src)} width={x.photo.w} height={x.photo.h} alt={name(x)} draggable="false" onerror={() => broken[x.photo.src] = true} />{/if}</div>{#if x.photo.caption}<p class="words" bind:offsetHeight={caps[i]}>{x.photo.caption}</p>{/if}{/if}
      </figure>
    {/each}
  </div>
  <footer>
    <button class="btn plain" onclick={() => to(aim - 1)} disabled={cur === 0}>Back</button>
    <div class="where" aria-hidden="true">
      <div class="rail">
        {#each s.entry.done as [a, b]}<i class="run" style="left:{Math.min(a, b) / last * 100}%;right:{100 - Math.max(a, b) / last * 100}%"></i>{/each}
        {#each s.run.stations as _, i}<i class="stop" class:has={withPhoto.has(i)} style="left:{i / last * 100}%"></i>{/each}
        <i class="here" style="left:{Math.min(s.at, last) / last * 100}%"></i>
      </div>
      <div class="ends"><span>{stName(world, s.run.stations[0])}</span><span>{stName(world, s.run.stations[last])}</span></div>
    </div>
    <button class="btn plain" onclick={() => to(aim + 1)} disabled={cur === shots.length - 1}>Next</button>
  </footer>
</dialog>
<style>
  dialog { width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: var(--card); color: var(--ink); overflow: hidden }
  dialog:focus { outline: none } dialog[open] { display: grid; grid-template: auto 1fr auto / minmax(0, 1fr) }
  header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: .7rem 1rem }
  header p { margin: 0; display: grid; min-width: 0 } header b { font-size: 1.4rem; line-height: 1.15; overflow-wrap: anywhere }
  .track { display: flex; min-height: 0; overflow: auto hidden; scroll-snap-type: x mandatory; scrollbar-width: none; overscroll-behavior: contain; outline-offset: -4px }
  .track::-webkit-scrollbar { display: none }
  figure { flex: 0 0 100%; min-width: 0; margin: 0; padding: .5rem 1rem; display: grid; grid-auto-rows: max-content; justify-items: center; align-content: center; scroll-snap-align: center; scroll-snap-stop: always; container-type: size }
  .print { width: min(100%, (100cqh - var(--cap)) * var(--w) / var(--h)) }
  img { display: block; width: 100%; height: auto; border-radius: 24px }
  .broken { display: grid; place-items: center; aspect-ratio: var(--w) / var(--h); padding: 1rem; border-radius: 24px; background: var(--soft); text-align: center }
  .words { margin: 0; max-width: 40rem; max-height: 45cqh; padding: 8px 4px 4px; overflow: hidden auto; overflow-wrap: anywhere; text-align: center }
  footer { display: flex; align-items: center; gap: 1rem; padding: .7rem 1rem calc(.8rem + env(safe-area-inset-bottom)) }
  footer .btn:disabled { opacity: .35; pointer-events: none }
  .where { flex: 1; min-width: 0; max-width: 900px; margin: 0 auto }
  .rail { position: relative; height: 26px; margin: 0 9px }
  .rail::before { content: ''; position: absolute; inset: 10px 0; background: var(--unrun) }
  .run { position: absolute; top: 10px; bottom: 10px; background: var(--line) }
  .stop { position: absolute; top: 11px; width: 4px; height: 4px; margin-left: -2px; border-radius: 50%; background: var(--card); opacity: .55 }
  .stop.has { opacity: 1 }
  .here { position: absolute; top: 4px; width: 18px; height: 18px; margin-left: -9px; border-radius: 50%; border: 4px solid var(--ink); background: var(--card); transition: left .2s }
  .ends { display: flex; justify-content: space-between; gap: .5rem; font-size: .9rem; line-height: 1.15 } .ends span:last-child { text-align: right }
  /* On a narrow phone, or with large text, the two ends of the run go under the buttons, where there is room for them. */
  @media (max-width: 24.4em) { footer { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: .5rem .8rem } .where { display: contents } .rail { grid-area: 1 / 2 } .ends { grid-area: 2 / 1 / auto / -1 } }
</style>
