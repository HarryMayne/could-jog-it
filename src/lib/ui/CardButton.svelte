<script lang="ts">
  // A button that brings up the run's card over the page, to copy or save.
  import { tick } from 'svelte'
  import { ranOf, wayOf, type World } from '../data'
  import { CARD, drawCard, type CardData } from '../print/card'
  import { loadGround } from '../print/ground'
  import { fontsReady, loadPhoto, spread, type Pt } from '../print/shared'
  import { progress } from '../progress'
  import type { Run } from '../types'
  import { cardEntry, runName } from './helpers'
  let { world, run }: { world: World; run: Run } = $props()
  let dlg = $state<HTMLDialogElement>(), open = $state(false), blob = $state.raw<Blob>(), url = $state(''), failed = $state(false), said = $state<{ copy?: string; save?: string }>({}), timer: ReturnType<typeof setTimeout> | undefined
  const phone = matchMedia('(pointer: coarse)').matches
  const entry = $derived(cardEntry(run, world.log.entries))
  const no = $derived(progress(world.net, world.log).place.get(run.id))
  const label = $derived(`Card for run ${no}, ${runName(world, run)}`)

  // Opening adds a history step, so Back closes the card and not the page.
  let leaving = false
  async function show() { if (open) return; open = true; leaving = false; history.pushState({ card: true }, ''); await tick(); dlg?.showModal() }
  function hide() { if (leaving || !open) return; leaving = true; history.back() }
  function shut() { if (!open) return; leaving = true; dlg?.close(); open = false; said = {} }
  $effect(() => {
    if (!open) return
    const w = world, r = run, ran = ranOf(w, r), e = entry && { ...entry, km: entry.km ?? (ran?.entry.id === entry.id ? ran.km : undefined) }; let old = false, mine = ''
    blob = undefined; url = ''; failed = false
    void (async () => {
      try {
        const photos = spread(e?.photos ?? [], 4), [geo, got] = await Promise.all([wayOf(w, r).then(g => g ?? undefined, () => undefined), Promise.allSettled(photos.map(loadPhoto)), fontsReady()])
        if (old) return
        const el = document.createElement('canvas')
        const data: CardData = { world, run: r, entry: e, geo: geo?.line, geoKm: geo?.km, images: got.flatMap(x => x.status === 'fulfilled' ? [x.value] : []), caption: photos.length === 1 ? photos[0].caption : undefined }, view = drawCard(el, data)
        // The picture waits for its map, but not for ever.
        data.ground = await Promise.race([loadGround(view), new Promise<undefined>(ok => setTimeout(ok, 8000))])
        if (old) return
        drawCard(el, data)
        // Made ahead of the tap: phones only allow copying and saving straight from one.
        const b = await new Promise<Blob | null>(ok => el.toBlob(ok, 'image/png'))
        if (old) return
        if (b) { blob = b; url = mine = URL.createObjectURL(b) } else failed = true
      } catch (err) { console.error(err); if (!old) failed = true }
    })()
    return () => { old = true; if (mine) URL.revokeObjectURL(mine) }
  })

  const tell = (what: 'copy' | 'save', text: string, ms = 2500) => { said = { [what]: text }; clearTimeout(timer); timer = setTimeout(() => said = {}, ms) }
  async function copy() {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob! })]); tell('copy', 'Copied') } catch { tell('copy', 'Could not copy') }
  }
  /** Only a phone's own menu can put a picture in Photos. Some apps' browsers have no menu, but the picture can be held down. A computer gets a file. */
  async function save() {
    const file = new File([blob!], `tfultra-run-${no}.png`, { type: 'image/png' })
    if (phone) {
      try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return } } catch (e) { if ((e as Error).name === 'AbortError') return }
      tell('save', 'Hold the picture to save it', 8000); return
    }
    const a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); tell('save', 'Saved')
  }
  /** Out of the run's colours, so the buttons are the same wherever this is opened. */
  const outside = (el: HTMLElement) => { document.body.append(el); return () => el.remove() }
</script>
<svelte:window onpopstate={shut} />
<button type="button" class="btn plain" onclick={show}>Card</button>
{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <dialog bind:this={dlg} {@attach outside} aria-label={label} onclose={hide} onclick={e => { if (e.target === dlg) hide() }}>
    <div class="pic" style:--ratio={CARD.w / CARD.h}>{#if url}<img src={url} width={CARD.w} height={CARD.h} alt={label} />{:else if failed}<p role="alert">The card could not be made. Try again.</p>{/if}</div>
    <div class="two" aria-live="polite"><button type="button" disabled={!blob} onclick={copy}>{said.copy ?? 'Copy'}</button><button type="button" disabled={!blob} onclick={save}>{said.save ?? (phone ? 'Save to Photos' : 'Save')}</button></div>
  </dialog>
{/if}
<style>
  dialog { --ratio: .8; box-sizing: border-box; width: min(100vw - 2.5rem, 26rem, (100dvh - 9rem) * .8); max-width: none; max-height: none; margin: auto; padding: 0; border: 0; background: none; color: var(--ink); overflow: visible }
  dialog:focus { outline: none }   /* its buttons are off until the picture is made, so Safari focuses, and rings, the whole card */
  dialog::backdrop { background: rgb(0 0 0 / .62) }
  dialog[open] { animation: up .28s var(--spring) } @keyframes up { from { opacity: 0; scale: .94 } }
  /* The card is whole by itself, with its buttons apart from it. */
  .pic { display: grid; place-items: center; aspect-ratio: var(--ratio); border-radius: 28px; overflow: hidden; background: var(--soft) } .pic p { padding: 1.5rem; font-weight: 500; text-align: center }
  img { display: block; width: 100%; height: auto; -webkit-touch-callout: default }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; margin-top: .75rem }
  .two button { min-height: 52px; padding: 0 .5rem; border: 0; border-radius: 99px; background: light-dark(var(--page), var(--soft)); color: var(--ink); font-weight: 600; line-height: 1.15; cursor: pointer } .two button:disabled { cursor: default; color: var(--muted) }
  .two button:focus-visible { outline-offset: -6px }
  /* A phone on its side: the buttons stand beside the picture. */
  @media (max-height: 480px) and (orientation: landscape) {
    dialog[open] { display: grid; grid-template-columns: calc((100dvh - 2rem) * var(--ratio)) 11rem; align-items: center; gap: .75rem; width: fit-content; max-width: calc(100vw - 2rem) }
    .two { grid-template-columns: 1fr; margin: 0 }
  }
</style>
