<script lang="ts">
  import '../lib/ui/ui.css'
  import { photoUrl, type World } from '../lib/data'
  import { SITE } from '../lib/config'
  import { progress } from '../lib/progress'
  import { drawing, type Drawing } from '../lib/print/drawing'
  import { GAP, PAPERS, PH, PW, TAG, choose, layout } from '../lib/print/poster'
  import { logs } from '../lib/logs.svelte'
  import NoLog from '../lib/ui/NoLog.svelte'
  import { today } from '../lib/upload/names'
  import { posterPng } from '../lib/print/raster'
  import { ADDRESS, FACE, INK, PAPER, RIVER, faint, fontsReady, isDone, loadPhoto, longDate, textOn } from '../lib/print/shared'
  let { world }: { world: World } = $props()

  // Only the kind of poster is a choice until something has been run
  const any = $derived(world.log.entries.length > 0)
  let kind = $derived<'progress' | 'blank'>(any ? 'progress' : 'blank')
  let paper = $state<keyof typeof PAPERS>('a3')
  let map = $state.raw<Drawing>()
  let ready = $state(false)
  let lost = $state<Set<string>>(new Set())
  let busy = $state(false)
  let said = $state('')
  let svg = $state<SVGSVGElement>()

  void fetch('data/schematic.json').then(r => r.ok ? r.json() : undefined).catch(() => undefined).then(s => map = drawing(world.net, s))

  const E = 150, blank = $derived(kind === 'blank')
  const prog = $derived(progress(world.net, blank ? { ...world.log, entries: [] } : world.log, world.routes))
  const picks = $derived(blank ? [] : choose(world, prog).map(p => ({ ...p, photos: p.photos.filter(x => !lost.has(x.src)) })).filter(p => p.photos.length))
  const head = { x: E, y: E, w: 1900, h: 250 }, foot = { x: E, y: PH - E - 390, w: PW - 2 * E, h: 390 }
  const lay = $derived(map && layout(world, map, picks, head, foot))
  const fs = $derived(lay && map ? map.font * lay.scale : 0)
  const whole = (km: number) => Math.round(km).toLocaleString('en-GB')
  const date = longDate(today())
  const lines = $derived(world.net.lines.map(l => { const runs = world.net.runs.filter(r => r.line === l.id); return { ...l, runs: runs.length, done: runs.filter(r => prog.runsDone.has(r.id)).length, begun: prog.edges.get(l.id)!.size > 0, off: map?.segs.filter(s => s.line === l.id && !isDone(prog, l.id, s.a, s.b)).map(s => s.d).join('') ?? '', on: map?.segs.filter(s => s.line === l.id && isDone(prog, l.id, s.a, s.b)).map(s => s.d).join('') ?? '' } }))
  const ROWS = 5, keyX = $derived(blank ? E : E + 2080)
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

