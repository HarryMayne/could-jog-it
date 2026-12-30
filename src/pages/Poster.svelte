<script lang="ts">
  import { photoUrl, type World } from '../lib/data'
  import { SITE } from '../lib/config'
  import { progress } from '../lib/progress'
  import { drawing, type Drawing } from '../lib/print/drawing'
  import { PAPERS, PH, PW, choose, layout } from '../lib/print/poster'
  import { posterPng } from '../lib/print/raster'
  import { ADDRESS, BODY, DISPLAY, INK, MUTED, PAPER, TAPE, UNRUN, fontsReady, isDone, loadPhoto, longDate, textOn } from '../lib/print/shared'
  let { world }: { world: World } = $props()

  // Only the kind of poster is a choice until something has been run
  // svelte-ignore state_referenced_locally
  let kind = $state<'progress' | 'blank'>(world.log.entries.length ? 'progress' : 'blank')
  let paper = $state<keyof typeof PAPERS>('a3')
  let maps = $state.raw<{ thin: Drawing; broad: Drawing }>()
  let ready = $state(false)
  let lost = $state<Set<string>>(new Set())
  let busy = $state(false)
  let said = $state('')
  let svg = $state<SVGSVGElement>()

  void fetch('data/schematic.json').then(r => r.ok ? r.json() : undefined).catch(() => undefined).then(s => { maps = { thin: drawing(world.net, s), broad: drawing(world.net, s, true) } })

  const E = 150, blank = $derived(kind === 'blank'), map = $derived(blank ? maps?.broad : maps?.thin)
  const prog = $derived(progress(world.net, blank ? { ...world.log, entries: [] } : world.log))
  const picks = $derived(blank ? [] : choose(world, prog).map(p => ({ ...p, photos: p.photos.filter(x => !lost.has(x.src)) })).filter(p => p.photos.length))
  const head = { x: E, y: E, w: 1900, h: 400 }, foot = { x: E, y: PH - E - 390, w: PW - 2 * E, h: 390 }
  const lay = $derived(map && layout(world, map, picks, head, foot))
  const sw = $derived(lay && map ? map.stroke * lay.scale : 0)
  const fs = $derived(lay && map ? map.font * lay.scale : 0)
  const today = longDate(new Date().toISOString().slice(0, 10))
  const lines = $derived(world.net.lines.map(l => { const runs = world.net.runs.filter(r => r.line === l.id); return { ...l, runs: runs.length, done: runs.filter(r => prog.runsDone.has(r.id)).length, begun: prog.edges.get(l.id)!.size > 0 } }))
  const ROWS = 5, keyX = $derived(blank ? E : E + 1980)
  const keyW = $derived((PW - E - keyX) / Math.ceil(world.net.lines.length / ROWS))

  $effect(() => {
    const all = picks.flatMap(p => p.photos); ready = false
    void Promise.all([fontsReady(), Promise.allSettled(all.map(p => loadPhoto(p).catch(() => { throw p.src })))]).then(([, got]) => {
      const bad = got.flatMap(r => r.status === 'rejected' ? [r.reason as string] : [])
      if (bad.length) lost = new Set([...lost, ...bad]); else ready = true
    })
  })

  async function png() {
    if (!svg) return
    busy = true; said = 'Drawing the image. This can take a few seconds.'
    try {
      const { blob, width } = await posterPng(svg), a = document.createElement('a')
      a.href = URL.createObjectURL(blob); a.download = `could-jog-it-poster${blank ? '-blank' : ''}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000)
      said = `Image saved, ${width.toLocaleString('en-GB')} pixels wide`
    } catch (e) { console.error(e); said = 'The image could not be made here. Print to PDF instead.' }
    busy = false
  }
</script>

<svelte:head>
  <title>Poster, Could Jog It</title>
  {@html `<style>@page { size: ${PAPERS[paper].w}mm ${PAPERS[paper].h}mm; margin: 0 } @media print { html, body { margin: 0 !important; background: #fff !important } .poster { width: ${PAPERS[paper].w}mm !important; height: ${PAPERS[paper].h - 0.5}mm !important } }</style>`}
</svelte:head>

<main>
  <div class="bar">
    <a href="#/">Back to the map</a>
    <h1>Poster</h1>
    <fieldset><legend>Version</legend>
      <label><input type="radio" bind:group={kind} value="progress" />Our progress{world.log.entries.length ? ', with photos' : ' so far'}</label>
      <label><input type="radio" bind:group={kind} value="blank" />Blank, to colour in</label>
    </fieldset>
    <fieldset><legend>Paper</legend>
      {#each Object.entries(PAPERS) as [k, p]}<label><input type="radio" bind:group={paper} value={k} />{p.label}</label>{/each}
    </fieldset>
    <div class="actions">
      <button class="main" disabled={!ready || !lay} onclick={() => print()}>Print or save as PDF</button>
      <button disabled={!ready || !lay || busy} onclick={png}>Download image</button>
    </div>
    <p role="status">{said || (lost.size ? `${lost.size === 1 ? 'One photo' : `${lost.size} photos`} did not load, so ${lost.size === 1 ? 'it is' : 'they are'} left out.` : 'Print landscape at full size, with background graphics on.')}</p>
  </div>

  {#if map && lay}
    {@const { ox, oy, scale, strips } = lay}
    <svg bind:this={svg} class="poster" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {PW} {PH}" role="img"
      aria-label={blank ? 'Blank map of the network, to colour in' : `Map of the network with ${prog.runsDone.size} of ${world.net.runs.length} runs coloured in`}>
      <rect width={PW} height={PH} fill={PAPER} />
      {#if !blank && map.river}<path d={map.river} transform="translate({ox} {oy}) scale({scale})" fill="none" stroke="#cfe0ef" stroke-width={map.stroke * 3} stroke-linejoin="round" stroke-linecap="round" />{/if}
      <!-- Leader lines run under the track and the names, so they hide neither -->
      {#each strips as s}<path d="M{s.from.join(' ')}L{s.to.join(' ')}" stroke={world.line.get(s.run.line)!.color} stroke-width="6" />{/each}
      <g transform="translate({ox} {oy}) scale({scale})" fill="none" stroke-linecap="round" stroke-linejoin="round">
        {#if blank}
          <!-- Hollow track: an outline to fill with a pen -->
          {#if map.river}<path d={map.river} stroke="#e3ebf4" stroke-width={map.stroke * 3} />{/if}
          {#each map.segs as s}<path d={s.d} stroke="#8d97b0" stroke-width={map.stroke} />{/each}
          {#each map.segs as s}<path d={s.d} stroke={PAPER} stroke-width={map.stroke * 0.72} />{/each}
        {:else}
          {#each map.segs as s}{#if !isDone(prog, s.line, s.a, s.b)}<path d={s.d} stroke={UNRUN} stroke-width={map.stroke * 0.8} />{/if}{/each}
          {#each map.segs as s}{#if isDone(prog, s.line, s.a, s.b)}<path d={s.d} stroke={world.line.get(s.line)!.color} stroke-width={map.stroke} />{/if}{/each}
        {/if}
      </g>
      <g transform="translate({ox} {oy}) scale({scale})" fill="none" stroke-linecap="round" stroke-linejoin="round">
        {#each world.net.stations as s}
          {@const m = map.marks.get(s.id)}
          {#if m}
            {@const big = s.lines.length > 1 ? 1.2 : 0.8}
            <path d={m} stroke={prog.stations.has(s.id) ? INK : '#8d97b0'} stroke-width={map.stroke * big} />
            <path d={m} stroke={PAPER} stroke-width={map.stroke * (big - (s.lines.length > 1 ? 0.42 : 0.34))} />
          {/if}
        {/each}
      </g>
      {#each map.labels as l}
        <text x={ox + l.x * scale} y={oy + l.y * scale} text-anchor={l.anchor} paint-order="stroke" stroke={PAPER} stroke-width={blank ? 0 : fs * 0.22} stroke-linejoin="round" font-family={BODY} font-size={fs} font-weight={prog.stations.has(l.id) ? 600 : 400} fill={blank || prog.stations.has(l.id) ? INK : MUTED}>
          {#each l.lines as t, i}<tspan x={ox + l.x * scale} dy={i ? map.leading * scale : 0}>{t}</tspan>{/each}
        </text>
      {/each}

      {#each strips as s}<circle cx={s.to[0]} cy={s.to[1]} r={sw * 0.5 + 6} fill={world.line.get(s.run.line)!.color} stroke={PAPER} stroke-width="5" />{/each}
      {#each strips as s}
        {@const line = world.line.get(s.run.line)!}
        <g transform="rotate({s.tilt} {s.x + s.w / 2} {s.y + s.h / 2}) translate({s.x} {s.y})">
          <rect width={s.w} height={s.h} fill={line.color} />
          {#each s.photos as p, i}
            {@const x = 22 + (s.across ? i * (s.pw + 22) : 0)}{@const y = 22 + (s.across ? 0 : i * (s.ph + 22))}
            <image href={photoUrl(p.src)} {x} {y} width={s.pw} height={s.ph} preserveAspectRatio="xMidYMid slice" />
          {/each}
          <text x={s.w / 2} y={s.h - 24} text-anchor="middle" font-family={BODY} font-weight="600" font-size={Math.min(44, s.w / (`Run ${prog.number.get(s.entry.id)}, ${line.name}`.length * 0.49))} fill={textOn(line.color)}>Run {prog.number.get(s.entry.id)}, {line.name}</text>
          <rect x={s.w / 2 - 65} y="-24" width="130" height="44" fill={TAPE} opacity=".92" transform="rotate(-3 {s.w / 2} 0)" />
        </g>
      {/each}

      <text x={E - 8} y={E + 185} font-family={DISPLAY} font-size="250" fill={INK}>{SITE.name}</text>
      <text x={E} y={E + 330} font-family={BODY} font-size="68" fill={INK}>{blank ? 'Every line in London, on foot. Colour in each one once you have run it.' : SITE.tagline}</text>

      {#if !blank}
        <text x={E} y={foot.y + 150} font-family={DISPLAY} font-size="170" fill={INK}>{prog.runsDone.size} of {world.net.runs.length} runs</text>
        <text x={E} y={foot.y + 240} font-family={BODY} font-size="62" fill={INK}>{Math.round(prog.kmDone)} of {Math.round(prog.kmTotal)} km, {prog.stations.size} of {prog.stationsTotal} stations</text>
        <text x={E} y={foot.y + 318} font-family={BODY} font-size="62" fill={INK}>{today}</text>
      {/if}
      {#each lines as l, i}
        {@const x = keyX + Math.floor(i / ROWS) * keyW}{@const y = foot.y + 45 + (i % ROWS) * 66}
        <rect x={x + 4} y={y - 14} width="112" height="28" rx="14" fill={blank || l.begun ? l.color : PAPER} stroke={blank || l.begun ? l.color : UNRUN} stroke-width="8" />
        <text x={x + 146} y={y + 17} font-family={BODY} font-size="50" fill={INK}>{l.name}<tspan fill={MUTED} dx="16">{blank ? `${l.runs} ${l.runs === 1 ? 'run' : 'runs'}` : `${l.done} of ${l.runs}`}</tspan></text>
      {/each}
      <text x={PW - E} y={PH - E + 32} text-anchor="end" font-family={BODY} font-size="38" fill={MUTED}>{ADDRESS}. Unofficial, and nothing to do with Transport for London.</text>
    </svg>
  {:else}<p role="status">Drawing the map</p>{/if}
</main>

<style>
  main { padding: .5rem 1rem 3rem; max-width: 100rem; margin: 0 auto }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem 2rem; margin-bottom: 1rem }
  .bar > a { color: inherit; display: inline-flex; min-height: 44px; align-items: center; width: 100% }
  h1 { font-size: 1.75rem }
  fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0 1.25rem }
  legend { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden }
  label { display: inline-flex; align-items: center; gap: .5rem; min-height: 44px; cursor: pointer }
  input { width: 1.25rem; height: 1.25rem; margin: 0; accent-color: var(--ink) }
  .actions { display: flex; flex-wrap: wrap; gap: .5rem }
  button { min-height: 48px; padding: 0 1.25rem; border: 2px solid var(--ink); border-radius: 6px; background: none; cursor: pointer }
  .main { background: var(--ink); color: var(--page) }
  button:disabled { opacity: .5; cursor: default }
  .bar p { margin: 0; width: 100%; color: var(--muted) }
  .poster { display: block; width: 100%; height: auto; box-shadow: 0 0 0 1px var(--rule); print-color-adjust: exact; -webkit-print-color-adjust: exact }
  @media print {
    main { padding: 0; margin: 0; max-width: none }
    .bar { display: none }
    .poster { box-shadow: none; break-inside: avoid }
  }
</style>
