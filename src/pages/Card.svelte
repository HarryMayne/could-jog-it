<script lang="ts">
  import '../lib/ui/ui.css'
  import type { World } from '../lib/data'
  import type { Photo, Run } from '../lib/types'
  import { progress } from '../lib/progress'
  import { photoUrl } from '../lib/data'
  import { SIZES, drawCard, type Hero, type SizeId } from '../lib/print/card'
  import { fontsReady, lineTitle, loadPhoto, longDate, spread, type Pt } from '../lib/print/shared'
  let { world, id }: { world: World; id: string } = $props()

  const num = $derived(progress(world.net, world.log).number)
  const newest = $derived([...world.log.entries].sort((a, b) => (num.get(b.id) ?? 0) - (num.get(a.id) ?? 0)).filter(e => world.run.has(e.runId)))
  const entry = $derived(newest.find(e => e.id === id) ?? newest.find(e => e.runId === id))
  const run = $derived(entry ? world.run.get(entry.runId) : world.run.get(id))
  const name = (s: string) => world.station.get(s)?.name ?? s
  const title = (r: Run) => `${name(r.from)} to ${name(r.to)}`

  let size = $state<SizeId>('portrait')
  let hero = $state<Hero>('route')
  let picked = $state.raw<Photo[]>([])
  let canvas = $state<HTMLCanvasElement>()
  let blob = $state<Blob | null>(null)
  let missing = $state(0)
  let said = $state('')
  let failed = $state(false)

  $effect(() => { picked = spread(entry?.photos ?? [], 4); said = '' })

  const get = (u: string) => fetch(u).then(r => r.ok ? r.json() : undefined).catch(() => undefined)
  const schematic = get('data/schematic.json')
  const geo = $derived(run ? get(`geo/${run.id}.json`) as Promise<{ km: number; line: Pt[] } | undefined> : undefined)

  let turn = 0
  $effect(() => {
    if (!canvas || !run) return
    const el = canvas, mine = ++turn, s = size, h = hero, e = entry, r = run, photos = [...picked], g = geo
    blob = null; failed = false
    void (async () => {
      try {
        const [sch, shape, got] = await Promise.all([schematic, g, Promise.allSettled(photos.map(loadPhoto)), fontsReady()])
        if (mine !== turn) return
        const images = got.flatMap(x => x.status === 'fulfilled' ? [x.value] : [])
        missing = got.length - images.length
        drawCard(el, { world, run: r, entry: e, geo: shape?.line, geoKm: shape?.km, schematic: sch, images, caption: photos.length === 1 ? photos[0].caption : undefined }, s, h)
        // Made ahead of the tap: phones only open the share sheet straight from one.
        const b = await new Promise<Blob | null>(ok => el.toBlob(ok, 'image/png'))
        if (mine === turn) { blob = b; failed = !b }
      } catch (err) { console.error(err); if (mine === turn) failed = true }
    })()
  })

  const file = $derived(blob && run ? new File([blob], `could-jog-it-run-${run.order}-${size}.png`, { type: 'image/png' }) : null)
  const canShare = $derived(!!file && !!navigator.canShare?.({ files: [file] }))
  const canCopy = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write

  function save() {
    if (!file) return
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000); said = 'Image saved'
  }
  // Words and a link go with the picture, so whoever gets it can open the run.
  const words = $derived(run ? `Run ${run.order}, ${title(run)}\n${location.href.split('#')[0]}#/run/${run.id}` : '')
  async function share() {
    const all = { files: [file!], text: words }
    try { await navigator.share(navigator.canShare(all) ? all : { files: [file!] }) } catch (e) { if ((e as Error).name !== 'AbortError') said = 'Sharing did not work here. Save the image instead.' }
  }
  async function copy() {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob! })]); said = 'Image copied' } catch { said = 'Copying did not work here. Save the image instead.' }
  }
  function toggle(p: Photo) { picked = picked.includes(p) ? picked.filter(q => q !== p) : (entry?.photos ?? []).filter(q => q === p || picked.includes(q)).slice(0, 4) }
</script>

