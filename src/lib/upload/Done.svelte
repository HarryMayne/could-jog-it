<script module lang="ts">
  const trouble = $state<Record<string, string>>({})
</script>
<script lang="ts">
  // Inside an open run: mark it as done in one tap, add its photos, say who came, undo that, edit it, or set the date it is planned for.
  import { onMount, tick, untrack } from 'svelte'
  import { pathOf, type World } from '../data'
  import { progress } from '../progress'
  import type { Entry, Run } from '../types'
  import { hold } from '../ui/hold'
  import CardButton from '../ui/CardButton.svelte'
  import Coming from '../ui/Coming.svelte'
  import { failed, forgetTaps, merged, unsaved } from './coming.svelte'
  import { Gate } from './gate.svelte'
  import { cleanLog } from './log'
  import { say } from './names'
  import { drafts, flush, forgetRun, just, laid, mark, photoWords, plain, post, told, undo, waiting, wording, working } from './outbox.svelte'
  import Plans from './Plans.svelte'
  import { origin } from './photos'
  import RunForm from './RunForm.svelte'
  import Unlock, { seen } from './Unlock.svelte'
  /** `entry` is the one Edit opens; leave it out and there is an Edit for each. `editing` starts with the form open. `onclose` runs when a form is saved, deleted or cancelled. */
  let { world, run, entry, editing = false, more, card, gpx = false, asks = true, onclose }: { /** With a Download GPX button. */ gpx?: boolean; /** Ask who came, once it is marked. */ asks?: boolean; /** With a button for its card. */ card?: boolean; world: World; run: Run; /** In a list: only the main buttons, with a link to the rest. */ more?: string; entry?: Entry; editing?: boolean; onclose?: () => void } = $props()

  // Every page makes a new one of these for each run, and a save can finish after this has gone.
  // svelte-ignore state_referenced_locally
  const gate = new Gate(world), show = gate.show, problem = gate.problem, id = run.id, file = $derived(pathOf(world, run))
  let view = $state<'idle' | 'date' | 'edit'>('idle'), pressed = $state<'edit' | 'photos' | 'date'>('edit')
  let base = $state.raw<Entry>(), files = $state.raw<File[]>([]), box: HTMLElement
  const busy = $derived(working[id]?.text || gate.busy)
  /** The button that was pressed says what is happening. */
  const label = (what: 'edit' | 'photos' | 'date', text: string) => busy && (working[id]?.what ?? pressed) === what ? busy : text
  const mine = $derived(world.log.entries.filter(e => e.runId === id).sort((a, b) => a.date.localeCompare(b.date)))
  const editable = $derived(entry ? mine.filter(e => e.id === entry.id) : mine), last = $derived(editable.at(-1))
  const done = $derived(progress(world.net, { ...world.log, entries: mine }).runsDone.has(id))
  const plan = $derived(world.log.planned.find(p => p.runId === id)?.date)
  const fresh = $derived(just[id] && done ? mine.find(e => e.id === just[id]!.id) ?? mine.at(-1) : undefined)
  // Marked by mistake: it can be taken back later too, until it has something in it worth keeping.
  // Nor once somebody has said that only some of it was run: that was no slip.
  const bare = (e?: Entry) => !!e && (mine.length > 1 || done) && !e.photos.length && !e.note && !e.km && !e.minutes && drafts[e.id] === undefined
  const slip = $derived(fresh && !just[id]!.quiet && bare(fresh) ? fresh : mine.length === 1 && !entry && bare(mine[0]) ? mine[0] : undefined)
  /** Photos chosen and not sent yet, or anything left in a form for a run that is not there any more: the other phone took it back. */
  const orphan = $derived(entry ? undefined : Object.keys(drafts).find(k => drafts[k]?.run === id && !mine.some(e => e.id === k)))
  const unsent = $derived(editable.findLast(e => drafts[e.id]?.photos)?.id ?? orphan), form = $derived(unsent ? drafts[unsent] : editable.map(e => drafts[e.id]).find(d => d?.ready))

  const rest = $derived(editable.filter(e => e.id !== unsent))
  const ready = (what: 'edit' | 'photos' | 'date', then: () => void) => { if (busy) return; pressed = what; delete trouble[id]; return gate.ready(then) }
  /** The button just pressed may be gone: keep the keyboard in this run. */
  async function land() { await tick(); if (document.activeElement === document.body) box?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true }) }
  async function close() { view = 'idle'; files = []; gate.view = 'open'; onclose?.(); await land(); box?.scrollIntoView({ block: 'nearest' }) }

  /** The parts of the run nobody has covered yet: all of it, the first time. */
  function left(): [number, number][] {
    const got = new Set(mine.flatMap(e => e.done.flatMap(([a, b]) => Array.from({ length: Math.abs(b - a) }, (_, i) => Math.min(a, b) + i)))), out: [number, number][] = []
    for (let i = 0; i < run.stations.length - 1; i++) if (!got.has(i)) { const last = out.at(-1); if (last && last[1] === i) last[1] = i + 1; else out.push([i, i + 1]) }
    return out
  }
  // Both show at once and send themselves. Only a password, or nowhere to send to, needs anything more.
  function marked() { hold(box); delete trouble[id]; delete told[id]; mark(world, run, left()); land() }
  function takeBack() { hold(box); delete trouble[id]; delete told[id]; if (slip) undo(slip); land() }
  $effect(() => { if (post.shut && waiting(id) && view === 'idle') untrack(() => gate.ready(() => { flush() })) })
  /** Changes merge with whatever is there by then, so the copy already on this phone will do. */
  async function edit(which: string, add: File[] = []) {
    let e = plain(which) ?? drafts[which]?.entry
    if (gate.demo) {
      working[id] = { what: add.length ? 'photos' : 'edit', text: 'Loading' }
      try { await flush(); await gate.ready(() => {}); e = laid(cleanLog(await gate.repo!.readLog(), world.net)).entries.find(x => x.id === which) } catch (x) { trouble[id] = say(x) } finally { delete working[id] }
    } else gate.warm()
    if (!e) { trouble[id] ||= 'Somebody deleted this run.'; return }
    base = e; files = add; view = 'edit'
  }
  const open = (which: string) => { if (!busy) { pressed = 'edit'; delete trouble[id]; edit(which) } }
  /** A run done over several days: the one its first dated photo was taken on. */
  async function dayFor(chosen: File[]) {
    const read = Promise.all(chosen.slice(0, 5).map(f => origin(f).then(x => x.time, () => undefined)))
    const t = (await Promise.race([read, new Promise<undefined[]>(r => setTimeout(r, 1500, []))])).find(t => t !== undefined)
    return t === undefined ? undefined : editable.find(e => e.date === new Date(t).toISOString().slice(0, 10))?.id
  }
  /** Photos that have been chosen are never dropped: the form opens at once, and saving finds the way in. */
  async function pick(e: Event & { currentTarget: HTMLInputElement }, which: string) {
    const chosen = [...e.currentTarget.files ?? []]; e.currentTarget.value = ''
    if (!chosen.length || busy) return
    pressed = 'photos'; delete trouble[id]
    if (editable.length > 1) { working[id] = { what: 'photos', text: 'Loading' }; try { which = await dayFor(chosen) ?? which } finally { delete working[id] } }
    edit(which, chosen)
  }
  const shortDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const which = (e: Entry) => editable.length < 2 ? '' : editable.filter(x => x.date === e.date).length > 1 ? ` part ${editable.indexOf(e) + 1}` : ` ${shortDay(e.date)}`
  onMount(() => { gate.warm(); const e = unsent ?? last?.id; if (editing && e) open(e); return () => { delete told[id] } })
