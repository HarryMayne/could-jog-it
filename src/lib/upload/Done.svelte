<script module lang="ts">
  import type { Progress } from './github'
  import type { DraftEntry } from './log'
  // Kept while the page is open, so closing a run and coming back does not lose a failed save or the chance to undo.
  const waiting = new Map<string, { entry: DraftEntry; progress: Progress }>()
  const trouble = $state<Record<string, string>>({})
  const just = $state<Record<string, { id: string; plan?: string } | undefined>>({})
</script>
<script lang="ts">
  // Inside an open run: mark it as done in one tap, undo that, edit it, or set the date it is planned for.
  import { onMount } from 'svelte'
  import { isDemo, type World } from '../data'
  import { progress } from '../progress'
  import type { Entry, Log, Run } from '../types'
  import { list, stretch } from '../ui/helpers'
  import type { FakeGitHub } from './fake'
  import { PhotoRepo, saveEntry, UploadError } from './github'
  import { cleanLog, newEntryId, removeEntry, setPlan, type RawLog } from './log'
  import { currentToken, forget, loadVault, recall } from './session'
  import { say, today } from './names'
  import type { Vault } from './vault'
  import Plans from './Plans.svelte'
  import RunForm from './RunForm.svelte'
  import Unlock from './Unlock.svelte'
  /** `entry` is the one Edit opens; leave it out and there is an Edit for each. `editing` starts with the form open. `onclose` runs when a form is saved, deleted or cancelled. */
  let { world, run, entry, editing = false, more, onclose }: { world: World; run: Run; /** In a list: only the main button, with a link to the rest. */ more?: string; entry?: Entry; editing?: boolean; onclose?: () => void } = $props()

  const demo = isDemo()
  let view = $state<'idle' | 'date' | 'edit' | 'locked' | 'off'>('idle'), busy = $state(''), notice = $state(''), stale = $state('')
  let vault = $state.raw<Vault>(), repo = $state.raw<PhotoRepo>(), fake = $state.raw<FakeGitHub>(), base = $state.raw<Entry>(), box: HTMLElement
  let next: () => void = () => {}
  const mine = $derived(world.log.entries.filter(e => e.runId === run.id).sort((a, b) => a.date.localeCompare(b.date)))
  const editable = $derived(entry ? mine.filter(e => e.id === entry.id) : mine)
  const done = $derived(progress(world.net, { ...world.log, entries: mine }).runsDone.has(run.id))
  const plan = $derived(world.log.planned.find(p => p.runId === run.id)?.date)
  const undoable = $derived(just[run.id] && mine.some(e => e.id === just[run.id]!.id))

  /** Get the key to the photo repo, asking for the password only if this device does not have it, then carry on. */
  async function ready(then: () => void) {
    if (busy) return
    next = then; notice = ''; delete trouble[run.id]
    if (!repo || (!demo && !currentToken())) {
      busy = 'Loading'
      try {
        if (demo) {
          const g = globalThis as { couldJogItDemo?: FakeGitHub }       // one pretend repo per page load, so edits carry across pages
          if (!g.couldJogItDemo) { const { FakeGitHub } = await import('./fake'); g.couldJogItDemo ??= new FakeGitHub(); if (!g.couldJogItDemo.main) g.couldJogItDemo.push({ 'log.json': JSON.stringify(world.log) }) }
          fake = g.couldJogItDemo; repo = new PhotoRepo('demo', fake.fetch)
        } else {
          const v = await loadVault()
          if (!v) { view = 'off'; return }
          vault = v
          const t = recall(v)
          if (!t) { view = 'locked'; return }
          repo = new PhotoRepo(t)
        }
      } catch (e) { trouble[run.id] = say(e); return } finally { busy = '' }
    }
    then()
  }
  function unlocked(token: string) { repo = new PhotoRepo(token); view = 'idle'; notice = ''; delete trouble[run.id]; next() }
  /** A dead key logs this device out, and asks for the password again. */
  function problem(e: unknown) {
    if (demo || !(e instanceof UploadError) || e.kind !== 'token') return
    forget(); repo = undefined; notice = e.message
    if (vault) view = 'locked'; else loadVault().then(v => { if (v) { vault = v; view = 'locked' } }).catch(() => {})
  }
  /** Show it straight away on this device: the public copy lags by up to five minutes. */
  function show(raw: RawLog) {
    const log: Log = cleanLog(raw, world.net)
    world.log = { ...log, entries: log.entries.map(e => ({ ...e, photos: e.photos.map(p => ({ ...p, src: fake?.dataUrl(p.src) ?? p.src })) })) }
  }
  function close() { view = 'idle'; box?.scrollIntoView({ block: 'nearest' }); onclose?.() }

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
    busy = 'Saving'; just[id] = { id: rest.id, plan: was }
    world.log = { ...world.log, entries: [...world.log.entries, { ...rest, photos: [] }] }
    try {
      show(await saveEntry(repo!, { entry: w.entry, base: null, runs: world.run, progress: w.progress, bytes: () => new Uint8Array(), message: `Add ${rest.id}` }))
      waiting.delete(id)
    } catch (e) {
      world.log = { ...world.log, planned, entries: world.log.entries.filter(x => x.id !== rest.id) }
      delete just[id]; trouble[id] = say(e); next = mark; problem(e)
    } finally { busy = '' }
  }
  /** Take back what was just marked. Its planned date goes back too, if marking used it up. */
  async function undo() {
    const j = just[run.id]; if (!j) return
    const id = run.id; busy = 'Undoing'
    try {
      show(await repo!.commit({ message: `Undo ${j.id}`, plan: r => { const c = removeEntry(r, j.id); return j.plan && !r.planned.some(p => p?.runId === id) ? { ...c, log: setPlan(c.log, id, j.plan).log } : c } }))
      delete just[id]
    } catch (e) { trouble[id] = say(e); next = undo; problem(e) } finally { busy = '' }
  }
  async function edit(id: string) {
    busy = 'Loading'; stale = ''
    let log = cleanLog(world.log, world.net)
    try { log = cleanLog(await repo!.readLog(), world.net) } catch (e) { stale = say(e); next = () => edit(id); problem(e) } finally { busy = '' }
    if ((view as string) === 'locked') return
    base = log.entries.find(e => e.id === id)
    if (base) view = 'edit'; else trouble[run.id] = 'Somebody deleted this run.'
  }
  onMount(() => { const e = editable.at(-1); if (editing && e) ready(() => edit(e.id)) })
