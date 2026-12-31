<script module lang="ts">
  import type { Progress } from './github'
  import type { DraftEntry } from './log'
  // Kept while the page is open, so closing a run and coming back does not lose a failed save or the chance to undo.
  const waiting = new Map<string, { entry: DraftEntry; progress: Progress }>()
  const trouble = $state<Record<string, string>>({})
  const just = $state<Record<string, { id: string; plan?: string; edited?: boolean; asked?: boolean } | undefined>>({})
  /** Runs marked as done since the page opened, oldest first. */
  export const marked = () => Object.keys(just)
</script>
<script lang="ts">
  // Inside an open run: mark it as done in one tap, undo that, edit it, or set the date it is planned for.
  import { onMount, tick } from 'svelte'
  import type { World } from '../data'
  import { progress } from '../progress'
  import { board, sameName } from '../people'
  import type { Entry, Run } from '../types'
  import Faces from '../ui/Faces.svelte'
  import { list, stretch } from '../ui/helpers'
  import { Gate } from './gate.svelte'
  import { saveEntry } from './github'
  import { cleanLog, newEntryId, removeEntry, setPlan } from './log'
  import { say, today } from './names'
  import Plans from './Plans.svelte'
  import RunForm from './RunForm.svelte'
  import Unlock from './Unlock.svelte'
  /** `entry` is the one Edit opens; leave it out and there is an Edit for each. `editing` starts with the form open. `onclose` runs when a form is saved, deleted or cancelled. */
  let { world, run, entry, editing = false, more, onclose }: { world: World; run: Run; /** In a list: only the main button, with a link to the rest. */ more?: string; entry?: Entry; editing?: boolean; onclose?: () => void } = $props()

  // svelte-ignore state_referenced_locally
  const gate = new Gate(world), show = gate.show, problem = gate.problem
  let view = $state<'idle' | 'date' | 'edit'>('idle'), saving = $state(''), stale = $state(''), came = $state<string[]>([])
  let base = $state.raw<Entry>(), box: HTMLElement
  const busy = $derived(gate.busy || saving), guests = $derived(board(world.log, world.run).filter(f => !f.host))
  const mine = $derived(world.log.entries.filter(e => e.runId === run.id).sort((a, b) => a.date.localeCompare(b.date)))
  const editable = $derived(entry ? mine.filter(e => e.id === entry.id) : mine)
  const done = $derived(progress(world.net, { ...world.log, entries: mine }).runsDone.has(run.id))
  const plan = $derived(world.log.planned.find(p => p.runId === run.id)?.date)
  const undoable = $derived(just[run.id] && !just[run.id]!.edited && mine.some(e => e.id === just[run.id]!.id))

  const ready = (then: () => void) => { if (busy) return; delete trouble[run.id]; return gate.ready(then) }
  /** The button just pressed may be gone: keep the keyboard in this run. */
  async function land() { await tick(); if (document.activeElement === document.body) box?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true }) }
  function close() { view = 'idle'; land(); if (gate.view === 'locked') gate.view = 'open'; box?.scrollIntoView({ block: 'nearest' }); onclose?.() }

  /** The parts of the run nobody has covered yet: all of it, the first time. */
  function left(): [number, number][] {
    const got = new Set(mine.flatMap(e => e.done.flatMap(([a, b]) => Array.from({ length: Math.abs(b - a) }, (_, i) => Math.min(a, b) + i)))), out: [number, number][] = []
    for (let i = 0; i < run.stations.length - 1; i++) if (!got.has(i)) { const last = out.at(-1); if (last && last[1] === i) last[1] = i + 1; else out.push([i, i + 1]) }
    return out
  }
  async function mark() {
    // A second try sends the same run again, so a lost reply cannot log it twice.
    const w = waiting.get(run.id) ?? { entry: { id: newEntryId(today(), run.id), runId: run.id, date: today(), done: left(), guests: [], photos: [] }, progress: { blobs: {} } }
    waiting.set(run.id, w)
    const id = run.id, { photos: _, ...rest } = w.entry, planned = world.log.planned, was = plan
    saving = 'Saving'; came = [...world.log.planned.find(p => p.runId === id)?.guests ?? []]; just[id] = { id: rest.id, plan: was }
    world.log = { ...world.log, entries: [...world.log.entries, { ...rest, photos: [] }] }
    try {
      show(await saveEntry(gate.repo!, { entry: w.entry, base: null, runs: world.run, progress: w.progress, bytes: () => new Uint8Array(), message: `Add ${rest.id}` }))
      waiting.delete(id)
    } catch (e) {
      world.log = { ...world.log, planned, entries: world.log.entries.filter(x => x.id !== rest.id) }
      delete just[id]; trouble[id] = say(e); gate.next = mark; problem(e)
    } finally { saving = ''; land() }
  }
  /** Take back what was just marked. Its planned date goes back too, if marking used it up. */
  async function undo() {
    const j = just[run.id]; if (!j) return
    const id = run.id; saving = 'Undoing'
    try {
      show(await gate.repo!.commit({ message: `Undo ${j.id}`, plan: r => { const c = removeEntry(r, j.id); return j.plan && !r.planned.some(p => p?.runId === id) ? { ...c, log: setPlan(c.log, id, j.plan).log } : c } }))
      delete just[id]
    } catch (e) { trouble[id] = say(e); gate.next = undo; problem(e) } finally { saving = ''; land() }
  }
  async function edit(id: string) {
    saving = 'Loading'; stale = ''
    let log = cleanLog(world.log, world.net)
    try { log = cleanLog(await gate.repo!.readLog(), world.net) } catch (e) { stale = say(e); gate.next = () => edit(id); problem(e) } finally { saving = '' }
    if (gate.view === 'locked') return
    base = log.entries.find(e => e.id === id)
    if (base) view = 'edit'; else trouble[run.id] = 'Somebody deleted this run.'
  }
  /** Who ran it: all the way, unless the form says otherwise later. */
  async function join() {
    const j = just[run.id], names = [...came]; if (!j) return
    saving = 'Saving'
    try {
      const e = cleanLog(await gate.repo!.readLog(), world.net).entries.find(e => e.id === j.id)
      if (!e) throw new Error('Somebody deleted this run.')
      const lo = Math.min(...e.done.flat()), hi = Math.max(...e.done.flat())
      show(await saveEntry(gate.repo!, { entry: { ...e, guests: names.map(name => ({ name, from: lo, to: hi })) }, base: e, runs: world.run, progress: { blobs: {} }, bytes: () => new Uint8Array(), message: `Edit ${e.id}` }))
      just[run.id] = { ...j, asked: true }
    } catch (e) { trouble[run.id] = say(e); gate.next = join; problem(e) } finally { saving = ''; land() }
  }
  onMount(() => { const e = editable.at(-1); if (editing && e) ready(() => edit(e.id)) })
