<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { photoUrl, type World } from '../data'
  import type { Entry, Log } from '../types'
  import { saveEntry, UploadError, type PhotoRepo, type Progress } from './github'
  import { cleanText, EntryGone, isDate, newEntryId, removeEntry, type DraftPhoto, type RawLog } from './log'
  import { prepare, type Exif } from './photos'
  import { suggest, type Why } from './suggest'
  import * as store from './draft'
  import RunPicker from './RunPicker.svelte'
  import { lineColor, niceDate, runName, say, stationName, today } from './names'

  interface Item { key?: string; src?: string; w: number; h: number; station: string; caption: string; by?: string; auto: boolean; why?: Why; exif: Exif; file?: string }
  interface Form {
    id: string; runId: string; date: string; dateSet: boolean; km: string; hours: string; mins: string
    whole: boolean; parts: { from: number; to: number }[]; guests: { name: string; whole: boolean; from: number; to: number }[]
    note: string; backwards: boolean; photos: Item[]
  }
  interface Draft { form: Form; base: Entry | null; progress: Progress }
  let { world, log, repo, entry, preset = '', demo, demoUrl, onsaved, onproblem, onagain }: {
    world: World; log: Log; repo: PhotoRepo; entry: Entry | null; preset?: string; demo: boolean; demoUrl: (src: string) => string | null
    onsaved: (r: RawLog) => void; onproblem: (e: unknown) => void; onagain: () => void
  } = $props()

  const lastStop = (runId: string) => (world.run.get(runId)?.stations.length ?? 1) - 1
  function blank(e: Entry | null): Form {
    if (!e) return { id: '', runId: world.run.has(preset) ? preset : '', date: today(), dateSet: false, km: '', hours: '', mins: '', whole: true, parts: [], guests: [], note: '', backwards: false, photos: [] }
    const lo = Math.min(...e.done.flat()), hi = Math.max(...e.done.flat())
    return {
      id: e.id, runId: e.runId, date: e.date, dateSet: true, km: e.km ? String(e.km) : '', hours: e.minutes && e.minutes >= 60 ? String(Math.floor(e.minutes / 60)) : '', mins: e.minutes ? String(Math.round(e.minutes % 60)) : '',
      whole: e.done.some(([a, b]) => a === 0 && b === lastStop(e.runId)), parts: e.done.map(([from, to]) => ({ from, to })),
      guests: e.guests.map(g => ({ ...g, whole: g.from <= lo && g.to >= hi })), note: e.note ?? '', backwards: false,
      photos: e.photos.map(p => ({ src: p.src, w: p.w, h: p.h, station: p.station ?? '', caption: p.caption ?? '', by: p.by, auto: false, exif: {} })),
    }
  }
  // The form belongs to one entry: the page makes a new form when the entry changes.
  // svelte-ignore state_referenced_locally
  const draftId = entry?.id ?? 'new'
  // svelte-ignore state_referenced_locally
  let base = $state.raw<Entry | null>(entry), progress: Progress = { blobs: {} }
  // svelte-ignore state_referenced_locally
  let f = $state<Form>(blank(entry))
  // svelte-ignore state_referenced_locally
  const start = JSON.stringify($state.snapshot(f))
  const bytes = new Map<string, Uint8Array<ArrayBuffer>>()
  let urls = $state<Record<string, string>>({})
  let ready = $state(false), restored = $state(false), keeps = $state(true), closed = false
  let reading = $state(''), bad = $state<string[]>([]), error = $state(''), gone = $state(false), saving = $state(''), sent = $state(0), total = $state(0)
  let asking = $state(false), result = $state<{ id: string; runId: string } | 'deleted' | null>(null)

  const run = $derived(world.run.get(f.runId)), line = $derived(run && world.line.get(run.line))
  const names = $derived(run?.stations.map(s => stationName(world, s)) ?? [])
  const end = $derived(names.length - 1)
  const done = $derived<[number, number][]>(!run ? [] : f.whole ? [[0, end]] : f.parts.map(p => [Math.min(p.from, p.to), Math.max(p.from, p.to)]))
  const onRoute = $derived([...new Set(run?.stations)])
  const missing = $derived.by(() => { const got = new Set(f.photos.map(p => p.station)), all = new Set(run ? done.flatMap(([a, b]) => run.stations.slice(a, b + 1)) : []); return [...all].filter(s => !got.has(s)) })

  // Drafts
  let timer: ReturnType<typeof setTimeout> | undefined
  function keep() {
    clearTimeout(timer); timer = undefined
    if (demo || closed || !ready) return
    const form = $state.snapshot(f)
    if (JSON.stringify(form) === start) return
    store.saveDraft(draftId, { form, base, progress: structuredClone(progress) } satisfies Draft).catch(() => { keeps = false })
  }
  $effect(() => { $state.snapshot(f); if (ready) { clearTimeout(timer); timer = setTimeout(keep, 400) } })
  onMount(async () => {
    if (!demo) try {
      const d = await store.loadDraft<Draft>(draftId)
      if (d) {
        const photos: Item[] = []
        for (const p of d.form.photos) {
          if (p.key) { const b = await store.loadPhoto(draftId, p.key); if (!b) continue; hold(p.key, b) }
          photos.push(p)
        }
        base = d.base; progress = d.progress; f = { ...d.form, photos }; restored = true
      }
    } catch { keeps = false }
    ready = true
  })
  const hidden = () => { if (document.hidden) keep() }
  const leaving = (e: BeforeUnloadEvent) => { keep(); if (saving || reading || (demo ? false : !keeps && f.photos.some(p => p.key))) e.preventDefault() }
  onDestroy(() => { keep(); Object.values(urls).forEach(u => URL.revokeObjectURL(u)) })
  function hold(key: string, b: Uint8Array<ArrayBuffer>) { bytes.set(key, b); urls[key] = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })) }
  async function discard() { closed = true; clearTimeout(timer); if (!demo) await store.dropDraft(draftId).catch(() => {}) }
  async function startAgain() { await discard(); base = entry; progress = { blobs: {} }; bytes.clear(); f = blank(entry); restored = false; error = ''; gone = false; closed = false }

  // Photos
  async function add(e: Event & { currentTarget: HTMLInputElement }) {
    const files = [...e.currentTarget.files ?? []]; e.currentTarget.value = ''; bad = []
    const got: Item[] = [], had = new Set(f.photos.map(p => p.file))
    for (const [i, file] of files.entries()) {
      reading = `Reading photo ${i + 1} of ${files.length}`
      const tag = `${file.name}/${file.size}/${file.lastModified}`
      if (had.has(tag)) continue
      had.add(tag)
      try {
        const p = await prepare(file), key = crypto.randomUUID()
        hold(key, p.bytes)
        if (!demo) store.savePhoto(draftId, key, p.bytes).catch(() => { keeps = false })
        got.push({ key, w: p.w, h: p.h, station: '', caption: '', auto: true, exif: p.exif, file: tag })
      } catch (x) { bad.push(say(x)) }
    }
    reading = ''
    const timed = got.every(p => p.exif.time !== undefined)
    if (timed) got.sort((a, b) => a.exif.time! - b.exif.time!)
    f.photos.push(...got)
    const days = new Set(got.map(p => p.exif.time && new Date(p.exif.time).toISOString().slice(0, 10)))
    const day = [...days][0]
    if (!f.dateSet && days.size === 1 && day && day <= today()) f.date = day
    place()
  }
  /** Suggest again for every new photo nobody has placed by hand. The hand-placed ones act as fixed points. */
  function place() {
    if (!run) return
    const mine = f.photos.filter(p => p.key), stops = done.flatMap(([a, b]) => run.stations.slice(a, b + 1)).map(s => world.station.get(s)!)
    const guess = suggest(stops, mine.map(p => {
      if (p.auto) return $state.snapshot(p.exif)
      const s = world.station.get(p.station); return { time: p.exif.time, lat: s?.lat ?? 0, lon: s?.lon ?? 0 }
    }), f.backwards)
    mine.forEach((p, i) => { if (p.auto) { p.station = guess[i].station ?? ''; p.why = guess[i].why } })
  }
  function drop(p: Item) {
    f.photos = f.photos.filter(x => x !== p)
    if (p.key) { URL.revokeObjectURL(urls[p.key]); delete urls[p.key]; bytes.delete(p.key); if (!demo) store.dropPhoto(draftId, p.key).catch(() => {}) }
  }
  let shownRun = ''
  $effect(() => {
    if (!ready || f.runId === shownRun) return
    const first = !shownRun; shownRun = f.runId
    if (entry || (first && restored)) return
    f.whole = true; f.parts = [{ from: 0, to: lastStop(f.runId) }]
    f.guests.forEach(g => { g.whole = true; g.from = 0; g.to = lastStop(f.runId) })
    f.photos.forEach(p => { if (p.key) p.auto = true })
    place()
  })
  const pic = (p: Item) => p.key ? urls[p.key] : demo ? demoUrl(p.src!) ?? photoUrl(p.src!) : photoUrl(p.src!)
  const why = (p: Item) => !p.auto || !run ? '' : p.why === 'place' ? 'Matched by location' : p.why === 'time' ? 'A guess from the order. Check it' : p.exif.lat !== undefined ? 'Not near a station on this run' : ''

  // Saving
  const number = (s: string) => { const n = Number(s.trim().replace(',', '.')); return s.trim() === '' ? undefined : isFinite(n) && n >= 0 ? n : NaN }
  function problem(): string {
    if (!run) return 'Choose which run it was.'
    if (!isDate(f.date)) return 'Choose the date.'
    if (f.date > today()) return 'That date has not happened yet. To plan a run, use Plan a run at the top.'
    const km = number(f.km), h = number(f.hours), m = number(f.mins)
    if (Number.isNaN(km) || (km ?? 0) > 500) return 'The distance needs to be a number of kilometres.'
    if (Number.isNaN(h) || Number.isNaN(m) || (h ?? 0) > 300) return 'The time needs to be hours and minutes, in numbers.'
    if (!done.length) return 'Add the stretch you ran.'
    if (done.some(([a, b]) => a === b)) return 'A stretch starts and ends at the same station. Change one end.'
    if (f.guests.some(g => !g.name.trim())) return 'A guest has no name. Add it or remove them.'
    if (f.guests.some(g => !g.whole && g.from === g.to)) return 'A guest’s stretch starts and ends at the same station. Change one end.'
    return ''
  }
  async function save(e?: SubmitEvent) {
    e?.preventDefault(); if (saving || reading || !run) { if (!run) error = problem(); return }
    error = problem(); if (error) return
    if (!f.id) f.id = newEntryId(f.date, f.runId)
    const lo = Math.min(...done.flat()), hi = Math.max(...done.flat())
    const minutes = Math.round((number(f.hours) ?? 0) * 60 + (number(f.mins) ?? 0)) || undefined
    const s = $state.snapshot(f)
    const photos: DraftPhoto[] = s.photos.map(p => {
      const x = { w: p.w, h: p.h, station: p.station || undefined, caption: cleanText(p.caption, 200) || undefined, by: p.by }
      return p.key ? { ...x, key: p.key } : { ...x, src: p.src! }
    })
    saving = photos.some(p => p.key) ? 'Sending the photos' : 'Saving'; sent = 0; total = 0; gone = false
    keep()
    try {
      const raw = await saveEntry(repo, {
        entry: {
          id: s.id, runId: s.runId, date: s.date, km: number(s.km) || undefined, minutes, done: $state.snapshot(done) as [number, number][],
          guests: s.guests.map(g => ({ name: cleanText(g.name, 40), from: g.whole ? lo : Math.min(g.from, g.to), to: g.whole ? hi : Math.max(g.from, g.to) })),
          note: cleanText(s.note, 2000) || undefined, photos,
        },
        base, runs: world.run, progress, bytes: k => bytes.get(k)!, message: `${base ? 'Edit' : 'Add'} ${s.id}`,
        onprogress: (n, of) => { sent = n; total = of; saving = n < of ? `Sending photo ${n + 1} of ${of}` : 'Saving the run'; keep() },
      })
      await discard(); onsaved(raw); result = { id: s.id, runId: s.runId }; scrollTo(0, 0)
    } catch (x) {
      gone = x instanceof EntryGone; error = say(x)
      if (x instanceof UploadError && x.kind === 'offline') error += demo || !keeps ? ' Keep this page open and try again.' : ' Everything is kept on this phone. Try again when you have signal.'
      keep(); onproblem(x)
    } finally { saving = '' }
  }
  /** The run was deleted under us: carry on as a new one. Its old photos went with it. */
  function asNew() { base = null; progress = { blobs: progress.blobs }; f.photos = f.photos.filter(p => p.key); f.id = newEntryId(f.date, f.runId); gone = false; save() }
  async function remove() {
    if (!base || saving) return
    saving = 'Deleting'; error = ''
    try { const id = base.id; const raw = await repo.commit({ message: `Delete ${id}`, plan: r => removeEntry(r, id) }); await discard(); onsaved(raw); result = 'deleted'; scrollTo(0, 0) }
    catch (x) { error = say(x); onproblem(x) } finally { saving = '' }
  }
