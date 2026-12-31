<script lang="ts">
  // One run as a picture, with one button to copy it.
  import '../lib/ui/ui.css'
  import type { World } from '../lib/data'
  import type { Run } from '../lib/types'
  import { progress } from '../lib/progress'
  import { route } from '../lib/router.svelte'
  import { SIZES, drawCard } from '../lib/print/card'
  import { fontsReady, lineTitle, loadPhoto, longDate, spread, type Pt } from '../lib/print/shared'
  let { world, id }: { world: World; id: string } = $props()

  const num = $derived(progress(world.net, world.log).number), { w, h } = SIZES.portrait
  const newest = $derived([...world.log.entries].sort((a, b) => (num.get(b.id) ?? 0) - (num.get(a.id) ?? 0)).filter(e => world.run.has(e.runId)))
  const entry = $derived(newest.find(e => e.id === id) ?? newest.find(e => e.runId === id))
  const run = $derived(entry ? world.run.get(entry.runId) : world.run.get(id))
  const name = (s: string) => world.station.get(s)?.name ?? s
  const title = (r: Run) => `${name(r.from)} to ${name(r.to)}`
  let blob = $state.raw<Blob | null>(null), url = $state(''), said = $state(''), failed = $state(false)

  const get = (u: string) => fetch(u).then(r => r.ok ? r.json() : undefined).catch(() => undefined)
  const schematic = get('data/schematic.json')
  const geo = $derived(run ? get(`geo/${run.id}.json`) as Promise<{ km: number; line: Pt[] } | undefined> : undefined)

  $effect(() => {
    if (!run) return
    const e = entry, r = run, g = geo; let old = false, mine = ''
    blob = null; url = said = ''; failed = false
    void (async () => {
      try {
        const photos = spread(e?.photos ?? [], 4), [sch, shape, got] = await Promise.all([schematic, g, Promise.allSettled(photos.map(loadPhoto)), fontsReady()])
        if (old) return
        const el = document.createElement('canvas')
        drawCard(el, { world, run: r, entry: e, geo: shape?.line, geoKm: shape?.km, schematic: sch, images: got.flatMap(x => x.status === 'fulfilled' ? [x.value] : []), caption: photos.length === 1 ? photos[0].caption : undefined }, 'portrait', 'route')
        // Made ahead of the tap: phones only allow copying straight from one.
        const b = await new Promise<Blob | null>(ok => el.toBlob(ok, 'image/png'))
        if (old) return
        if (b) { blob = b; url = mine = URL.createObjectURL(b) } else failed = true
      } catch (err) { console.error(err); if (!old) failed = true }
    })()
    return () => { old = true; if (mine) URL.revokeObjectURL(mine) }
  })

  // Copying, or on a browser that cannot copy pictures, the nearest thing it can do.
  const file = $derived(blob && run ? new File([blob], `could-jog-it-run-${run.order}.png`, { type: 'image/png' }) : null)
  const how = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write ? 'Copy' : navigator.canShare?.({ files: [new File([], 'a.png', { type: 'image/png' })] }) ? 'Share' : 'Save'
  let timer: ReturnType<typeof setTimeout> | undefined
  async function press() {
    if (!file || !blob) return
    clearTimeout(timer)
    try {
      if (how === 'Copy') { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); said = 'Copied' }
      else if (how === 'Share') await navigator.share({ files: [file] })
      else { const a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); said = 'Saved' }
    } catch (e) { if ((e as Error).name !== 'AbortError') said = 'Hold the picture to copy it' }
    timer = setTimeout(() => said = '', 2500)
  }
</script>

<svelte:head><title>{run ? `Run ${run.order}, ${title(run)}, Could Jog It` : 'Could Jog It'}</title></svelte:head>
<main class="wide">
  <a class="btn plain" href={route.from || (run ? `#/run/${run.id}` : '#/')}>Close</a>
  {#if run}
    <h1 class="sr">Run {run.order}, {title(run)}</h1>
    <div class="card" style:--ratio={w / h}>
      <div class="pic">{#if url}<img src={url} width={w} height={h} alt="Card for run {run.order}, {lineTitle(world.line.get(run.line)!)}, {title(run)}{entry ? `, ${longDate(entry.date)}` : ''}" />{:else if failed}<p role="alert">The card could not be made. Refresh and try again.</p>{/if}</div>
      <button class="btn" disabled={!blob} onclick={press} aria-live="polite">{said || `${how} card`}</button>
    </div>
  {:else}
    <h1>Pick a run</h1>
    {#if id}<p>There is no run called “{id}”. </p>{/if}
    <ul>
      {#each newest as e}<li><a href="#/card/{encodeURIComponent(e.id)}">Run {world.run.get(e.runId)!.order}, {title(world.run.get(e.runId)!)}</a></li>{/each}
      {#each world.log.planned.filter(p => world.run.has(p.runId) && !newest.some(e => e.runId === p.runId)) as p}<li><a href="#/card/{p.runId}">Run {world.run.get(p.runId)!.order}, {title(world.run.get(p.runId)!)}</a></li>{/each}
    </ul>
  {/if}
</main>

<style>
  main > h1:not(.sr) { margin: 1.4rem 0 1rem; font-size: clamp(2rem, 8vw, 2.6rem); letter-spacing: -.03em }
  /* The whole card and its button fit on one screen. */
  .card { display: grid; gap: .8rem; width: min(100%, (100svh - 11.5rem) * var(--ratio)); margin: 1rem auto 0 }
  .pic { display: grid; place-items: center; aspect-ratio: var(--ratio); border-radius: 28px; overflow: hidden; background: var(--soft) } .pic p { padding: 1.5rem; font-weight: 500; text-align: center }
  img { display: block; width: 100%; height: auto; -webkit-touch-callout: default }
  .card .btn { width: 100%; min-height: 56px; padding-inline: .5rem }
  ul { display: grid; gap: 3px; margin: 1rem 0 0; padding: 0; list-style: none; border-radius: 26px; overflow: hidden }
  li a { display: flex; align-items: center; min-height: 56px; padding: .5rem 1.2rem; border-radius: 8px; background: var(--soft); color: inherit; font-weight: 600; text-decoration: none }
</style>