</script>
<svelte:window onbeforeunload={e => { if (saving === 'Saving' || saving === 'Undoing') e.preventDefault() }} />
<div class="mark" bind:this={box}>
  {#if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={close} />
  {:else if view === 'edit' && base && gate.repo}
    {#if stale}<p>This is the last copy that loaded. {stale}</p>{/if}
    {#key base.id}<RunForm {world} repo={gate.repo} entry={base} demo={gate.demo} demoUrl={s => gate.fake?.dataUrl(s) ?? null} onsaved={r => { show(r); if (just[run.id]) just[run.id]!.edited = true }} onproblem={problem} onclose={close} />{/key}
  {:else if view === 'date' && gate.repo}<Plans repo={gate.repo} {run} was={plan ?? ''} onsaved={show} onproblem={problem} onclose={close} />
  {:else}
    {#if trouble[run.id] || gate.error}<p class="problem" role="alert">{trouble[run.id] || gate.error}</p>{/if}
    {#if undoable && !just[run.id]?.asked && guests.length}
      <h3>Who came?</h3>
      <Faces faces={guests} picked={came} onpick={f => came = came.some(n => sameName(n, f.name)) ? came.filter(n => !sameName(n, f.name)) : [...came, f.name]} />
    {/if}
    <div class="acts">
      {#if more}<a class={["btn", undoable && 'plain']} href={more}>See more</a>{/if}
      {#if undoable && came.length && !just[run.id]?.asked}<button class="btn" disabled={!!busy} onclick={() => ready(join)}>Save</button>{/if}
      {#if !done && !undoable}
        <button class={["btn", more && 'plain']} disabled={!!busy} onclick={() => ready(mark)}>Mark as done</button>
        {#if !more}<button class="btn plain" disabled={!!busy} onclick={() => ready(() => view = 'date')}>{plan ? 'Change date' : 'Set a date'}</button>{/if}
      {/if}
      {#each more && !just[run.id] ? [] : editable as e (e.id)}<button class="btn plain" disabled={!!busy} onclick={() => ready(() => edit(e.id))}>Edit{editable.length > 1 ? ` ${list(e.done.map(([a, b]) => stretch(world, run, a, b)))}` : ''}</button>{/each}
      {#if undoable}<button class="btn plain" disabled={!!busy} onclick={() => ready(undo)}>Undo</button>{/if}
    </div>
    {#if gate.view === 'off'}<p class="off" role="status">Uploads are not set up yet.</p>{/if}
    <p class="sr" role="status">{busy || (undoable ? 'Marked as done' : '')}</p>
  {/if}
</div>
<style>
  .mark { min-width: 0; width: 100% }
  /* Straight on a line's colour, everything takes its two tones from the card. */
  :global(.on-line) .mark { --soft: color-mix(in oklab, var(--on-line) 17%, var(--line)); --ink: var(--on-line); --page: var(--line); --muted: var(--on-line); --signal: var(--on-line); --unrun: var(--soft) }
  h3 { margin-bottom: .8rem; font-size: 1.3rem } .mark :global(.faces) { margin-bottom: 1.1rem } .off { margin-top: .7rem; font-weight: 500 }
  .acts { display: flex; flex-wrap: wrap; gap: .5rem }
  /* Shared by the forms */
  .mark :global {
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
  .mark > .problem { margin-bottom: .6rem }
</style>