</script>
<svelte:window onbeforeunload={leaving} />
<svelte:document onvisibilitychange={hidden} />

{#snippet stretch(o: { from: number; to: number }, who: string, changed: () => void)}
  <div class="pair">
    <label class="field">From <select bind:value={o.from} onchange={changed} aria-label={`${who} from`}>{#each names as n, i}<option value={i}>{n}</option>{/each}</select></label>
    <label class="field">To <select bind:value={o.to} onchange={changed} aria-label={`${who} to`}>{#each names as n, i}<option value={i}>{n}</option>{/each}</select></label>
  </div>
{/snippet}

{#if result === 'deleted'}
  <div class="done" role="status"><h2>Deleted</h2><p>{demo ? 'Only in this demo. Nothing real has changed.' : 'It can take up to five minutes to go from the site for everyone else. It stays in the photo repo’s history.'}</p><p><a class="main" href="#/">Back to the map</a></p></div>
{:else if result}
  <div class="done" role="status">
    <h2>{runName(world, result.runId)} is saved</h2>
    <p>{demo ? 'In this demo only. Refresh the page and it is gone.' : 'You can see it now. It can take up to five minutes to show for everyone else.'}</p>
    <p><a class="main" href={`#/run/${result.runId}`}>See the run</a></p>
    <p><a class="quiet" href={`#/card/${result.id}`}>Get the share image</a></p>
    {#if !entry}<p><button type="button" class="quiet" onclick={onagain}>Add another run</button></p>{/if}
  </div>
{:else if ready}
  <form onsubmit={save} style:--line={lineColor(line)}>
    {#if restored}<div class="note" role="status"><span>This is the unsaved draft from last time.</span><button type="button" class="quiet" onclick={startAgain}>Start again</button></div>{/if}
    {#if !keeps}<p class="note">This browser will not keep a draft, so do not close the page until it is saved.</p>{/if}
    <fieldset disabled={!!saving}>
      {#if entry}<p class="which"><b>{runName(world, entry.runId)}</b>, {line?.name}</p>{:else}<RunPicker {world} {log} bind:value={f.runId} />{/if}
      <label class="field">Date <input type="date" bind:value={f.date} max={today()} oninput={() => f.dateSet = true} /></label>
      <div class="three">
        <label class="field">Distance, km <input type="text" inputmode="decimal" bind:value={f.km} autocomplete="off" /></label>
        <label class="field">Hours <input type="text" inputmode="numeric" bind:value={f.hours} autocomplete="off" /></label>
        <label class="field">Minutes <input type="text" inputmode="numeric" bind:value={f.mins} autocomplete="off" /></label>
      </div>

      {#if run}
        <h2>How much of it</h2>
        <label class="tick"><input type="checkbox" checked={f.whole} onchange={e => { f.whole = e.currentTarget.checked; if (!f.parts.length) f.parts = [{ from: 0, to: end }]; place() }} /> The whole run</label>
        {#if !f.whole}
          {#each f.parts as p, i}
            {@render stretch(p, `Stretch ${i + 1}`, place)}
            {#if f.parts.length > 1}<button type="button" class="quiet" onclick={() => { f.parts.splice(i, 1); place() }}>Remove this stretch</button>{/if}
          {/each}
          <button type="button" class="quiet" onclick={() => { f.parts.push({ from: 0, to: end }); place() }}>Add another stretch</button>
        {/if}

        <h2>Photos</h2>
        <p>Pick them all at once. They are made smaller and their location data is removed before they leave this phone.</p>
        <label class={['pickfile', reading && 'busy']}><input type="file" accept="image/*" multiple disabled={!!reading} onchange={add} /><span>{reading || (f.photos.length ? 'Add more photos' : 'Choose photos')}</span></label>
        <div role="alert">{#each bad as b}<p class="problem">{b}</p>{/each}</div>
        {#if f.photos.some(p => p.key)}
          <label class="tick"><input type="checkbox" bind:checked={f.backwards} onchange={place} /> We ran it from {names[end]} to {names[0]}</label>
        {/if}
        {#if f.photos.length}
          <ol class="track">
            {#each f.photos as p, i (p.key ?? p.src)}
              <li class={{ off: !p.station }}>
                <img src={pic(p)} alt={`Photo ${i + 1}${p.station ? `, ${stationName(world, p.station)}` : ''}`} loading="lazy" />
                <div>
                  <select aria-label={`Where photo ${i + 1} was taken`} bind:value={p.station} onchange={() => { p.auto = false; place() }}>
                    <option value="">Along the way</option>
                    {#each onRoute as s}<option value={s}>{stationName(world, s)}</option>{/each}
                  </select>
                  {#if why(p)}<small>{why(p)}</small>{/if}
                  <input class="hand" type="text" aria-label={`Caption for photo ${i + 1}, optional`} placeholder="Caption" maxlength="200" bind:value={p.caption} />
                  <button type="button" class="quiet" aria-label={`Remove photo ${i + 1}`} onclick={() => drop(p)}>Remove</button>
                </div>
              </li>
            {/each}
          </ol>
          {#if missing.length && missing.length <= 40}<details><summary>{missing.length} {missing.length === 1 ? 'station has' : 'stations have'} no photo, which is fine</summary><p>{missing.map(s => stationName(world, s)).join(', ')}</p></details>{/if}
        {/if}

        <h2>Guests</h2>
        <p>First names only. Anyone can read this site.</p>
        {#each f.guests as g, i}
          <div class="guest">
            <label class="field">Name <input class="hand" type="text" maxlength="40" autocomplete="off" bind:value={g.name} /></label>
            <label class="tick"><input type="checkbox" bind:checked={g.whole} /> Ran all of it with us</label>
            {#if !g.whole}{@render stretch(g, g.name || `Guest ${i + 1}`, () => {})}{/if}
            <button type="button" class="quiet" aria-label={`Remove ${g.name || 'this guest'}`} onclick={() => f.guests.splice(i, 1)}>Remove</button>
          </div>
        {/each}
        <button type="button" class="quiet" onclick={() => f.guests.push({ name: '', whole: true, from: 0, to: end })}>Add a guest</button>

        <h2><label for="run-note">Note</label></h2>
        <textarea id="run-note" class="hand" rows="4" maxlength="2000" bind:value={f.note}></textarea>
      {/if}
    </fieldset>

    {#if base}
      <div class="delete">
        {#if !asking}<button type="button" class="quiet danger" disabled={!!saving} onclick={() => asking = true}>Delete this run</button>
        {:else}
          <p><b>Delete the {niceDate(base.date)} run and its {base.photos.length} {base.photos.length === 1 ? 'photo' : 'photos'}?</b> It goes from the site, but stays in the photo repo’s history.</p>
          <button type="button" class="main danger" disabled={!!saving} onclick={remove}>Delete it</button>
          <button type="button" class="quiet" onclick={() => asking = false}>Keep it</button>
        {/if}
      </div>
    {/if}
    <div class={['bottom', asking && 'loose']}>
      <p class="problem" role="alert">{error}</p>
      {#if saving && total}<progress max={total} value={sent} aria-label="Photos sent"></progress>{/if}
      {#if gone}<button type="button" class="main" onclick={asNew}>Save it as a new run</button>
      {:else}<button class="main" disabled={!!saving || !!reading}>{saving || reading || (error && f.id && !entry ? 'Try again' : entry ? 'Save the changes' : 'Save the run')}</button>{/if}
    </div>
  </form>
{:else}<p role="status">Looking for a draft</p>{/if}

<style>
  fieldset { border: 0; margin: 0; padding: 0; min-width: 0 }
  h2 { font-size: 1.3rem; margin: 2.2rem 0 .5rem }
  .which { font-size: 1.1rem }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0 .8rem }
  .three { display: grid; grid-template-columns: 1.4fr 1fr 1fr; gap: 0 .8rem }
  .pickfile { display: block; position: relative }
  .pickfile span { display: grid; place-items: center; min-height: 60px; background: var(--card); border: 2px dashed var(--muted); border-radius: 6px; font-weight: 600 }
  .pickfile input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer }
  .pickfile:focus-within span { outline: 3px solid var(--tape); outline-offset: 2px }
  .busy span { color: var(--muted) }
  /* The photos hang off the line they were taken on: a stop for each station, nothing for along the way. */
  .track { list-style: none; margin: 1rem 0; padding: 0 0 0 6px }
  .track li { position: relative; display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: .8rem; padding: .7rem 0 .7rem 1.5rem; border-left: 8px solid var(--line) }
  .track li:not(.off)::before { content: ''; position: absolute; left: -13px; top: 1.4rem; width: 18px; height: 18px; border-radius: 50%; background: var(--card); border: 4px solid var(--ink) }
  .track img { width: 104px; height: 130px; object-fit: cover; background: var(--rule); border: 5px solid #fff; border-bottom-width: 14px }
  .track li > div { display: grid; gap: .3rem; align-content: start; justify-items: start }
  .track select, .track input { width: 100% }
  .track small { color: var(--muted) }
  .guest { border-top: 1px solid var(--rule); padding: .4rem 0 .8rem }
  summary { min-height: 44px; padding: .6rem 0; cursor: pointer }
  .delete { margin-top: 2.5rem; border-top: 1px solid var(--rule); padding-top: 1rem }
  .bottom { position: sticky; bottom: 0; margin: 2rem -1rem 0; padding: .7rem 1rem calc(.7rem + env(safe-area-inset-bottom)); background: var(--page); border-top: 1px solid var(--rule); z-index: 2 }
  .loose { position: static }
  progress { width: 100%; height: 10px; accent-color: var(--ink); margin-bottom: .5rem }
  .done { padding: 1rem 0 }
  .done h2 { font-size: 1.7rem; margin-top: 0 }
</style>
