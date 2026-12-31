<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { photoUrl, type World } from '../data'
  import type { Entry } from '../types'
  import { saveEntry, UploadError, type PhotoRepo, type Progress } from './github'
  import { cleanText, EntryGone, isDate, newEntryId, removeEntry, type DraftPhoto, type RawLog } from './log'
  import { prepare, type Exif } from './photos'
  import { suggest, type Why } from './suggest'
  import * as store from './draft'
  import { board, sameName } from '../people'
  import Faces from '../ui/Faces.svelte'
  import PersonForm from './PersonForm.svelte'
  import { niceDate, say, stationName, today } from './names'

  interface Item { key?: string; src?: string; w: number; h: number; station: string; caption: string; by?: string; auto: boolean; why?: Why; exif: Exif; file?: string }
  interface Form {
    id: string; runId: string; date: string; km: string; hours: string; mins: string
    parts: { from: number; to: number }[]; guests: { name: string; whole: boolean; from: number; to: number }[]
    note: string; backwards: boolean; photos: Item[]
  }
  interface Draft { form: Form; base: Entry | null; progress: Progress }
  let { world, repo, entry, demo, demoUrl, onsaved, onproblem, onclose }: {
    world: World; repo: PhotoRepo; entry: Entry; demo: boolean; demoUrl: (src: string) => string | null
    onsaved: (r: RawLog) => void; onproblem: (e: unknown) => void; onclose: () => void
  } = $props()

  function blank(e: Entry): Form {
    const lo = Math.min(...e.done.flat()), hi = Math.max(...e.done.flat())
    return {
      id: e.id, runId: e.runId, date: e.date, km: e.km ? String(e.km) : '', hours: e.minutes && e.minutes >= 60 ? String(Math.floor(e.minutes / 60)) : '', mins: e.minutes ? String(Math.round(e.minutes % 60)) : '',
      parts: e.done.map(([from, to]) => ({ from, to })),
      guests: e.guests.map(g => ({ ...g, whole: g.from <= lo && g.to >= hi })), note: e.note ?? '', backwards: false,
      photos: e.photos.map(p => ({ src: p.src, w: p.w, h: p.h, station: p.station ?? '', caption: p.caption ?? '', by: p.by, auto: false, exif: {} })),
    }
  }
  // The form belongs to one entry: the page makes a new form when the entry changes.
  // svelte-ignore state_referenced_locally
  const draftId = entry.id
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
  let more = $state(false), asking = $state(false), adding = $state(false)
  const faces = $derived(board(world.log, world.run).filter(p => !p.host))
  const toggle = (name: string) => { const i = f.guests.findIndex(g => sameName(g.name, name)); if (i < 0) f.guests.push({ name, whole: true, from: 0, to: end }); else f.guests.splice(i, 1) }

  const run = $derived(world.run.get(f.runId))
  const names = $derived(run?.stations.map(s => stationName(world, s)) ?? [])
  const end = $derived(names.length - 1)
  const done = $derived<[number, number][]>(!run ? [] : f.parts.map(p => [Math.min(p.from, p.to), Math.max(p.from, p.to)]))
  const onRoute = $derived([...new Set(run?.stations)])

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
  const pic = (p: Item) => p.key ? urls[p.key] : demo ? demoUrl(p.src!) ?? photoUrl(p.src!) : photoUrl(p.src!)

  // Saving
  /** The demo's made-up runs are dated ahead, so they can still be edited. */
  const lastDay = $derived(demo ? '9999-12-31' : today())
  const number = (s: string) => { const n = Number(s.trim().replace(',', '.')); return s.trim() === '' ? undefined : isFinite(n) && n >= 0 ? n : NaN }
  function problem(): string {
    if (!run) return 'Choose which run it was.'
    if (!isDate(f.date)) return 'Choose the date.'
    if (f.date > lastDay) return 'That date has not happened yet.'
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
    error = problem(); if (error) { more ||= f.parts.every(p => p.from !== p.to) && isDate(f.date) && f.date <= lastDay; return }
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
      await discard(); onsaved(raw); onclose()
    } catch (x) {
      gone = x instanceof EntryGone; error = say(x)
      if (x instanceof UploadError && x.kind === 'offline') error += demo || !keeps ? ' Keep this page open and try again.' : ' Everything is kept on this phone. Try again when you have signal.'
      keep(); onproblem(x)
    } finally { saving = '' }
  }
  /** The run was deleted under us: carry on as a new one. Its old photos went with it. */
  function asNew() { base = null; progress = { blobs: progress.blobs }; f.photos = f.photos.filter(p => p.key); f.id = newEntryId(f.date, f.runId); gone = false; save() }
  async function cancel() { await discard(); onclose() }
  async function remove() {
    if (!base || saving) return
    saving = 'Deleting'; error = ''
    try { const id = base.id; const raw = await repo.commit({ message: `Delete ${id}`, plan: r => removeEntry(r, id) }); await discard(); onsaved(raw); onclose() }
    catch (x) { error = say(x); onproblem(x) } finally { saving = '' }
  }