</script>
{#snippet photos(e: Entry, quiet: boolean)}<label class={["btn", "pick", quiet && 'plain', busy && 'wait', busy && (working[id]?.what ?? pressed) === 'photos' && 'going']}><input type="file" accept="image/*" multiple disabled={!!busy} onchange={x => pick(x, e.id)} />{label('photos', 'Add photos')}</label>{/snippet}
{#snippet edits(l: Entry[])}{#each l as e (e.id)}<button class="btn plain" disabled={!!busy} onclick={() => open(e.id)}>{label('edit', drafts[e.id] !== undefined ? 'Carry on' : 'Edit')}{which(e)}</button>{/each}{/snippet}
<svelte:window onbeforeunload={e => { if (working[id] && working[id]!.text !== 'Loading') e.preventDefault() }} />
<div class="mark" bind:this={box}>
  {#if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={() => { if (view === 'idle') { forgetRun(id); close() } else gate.view = 'open' }} />{/if}
  <!-- Out of sight, not gone, while the password is asked for: what is in the form stays there. -->
  <div class="body" hidden={gate.view === 'locked'}>
    {#if view === 'edit' && base}
      {#key base.id}<RunForm {world} repo={gate.repo} begin={then => gate.ready(then)} waiting={gate.busy} off={gate.error || (gate.view === 'off' ? 'Uploads are not set up yet.' : '')} entry={base} {files} came={unsaved(base.id) ? merged(base.id, base.guests.map(g => g.name)) : undefined} demo={gate.demo} demoUrl={s => gate.fake?.dataUrl(s) ?? null}
        onbusy={text => { if (text) working[id] = { what: 'photos', text }; else delete working[id] }} onlost={why => trouble[id] = why}
        onsaved={(r, at) => { show(r); forgetTaps(base!.id); delete failed[id]; just[id] = { id: at, quiet: true } }} onproblem={problem} onclose={close} />{/key}
    {:else if view === 'date'}<Plans repo={gate.repo} begin={then => gate.ready(then)} waiting={gate.busy} off={gate.error} {run} was={plan ?? ''} onsaved={show} onproblem={problem} onclose={close} />
    {:else}
      <!-- On a card: See more and Card never move, and the two between them change in their own places. On a run's own page the main button is always the first. -->
      <div class="acts">
        {#if more}
          <a class="btn" href={more}>See more</a>
          {#if !done}<button class="btn plain" disabled={!!busy} onclick={marked}>{mine.length ? 'Mark rest as done' : 'Mark as done'}</button>
          {:else if slip}<button class="btn plain" disabled={!!busy} onclick={takeBack}>Undo</button>
          {:else if last}<button class="btn plain" disabled={!!busy} onclick={() => open(last.id)}>{label('edit', 'Edit')}</button>{/if}
          {#if unsent}<button class="btn plain" disabled={!!busy} onclick={() => open(unsent)}>{busy || 'Carry on'}</button>
          {:else if done && (fresh ?? last)}{@render photos((fresh ?? last)!, true)}
          {:else if gpx}<a class="btn plain" href="gpx/{file}.gpx" download="tfultra-{file.replace('ran/', '')}.gpx">Download GPX</a>{/if}
          {#if card}<CardButton {world} {run} />{/if}
        {:else}
          {#if unsent}<button class="btn" disabled={!!busy} onclick={() => open(unsent)}>{busy || 'Carry on'}</button>
          {:else if fresh}{@render photos(fresh, false)}{/if}
          {#if fresh && slip}<button class="btn plain" onclick={takeBack}>Undo</button>{/if}
          {#if !done}<button class={["btn", unsent && 'plain']} disabled={!!busy} onclick={marked}>{mine.length ? 'Mark rest as done' : 'Mark as done'}</button>{/if}
          {#if !done}<button class="btn plain" disabled={!!busy} onclick={() => ready('date', () => view = 'date')}>{label('date', plan ? 'Change date' : 'Set a date')}</button>{/if}
          {#if !fresh && !unsent && last}{@render photos(last, !done)}{/if}
          {#if slip && !fresh}<button class="btn plain" disabled={!!busy} onclick={takeBack}>Undo</button>{/if}
          <!-- The Edits of a run done over several days go in pairs of their own. -->
          {#if rest.length && rest.length % 2 === 0}<div class="acts edits">{@render edits(rest)}</div>{:else}{@render edits(rest)}{/if}
        {/if}
      </div>
      {#if trouble[id] || failed[id] || gate.error}<p class="problem" role="alert" {@attach seen}>{trouble[id] || failed[id] || gate.error}</p>
      {:else if gate.view === 'off'}<p class="off" role="status" {@attach seen}>Uploads are not set up yet.</p>
      {:else if told[id]}<p class="off" role="status" {@attach seen}>{told[id]}</p>
      {:else if post.late && waiting(id)}<p class="off" role="status">{wording()}</p>
      {:else if form && !busy && photoWords(form)}<p class="off" role="status">{photoWords(form)}</p>{/if}
      {#if asks && fresh && !just[id]?.quiet}<div class="came"><Coming {world} {run} entry={fresh} start /></div>{/if}
      <p class="sr" role="status">{busy || (fresh ? 'Marked as done' : '')}</p>
    {/if}
  </div>
</div>
<style>
  .mark { min-width: 0; width: 100%; scroll-margin-block: 14px }
  /* Straight on a line's colour, everything takes its two tones from the card. */
  :global(.on-line) .mark { --soft: var(--tint); --ink: var(--on-line); --page: var(--line); --muted: var(--on-line); --signal: var(--on-line); --unrun: var(--soft) }
  .came { margin-top: 1.3rem } .off { margin-top: .7rem; font-weight: 500 }
  /* Shared by the forms */
  .mark :global {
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
  .edits, .acts > :nth-child(odd):has(+ .edits) { grid-column: 1 / -1 }
  .body > .problem { margin-top: .7rem }
  /* Something is being saved: the button breathes until it is. */
  .acts > .going { opacity: 1; animation: going .7s ease-in-out infinite alternate } @keyframes going { to { opacity: .4 } }
  @media (prefers-reduced-motion: reduce) { .acts > .going { animation: none; opacity: .6 } }
  /* All over the button, so that photos can be dropped on it. */
  .pick input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: inherit }
  .pick { position: relative; cursor: pointer } .pick:has(:focus-visible) { outline: 3px solid var(--focus); outline-offset: 2px } .wait { opacity: .45; cursor: default }
</style>
