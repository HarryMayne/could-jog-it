<script module lang="ts">
  import type { Schematic } from './geometry'
  let layout: Promise<Schematic> | undefined
  const get = (file: string) => fetch(`data/${file}`).then(r => { if (!r.ok) throw new Error(`${file}: ${r.status}`); return r.json() })
  const loadLayout = () => layout ??= get('schematic.json').catch(e => { layout = undefined; throw e })
  // Parks and water for the real map.
  let london: Promise<any> | undefined
  const loadLondon = () => london ??= get('london.json').catch(e => { london = undefined; throw e })
</script>
<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import { MapEngine, type State } from './engine'
  type Inset = { top: number; right: number; bottom: number; left: number }
  let { world, progress, view = $bindable('diagram'), selectedRun = null, selectedStation = null, planned = [], inset, interactive = true, animateRun = null, part = null, real = true, onrun, onstation }: {
    world: World; progress: Progress; view?: 'diagram' | 'geographic'; selectedRun?: string | null; selectedStation?: string | null; planned?: string[]
    inset?: Inset; interactive?: boolean; animateRun?: string | null; part?: [number, number] | null; /** Whether the real map can be opened from here. An invite's cannot, and its progress is only that run lit up, so it is not read out. */ real?: boolean; onrun?: (id: string) => void; onstation?: (id: string) => void
  } = $props()
  let box: HTMLDivElement, canvas: HTMLCanvasElement
  let engine = $state.raw<MapEngine>(), failed = $state(false), atFit = $state(false)
  const names = $derived([...world.net.stations].sort((a, b) => a.name.localeCompare(b.name)))
  const current = (): State => ({ progress, view, selectedRun, selectedStation, planned, inset: inset ?? { top: 0, right: 0, bottom: 0, left: 0 }, interactive, animateRun, part })

  onMount(() => {
    let gone = false
    loadLayout().then(s => {
      if (gone) return
      engine = new MapEngine(canvas, box, world, s, untrack(current), { run: id => onrun?.(id), station: id => onstation?.(id), fit: f => atFit = f })
      if (import.meta.env.DEV) Object.assign(window, { map: engine })
    }).catch(() => failed = true)
    return () => { gone = true; engine?.destroy() }
  })
  $effect(() => { const s = current(); engine?.update(s) })
  // Fetched once the page is quiet, so it is there when the real map is opened. Without it the map still works, with the drawn river.
  $effect(() => {
    const e = engine; if (!e) return
    const fetchIt = () => { loadLondon().then(d => { if (engine === e) e.setBackdrop(d) }).catch(() => {}) }
    if (view === 'geographic') { untrack(fetchIt); return }
    if (!interactive || !real || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
    const id = setTimeout(fetchIt, 1500); return () => clearTimeout(id)
  })

  function key(e: KeyboardEvent) {
    if (!interactive || !engine || e.target !== box) return
    const step = 80, moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (moves[e.key]) engine.panBy(...moves[e.key]); else if (e.key === '+' || e.key === '=') engine.zoomBy(1.5); else if (e.key === '-') engine.zoomBy(1 / 1.5); else if (e.key === '0') engine.toggleFit(); else return
    e.preventDefault()
  }
</script>

<!-- The canvas is a picture; the map is reachable by keyboard through the group (arrows, + and -) and the station list. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div class="map" bind:this={box} class:interactive role={interactive ? 'group' : 'img'} tabindex={interactive ? 0 : undefined} onkeydown={key}
  aria-label={`Map of the lines, ${view === 'diagram' ? 'drawn as a diagram' : 'drawn to scale'}.${real ? ` ${progress.stations.size} of ${progress.stationsTotal} stations run.` : ''}${interactive ? ' Arrow keys move it, plus and minus zoom.' : ''}`}>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
  {#if failed}<p class="failed">The map drawing did not load. Refresh to try again.</p>{/if}
  {#if interactive}
    <label class="jump">Go to a station
      <select onchange={e => { const id = e.currentTarget.value; if (id) { engine?.focusStation(id); onstation?.(id) } }}>
        <option value="">Choose</option>
        {#each names as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
      </select>
    </label>
    <div class="controls" style:right="{(inset?.right ?? 0) + 12}px" style:bottom="{(inset?.bottom ?? 0) + 12}px">
      <button type="button" class="zoom" aria-label="Zoom in" onclick={() => engine?.zoomBy(1.7)}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg></button>
      <button type="button" class="zoom" aria-label="Zoom out" onclick={() => engine?.zoomBy(1 / 1.7)}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12" /></svg></button>
      <button type="button" aria-label={atFit ? 'Show central London' : 'Show the whole map'} onclick={() => engine?.toggleFit()}><svg viewBox="0 0 20 20" aria-hidden="true">
        {#if atFit}<path d="M8 3v5H3M12 3v5h5M8 17v-5H3M12 17v-5h5" />{:else}<path d="M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5" />{/if}</svg></button>
    </div>
  {/if}
</div>

<style>
  .map { position: relative; width: 100%; height: 100%; min-height: 0; overflow: hidden; background: var(--page); outline-offset: -3px }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block }
  .interactive canvas { touch-action: none; cursor: grab }
  .interactive canvas:global(.over) { cursor: pointer }
  .interactive canvas:active { cursor: grabbing }
  .controls { position: absolute; display: grid; border-radius: 22px; overflow: hidden; background: light-dark(var(--card), var(--soft)); box-shadow: 0 2px 10px rgb(0 0 0 / .16) }
  .controls button { width: 44px; height: 44px; padding: 12px; border: 0; background: none; cursor: pointer }
  .controls button:hover { background: color-mix(in srgb, var(--ink) 8%, transparent) }
  .controls button:focus-visible { outline-offset: -3px; border-radius: 22px }
  .controls svg { display: block; width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round }
  @media (max-width: 759px) { .controls .zoom { display: none } }
  .jump { position: absolute; left: 12px; top: 12px; z-index: 2; background: var(--card); color: var(--ink); padding: .6rem .8rem; border-radius: 22px }
  .jump:not(:focus-within) { width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
  .jump select { min-height: 44px; margin-left: .5rem; background: var(--card) }
  .failed { position: absolute; inset: 0; display: grid; place-content: center; margin: 0; padding: 2rem; text-align: center }
</style>
