<script lang="ts">
  // One run's route, full screen, close enough to follow street by street.
  import '../lib/ui/ui.css'
  import { onMount, untrack } from 'svelte'
  import { SITE } from '../lib/config'
  import { pathOf, photoUrl, ranOf, wayOf, type World } from '../lib/data'
  import { came, leave } from '../lib/router.svelte'
  import type { LatLon } from '../lib/route/geo'
  import { RouteView, type Inset } from '../lib/route/engine'
  import { loadCell, loadMain, loadWide } from '../lib/route/streets'
  import Gpx from '../lib/ui/Gpx.svelte'
  import { lineStyle, n1, runName, shots, stName } from '../lib/ui/helpers'
  import Viewer from '../lib/ui/Viewer.svelte'
  let { world, id }: { world: World; id: string; query?: URLSearchParams } = $props()
  // Close goes back to whatever it was opened from: a run, Home or an invitation.
  const opened = came.from?.startsWith('#/route/') ? undefined : came.from
  const run = $derived(world.run.get(id)), back = $derived(run ? opened ?? `#/run/${run.id}` : '#/')
  type Geo = { km: number; line: LatLon[] }
  // undefined while loading, null when nobody has drawn this one
  let geo = $state.raw<Geo | null>(), lost = $state(false), noStreets = $state(false), canvas = $state<HTMLCanvasElement>(), view = $state.raw<RouteView>(), can = $state({ fit: true, in: true, out: true })
  let vw = $state(innerWidth), at = $state(0), list = $state<HTMLElement>()
  const inset = $derived<Inset>(vw < 760 ? { top: 84, right: 34, bottom: 232, left: 34, corner: [68, 172] } : { top: 80, right: 100, bottom: 116, left: 100, corner: [72, 176] })
  const stops = $derived(run ? [...new Set(run.stations)].map(s => world.station.get(s)!) : [])

  const ran = $derived(run && ranOf(world, run)), pics = $derived(run && ran ? shots(run, ran.entry) : [])
  const near = (p: { at: number; loose: boolean }) => (p.loose ? 'near ' : 'at ') + stName(world, run!.stations[Math.floor(p.at)])
  let looking = $state<number | null>(null)
  /** Which file is showing. It changes if the run is marked or taken back while this is open. */
  const path = $derived(run && pathOf(world, run))

  async function open(r: string) {
    geo = undefined; lost = false
    try { const g = await wayOf(world, run!); if (r === id) geo = g && g.line?.length > 1 ? g : null } catch { if (r === id) lost = true }
  }
  $effect(() => { if (path) untrack(() => open(run!.id)) })
  async function streets(v: RouteView) { noStreets = false; try { const s = await loadMain(); if (view === v) v.setStreets(s) } catch { if (view === v) noStreets = true } }
  $effect(() => {
    if (!canvas || !geo || !run) return
    const v = new RouteView(canvas, { route: geo.line, km: geo.km, stops: run.stations.map(s => world.station.get(s)!), inset: untrack(() => inset), photos: pics.map(s => ({ src: photoUrl(s.photo.src), at: s.at })), onphoto: i => looking = i, cell: loadCell, onview: x => can = x })
    view = v; loadWide().then(d => { if (view === v) v.setWide(d) }).catch(() => {}); streets(v)
    return () => { v.destroy(); if (view === v) view = undefined }
  })
  $effect(() => { view?.setInset(inset) })
  // Lost signal is likely out on a run, so try again when it comes back.
  onMount(() => { const on = () => { if (lost && run) open(run.id); else if (noStreets && view) streets(view); else view?.again() }; const seen = () => { if (!document.hidden) on() }; addEventListener('online', on); document.addEventListener('visibilitychange', seen); return () => { removeEventListener('online', on); document.removeEventListener('visibilitychange', seen) } })

  function key(e: KeyboardEvent) {
    if (looking !== null || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === 'Escape') { leave(back); return }
    if (!view || list?.contains(e.target as Node) && e.key.startsWith('Arrow')) return
    const step = e.shiftKey ? 320 : 120, k: Record<string, () => void> = { ArrowLeft: () => view!.pan(-step, 0), ArrowRight: () => view!.pan(step, 0), ArrowUp: () => view!.pan(0, -step), ArrowDown: () => view!.pan(0, step), '+': () => view!.zoom(1), '=': () => view!.zoom(1), '-': () => view!.zoom(-1), _: () => view!.zoom(-1), 0: () => view!.fit() }
    if (k[e.key]) { e.preventDefault(); k[e.key]() }
  }
  // One tab stop for all the stations; the arrows walk along them and the map follows.
  function walk(e: KeyboardEvent) { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); at = Math.max(0, Math.min(stops.length - 1, at + d)); (list?.children[at]?.firstElementChild as HTMLElement | null)?.focus() }
