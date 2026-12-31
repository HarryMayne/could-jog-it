<script module lang="ts">
  import type { Progress } from './github'
  import type { DraftEntry } from './log'
  // Kept while the page is open, so closing a run and coming back does not lose a failed save, who came or the chance to undo, and cannot start a second save on top of the first.
  const waiting = new Map<string, { entry: DraftEntry; progress: Progress }>()
  type What = 'mark' | 'undo' | 'join' | 'edit' | 'photos'
  const trouble = $state<Record<string, string>>({}), working = $state<Record<string, { what: What; text: string } | undefined>>({}), picks = $state<Record<string, string[] | undefined>>({})
  const just = $state<Record<string, { id: string; plan?: string; edited?: boolean; asked?: boolean } | undefined>>({})
  /** Saves still on their way, so Undo need not wait for them, and entries already taken back on screen. */
  const jobs = new Map<string, Promise<void>>(), gone = new Set<string>()
  /** The date a run was planned for, kept so Undo can put it back after a reload too. */
  const was = { key: (e: string) => `could-jog-it-plan-${e}`, get: (e: string) => { try { return localStorage.getItem(was.key(e)) ?? undefined } catch { return undefined } }, set: (e: string, d?: string) => { try { if (d) localStorage.setItem(was.key(e), d); else localStorage.removeItem(was.key(e)) } catch { /* private window */ } } }
  /** Runs marked as done since the page opened, oldest first. */
  export const marked = () => Object.keys(just)
  /** Long enough for a slow signal, short enough not to leave someone standing there. */
  const PATIENCE = 5000
