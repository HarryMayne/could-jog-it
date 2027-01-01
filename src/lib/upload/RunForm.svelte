<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte'
  import { photoUrl, type World } from '../data'
  import type { Entry } from '../types'
  import { saveEntry, UploadError, wentTo, type PhotoRepo, type Progress } from './github'
  import { blank, FIRST, fullYear, gaps, plainly, problem, rebase, spans, toEntry, unread, type Bad, type Form, type FormGuest, type Item } from './form'
  import { EntryGone, newEntryId, takeBack, withNames, type DraftEntry, type RawLog } from './log'
  import { prepare, Unread } from './photos'
  import { suggest } from './suggest'
  import * as store from './draft'
  import { unsaved } from './coming.svelte'
  import { dayOf, drafts, flush, forms, notKept, settle, spend, unheard } from './outbox.svelte'
  import { board, sameName } from '../people'
  import Faces from '../ui/Faces.svelte'
  import { hold as still } from '../ui/hold'
  import PersonForm from './PersonForm.svelte'
  import { niceDate, say, stationName, today } from './names'

  interface Draft extends store.Kept { form: Form }
  let { world, repo, begin, waiting, off, entry, files, came, demo, demoUrl, onbusy, onlost, onsaved, onproblem, onclose }: {
    world: World; repo?: PhotoRepo; /** Gets the repo, asking for the password if it has to, then carries on. */ begin: (then: () => void) => void; waiting: string; off: string
    entry: Entry; /** Photos chosen before the form opened. */ files: File[]; /** Who came, if that was changed before the form opened. */ came?: string[]; demo: boolean; demoUrl: (src: string) => string | null
    /** What is still going on, even once this has closed, and why it failed if nobody was here to see. */ onbusy: (text: string) => void; onlost: (why: string) => void
    /** `at` is the run it is on now. */ onsaved: (r: RawLog, at: string) => void; onproblem: (e: unknown) => void; onclose: () => void
  } = $props()

  /** The run with the taps that are not sent yet. */
  const here = () => withNames(entry, came)
  // The form belongs to one entry: the page makes a new form when the entry changes.
  // svelte-ignore state_referenced_locally
  const draftId = entry.id
  // svelte-ignore state_referenced_locally
  let base = $state.raw<Entry | null>(entry), progress: Progress = { blobs: {} }
  // svelte-ignore state_referenced_locally
  let f = $state<Form>(blank(here())), who = here().guests
  // svelte-ignore state_referenced_locally
  let start = JSON.stringify($state.snapshot(f)), blind = false, put = false
  const bytes = new Map<string, Uint8Array<ArrayBuffer>>()
  let urls = $state<Record<string, string>>({})
  let ready = $state(false), restored = $state(false), keeps = $state(true), closed = false, dead = false
  let reading = $state(''), bad = $state.raw<Bad[]>([]), again = $state(''), error = $state(''), gone = $state(false), saving = $state(''), sent = $state(0), total = $state(0)
  let box = $state<HTMLElement>(), more = $state(false), asking = $state(false), adding = $state(false), sure = $state(false), fromNew = $state(false)
  const faces = $derived(board(world.log, world.run).filter(p => !p.host))
  /** Taken off while the form is open, with the part they ran and their place, in case that was a slip. */
  let tookOff = [] as { at: number; guest: FormGuest }[]
  function toggle(name: string) {
    const i = f.guests.findIndex(g => sameName(g.name, name))
    if (i >= 0) { tookOff = [...tookOff.filter(o => !sameName(o.guest.name, name)), { at: i, guest: $state.snapshot(f.guests[i]) }]; f.guests.splice(i, 1); return }
    const was = tookOff.find(o => sameName(o.guest.name, name)); f.guests.splice(was?.at ?? f.guests.length, 0, was?.guest ?? { name, whole: true, from: 0, to: end })
  }

  const run = $derived(world.run.get(f.runId))
  const names = $derived(run?.stations.map(s => stationName(world, s)) ?? [])
  const end = $derived(names.length - 1)
  const done = $derived(run ? spans(f.parts) : [])
  /** What is still to be covered, by this or any other day of the run. */
  const rest = $derived(gaps([...done, ...world.log.entries.filter(e => e.runId === f.runId && e.id !== f.id && e.id !== draftId).flatMap(e => e.done)], end))
  /** From and To the other way round mean it was run that way. */
  const reversed = $derived(f.parts.some(p => p.from !== p.to) && f.parts.every(p => p.from >= p.to)), ends = $derived(done.length ? [Math.min(...done.flat()), Math.max(...done.flat())] : [0, end])
  function turn() { f.parts = f.parts.map(p => ({ from: p.to, to: p.from })).reverse(); place() }
  /** Starts as the next part not covered. What is below it stays where it is. */
  function another() { const below = box?.querySelector('textarea')?.closest('label'); if (below) still(below); f.parts.push({ from: rest[0][0], to: rest[0][1] }); place() }
  const onRoute = $derived([...new Set(run?.stations)])

  // Drafts
  const news = $derived(f.photos.filter(p => p.key).length)
  /** New photos are kept on this phone when the form closes. */
  const stays = $derived(!demo && keeps && news > 0)
  let timer: ReturnType<typeof setTimeout> | undefined
  /** What Save was pressed on, and the form as it was then. */
  let pressed: { entry: DraftEntry; form: string } | undefined
  /** Puts the form away on this phone. False if it would not go. */
  async function keep(): Promise<boolean> {
    clearTimeout(timer); timer = undefined
    if (demo || closed || !ready || blind) return keeps
    const form = $state.snapshot(f)
    const now = JSON.stringify(form); if (now === start) { if (put) { put = false; delete drafts[draftId]; await store.dropForm(draftId).catch(() => {}) } return keeps }
    put = true
    const send = pressed?.form === now ? pressed.entry : undefined
    drafts[draftId] = { run: f.runId, photos: form.photos.filter(p => p.key).length, ready: !!send, entry: base ?? entry }
    try { await store.saveDraft(draftId, { form, base, progress: structuredClone(progress), ready: send, came: who } satisfies Draft) } catch { keeps = false }
    return keeps
  }
  $effect(() => { $state.snapshot(f); if (ready) { clearTimeout(timer); timer = setTimeout(keep, 400) } })
  onMount(async () => {
    if (!demo) try {
      const d = await store.loadDraft<Draft>(draftId), photos: Item[] = []
      if (d) for (const p of d.form.photos) {
        if (p.key) { const b = await store.loadPhoto(draftId, p.key); if (!b) continue; hold(p.key, b) }
        photos.push(p)
      }
      // Photos can be gone because the last of them has just been sent, and then the draft has gone too.
      if (d && photos.length < d.form.photos.length && !await store.loadDraft(draftId)) delete drafts[draftId]
      else if (d) {
        put = true
        const now = d.base && d.base.id === entry.id ? rebase({ ...d.form, photos }, { ...d.base, guests: d.came ?? d.base.guests }, here()) : undefined
        base = now ? { ...now.base, guests: entry.guests } : d.base; progress = d.progress; f = now?.form ?? { ...d.form, photos }; restored = true; more = !!now?.clash
        const lost = d.form.photos.length - photos.length; if (lost) again = notKept(lost)
        if (d.ready && photos.length === d.form.photos.length && !problem($state.snapshot(f), lastDay)) pressed = { entry: toEntry($state.snapshot(f)), form: JSON.stringify($state.snapshot(f)) }
        drafts[draftId] = { run: f.runId, photos: photos.filter(p => p.key).length, ready: !!pressed, entry: base ?? entry }
      }
    } catch { keeps = false; blind = true }     // what is there is not to be written over unseen
    ready = true; top()
    if (files.length) add([...files], f.photos.length > 0)
  })
  // Leaving with changes takes a second tap, until something else is touched.
  $effect(() => { $state.snapshot(f); untrack(() => sure = fromNew = false) })
  /** The form can only come to the top once there is enough of it. */
  async function top() { await tick(); box?.closest('.mark')?.scrollIntoView({ block: 'start' }) }
  const hidden = () => { if (document.hidden) keep() }
  const leaving = (e: BeforeUnloadEvent) => { keep(); if (saving || reading || (demo ? false : !keeps && f.photos.some(p => p.key))) e.preventDefault() }
  // Nothing is sent from outside while a form is open.
  forms.add(draftId)
  /** Saving or reading. Not state: as a component goes, Svelte gives state as it was before the last change. */
  let busy = 0
  function leave() { if (busy) return; forms.delete(draftId); flush() }
  onDestroy(() => { dead = true; keep(); leave(); Object.values(urls).forEach(u => URL.revokeObjectURL(u)) })
  function hold(key: string, b: Uint8Array<ArrayBuffer>) { bytes.set(key, b); urls[key] = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })) }
  const sum = async (b: Uint8Array<ArrayBuffer>) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('')
  /** Photos this phone has already sent to a run, and that are still there, so that the same one is not added twice. */
  const sentHere = (id: string) => store.sentTo(id).filter(([, src]) => f.photos.some(p => p.src === src)).map(([h]) => h)
  async function discard() { closed = true; round++; clearTimeout(timer); if (!blind) delete drafts[draftId]; if (!demo && !blind) await store.dropDraft(draftId).catch(() => {}) }
  async function startAgain() { if (!fromNew) { fromNew = true; return }; fromNew = false; await discard(); base = entry; progress = { blobs: {} }; pressed = undefined; bytes.clear(); tookOff = []; bad = []; again = ''; f = blank(here()); who = here().guests; put = false; restored = false; error = ''; gone = false; closed = false }

  // Photos
  /** Goes up when the form is thrown away, so that photos still being read are dropped. */
  let round = 0
  async function add(files: File[], /** Bring the first of them into sight, below photos already there. */ show = false) {
    if (reading || !files.length) return
    bad = []; again = ''; busy++; let twice = 0
    const mine = round, tell = onbusy, got: Item[] = [], had = new Set(f.photos.map(p => p.file)), same = new Set([...f.photos.flatMap(p => p.hash ?? []), ...sentHere(draftId)])
    for (const [i, file] of files.entries()) {
      if (mine !== round) break
      tell(reading = `Reading ${i + 1} of ${files.length}`)
      const tag = `${file.name}/${file.size}/${file.lastModified}`
      if (had.has(tag)) { twice++; continue }
      had.add(tag)
      try {
        const p = await prepare(file), key = crypto.randomUUID(), hash = await sum(p.bytes)
        if (mine !== round) break
        if (same.has(hash)) { twice++; continue }
        same.add(hash)
        hold(key, p.bytes)
        if (!demo && !blind) await store.savePhoto(draftId, key, p.bytes).catch(() => { keeps = false })
        if (mine !== round) { if (!demo) store.dropPhoto(draftId, key).catch(() => {}); break }
        const item: Item = { key, w: p.w, h: p.h, station: '', caption: '', auto: true, exif: p.exif, file: tag, hash }
        // Straight into the form, so a phone that gives up half way keeps the ones it has read.
        got.push(item); f.photos.push(item); place(); keep(); if (!dead && f.photos.length === 1) top(); else if (!dead && show && got.length === 1) tick().then(() => box?.querySelector('.photos > li:last-child')?.scrollIntoView({ block: 'center' }))
      } catch (x) { bad = [...bad, { name: file.name, hint: x instanceof Unread ? x.hint : say(x), other: x instanceof Unread && x.other }] }
    }
    if (mine !== round) { got.length = 0; bad = [] } else if (twice) again = !got.length || twice === files.length ? 'Already added.' : twice === 1 ? 'One was already added.' : `${twice} were already added.`
    if (got.some(p => p.exif.time !== undefined)) {
      // One without a time, such as a screenshot, stays with the photo picked before it.
      let t = got.find(p => p.exif.time !== undefined)!.exif.time!
      const at = new Map(got.map(p => [p.key, t = p.exif.time ?? t]))
      f.photos = [...f.photos.filter(p => !at.has(p.key)), ...f.photos.filter(p => at.has(p.key)).sort((a, b) => at.get(a.key)! - at.get(b.key)!)]
      place()
    }
    busy--; reading = ''; tell(''); if (dead) { keep(); leave() }
  }
  /** Suggest again for every new photo nobody has placed by hand, but never swap a station for nothing. The hand-placed ones act as fixed points. */
  function place() {
    if (!run) return
    const mine = f.photos.filter(p => p.key), stops = f.parts.flatMap(({ from, to }) => { const l = run.stations.slice(Math.min(from, to), Math.max(from, to) + 1); return from > to ? l.reverse() : l }).map(s => world.station.get(s)!)
    const guess = suggest(stops, mine.map(p => {
      if (p.auto) return $state.snapshot(p.exif)
      const s = world.station.get(p.station); return { time: p.exif.time, lat: s?.lat ?? 0, lon: s?.lon ?? 0 }
    }))
    mine.forEach((p, i) => { if (p.auto) { const at = guess[i]; if (at.station || at.why === 'place' || !stops.some(s => s.id === p.station)) p.station = at.station ?? ''; p.why = guess[i].why } })
  }
  /** Every photo grows a caption box, so what More was tapped for would be pushed away. */
  async function showMore() { more = true; await tick(); const el = box?.querySelector('.three'); if (el) { const s = el.closest('.scroll'), top = el.getBoundingClientRect().top; if (s) s.scrollTop += top - s.getBoundingClientRect().top - 90; else el.scrollIntoView({ block: 'center' }) } }
  /** The bar with Save in it must not cover what is being typed. On a phone held sideways Safari then scrolls to the line, so move first. */
  function clear(e: FocusEvent) { const el = e.currentTarget as HTMLElement; setTimeout(() => { const s = el.closest('.scroll'), bar = box?.querySelector('.end'); if (!s || !bar) return; const by = el.getBoundingClientRect().bottom + 10 - bar.getBoundingClientRect().top; if (by > 0) s.scrollTop += by }, document.documentElement.clientHeight < 400 ? 0 : 60) }
  function drop(p: Item) {
    f.photos = f.photos.filter(x => x !== p)
    if (p.key) { URL.revokeObjectURL(urls[p.key]); delete urls[p.key]; bytes.delete(p.key); if (!demo) store.dropPhoto(draftId, p.key).catch(() => {}) }
  }
  const pic = (p: Item) => p.key ? urls[p.key] : demo ? demoUrl(p.src!) ?? photoUrl(p.src!) : photoUrl(p.src!)

  // Saving
  /** The demo's made-up runs are dated ahead, so they can still be edited. */
  const lastDay = $derived(demo ? '9999-12-31' : today())
  const wrong = () => run ? problem($state.snapshot(f), lastDay) : 'Choose which run it was.'
  function save() { if (saving || reading || waiting || adding) return; f.date = fullYear(f.date); bad = []; again = ''; error = wrong(); if (error) send(); else begin(send) }
  /** Return goes to the next box, and puts the keyboard away on the last. Only Save saves. */
  function next(e: KeyboardEvent) {
    const at = e.target; if (e.key !== 'Enter' || e.isComposing || !(at instanceof HTMLInputElement) || at.closest('form') !== box) return
    e.preventDefault(); if (at.type === 'checkbox' || at.type === 'file') return
    const all = [...box!.querySelectorAll<HTMLElement>('input[type=text], input[type=date], textarea')], to = all.slice(all.indexOf(at) + 1).find(x => !x.matches('[type=date]'))
    if (to) to.focus(); else at.blur()
  }
  async function send() {
    if (saving || reading || !run) return
    error = wrong(); if (error) { more ||= !plainly(f, lastDay); return }
    if (!repo) return
    const tell = onbusy, saved = onsaved, lost = onlost, failed = onproblem
    if (!f.id) f.id = newEntryId(f.date, f.runId)
    const s = $state.snapshot(f), ready = toEntry(s), photos = ready.photos
    saving = photos.some(p => p.key) ? 'Sending' : 'Saving'; tell(saving); sent = 0; total = 0; gone = false; busy++
    pressed = { entry: ready, form: JSON.stringify(s) }; const kept = keep()
    const had = new Set(photos.map(p => p.src)), hashes = s.photos.flatMap(p => p.key ? [p.hash ?? ''] : [])
    base?.photos.forEach(p => had.add(p.src))
    try {
      // With no signal there is nothing to wait for: it is on this phone, and sends itself.
      if (unheard() && !demo && await kept) throw new UploadError('No signal.', 'offline')
      await settle(s.runId, 8)
      const raw = await saveEntry(repo, {
        entry: ready, anew: true,     // photos are worth a run, even one that was taken back
        // Taps sent since the form was opened are on the run already, so leaving somebody out of the form takes them off.
        base: base && !unsaved(draftId) ? { ...base, guests: who } : base, runs: world.run, progress, bytes: k => bytes.get(k)!, message: `${base ? 'Edit' : 'Add'} ${s.id}`,
        onprogress: (n, of) => { sent = n; total = of; saving = n < of ? `Sending ${n + 1} of ${of}` : 'Saving'; tell(saving); keep() },
      })
      const now = wentTo(raw, ready, progress); if (!demo) store.remember(now, raw, had, hashes)
      await discard(); saved(raw, now); if (!dead) onclose()
    } catch (x) {
      gone = x instanceof EntryGone; error = say(x)
      if (gone) pressed = undefined
      const off = x instanceof UploadError && x.kind === 'offline', safe = await keep() && !demo
      if (off && !safe) error = 'No signal. Keep this page open and try again.'
      // Kept, and sent by itself like a mark: there is nothing more to do here.
      if (safe && !gone && (off || x instanceof UploadError && x.wait)) { error = ''; if (!dead) onclose(); return }
      if (dead) lost(error); failed(x)
    } finally { busy--; saving = ''; tell(''); if (dead) leave() }
  }
  /** The run was deleted under us: carry on as a new one. Its old photos went with it. */
  function asNew() { if (saving) return; base = null; progress = { blobs: progress.blobs }; f.photos = f.photos.filter(p => p.key); f.id = newEntryId(f.date, f.runId); gone = false; save() }
  async function cancel() { if (stays || saving) { keep(); onclose(); return } if (!sure && JSON.stringify($state.snapshot(f)) !== start) { sure = true; return } await discard(); onclose() }
  const remove = () => { if (!saving && !waiting) begin(erase) }
  async function erase() {
    if (!base || !repo || saving) return
    const tell = onbusy, saved = onsaved, lost = onlost, failed = onproblem
    tell(saving = 'Deleting'); error = ''; busy++
    try {
      const was = base, id = was.id; await settle(was.runId)
      const raw = await repo.commit({ message: `Delete ${id}`, plan: r => {
        if (r.entries.find(e => e?.id === id)?.photos?.some((p: any) => !was.photos.some(x => x.src === p?.src))) throw new Error('Photos have been added to this run since you opened it, so nothing was deleted.')
        return takeBack(r, was, was.guests.map(g => g.name), dayOf(id), world.run)
      } })
      spend(id); await discard(); saved(raw, id); if (!dead) onclose()
    }
    catch (x) { error = say(x); if (dead) lost(error); failed(x) } finally { busy--; saving = ''; tell(''); if (dead) leave() }
  }
  const heard = $derived([unread(bad), again].filter(Boolean).join(' '))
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
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <form bind:this={box} onsubmit={e => e.preventDefault()} onkeydown={next}>
    {#if restored}<div class="notice" role="status"><span>Your unsaved draft</span><button type="button" class="btn plain" onclick={startAgain}>{!fromNew ? 'Start again' : !news ? 'Lose changes?' : `Lose ${news === 1 ? 'the photo' : `${news} photos`}?`}</button></div>{/if}
    {#if !keeps && news}<p class="notice">Keep this page open until {news === 1 ? 'it is' : 'they are'} sent.</p>{/if}
    <fieldset disabled={!!saving}>
      {#if f.photos.length}
        <ol class="photos">
          {#each f.photos as p, i (p.key ?? p.src)}
            <li>
              <div class="shot"><img src={pic(p)} alt="" loading="lazy" /><button type="button" aria-label={`Remove photo ${i + 1}`} onclick={() => drop(p)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg></button></div>
              <select aria-label={`Where photo ${i + 1} was taken`} bind:value={p.station} onchange={() => { p.auto = false; place() }}>
                <option value="">Along the way</option>
                {#each onRoute as s}<option value={s}>{stationName(world, s)}</option>{/each}
              </select>
              {#if more}<input class="caption" type="text" aria-label={`Caption for photo ${i + 1}`} placeholder="Caption" maxlength="200" enterkeyhint="next" bind:value={p.caption} />{/if}
            </li>
          {/each}
        </ol>
      {/if}
      <label class={['pickfile', reading && 'busy']}><input type="file" accept="image/*" multiple disabled={!!reading} onchange={e => { const chosen = [...e.currentTarget.files ?? []]; e.currentTarget.value = ''; add(chosen) }} /><span class="btn plain full">{reading || 'Add photos'}</span></label>
      {#if f.photos.some(p => p.key && p.auto && p.why !== 'place')}<label class="tick"><input type="checkbox" checked={reversed} onchange={turn} /> Started at {names[ends[1]]}</label>{/if}

      <h3>Who came?</h3>
      <Faces {faces} picked={f.guests.map(g => g.name)} onpick={p => toggle(p.name)} onnew={() => adding = true} />
      {#if adding}<PersonForm {world} onsaved={name => { adding = false; if (!f.guests.some(g => sameName(g.name, name))) toggle(name) }} onclose={() => adding = false} />{/if}

      {#each f.parts as p, i}
        {@render stretch(p, `Stretch ${i + 1}`, place)}
        {#if f.parts.length > 1}<button type="button" class="btn plain left" onclick={() => { f.parts.splice(i, 1); place() }}>Remove this stretch</button>{/if}
      {/each}
      <label class="field"><span>Date</span><input type="date" bind:value={f.date} min={FIRST} max={lastDay} onblur={() => f.date = fullYear(f.date)} /></label>
      {#if more}
        <div class="side three">
          <label class="field"><span>Distance, km</span><input type="text" inputmode="decimal" bind:value={f.km} autocomplete="off" enterkeyhint="next" /></label>
          <label class="field"><span>Hours</span><input type="text" inputmode="numeric" bind:value={f.hours} autocomplete="off" enterkeyhint="next" /></label>
          <label class="field"><span>Minutes</span><input type="text" inputmode="numeric" bind:value={f.mins} autocomplete="off" enterkeyhint="next" /></label>
        </div>
        {#each f.guests as g (g.name)}
          <label class="tick"><input type="checkbox" checked={!g.whole} onchange={e => g.whole = !e.currentTarget.checked} /> {g.name} ran only part of it</label>
          {#if !g.whole}{@render stretch(g, g.name, () => {})}{/if}
        {/each}
        {#if rest.length}<button type="button" class="btn plain left" onclick={another}>Add another stretch</button>{/if}
        <label class="field"><span>Note</span><textarea rows="3" maxlength="2000" bind:value={f.note} onfocus={clear}></textarea></label>
        {#if base && !asking}<button type="button" class="btn plain left danger" onclick={() => asking = true}>Delete</button>{/if}
      {:else}<button type="button" class="more link" onclick={showMore}>More</button>{/if}
    </fieldset>

    {#if asking && base}
      <h3>Delete {niceDate(base.date)}{base.photos.length ? ` and ${base.photos.length} ${base.photos.length === 1 ? 'photo' : 'photos'}` : ''}?</h3>
      <p>Copies stay in the photo repo’s history.</p>
      <div class="end">{#if error || off}<p class="problem" role="alert">{error || off}</p>{/if}<div class="acts"><button type="button" class="btn stop" disabled={!!saving} onclick={remove}>{saving || 'Delete'}</button><button type="button" class="btn plain" disabled={!!saving} onclick={() => asking = false}>Keep</button></div></div>
    {:else if !adding}<div class="end">
      {#if error || off || bad.length}<p class="problem" role="alert">{error || off || heard}</p>{:else if again}<p class="said" role="status">{again}</p>{/if}
      {#if saving && total}<progress max={total} value={sent} aria-label="Photos sent"></progress>{/if}
      <div class="acts">
      {#if gone}<button type="button" class="btn" onclick={asNew}>Save it as a new run</button>
      {:else}<button type="button" class="btn" onclick={save} disabled={!!saving || !!reading || !!waiting}>{saving || reading || waiting || 'Save'}</button>{/if}
      <button type="button" class={["btn", "plain", sure && "danger"]} disabled={!!saving && (demo || !keeps)} onclick={cancel}>{stays || saving ? 'Close' : sure ? 'Lose changes?' : 'Cancel'}</button></div></div>{/if}
  </form>
{:else}<p role="status">Loading</p>{/if}

<style>
  h3 { font-size: 1.3rem }
  .full { width: 100% } .notice { display: flex; justify-content: space-between; align-items: center; gap: 1rem; font-weight: 500 }
  .two { grid-template-columns: 1fr 1fr } .three { grid-template-columns: 1.4fr 1fr 1fr }
  .left { width: 100% } .said { font-weight: 600 } .problem { overflow-wrap: anywhere }
  .more { justify-self: start; min-height: 48px; padding: 0; border: 0; background: none; font-weight: 600; cursor: pointer }
  .pickfile { display: block; position: relative }
  .pickfile input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer }
  .pickfile:has(:focus-visible) span { outline: 3px solid var(--focus); outline-offset: 2px }
  .busy span { opacity: .45 } [role='alert']:empty { display: none }
  .photos { list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: .5rem .7rem; margin: 0; padding: 0 } .photos li { min-width: 0 }
  .photos img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 22px; background: var(--unrun) }
  .photos select { width: 100%; height: 48px; padding: 0; border: 0; background: none; color: var(--ink); font-size: 1.0625rem; font-weight: 600; text-overflow: ellipsis }
  .shot { position: relative } .shot button { position: absolute; top: 6px; right: 6px; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: var(--page); color: var(--ink); cursor: pointer } .shot svg { width: 22px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round }
  .caption { width: 100%; min-width: 0; min-height: 48px; margin-bottom: .8rem; padding: 0 .9rem; border: 0; border-radius: 14px; background: var(--soft); color: var(--ink); font-size: 1.0625rem }
  /* Always in reach, however many photos there are. */
  fieldset :is(input, select, textarea, button) { scroll-margin-bottom: 7rem }
  .end { position: sticky; bottom: 0; z-index: 1; margin-inline: -6px; padding: .6rem 6px; background: var(--page) } .end > :is(p, progress) { margin-bottom: .6rem }
  progress { width: 100%; height: 10px; accent-color: var(--ink) }
</style>