</script>
<svelte:window onkeydown={key} bind:innerWidth={vw} />
<svelte:head><title>{run ? `Route, ${runName(world, run)}, ${SITE.name}` : SITE.name}</title></svelte:head>
<main class="app" style={run && lineStyle(world.line.get(run.line)!)}>
  <h1 class="sr">{run ? `Route, ${runName(world, run)}` : 'No such run'}</h1>
  {#if geo}<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_interactive_element_to_noninteractive_role -->
    <canvas bind:this={canvas} tabindex="0" role="application" aria-label="Map of the route. Arrow keys move it, plus and minus zoom, 0 shows the whole route."></canvas>{/if}
  <a class="btn plain float close" href={back} onclick={e => { if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); leave(back) }}>Close</a>
  {#if geo && run}
    <div class="zoom">
      <button class="float" aria-label="Zoom in" disabled={!can.in} onclick={() => view?.zoom(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
      <button class="float" aria-label="Zoom out" disabled={!can.out} onclick={() => view?.zoom(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button>
      <button class="float" aria-label="Show the whole route" disabled={can.fit} onclick={() => view?.fit()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg></button>
    </div>
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <ol class="sr" bind:this={list} onkeydown={walk} aria-label="Stations">{#each stops as s, i (s.id)}<li><button tabindex={i === at ? 0 : -1} onfocus={e => { at = i; if (e.currentTarget.matches(':focus-visible')) view?.show(s.id) }} onclick={() => view?.show(s.id)}>{stName(world, s.id)}</button></li>{/each}</ol>
    {#if pics.length}<ol class="sr" aria-label="Photos">{#each pics as p, i (p.photo.src)}<li><button onclick={() => looking = i}>Photo {near(p)}</button></li>{/each}</ol>{/if}
    <div class="foot float"><b>{n1(geo.km)} km</b><Gpx id={path!} /></div>
    {#if noStreets}<p class="note float" role="status">The streets did not load.<button class="link tap" onclick={() => view && streets(view)}>Try again</button></p>{/if}
  {:else}
    <div class="say2" role="status">
      {#if !run}<p>That link does not match a run.</p>
      {:else if lost}<p>The route did not load.</p><button class="btn" onclick={() => open(run.id)}>Try again</button>
      {:else if geo === null}<p>Nobody has drawn this route yet.</p>
      {:else}<p>Loading the route</p>{/if}
    </div>
  {/if}
</main>
{#if looking !== null}<Viewer {world} shots={pics} start={looking} onclose={() => looking = null} />{/if}
<style>
  main { position: absolute; inset: 0 0 auto; height: calc(100dvh + var(--under)); overflow: clip; background: light-dark(var(--soft), var(--page)) }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
  canvas:active { cursor: grabbing } canvas:focus-visible { outline-offset: -4px }
  .float { background: light-dark(var(--page), var(--soft)); box-shadow: 0 2px 14px rgb(18 19 23 / .17) }
  .close { position: absolute; z-index: 1; top: calc(12px + env(safe-area-inset-top)); left: 12px }
  .zoom { position: absolute; top: calc(12px + env(safe-area-inset-top)); right: 12px; display: grid; gap: 8px }
  .zoom button { width: 48px; height: 48px; padding: 0; display: grid; place-items: center; border: 0; border-radius: 50%; color: var(--ink); cursor: pointer; touch-action: manipulation; transition: scale .3s var(--spring) } .zoom button:active { scale: .94 } .zoom button:disabled { cursor: default } .zoom button:disabled svg { opacity: .35 }
  svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round }
  .foot { position: absolute; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom) + var(--under)); translate: -50%; width: max-content; max-width: calc(100% - 24px); display: flex; align-items: center; gap: 1.1rem; padding: 6px 6px 6px 1.4rem; border-radius: 99px; white-space: nowrap; font-size: 1.15rem }
  .foot :global(.btn) { min-width: 0; white-space: normal; font-size: 1.0625rem; background: var(--ink); color: var(--page) }
  .note { position: absolute; left: 50%; bottom: calc(88px + env(safe-area-inset-bottom) + var(--under)); translate: -50%; display: flex; align-items: center; gap: .6rem; padding: 0 1.2rem; border-radius: 99px; white-space: nowrap } .note button { border: 0; padding: 0; background: none; cursor: pointer }
  .say2 { position: absolute; inset: 0 0 var(--under); display: grid; place-content: center; justify-items: center; gap: 1rem; padding: 2rem; text-align: center }
  @media (min-width: 760px) { .close { top: 16px; left: 16px } .zoom { top: 16px; right: 16px } }
</style>
