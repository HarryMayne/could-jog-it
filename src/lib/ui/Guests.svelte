<script lang="ts" module>
  import type { Draft } from '../upload/PersonForm.svelte'
  // What has been asked for but not yet saved is drawn over what the log says, and marked until it is.
  // Kept here, not on the page, so that a save still shows, and a failure is still told, after a look at another tab.
  interface Job { name: string; mark: 'busy' | 'photo' | 'gone'; new?: boolean; url?: string }
  let jobs = $state.raw<Job[]>([]), order = $state.raw<string[]>(), waiting = $state.raw<Draft[]>([]), wrong = $state('')
  // One at a time and in order, so a slow save never puts back an older board.
  let line: Promise<unknown> = Promise.resolve()
</script>
<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte'
  import type { World } from '../data'
  import { board, invitation, reveal, sameName, type Did, type Face } from '../people'
  import type { Progress } from '../progress'
  import { Gate } from '../upload/gate.svelte'
  import { dropPerson } from '../upload/log'
  import { isEmail, seal } from '../upload/mail'
  import { say } from '../upload/names'
  import { tickOn } from '../upload/outbox.svelte'
  import PersonForm from '../upload/PersonForm.svelte'
  import Unlock from '../upload/Unlock.svelte'
  import Faces from './Faces.svelte'
  import { isWhole, lineStyle, nextRun, runName, copy, shots, stretch } from './helpers'
  import Snap from './Snap.svelte'
  let { world, progress, open = $bindable(null) }: { world: World; progress: Progress; /** Whose tile is open. */ open?: string | null } = $props()
  // svelte-ignore state_referenced_locally
  const gate = new Gate(world)
  let form = $state.raw<{ who?: Draft['who']; file?: File; draft?: Draft }>(), left = false
  onDestroy(() => { left = true })
  if (untrack(() => open)) gate.warm()
  const marks = $derived(new Map(jobs.map(j => [j.name, j.mark])))
  const faces = $derived.by(() => {
    let l = board(world.log, world.run)
    for (const j of jobs) {
      const f = l.find(f => sameName(f.name, j.name))
      if (f) { if (j.url) l = l.map(x => x === f ? { ...f, photo: j.url } : x); if (!j.new || f.saved) continue; l = l.filter(x => !sameName(x.name, j.name)) }
      if (j.new) l.splice(l.findLastIndex(x => x.saved) + 1, 0, { id: `new:${j.name}`, did: f?.did ?? [], name: j.name, photo: j.url, host: false, saved: true })
    }
    if (order) { const o = order, at = (f: Face) => { const i = o.indexOf(f.name); return i < 0 ? 1e6 : i }; l = [...l].sort((a, b) => at(a) - at(b)) }
    return l
  })
  const next = $derived(nextRun(world, progress)?.run), todo = $derived(world.net.runs.filter(r => !progress.runsDone.has(r.id)).sort((a, b) => a.order - b.order))
  let mailing = $state(false), mail = $state(''), inviting = $state(false), sure = $state(false), runId = $state(''), said = $state(''), told = $state(''), page = $state<HTMLElement>(), sharing = false, at = 0, fade: ReturnType<typeof setTimeout> | undefined
  const adding = $derived(!!form && !form.who)
  const canInvite = (f: Face) => !f.host && todo.length > 0
  const photo = (x: Did) => shots(x.run, x.entry).filter(s => !s.loose && s.at >= Math.min(x.guest.from, x.guest.to) && s.at <= Math.max(x.guest.from, x.guest.to)).at(-1)?.photo
  function show(name: string | null) { if (name) gate.warm(); open = name; inviting = sure = mailing = false; said = told = wrong = ''; form = undefined; gate.view = 'open'; gate.error = '' }
  // The second half of a double tap must not shut what the first half opened.
  function pick(f: Face) { if (jobs.some(j => j.name === f.name && (j.new || j.mark === 'gone'))) return; const now = performance.now(), again = open === f.name; if (again && now - at < 400) return; at = now; show(again ? null : f.name) }
  function add() { if (adding) page?.querySelector<HTMLElement>('.person input:not(.sr)')?.focus(); else { show(null); form = {} } }
  function invite() { runId = next?.id ?? todo[0].id; said = ''; inviting = true; at = performance.now() }
  function back(e: MouseEvent) { inviting = false; said = ''; if (!e.detail) page?.querySelector<HTMLElement>('.who .acts > button')?.focus() }
  // Keep lands where Remove was, so a double tap is harmless. A keyboard moves on to the new buttons.
  async function ask(to: boolean, e: MouseEvent) { sure = to; gate.error = ''; if (!e.detail) { await tick(); page?.querySelector<HTMLElement>('.acts [data-first]')?.focus() } }
  async function send(f: Face) {
    if (sharing || performance.now() - at < 400) return
    sharing = true
    const run = world.run.get(runId)!
    const r = await copy(invitation(world, run, [f.name])); sharing = false
    if (r === 'copied') tickOn(world, run, f.name)
    said = r === 'copied' ? 'Copied' : 'Could not copy'; clearTimeout(fade); fade = setTimeout(() => said = '', 2500)
  }
  async function write() { mail = ''; said = told = gate.error = ''; mailing = true; await tick(); page?.querySelector<HTMLElement>('.who input[type=email]')?.focus({ preventScroll: true }); const w = page?.querySelector('.who'); if (w) reveal(w) }
  /** Lock the email here, then save it. An empty one takes it off. */
  function post(f: Face, typed: string) {
    if (typed && !isEmail(typed)) { gate.error = 'Check the email.'; return }
    show(f.name)
    run({ name: f.name, mark: 'busy' }, gate, async () => { await gate.person({ name: f.name, host: f.host, mail: typed && await seal(typed) }); told = typed ? 'Email saved' : 'Email removed' }, async error => {
      if (form || left) { wrong = error || 'Could not save the email.'; return }
      const { view } = gate; show(f.name); gate.view = view; mailing = true; mail = typed; gate.error = error; gate.next = () => post(f, typed)
      await tick(); const p = page?.querySelector('.who [role=alert]'); if (p) reveal(p)
    })
  }
  function run(job: Job, way: Gate, work: () => Promise<void>, failed: (error: string) => void) {
    jobs = [...jobs, job]
    line = line.then(async () => {
      let went = false, error = ''
      try {
        await new Promise<void>((done, no) => { way.ready(() => { went = true; work().then(done, no) }).then(() => { if (!went) done() }, no) })
        if (!went) error = way.error
      } catch (e) { went = false; error = say(e); way.problem(e) }
      jobs = jobs.filter(j => j !== job); if (job.url) setTimeout(() => URL.revokeObjectURL(job.url!), 5000)
      if (!went) failed(error)
    })
  }
  async function keep(d: Draft) {
    const { name, who, face, mail: typed, gate: way } = d, job: Job = { name, mark: 'busy', new: !who, url: face && URL.createObjectURL(new Blob([face], { type: 'image/jpeg' })) }
    form = undefined
    run(job, way, async () => { await way.person({ name, host: who?.host, mail: typed && await seal(typed) }, face); told = who ? 'Photo saved' : `${name} saved` }, error => { waiting = [...waiting, { ...d, error }] })
    await tick(); const el = tile(name); if (el) reveal(el)
  }
  const tile = (name: string) => page?.querySelector(`[data-face="${CSS.escape(name)}"]`)
  /** Bring back a form that could not be saved, unless another is being filled in: then it waits its turn. */
  function again() { if (form || !waiting.length) return; const [draft, ...rest] = waiting; waiting = rest; show(draft.who?.name ?? null); form = { who: draft.who, draft } }
  $effect(() => { void waiting; untrack(again) })
  const shut = () => { form = undefined; again() }
  function remove(f: Face) {
    const onlyPhoto = !!f.host || f.did.length > 0
    show(onlyPhoto ? f.name : null); page?.querySelector('h1')?.focus({ preventScroll: true })
    run({ name: f.name, mark: onlyPhoto ? 'photo' : 'gone' }, gate, async () => {
      gate.show(await gate.repo!.commit({ message: `Board: remove ${f.name}`, plan: r => dropPerson(r, f.name, onlyPhoto) }))
      told = onlyPhoto ? 'Photo removed' : `${f.name} removed`
    }, async error => {
      if (form || left) { wrong = error || 'Could not remove it.'; return }
      const { view } = gate; show(f.name); gate.view = view; gate.error = error; gate.next = () => remove(f)
      await tick(); const p = page?.querySelector('.who [role=alert]'); if (p) reveal(p)
    })
  }
  function arrange(names: string[], moved: string) {
    order = names; wrong = ''
    run({ name: moved, mark: 'busy' }, gate, async () => {
      const here = board(world.log, world.run)
      await gate.arrange(names.filter(n => here.some(f => f.name === n))); told = 'Order saved'
      if (order === names) order = undefined
    }, async error => {
      if (order === names) order = undefined
      if (gate.view === 'locked') gate.next = () => arrange(names, moved)
      wrong = error || (gate.view === 'off' ? 'Uploads are not set up yet.' : left ? 'Could not save the order.' : ''); await tick(); const p = page?.querySelector('.wrong'); if (p) reveal(p)
    })
  }
