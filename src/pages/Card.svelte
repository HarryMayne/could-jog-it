<script lang="ts">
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
        const [sch, shape, got] = await Promise.all([schematic, g, Promise.allSettled(photos.map(loadPhoto)), fontsReady(JSON.stringify(e?.guests ?? ''))])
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

  const file = $derived(blob && run ? new File([blob], `could-jog-it-${entry ? `run-${num.get(entry.id)}-` : ''}${run.id}-${size}.png`, { type: 'image/png' }) : null)
  const canShare = $derived(!!file && !!navigator.canShare?.({ files: [file] }))
  const canCopy = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write

  function save() {
    if (!file) return
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000); said = 'Image saved'
  }
  async function share() {
    try { await navigator.share({ files: [file!] }) } catch (e) { if ((e as Error).name !== 'AbortError') said = 'Sharing did not work here. Save the image instead.' }
  }
  async function copy() {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob! })]); said = 'Image copied' } catch { said = 'Copying did not work here. Save the image instead.' }
  }
  function toggle(p: Photo) { picked = picked.includes(p) ? picked.filter(q => q !== p) : (entry?.photos ?? []).filter(q => q === p || picked.includes(q)).slice(0, 4) }
</script>

<svelte:head><title>Share image, Could Jog It</title></svelte:head>
<main>
  <a class="back" href={run ? `#/run/${run.id}` : '#/'}>{run ? 'Back to the run' : 'Back to the map'}</a>
  {#if run}
    <div class="layout">
      <div class="preview" style:--ratio={SIZES[size].w / SIZES[size].h}>
        <canvas bind:this={canvas} width={SIZES[size].w} height={SIZES[size].h}
          aria-label="Share image for {lineTitle(world.line.get(run.line)!)}, {title(run)}{entry ? `, run ${num.get(entry.id)}, ${longDate(entry.date)}` : ', next up'}"></canvas>
      </div>
      <div class="side">
        <h1>Share {entry ? 'this run' : 'the next run'}</h1>
        <div class="actions">
          {#if canShare}<button class="main" onclick={share}>Share</button>{/if}
          <button class={{ main: !canShare }} disabled={!blob} onclick={save}>Save image</button>
          {#if canCopy}<button disabled={!blob} onclick={copy}>Copy image</button>{/if}
        </div>
        <p class="said" role="status">{failed ? 'The image could not be made. Refresh and try again.' : said}</p>
        <fieldset><legend>Size</legend>
          {#each Object.entries(SIZES) as [k, v]}<label class="opt"><input type="radio" name="size" value={k} bind:group={size} /><span>{v.label}<small>{v.use}</small></span></label>{/each}
        </fieldset>
        <fieldset><legend>Picture</legend>
          <label class="opt"><input type="radio" name="hero" value="route" bind:group={hero} /><span>Shape of the run</span></label>
          <label class="opt"><input type="radio" name="hero" value="stations" bind:group={hero} /><span>Every station</span></label>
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
      {#each newest as e}<li><a href="#/card/{encodeURIComponent(e.id)}">Run {num.get(e.id)}: {title(world.run.get(e.runId)!)}</a></li>{/each}
      {#each world.log.planned.filter(p => world.run.has(p.runId) && !newest.some(e => e.runId === p.runId)) as p}<li><a href="#/card/{p.runId}">Next up: {title(world.run.get(p.runId)!)}</a></li>{/each}
    </ul>
  {/if}
</main>

<style>
  main { max-width: 68rem; margin: 0 auto; padding: .5rem 1rem 3rem }
  a { color: inherit }
  .back { display: inline-flex; align-items: center; min-height: 44px }
  h1 { font-size: 1.75rem }
  .layout { display: grid; gap: 1.5rem }
  .preview { display: grid; justify-items: center }
  canvas { display: block; height: auto; width: min(100%, calc(62svh * var(--ratio))); box-shadow: 0 0 0 1px var(--rule) }
  .side { display: grid; gap: 1rem; align-content: start }
  .actions { display: flex; flex-wrap: wrap; gap: .5rem }
  .actions button { min-height: 48px; padding: 0 1.25rem; border: 2px solid var(--ink); border-radius: 6px; background: none; cursor: pointer; flex: 1 0 auto }
  .actions .main { background: var(--ink); color: var(--page) }
  button:disabled { opacity: .5; cursor: default }
  .said { margin: 0; min-height: 1.5em; color: var(--muted) }
  fieldset { border: 0; margin: 0; padding: 0; min-width: 0 }
  legend { font-family: var(--display); font-size: 1.125rem; padding: 0; margin-bottom: .25rem }
  .opt { display: flex; align-items: center; gap: .75rem; min-height: 44px; cursor: pointer }
  .opt input { width: 1.25rem; height: 1.25rem; margin: 0; accent-color: var(--ink) }
  small { color: var(--muted); font-size: .875rem; margin-left: .6rem }
  .thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: .5rem; max-height: 17rem; overflow: auto; padding: 4px }
  .thumbs button { padding: 0; border: 0; background: none; aspect-ratio: 1; cursor: pointer }
  .thumbs img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: .45 }
  .thumbs [aria-pressed='true'] { box-shadow: 0 0 0 3px var(--ink) } .thumbs [aria-pressed='true'] img { opacity: 1 }
  li a { display: inline-flex; min-height: 44px; align-items: center }
  @media (min-width: 800px) { .layout { grid-template-columns: minmax(0, 1.2fr) minmax(18rem, 1fr); gap: 3rem } canvas { width: min(100%, calc(84svh * var(--ratio))) } }
</style>