<main class="wide">{#if logs.at !== 'ready'}<a class="btn plain" href="#/">Back to the map</a><NoLog />{:else}
  <div class="bar">
    <a class="btn plain" href="#/">Back to the map</a>
    <h1>Poster</h1>
    <fieldset class="pick"><legend class="sr">Version</legend>
      <label><input type="radio" bind:group={kind} value="progress" />Our progress</label>
      <label><input type="radio" bind:group={kind} value="blank" />Blank, to colour in</label>
    </fieldset>
    <fieldset class="pick"><legend class="sr">Paper</legend>
      {#each Object.entries(PAPERS) as [k, p]}<label><input type="radio" bind:group={paper} value={k} />{p.label}</label>{/each}
    </fieldset>
    <div class="row">
      <button class="btn" disabled={!ready || !lay} onclick={() => print()}>Print or save as PDF</button>
      <button class="btn plain" disabled={!ready || !lay || busy} onclick={png}>Download image</button>
    </div>
    <p role="status">{said || (lost.size ? `${lost.size === 1 ? 'One photo' : `${lost.size} photos`} did not load, so ${lost.size === 1 ? 'it is' : 'they are'} left out.` : 'Print landscape at full size, with background graphics on.')}</p>
  </div>

  {#if map && lay}
    {@const { ox, oy, scale, strips } = lay}
    {@const place = `translate(${ox} ${oy}) scale(${scale})`}
    <svg bind:this={svg} class="poster" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {PW} {PH}" role="img" font-family={FACE}
      aria-label={blank ? 'Blank map of the network, to colour in' : `Map of the network with ${prog.runsDone.size} of ${world.net.runs.length} runs coloured in`}>
      <rect width={PW} height={PH} fill={PAPER} />
      <g transform={place} fill="none" stroke-linecap="round" stroke-linejoin="round">
        {#if map.river}<path d={map.river} stroke={RIVER} stroke-width={map.stroke * 3.2} />{/if}
        {#if blank}
          <!-- Hollow track: an outline in the line's own colour, to fill with a pen -->
          {#each lines as l}<path d={l.off} stroke={l.color} stroke-width={map.stroke} /><path d={l.off} stroke={PAPER} stroke-width={map.stroke * 0.74} />{/each}
        {:else}
          {#each lines as l}<path d={l.off} stroke={faint(l)} stroke-width={map.stroke} />{#if l.mode !== 'tube'}<path d={l.off} stroke={PAPER} stroke-width={map.stroke * 0.34} />{/if}{/each}
        {/if}
      </g>
      <g transform={place} fill="none" stroke-linecap="round" stroke-linejoin="round">
        {#each lines as l}{#if l.on}<path d={l.on} stroke={l.color} stroke-width={map.stroke * 1.08} />{#if l.mode !== 'tube'}<path d={l.on} stroke={PAPER} stroke-width={map.stroke * 0.34} />{/if}{/if}{/each}
        {#each world.net.stations as s}
          {@const m = map.marks.get(s.id)}
          {#if m && s.lines.length < 2}<path d={m} stroke={blank || prog.stations.has(s.id) ? INK : faint(world.line.get(s.lines[0])!, 0.7)} stroke-width={map.stroke * 0.6} stroke-linecap="butt" />{/if}
        {/each}
        {#each world.net.stations as s}
          {@const m = map.marks.get(s.id)}
          {#if m && s.lines.length > 1}<path d={m} stroke={INK} stroke-width={map.stroke * 1.75} /><path d={m} stroke={PAPER} stroke-width={map.stroke * 1.2} />{/if}
        {/each}
      </g>
      {#each map.labels as l}
        <text x={ox + l.x * scale} y={oy + l.y * scale} text-anchor={l.anchor} font-size={fs} font-weight={prog.stations.has(l.id) ? 700 : 500} fill={INK}>
          {#each l.lines as t, i}<tspan x={ox + l.x * scale} dy={i ? map.leading * scale : 0}>{t}</tspan>{/each}
        </text>
      {/each}

      {#each strips as s, k}
        {@const line = world.line.get(s.run.line)!}
        {@const size = Math.min(46, (s.w - 24) / (line.name.length * 0.54))}
        <clipPath id="photos-{k}"><rect x={s.x} y={s.y} width={s.w} height={s.h} rx="44" /></clipPath>
        <g clip-path="url(#photos-{k})">
          {#each s.photos as p, i}<image href={photoUrl(p.src)} x={s.x + (s.across ? i * (s.pw + GAP) : 0)} y={s.y + (s.across ? 0 : i * (s.ph + GAP))} width={s.pw} height={s.ph} preserveAspectRatio="xMidYMid slice" />{/each}
          <rect x={s.x} y={s.y + s.h - TAG} width={s.w} height={TAG} fill={line.color} />
        </g>
        <g fill={textOn(line.color)} text-anchor="middle" font-size={size}>
          <text x={s.x + s.w / 2} y={s.y + s.h - TAG / 2 - 5} font-weight="700">{line.name}</text>
          <text x={s.x + s.w / 2} y={s.y + s.h - TAG / 2 + size * 0.95} font-weight="500">Run {prog.place.get(s.run.id)}</text>
        </g>
      {/each}

      <text x={E - 14} y={E + 185} font-weight="680" letter-spacing="-8" font-size="250" fill={INK}>{SITE.name}</text>

      {#if !blank}
        <text x={E - 6} y={foot.y + 145} font-size="190" letter-spacing="-6" fill={INK}><tspan font-weight="700">{prog.stations.size}</tspan> of {prog.stationsTotal} stations</text>
        <text x={E} y={foot.y + 240} font-weight="500" font-size="66" fill={INK}>{prog.runsDone.size} of {world.net.runs.length} runs, {whole(prog.kmDone)} of {whole(prog.kmTotal)} km</text>
        <text x={E} y={foot.y + 322} font-weight="500" font-size="66" fill={INK}>{date}</text>
      {/if}
      {#each lines as l, i}
        {@const x = keyX + Math.floor(i / ROWS) * keyW}{@const y = foot.y + 25 + (i % ROWS) * 66}
        <rect {x} y={y - 18} width="112" height="36" rx="18" fill={blank || l.begun ? l.color : faint(l)} />
        <text x={x + 140} y={y + 17} font-size="48" font-weight="600" fill={INK}>{l.name}<tspan font-weight="400" dx="14">{blank ? `${l.runs} ${l.runs === 1 ? 'run' : 'runs'}` : `${l.done} of ${l.runs}`}</tspan></text>
      {/each}
      <g font-size="40" font-weight="500" fill={INK}>
        <text x={E} y={PH - E + 32}>{ADDRESS}</text>
        <text x={PW - E} y={PH - E + 32} text-anchor="end">Unofficial, and nothing to do with Transport for London. Powered by TfL Open Data. © OpenStreetMap contributors</text>
      </g>
    </svg>
  {:else}<p role="status">Drawing the map</p>{/if}
{/if}</main>

<style>
  main { max-width: 100rem }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: .8rem; margin-bottom: 1.4rem }
  h1 { width: 100%; font-size: clamp(2rem, 8vw, 2.6rem); letter-spacing: -.03em }
  .bar p { width: 100% }
  .pick { display: flex; gap: 3px; margin: 0; padding: 0; border: 0; min-width: 0; border-radius: 24px; overflow: hidden }
  .pick label { position: relative; flex: 1 1 auto; display: grid; place-items: center; min-height: 48px; padding: .3rem 1.1rem; border-radius: 6px; background: var(--soft); font-weight: 500; line-height: 1.15; text-align: center; cursor: pointer }
  .pick label:has(:checked) { background: var(--ink); color: var(--page); font-weight: 600 }
  .pick label:has(:focus-visible) { outline: 3px solid var(--focus); outline-offset: -4px }
  .pick input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer }
  .poster { display: block; width: 100%; height: auto; border-radius: 12px; print-color-adjust: exact; -webkit-print-color-adjust: exact }
  @media (max-width: 759px) { .pick, .row { width: 100% } .row .btn { flex: 1 0 auto } }
  @media print {
    main { padding: 0; margin: 0; max-width: none }
    .bar { display: none }
    .poster { border-radius: 0; break-inside: avoid }
  }
</style>