</script>
<script lang="ts">
  // Inside an open run: mark it as done in one tap, add its photos, say who came, undo that, edit it, or set the date it is planned for.
  import { onMount, tick } from 'svelte'
  import type { World } from '../data'
  import { progress } from '../progress'
  import { board, sameName } from '../people'
  import type { Entry, Run } from '../types'
  import CardButton from '../ui/CardButton.svelte'
  import Faces from '../ui/Faces.svelte'
  import { list, stretch } from '../ui/helpers'
  import { loadDraft } from './draft'
  import { Gate } from './gate.svelte'
  import { saveEntry } from './github'
  import { cleanLog, newEntryId, removeEntry, setPlan } from './log'
  import { say, today } from './names'
  import PersonForm from './PersonForm.svelte'
  import Plans from './Plans.svelte'
  import RunForm from './RunForm.svelte'
  import Unlock, { seen } from './Unlock.svelte'
  /** `entry` is the one Edit opens; leave it out and there is an Edit for each. `editing` starts with the form open. `onclose` runs when a form is saved, deleted or cancelled. */
  let { world, run, entry, editing = false, more, card, gpx = false, asks = true, onclose }: { /** With a Download GPX button. */ gpx?: boolean; /** Ask who came, once it is marked. */ asks?: boolean; /** With a button for its card. */ card?: boolean; world: World; run: Run; /** In a list: only the main buttons, with a link to the rest. */ more?: string; entry?: Entry; editing?: boolean; onclose?: () => void } = $props()

  // Every page makes a new one of these for each run, and a save can finish after this has gone.
  // svelte-ignore state_referenced_locally
  const gate = new Gate(world), show = gate.show, problem = gate.problem, id = run.id
  let view = $state<'idle' | 'date' | 'edit'>('idle'), stale = $state(''), adding = $state(false), pressed = $state<What>('mark'), drafts = $state<string[]>([])
  let base = $state.raw<Entry>(), files = $state.raw<File[]>([]), box: HTMLElement
  const busy = $derived(working[id]?.text || gate.busy), guests = $derived(board(world.log, world.run).filter(f => !f.host))
  /** The button that was pressed says what is happening. */
  const label = (what: What, text: string) => busy && (working[id]?.what ?? pressed) === what ? busy : text
  const mine = $derived(world.log.entries.filter(e => e.runId === id).sort((a, b) => a.date.localeCompare(b.date)))
  const editable = $derived(entry ? mine.filter(e => e.id === entry.id) : mine)
  const done = $derived(progress(world.net, { ...world.log, entries: mine }).runsDone.has(id))
  const planned = $derived(world.log.planned.find(p => p.runId === id)), plan = $derived(planned?.date)
  const fresh = $derived(just[id] && !just[id]!.edited ? mine.find(e => e.id === just[id]!.id) : undefined)
  const came = $derived(picks[id] ?? fresh?.guests.map(g => g.name) ?? [])
  const changed = $derived(!!fresh && (came.length !== fresh.guests.length || fresh.guests.some(g => !came.some(n => sameName(n, g.name)))))
  // Marked by mistake: it can be taken back later too, until it has something in it worth keeping.
  const slip = $derived(fresh ?? (mine.length === 1 && !entry && !mine[0].photos.length && !mine[0].note && !mine[0].km && !mine[0].minutes ? mine[0] : undefined))
  const asking = $derived(asks && !!fresh && !just[id]?.asked)

  const ready = (what: What, then: () => void) => { if (busy) return; pressed = what; delete trouble[id]; return gate.ready(then) }
  /** Undo works while the save it takes back is still going. */
  const takeBack = () => { if (working[id]?.text === 'Saving' && fresh && gate.repo) undo(); else ready('undo', undo) }
  const stuck = $derived(!!busy && !(working[id]?.text === 'Saving' && !!fresh && !!gate.repo))
  /** The button just pressed may be gone: keep the keyboard in this run. */
  async function land() { await tick(); if (document.activeElement === document.body) box?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true }) }
  async function close() { view = 'idle'; files = []; gate.view = 'open'; onclose?.(); await land(); box?.scrollIntoView({ block: 'center' }) }

  /** The parts of the run nobody has covered yet: all of it, the first time. */
  function left(): [number, number][] {
    const got = new Set(mine.flatMap(e => e.done.flatMap(([a, b]) => Array.from({ length: Math.abs(b - a) }, (_, i) => Math.min(a, b) + i)))), out: [number, number][] = []
    for (let i = 0; i < run.stations.length - 1; i++) if (!got.has(i)) { const last = out.at(-1); if (last && last[1] === i) last[1] = i + 1; else out.push([i, i + 1]) }
    return out
  }
  /** From end to end of what was run, unless the form says otherwise later. */
  const whole = (names: string[], parts: [number, number][]) => names.map(name => ({ name, from: Math.min(...parts.flat()), to: Math.max(...parts.flat()) }))
  function mark() { const job = marking(); jobs.set(id, job); return job.finally(() => { if (jobs.get(id) === job) jobs.delete(id) }) }
  async function marking() {
    // A second try sends the same run again, so a lost reply cannot log it twice. Marked a day late, it still happened on the day it was planned for.
    const date = plan && plan < today() ? plan : today()
    const w = waiting.get(id) ?? { entry: { id: newEntryId(date, id), runId: id, date, done: left(), guests: [], photos: [] }, progress: { blobs: {} } }
    w.entry = { ...w.entry, guests: whole(picks[id] ?? planned?.guests ?? [], w.entry.done) }
    waiting.set(id, w)
    const { photos: _, ...rest } = w.entry, plans = world.log.planned
    working[id] = { what: 'photos', text: 'Saving' }; just[id] = { id: rest.id, plan }; was.set(rest.id, plan)
    world.log = { ...world.log, entries: [...world.log.entries, { ...rest, photos: [] }] }
    try {
      const saved = await saveEntry(gate.repo!, { entry: w.entry, base: null, runs: world.run, progress: w.progress, bytes: () => new Uint8Array(), message: `Add ${rest.id}` })
      waiting.delete(id); if (!gone.has(rest.id)) show(saved)
    } catch (e) {
      if (gone.has(rest.id)) return       // Undo is waiting, and will make sure
      world.log = { ...world.log, planned: plans, entries: world.log.entries.filter(x => x.id !== rest.id) }
      delete just[id]; trouble[id] = say(e); gate.next = mark; problem(e)
    } finally { if (!gone.has(rest.id)) { delete working[id]; land() } }
  }
  /** Take back what was just marked. Its planned date goes back too, if marking used it up. */
  async function undo() {
    const e = slip; if (!e || gone.has(e.id)) return
    const day = just[id]?.plan ?? was.get(e.id), who = e.guests.map(g => g.name), plans = world.log.planned
    delete trouble[id]; gone.add(e.id); working[id] = { what: 'mark', text: 'Undoing' }
    // Off the page at once; the saved copy follows.
    world.log = { ...world.log, entries: world.log.entries.filter(x => x.id !== e.id), planned: day && !plans.some(p => p.runId === id) ? [...plans, { runId: id, date: day, ...(who.length && { guests: who }) }] : plans }
    land()
    try {
      await jobs.get(id)
      show(await gate.repo!.commit({ message: `Undo ${e.id}`, plan: r => { const c = removeEntry(r, e.id); return day && !r.planned.some(p => p?.runId === id) ? { ...c, log: setPlan(c.log, id, day, who).log } : c } }))
      waiting.delete(id); delete just[id]; delete picks[id]; was.set(e.id)
    } catch (x) {
      world.log = { ...world.log, planned: plans, entries: [...world.log.entries.filter(y => y.id !== e.id), e] }
      trouble[id] = say(x); gate.next = undo; problem(x)
    } finally { gone.delete(e.id); delete working[id]; land() }
  }
  /** Changes merge with whatever is there by then, so with no signal the copy already on this phone will do. */
  async function edit(which: string, add: File[] = [], read = true) {
    stale = ''
    let log = cleanLog(world.log, world.net)
    if (read) {
      working[id] = { what: add.length ? 'photos' : 'edit', text: 'Loading' }
      let timer: ReturnType<typeof setTimeout> | undefined
      try { log = cleanLog(await Promise.race([gate.repo!.readLog(), new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('')), PATIENCE) })]), world.net) } catch (e) { stale = say(e); gate.next = () => edit(which, add); problem(e) } finally { clearTimeout(timer); delete working[id] }
      if (gate.view === 'locked') return
    }
    base = log.entries.find(e => e.id === which)
    if (!base) { trouble[id] = 'Somebody deleted this run.'; return }
    files = add; view = 'edit'; adding = false
  }
  /** Photos that have been chosen are never dropped: if the way in will not load, the form opens anyway and saving tries again. */
  async function pick(e: Event & { currentTarget: HTMLInputElement }, which: string) {
    const chosen = [...e.currentTarget.files ?? []]; e.currentTarget.value = ''
    if (!chosen.length) return
    await ready('photos', () => edit(which, chosen))
    if (gate.error && !gate.repo && view !== 'edit') edit(which, chosen, false)
  }
  async function join() {
    const j = just[id], names = [...came]; if (!j) return
    working[id] = { what: 'join', text: 'Saving' }
    try {
      const e = cleanLog(await gate.repo!.readLog(), world.net).entries.find(e => e.id === j.id)
      if (!e) throw new Error('Somebody deleted this run.')
      show(await saveEntry(gate.repo!, { entry: { ...e, guests: whole(names, e.done) }, base: e, runs: world.run, progress: { blobs: {} }, bytes: () => new Uint8Array(), message: `Edit ${e.id}` }))
      just[id] = { ...j, asked: true }; delete picks[id]
    } catch (e) { trouble[id] = say(e); gate.next = join; problem(e) } finally { delete working[id]; land() }
  }
  const has = (n: string) => came.some(x => sameName(x, n))
  const toggle = (n: string) => { picks[id] = has(n) ? came.filter(x => !sameName(x, n)) : [...came, n] }
  // An unsaved form from before is offered, wherever this run is opened.
  $effect(() => {
    const ids = editable.map(e => e.id); if (busy || view === 'edit' || gate.demo) return
    let old = false; Promise.all(ids.map(i => loadDraft(i))).then(d => { if (!old) drafts = ids.filter((_, n) => d[n]) }, () => {}); return () => { old = true }
  })
  onMount(() => { const e = editable.at(-1); if (editing && e) ready('edit', () => edit(e.id)) })