<svelte:head><title>Share image, Could Jog It</title></svelte:head>
<main class="wide">
  <a class="btn plain" href={run ? `#/run/${run.id}` : '#/'}>{run ? 'Back to the run' : 'Back to the map'}</a>
  {#if run}
    <div class="layout">
      <div class="preview" style:--ratio={SIZES[size].w / SIZES[size].h}>
        <canvas bind:this={canvas} width={SIZES[size].w} height={SIZES[size].h}
          aria-label="Share image for {lineTitle(world.line.get(run.line)!)}, {title(run)}{`, run ${run.order}`}{entry ? `, ${longDate(entry.date)}` : ''}"></canvas>
      </div>
      <div class="side">
        <h1>Share run {run.order}</h1>
        <div class="acts">
          {#if canShare}<button class="btn main" onclick={share}>Share</button>{/if}
          <button class={['btn', canShare && 'plain']} disabled={!blob} onclick={save}>Save image</button>
          {#if canCopy}<button class="btn plain" disabled={!blob} onclick={copy}>Copy image</button>{/if}
        </div>
        <p role="status">{failed ? 'The image could not be made. Refresh and try again.' : said}</p>
        <fieldset><legend>Size</legend>
          <div class="pick">{#each Object.entries(SIZES) as [k, v]}<label><input type="radio" name="size" value={k} bind:group={size} />{v.label}</label>{/each}</div>
        </fieldset>
        <fieldset><legend>Picture</legend>
          <div class="pick"><label><input type="radio" name="hero" value="route" bind:group={hero} />Shape of the run</label><label><input type="radio" name="hero" value="stations" bind:group={hero} />Every station</label></div>
        </fieldset>
        {#if entry?.photos.length}
          <fieldset><legend>Photos, up to four</legend>
            <div class="thumbs">
              {#each entry.photos as p}
                {@const on = picked.includes(p)}
                <button aria-pressed={on} disabled={!on && picked.length >= 4} onclick={() => toggle(p)} aria-label={p.station ? name(p.station) : p.caption ?? 'Photo'}><img src={photoUrl(p.src)} alt="" loading="lazy" /></button>
              {/each}
            </div>
            {#if missing}<p>{missing === 1 ? 'One photo' : `${missing} photos`} did not load, so {missing === 1 ? 'it is' : 'they are'} left out.</p>{/if}
          </fieldset>
        {/if}
      </div>
    </div>
  {:else}
    <h1>Share a run</h1>
    {#if id}<p>There is no run called “{id}”. Pick one here.</p>{/if}
    <ul>
      {#each newest as e}<li><a href="#/card/{encodeURIComponent(e.id)}">Run {world.run.get(e.runId)!.order}, {title(world.run.get(e.runId)!)}</a></li>{/each}
      {#each world.log.planned.filter(p => world.run.has(p.runId) && !newest.some(e => e.runId === p.runId)) as p}<li><a href="#/card/{p.runId}">Run {world.run.get(p.runId)!.order}, {title(world.run.get(p.runId)!)}</a></li>{/each}
    </ul>
  {/if}
</main>

<style>
  h1 { font-size: clamp(2rem, 8vw, 2.6rem); letter-spacing: -.03em }
  main > h1 { margin: 1.4rem 0 1rem }
  .layout { display: grid; gap: 1.6rem; margin-top: 1.2rem }
  .preview { display: grid; justify-items: center; align-content: start }
  canvas { display: block; height: auto; width: min(100%, calc(60svh * var(--ratio))); border-radius: 28px }
  .side { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.3rem; align-content: start }
  .acts { display: grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: .5rem } .acts .btn { min-height: 52px } .acts .main { grid-column: 1 / -1 }
  [role='status']:empty { display: none }
  fieldset { border: 0; margin: 0; padding: 0; min-width: 0 }
  legend { font-weight: 600; font-size: 1.15rem; padding: 0; margin-bottom: .5rem }
  fieldset p { margin-top: .6rem }
  .pick { display: flex; gap: 3px; border-radius: 22px; overflow: hidden }
  .pick label { position: relative; flex: 1 1 auto; display: grid; place-items: center; min-height: 48px; padding: .3rem .7rem; border-radius: 6px; background: var(--soft); font-weight: 500; line-height: 1.15; text-align: center; cursor: pointer }
  .pick label:has(:checked) { background: var(--ink); color: var(--page); font-weight: 600 }
  .pick label:has(:focus-visible) { outline: 3px solid var(--focus); outline-offset: -4px }
  .pick input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer }
  .thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); gap: 3px; max-height: 19rem; overflow: auto; border-radius: 22px }
  .thumbs button { position: relative; padding: 0; border: 0; border-radius: 6px; overflow: hidden; background: var(--soft); aspect-ratio: 1; cursor: pointer }
  .thumbs button:disabled { cursor: default } .thumbs button:focus-visible { outline-offset: -4px }
  .thumbs img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: .35 }
  .thumbs [aria-pressed='true'] img { opacity: 1 }
  ul { display: grid; gap: 3px; margin: 1rem 0 0; padding: 0; list-style: none; border-radius: 26px; overflow: hidden }
  li a { display: flex; align-items: center; min-height: 56px; padding: .5rem 1.2rem; border-radius: 8px; background: var(--soft); color: inherit; font-weight: 600; text-decoration: none }
  @media (min-width: 800px) { .preview { justify-items: start } .layout { grid-template-columns: minmax(0, 1.2fr) minmax(19rem, 1fr); gap: 2.5rem } canvas { width: min(100%, calc(76svh * var(--ratio))) } }
</style>