</script>
<svelte:window onbeforeunload={e => { if (busy === 'Saving' || busy === 'Undoing') e.preventDefault() }} />
<div class="mark" bind:this={box}>
  {#if view === 'off'}<p>Uploads are not set up yet.</p>
  {:else if view === 'locked' && vault}<Unlock {vault} {notice} onopen={unlocked} oncancel={close} />
  {:else if view === 'edit' && base && repo}
    {#if stale}<p>This is the last copy that loaded. {stale}</p>{/if}
    {#key base.id}<RunForm {world} {repo} entry={base} {demo} demoUrl={s => fake?.dataUrl(s) ?? null} onsaved={r => { show(r); delete just[run.id] }} onproblem={problem} onclose={close} />{/key}
  {:else if view === 'date' && repo}<Plans {repo} {run} was={plan ?? ''} onsaved={show} onproblem={problem} onclose={close} />
  {:else}
    {#if trouble[run.id]}<p class="problem" role="alert">{trouble[run.id]}</p>{/if}
    <div class="acts">
      {#if !done && !undoable}
        <button class="btn" disabled={!!busy} onclick={() => ready(mark)}>Mark as done</button>
        {#if !more}<button class="btn plain" disabled={!!busy} onclick={() => ready(() => view = 'date')}>{plan ? 'Change date' : 'Set a date'}</button>{/if}
      {/if}
      {#if more}<a class="btn plain" href={more}>See more</a>{/if}
      {#each more ? [] : editable as e (e.id)}<button class="btn plain" disabled={!!busy} onclick={() => ready(() => edit(e.id))}>Edit{editable.length > 1 ? ` ${list(e.done.map(([a, b]) => stretch(world, run, a, b)))}` : ''}</button>{/each}
      {#if undoable}<button class="btn plain" disabled={!!busy} onclick={() => ready(undo)}>Undo</button>{/if}
    </div>
    <p class="sr" role="status">{busy || (undoable ? 'Marked as done' : '')}</p>
  {/if}
</div>
<style>
  .mark { min-width: 0; width: 100% }
  .acts { display: flex; flex-wrap: wrap; gap: .5rem }
  /* Shared by the forms */
  .mark :global {
    form, fieldset { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; min-width: 0 } fieldset { border: 0; margin: 0; padding: 0 }
    .field :is(input, select, textarea) { font-size: 1.0625rem }
    .field select { border-right: .7rem solid transparent }   /* moves the arrow in from the edge */
    .field textarea { width: 100%; padding: .75rem .9rem; border: 0; border-radius: 14px; background: var(--soft); color: var(--ink); resize: vertical }
    input[type='date'] { appearance: none; text-align: left } ::-webkit-date-and-time-value { text-align: left }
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