</script>
{#snippet photos(e: Entry, quiet: boolean)}<label class={["btn", "pick", quiet && 'plain', busy && 'wait', busy && (working[id]?.what ?? pressed) === 'photos' && 'going']}><input class="sr" type="file" accept="image/*" multiple disabled={!!busy} onchange={x => pick(x, e.id)} />{label('photos', 'Add photos')}</label>{/snippet}
{#snippet sharing()}{#if card}<CardButton {world} {run} />{/if}{/snippet}
{#snippet edits(which: Entry[])}{#each which as e (e.id)}<button class="btn plain" disabled={!!busy} onclick={() => ready('edit', () => edit(e.id))}>{drafts.includes(e.id) ? 'Carry on editing' : label('edit', 'Edit')}{editable.length > 1 ? ` ${list(e.done.map(([a, b]) => stretch(world, run, a, b)))}` : ''}</button>{/each}{/snippet}
<svelte:window onbeforeunload={e => { if (working[id] && working[id]!.text !== 'Loading') e.preventDefault() }} />
<div class="mark" bind:this={box}>
  {#if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={() => { if (view === 'idle') close(); else gate.view = 'open' }} />{/if}
  <!-- Out of sight, not gone, while the password is asked for: what is in the form stays there. -->
  <div class="body" hidden={gate.view === 'locked'}>
    {#if view === 'edit' && base}
      {#if stale}<p class="stale">This is the last copy that loaded. {stale}</p>{/if}
      {#key base.id}<RunForm {world} repo={gate.repo} begin={then => gate.ready(then)} waiting={gate.busy} off={gate.error || (gate.view === 'off' ? 'Uploads are not set up yet.' : '')} entry={base} {files} came={fresh && base.id === fresh.id && changed ? came : undefined} demo={gate.demo} demoUrl={s => gate.fake?.dataUrl(s) ?? null}
        onbusy={text => { if (text) working[id] = { what: 'photos', text }; else delete working[id] }} onlost={why => trouble[id] = why}
        onsaved={r => { show(r); delete picks[id]; if (just[id]) just[id]!.edited = true }} onproblem={problem} onclose={close} />{/key}
    {:else if view === 'date'}<Plans repo={gate.repo} begin={then => gate.ready(then)} waiting={gate.busy} off={gate.error} {run} was={plan ?? ''} onsaved={show} onproblem={problem} onclose={close} />
    {:else}
      <!-- The main button is always the first, so it stays where it is when a run is marked as done. -->
      <div class="acts">
        {#if fresh}
          {@render photos(fresh, false)}
          <button class="btn plain" disabled={stuck} onclick={takeBack}>Undo</button>
          {#if more}<a class="btn plain" href={more}>See more</a>{/if}
          {@render sharing()}
          {@render edits(more ? editable.filter(e => drafts.includes(e.id)) : editable)}
        {:else}
          {#if more}<a class="btn" href={more}>See more</a>{/if}
          {#if !done}<button class={["btn", more && 'plain', busy && (working[id]?.what ?? pressed) === 'mark' && 'going']} disabled={!!busy} onclick={() => ready('mark', mark)}>{label('mark', mine.length ? 'Mark rest as done' : 'Mark as done')}</button>{/if}
          {#if !done && !more}<button class="btn plain" disabled={!!busy} onclick={() => ready('edit', () => view = 'date')}>{plan ? 'Change date' : 'Set a date'}</button>{/if}
          {#if !more && editable.length === 1}{@render photos(editable[0], !done)}{/if}
          {#if slip}<button class="btn plain" disabled={!!busy} onclick={takeBack}>Undo</button>{/if}
          {#if gpx && (!done || slip)}<a class="btn plain" href="gpx/{id}.gpx" download="could-jog-it-{id}.gpx">Download GPX</a>{/if}
          {@render sharing()}
          {@render edits(more && !just[id] ? editable.filter(e => drafts.includes(e.id)) : editable)}
        {/if}
      </div>
      {#if trouble[id] || gate.error}<p class="problem" role="alert" {@attach seen}>{trouble[id] || gate.error}</p>{:else if gate.view === 'off'}<p class="off" role="status" {@attach seen}>Uploads are not set up yet.</p>{/if}
      {#if asking}
        <h3>Who came?</h3>
        {#if adding}<PersonForm {world} onsaved={n => { adding = false; if (!has(n)) toggle(n) }} onclose={() => adding = false} />
        {:else}
          <Faces faces={guests} picked={came} onpick={f => toggle(f.name)} onnew={() => adding = true} />
          {#if changed}<div class="acts" {@attach seen}><button class="btn plain" disabled={!!busy} onclick={() => ready('join', join)}>{label('join', 'Save')}</button></div>{/if}
        {/if}
      {/if}
      <p class="sr" role="status">{busy || (fresh ? 'Marked as done' : '')}</p>
    {/if}
  </div>
</div>
<style>
  .mark { min-width: 0; width: 100% }
  /* Straight on a line's colour, everything takes its two tones from the card. */
  :global(.on-line) .mark { --soft: color-mix(in oklab, var(--on-line) 17%, var(--line)); --ink: var(--on-line); --page: var(--line); --muted: var(--on-line); --signal: var(--on-line); --unrun: var(--soft) }
  h3 { margin: 1.2rem 0 .8rem; font-size: 1.3rem } .off { margin-top: .7rem; font-weight: 500 }
  /* Shared by the forms */
  .mark :global {
    .faces + .acts { margin-top: 1.1rem }
    /* Buttons go in even pairs; one left over takes the whole row. */
    .acts { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem } .acts > .btn { min-width: 0; padding-inline: .3rem } .acts > .btn:last-child:nth-child(odd) { grid-column: 1 / -1 }
    form, fieldset { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; min-width: 0 } fieldset { border: 0; margin: 0; padding: 0 }
    .field :is(input, select, textarea) { font-size: 1.0625rem }
    .field select { border-right: .7rem solid transparent }   /* moves the arrow in from the edge */
    .field textarea { width: 100%; padding: .75rem .9rem; border: 0; border-radius: 14px; background: var(--soft); color: var(--ink); resize: vertical }
    input[type='date'] { position: relative; appearance: none; text-align: left } ::-webkit-date-and-time-value { text-align: left }
    ::-webkit-calendar-picker-indicator { position: absolute; inset: 0; width: auto; height: auto; opacity: 0; cursor: pointer }   /* the whole field opens it */
    ::placeholder { color: var(--muted); opacity: 1 }
    .side { display: grid; gap: 3px; align-items: end }
    .side .field :is(input, select) { border-radius: 6px }
    .side .field:first-child :is(input, select) { border-radius: 14px 6px 6px 14px } .side .field:last-child :is(input, select) { border-radius: 6px 14px 14px 6px }
    .joint { min-height: 48px; padding: 0 1rem; border: 0; border-radius: 6px 14px 14px 6px; background: var(--soft); color: var(--ink); font-weight: 600; cursor: pointer }
    .tick { display: flex; align-items: center; gap: .8rem; min-height: 48px; font-weight: 500; line-height: 1.2; cursor: pointer }
    .tick input { width: 24px; height: 24px; flex: none; accent-color: var(--ink); margin: 0 }
    .danger { color: var(--signal) } .btn.stop { background: var(--signal); color: var(--page) }
    .problem { color: var(--signal); font-weight: 600 } .problem:empty { display: none }
  }
  .body > .problem { margin-top: .7rem } .stale { margin-bottom: .6rem }
  /* Something is being saved: the button breathes until it is. */
  .acts > .going { opacity: 1; animation: going .7s ease-in-out infinite alternate } @keyframes going { to { opacity: .4 } }
  @media (prefers-reduced-motion: reduce) { .acts > .going { animation: none; opacity: .6 } }
  .pick { position: relative; cursor: pointer } .pick:focus-within { outline: 3px solid var(--focus); outline-offset: 2px } .wait { opacity: .45; cursor: default }
</style>
