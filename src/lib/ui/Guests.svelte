<script lang="ts">
  import { tick } from 'svelte'
  import type { World } from '../data'
  import { board, invitation, reveal, type Did, type Face } from '../people'
  import type { Progress } from '../progress'
  import { Gate } from '../upload/gate.svelte'
  import { dropPerson } from '../upload/log'
  import { say } from '../upload/names'
  import PersonForm from '../upload/PersonForm.svelte'
  import Unlock from '../upload/Unlock.svelte'
  import Faces from './Faces.svelte'
  import { isWhole, lineStyle, nextRun, runName, share, shots, stretch } from './helpers'
  import Snap from './Snap.svelte'
  let { world, progress }: { world: World; progress: Progress } = $props()
  // svelte-ignore state_referenced_locally
  const gate = new Gate(world)
  const faces = $derived(board(world.log, world.run))
  const next = $derived(nextRun(world, progress)?.run), todo = $derived(world.net.runs.filter(r => !progress.runsDone.has(r.id)).sort((a, b) => a.order - b.order))
  let open = $state<string | null>(null), adding = $state(false), inviting = $state(false), sure = $state(false), runId = $state(''), said = $state(''), told = $state(''), file = $state.raw<File>(), page = $state<HTMLElement>(), sharing = false, at = 0
  const canInvite = (f: Face) => !f.host && todo.length > 0
  const photo = (x: Did) => shots(x.run, x.entry).filter(s => !s.loose && s.at >= Math.min(x.guest.from, x.guest.to) && s.at <= Math.max(x.guest.from, x.guest.to)).at(-1)?.photo
  function show(name: string | null) { open = name; adding = inviting = sure = false; said = told = ''; file = undefined; gate.view = 'open'; gate.error = '' }
  // The second half of a double tap must not shut what the first half opened.
  function pick(f: Face) { const now = performance.now(), again = open === f.name; if (again && now - at < 400) return; at = now; show(again ? null : f.name) }
  function add() { if (adding) page?.querySelector<HTMLElement>('.person input:not(.sr)')?.focus(); else { show(null); adding = true } }
  function invite() { runId = next?.id ?? todo[0].id; said = ''; inviting = true; at = performance.now() }
  // Keep lands where Remove was, so a double tap is harmless. A keyboard moves on to the new buttons.
  async function ask(to: boolean, e: MouseEvent) { sure = to; gate.error = ''; if (!e.detail) { await tick(); page?.querySelector<HTMLElement>('.acts [data-first]')?.focus() } }
  async function send(f: Face) {
    if (sharing || performance.now() - at < 400) return
    sharing = true
    try { const r = await share(invitation(world, world.run.get(runId)!, [f.name])); said = r === 'copied' ? 'Copied' : r === 'failed' ? 'Could not copy' : '' } finally { sharing = false }
  }
  const remove = (f: Face) => gate.ready(async () => {
    const onlyPhoto = !!f.host || f.did.length > 0
    gate.busy = 'Removing'
    try {
      gate.show(await gate.repo!.commit({ message: `Board: remove ${f.name}`, plan: r => dropPerson(r, f.name, onlyPhoto) }))
      if (open === f.name) { show(onlyPhoto ? f.name : null); page?.querySelector('h1')?.focus({ preventScroll: true }) }
      told = onlyPhoto ? 'Photo removed' : `${f.name} removed`
    } catch (e) { if (open === f.name) { gate.error = say(e); gate.problem(e); await tick(); const p = page?.querySelector('.who [role=alert]'); if (p) reveal(p) } } finally { gate.busy = '' }
  })
</script>
{#snippet person(f: Face)}
  <div class="who">
    {#if file}<PersonForm {world} who={{ name: f.name, host: f.host }} {file} onsaved={() => { file = undefined; told = 'Photo saved' }} onclose={() => file = undefined} />
    {:else if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={() => gate.view = 'open'} />
    {:else}
      <div class="acts">
        {#if canInvite(f)}
          <button class="btn full" aria-live="polite" onclick={() => inviting ? send(f) : invite()}>{inviting ? said || 'Share invite' : 'Invite to a run'}</button>
          {#if inviting}<select class="full" aria-label="Which run" bind:value={runId} onchange={() => said = ''}>{#each todo as r (r.id)}<option value={r.id}>{runName(world, r)}</option>{/each}</select>{/if}
        {/if}
        {#if sure}
          <button class="btn plain sure" disabled={!!gate.busy} onclick={() => remove(f)}>{gate.busy ? 'Removing' : 'Yes, remove'}</button><button class="btn plain" data-first disabled={!!gate.busy} onclick={e => ask(false, e)}>Keep</button>
        {:else}{@const gone = f.saved && (!!f.photo || !f.host && !f.did.length)}
          <label class={["btn plain", !gone && "full"]}>{f.photo ? 'Change photo' : 'Add photo'}<input class="sr" type="file" accept="image/*" onchange={e => { gate.error = ''; file = e.currentTarget.files?.[0] }} /></label>
          {#if gone}<button class="btn plain" data-first onclick={e => ask(true, e)}>{f.host || f.did.length ? 'Remove photo' : 'Remove'}</button>{/if}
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
{#snippet fresh()}<PersonForm {world} onsaved={name => { show(name); told = `${name} saved` }} onclose={() => adding = false} />{/snippet}
<div bind:this={page}>
  <h1 class="say" tabindex="-1">Members</h1>
  <Faces {faces} {open} panel={person} onpick={pick} onnew={add} add={fresh} {adding} />
  <p class="sr" role="status">{told}</p>
</div>
<style>
  .who { display: grid; gap: .8rem } .did { display: grid; gap: .6rem; margin-top: .3rem } p { font-weight: 600 } [role='alert'] { color: var(--signal) }
  a { display: grid; grid-template-columns: 64px 1fr; column-gap: 1rem; align-content: center; color: inherit; line-height: 1.25; text-decoration: none }
  .pic { grid-row: 1 / 3; width: 64px; height: 64px; border-radius: 18px; overflow: hidden; background: var(--line) } .pic :global(img), .pic :global(.broken) { height: 64px; aspect-ratio: 1; border-radius: 0 }
  strong { align-self: end } strong:last-child { align-self: center; grid-row: 1 / 3 }
  select { width: 100%; min-height: 52px; border: 0; border-right: .8rem solid transparent; background: var(--soft); color: var(--ink); font-size: 1.0625rem; text-overflow: ellipsis }
  /* One block: rounded outside, square inside. */
  .acts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px; border-radius: 26px; overflow: clip } .acts > * { min-height: 52px; padding-inline: .8rem; border-radius: 6px; white-space: nowrap } .acts > .full { grid-column: 1 / -1 }
  .acts > :is(:focus-visible, :focus-within) { outline: 3px solid var(--focus); outline-offset: -5px }
  label { position: relative } .sure { color: var(--signal) }
</style>