</script>
<svelte:window onbeforeunload={leaving} />
<svelte:document onvisibilitychange={hidden} />

{#snippet stretch(o: { from: number; to: number }, who: string, changed: () => void)}
  <div class="side two">
    <label class="field"><span>From</span><select bind:value={o.from} onchange={changed} aria-label={`${who} from`}>{#each names as n, i}<option value={i}>{n}</option>{/each}</select></label>
    <label class="field"><span>To</span><select bind:value={o.to} onchange={changed} aria-label={`${who} to`}>{#each names as n, i}<option value={i}>{n}</option>{/each}</select></label>
  </div>
{/snippet}

{#if ready}
  <form onsubmit={save}>
    {#if restored}<div class="notice" role="status"><span>Your unsaved draft</span><button type="button" class="btn plain" onclick={startAgain}>Start again</button></div>{/if}
    {#if !keeps}<p class="notice">This browser cannot keep a draft.</p>{/if}
    <fieldset disabled={!!saving}>
      {#each f.parts as p, i}
        {@render stretch(p, `Stretch ${i + 1}`, place)}
        {#if f.parts.length > 1}<button type="button" class="btn plain left" onclick={() => { f.parts.splice(i, 1); place() }}>Remove this stretch</button>{/if}
      {/each}
      <label class="field"><span>Date</span><input type="date" bind:value={f.date} max={lastDay} /></label>
      {#if f.photos.length}
        <ol class="photos">
          {#each f.photos as p, i (p.key ?? p.src)}
            <li>
              <img src={pic(p)} alt="" loading="lazy" />
              <select aria-label={`Where photo ${i + 1} was taken`} bind:value={p.station} onchange={() => { p.auto = false; place() }}>
                <option value="">Along the way</option>
                {#each onRoute as s}<option value={s}>{stationName(world, s)}</option>{/each}
              </select>
              {#if more}<div class="extra">
                <input type="text" aria-label={`Caption for photo ${i + 1}`} placeholder="Caption" maxlength="200" bind:value={p.caption} />
                <button type="button" aria-label={`Remove photo ${i + 1}`} onclick={() => drop(p)}>Remove</button>
              </div>{/if}
            </li>
          {/each}
        </ol>
      {/if}
      <label class={['pickfile', reading && 'busy']}><input type="file" accept="image/*" multiple disabled={!!reading} onchange={add} /><span class="btn plain full">{reading || 'Add photos'}</span></label>
      <div role="alert">{#each bad as b}<p class="problem">{b}</p>{/each}</div>

      <h3>Who came?</h3>
      <Faces {faces} picked={f.guests.map(g => g.name)} onpick={p => toggle(p.name)} onnew={() => adding = true} />
      {#if adding}<PersonForm {world} onsaved={name => { adding = false; if (!f.guests.some(g => sameName(g.name, name))) toggle(name) }} onclose={() => adding = false} />{/if}

      {#if more}
        {#if f.photos.some(p => p.key)}<label class="tick"><input type="checkbox" bind:checked={f.backwards} onchange={place} /> Started at {names[end]}</label>{/if}
        <div class="side three">
          <label class="field"><span>Distance, km</span><input type="text" inputmode="decimal" bind:value={f.km} autocomplete="off" /></label>
          <label class="field"><span>Hours</span><input type="text" inputmode="numeric" bind:value={f.hours} autocomplete="off" /></label>
          <label class="field"><span>Minutes</span><input type="text" inputmode="numeric" bind:value={f.mins} autocomplete="off" /></label>
        </div>
        {#each f.guests as g (g.name)}
          <label class="tick"><input type="checkbox" checked={!g.whole} onchange={e => g.whole = !e.currentTarget.checked} /> {g.name} ran only part of it</label>
          {#if !g.whole}{@render stretch(g, g.name, () => {})}{/if}
        {/each}
        <button type="button" class="btn plain left" onclick={() => { f.parts.push({ from: 0, to: end }); place() }}>Add another stretch</button>
        <label class="field"><span>Note</span><textarea rows="3" maxlength="2000" bind:value={f.note}></textarea></label>
        {#if base && !asking}<button type="button" class="btn plain left danger" onclick={() => asking = true}>Delete</button>{/if}
      {:else}<button type="button" class="more link" onclick={() => more = true}>More</button>{/if}
    </fieldset>

    <p class="problem" role="alert">{error}</p>
    {#if saving && total}<progress max={total} value={sent} aria-label="Photos sent"></progress>{/if}
    {#if asking && base}
      <h3>Delete {niceDate(base.date)}{base.photos.length ? ` and ${base.photos.length} ${base.photos.length === 1 ? 'photo' : 'photos'}` : ''}?</h3>
      <p>Copies stay in the photo repo’s history.</p>
      <div class="row"><button type="button" class="btn stop" disabled={!!saving} onclick={remove}>{saving || 'Delete'}</button><button type="button" class="btn plain" disabled={!!saving} onclick={() => asking = false}>Keep</button></div>
    {:else}<div class="row">
      {#if gone}<button type="button" class="btn" onclick={asNew}>Save it as a new run</button>
      {:else}<button class="btn" disabled={!!saving || !!reading}>{saving || reading || 'Save'}</button>{/if}
      <button type="button" class="btn plain" disabled={!!saving} onclick={cancel}>Cancel</button></div>{/if}
  </form>
{:else}<p role="status">Loading</p>{/if}

<style>
  h3 { font-size: 1.3rem }
  .full { width: 100% } .notice { display: flex; justify-content: space-between; align-items: center; gap: 1rem; font-weight: 500 }
  .two { grid-template-columns: 1fr 1fr } .three { grid-template-columns: 1.4fr 1fr 1fr }
  .left { justify-self: start }
  .more { justify-self: start; min-height: 48px; padding: 0; border: 0; background: none; font-weight: 600; cursor: pointer }
  .pickfile { display: block; position: relative }
  .pickfile input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer }
  .pickfile:focus-within span { outline: 3px solid var(--focus); outline-offset: 2px }
  .busy span { opacity: .45 } [role='alert']:empty { display: none }
  .photos { list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: .5rem .7rem; margin: 0; padding: 0 } .photos li { min-width: 0 }
  .photos img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 22px; background: var(--unrun) }
  .photos select { width: 100%; min-height: 48px; padding: 0; border: 0; background: none; color: var(--ink); font-size: 1.0625rem; font-weight: 600; text-overflow: ellipsis }
  .extra { display: grid; gap: 3px; margin-bottom: .8rem } .extra :is(input, button) { width: 100%; min-width: 0; min-height: 48px; padding: 0 .9rem; border: 0; background: var(--soft); color: var(--ink); font-size: 1.0625rem }
  .extra input { border-radius: 14px 14px 6px 6px } .extra button { border-radius: 6px 6px 14px 14px; text-align: left; cursor: pointer }
  progress { width: 100%; height: 10px; accent-color: var(--ink) }
</style>