</script>
{#snippet person(f: Face)}
  <div class="who">
    {#if form?.who}{#key form}<PersonForm {world} who={form.who} file={form.file} draft={form.draft} onsend={keep} onclose={shut} />{/key}
    {:else if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={() => gate.view = 'open'} />
    {:else if mailing}
      <form novalidate onsubmit={e => { e.preventDefault(); if (mail.trim()) post(f, mail.trim()); else gate.error = 'Type an email.' }}>
        <input type="email" bind:value={mail} aria-label="{f.name}'s email, to hear about new runs" placeholder={f.mail ? 'New email' : 'Email for new runs'} maxlength="254" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" oninput={() => gate.error = ''} />
        <div class="acts"><button class={["btn", f.mail && "full"]}>Save</button>{#if f.mail}<button type="button" class="btn plain" onclick={() => post(f, '')}>Remove email</button>{/if}<button type="button" class="btn plain" onclick={() => show(f.name)}>Back</button></div>
      </form>
      {#if gate.error}<p role="alert">{gate.error}</p>{/if}
    {:else}
      <div class="acts">
        {#if canInvite(f)}
          <button class="btn full" aria-live="polite" onclick={() => inviting ? send(f) : invite()}>{inviting ? said || 'Copy invite' : 'Invite to a run'}</button>
        {/if}
        {#if inviting}
          <!-- In the place of the row below, so nothing moves. -->
          <div class="full which"><select aria-label="Which run" bind:value={runId} onchange={() => said = ''}>{#each todo as r (r.id)}<option value={r.id}>{runName(world, r)}</option>{/each}</select><button class="btn plain" onclick={back}>Back</button></div>
        {:else if sure}
          <button class="btn plain sure" onclick={() => remove(f)}>Yes, remove</button><button class="btn plain" data-first onclick={e => ask(false, e)}>Keep</button>
        {:else}{@const gone = f.saved && (!!f.photo || !f.host && !f.did.length)}
          <label class={["btn plain", !gone && "full"]}>{f.photo ? 'Change photo' : 'Add photo'}<input class="sr" type="file" accept="image/*" onchange={e => { const file = e.currentTarget.files?.[0]; gate.error = ''; if (file) form = { who: { name: f.name, host: f.host }, file } }} /></label>
          {#if gone}<button class="btn plain" data-first onclick={e => ask(true, e)}>{f.host || f.did.length ? 'Remove photo' : 'Remove'}</button>{/if}
          {#if f.saved}<button class="btn plain full" onclick={write}>{f.mail ? 'Change email' : 'Add email'}</button>{/if}
        {/if}
      </div>
      {#if gate.error}<p role="alert">{gate.error}</p>{:else if gate.view === 'off'}<p role="status">Uploads are not set up yet.</p>{/if}
      {#if f.did.length}<div class="did">
        {#each f.did as d}{@const p = photo(d)}
          <a href="#/run/{d.run.id}" style={lineStyle(world.line.get(d.run.line)!)}><span class="pic">{#if p}<Snap photo={p} alt="" />{/if}</span><strong>{runName(world, d.run)}</strong>{#if !isWhole(d.run, d.guest.from, d.guest.to)}<span>{stretch(world, d.run, d.guest.from, d.guest.to)}</span>{/if}</a>{/each}
      </div>{/if}
    {/if}
  </div>
{/snippet}
{#snippet fresh()}{#key form}<PersonForm {world} mails draft={form?.draft} taken={jobs.filter(j => j.new).map(j => j.name)} onsend={keep} onclose={shut} />{/key}{/snippet}
<div class="page" bind:this={page}>
  <h1 class="say" tabindex="-1">Members</h1>
  {#if wrong}<p class="wrong" role="alert">{wrong}</p>{/if}
  {#if gate.view === 'locked' && gate.vault && !open}<div class="wrong"><Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={() => gate.view = 'open'} /></div>{/if}
  <Faces {faces} {open} panel={person} onpick={pick} onnew={add} add={fresh} {adding} {marks} onarrange={arrange} fixed={!!form} onlift={() => show(null)} />
  <p class="sr" role="status">{told}</p>
</div>
<style>
  /* The faces keep their own place when something opens. */
  .page { overflow-anchor: none }
  .who, form { display: grid; gap: .8rem } .did { display: grid; gap: .6rem; margin-top: .3rem } .wrong { margin-bottom: 1.2rem } p { font-weight: 600 } [role='alert'] { color: var(--signal) }
  a { display: grid; grid-template-columns: 64px 1fr; column-gap: 1rem; align-content: center; color: inherit; line-height: 1.25; text-decoration: none }
  .pic { grid-row: 1 / 3; width: 64px; height: 64px; border-radius: 18px; overflow: hidden; background: var(--line) } .pic :global(img), .pic :global(.broken) { height: 64px; aspect-ratio: 1; border-radius: 0 }
  strong { align-self: end } strong:last-child { align-self: center; grid-row: 1 / 3 }
  input[type=email] { width: 100%; min-height: 52px; padding: 0 1.2rem; border: 0; border-radius: 26px; background: var(--soft); color: var(--ink); font-size: 1.0625rem } ::placeholder { color: var(--muted); opacity: 1 }
  select { width: 100%; min-width: 0; min-height: 52px; padding-inline: .8rem; border-radius: 6px; border: 0; border-right: .8rem solid transparent; background: var(--soft); color: var(--ink); font-size: 1.0625rem; text-overflow: ellipsis }
  /* One block: rounded outside, square inside. */
  .acts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px; border-radius: 26px; overflow: clip } .acts > * { min-height: 52px; padding-inline: .8rem; border-radius: 6px; white-space: nowrap } .acts > .full { grid-column: 1 / -1 }
  .acts > .which { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 3px; padding: 0 } .which .btn { min-height: 52px; border-radius: 6px }
  .which > :focus-visible, .acts > :is(:focus-visible, :has(:focus-visible)) { outline: 3px solid var(--focus); outline-offset: -5px }
  label { position: relative } .sure { color: var(--signal) }
</style>
