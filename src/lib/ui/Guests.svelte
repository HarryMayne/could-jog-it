<script lang="ts">
  import type { World } from '../data'
  import { board, invitation, type Did, type Face } from '../people'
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
  let open = $state<string | null>(null), adding = $state(false), picking = $state(false), runId = $state(''), said = $state(''), sure = $state(false), file = $state.raw<File>()
  const photo = (x: Did) => shots(x.run, x.entry).filter(s => !s.loose && s.at >= Math.min(x.guest.from, x.guest.to) && s.at <= Math.max(x.guest.from, x.guest.to)).at(-1)?.photo
  function show(name: string | null) { open = name; adding = picking = sure = false; said = ''; file = undefined; gate.view = 'open'; gate.error = '' }
  async function send(f: Face) { const r = await share(invitation(world, world.run.get(runId)!, [f.name])); said = r === 'copied' ? 'Copied' : r === 'failed' ? 'Could not copy' : '' }
  const remove = (f: Face) => gate.ready(async () => {
    const onlyPhoto = !!f.host || f.did.length > 0
    gate.busy = 'Removing'
    try { gate.show(await gate.repo!.commit({ message: `Board: remove ${f.name}`, plan: r => dropPerson(r, f.name, onlyPhoto) })); if (!onlyPhoto) show(null) } catch (e) { gate.error = say(e); gate.problem(e) } finally { gate.busy = '' }
  })
</script>
{#snippet person(f: Face)}
  <div class="who">
    {#if file}<PersonForm {world} who={{ name: f.name, host: f.host }} {file} onsaved={() => file = undefined} onclose={() => file = undefined} />
    {:else if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={() => gate.view = 'open'} />
    {:else}
      {#each f.did as d (d.entry.id + d.guest.from)}{@const p = photo(d)}
        <a href="#/run/{d.run.id}" style={lineStyle(world.line.get(d.run.line)!)}><span class="pic">{#if p}<Snap photo={p} alt="" />{/if}</span><strong>{runName(world, d.run)}</strong>{#if !isWhole(d.run, d.guest.from, d.guest.to)}<span>{stretch(world, d.run, d.guest.from, d.guest.to)}</span>{/if}</a>{/each}
      {#if picking}<select aria-label="Which run" bind:value={runId} onchange={() => said = ''}>{#each todo as r (r.id)}<option value={r.id}>{runName(world, r)}</option>{/each}</select>{/if}
      <div class="acts">
        {#if picking}<button class="btn" aria-live="polite" onclick={() => send(f)}>{said || 'Share invite'}</button><button class="btn plain" onclick={() => picking = false}>Cancel</button>
        {:else}
          {#if !f.host && todo.length}<button class="btn main" onclick={() => { runId = next?.id ?? todo[0].id; picking = true }}>Invite to a run</button>{/if}
          <label class="btn plain">{f.photo ? 'Change photo' : 'Add photo'}<input class="sr" type="file" accept="image/*" onchange={e => file = e.currentTarget.files?.[0]} /></label>
          {#if f.saved && (f.photo || !f.host && !f.did.length)}<button class="btn plain" disabled={!!gate.busy} onclick={() => { if (sure) { sure = false; remove(f) } else sure = true }}>{sure ? 'Really remove?' : f.host || f.did.length ? 'Remove photo' : 'Remove'}</button>{/if}
        {/if}
      </div>
      {#if gate.error}<p role="alert">{gate.error}</p>{:else if gate.view === 'off'}<p role="status">Uploads are not set up yet.</p>{/if}
    {/if}
  </div>
{/snippet}
<h1 class="say" tabindex="-1">Members</h1>
<Faces {faces} {open} panel={person} onpick={f => show(open === f.name ? null : f.name)} onnew={() => { show(null); adding = true }} />
{#if adding}<div class="new"><PersonForm {world} onsaved={name => show(name)} onclose={() => adding = false} /></div>{/if}
<style>
  .who { display: grid; gap: .6rem } .new { margin-top: 1.4rem } p { font-weight: 500 }
  a { display: grid; grid-template-columns: 64px 1fr; column-gap: 1rem; align-content: center; color: inherit; line-height: 1.25; text-decoration: none }
  .pic { grid-row: 1 / 3; width: 64px; height: 64px; border-radius: 18px; overflow: hidden; background: var(--line) } .pic :global(img), .pic :global(.broken) { height: 64px; aspect-ratio: 1; border-radius: 0 }
  strong { align-self: end } strong:last-child { align-self: center; grid-row: 1 / 3 }
  select { width: 100%; min-height: 52px; padding: 0 1.1rem; border: 0; border-right: .8rem solid transparent; border-radius: 26px; background: var(--soft); color: var(--ink); font-size: 1.0625rem; text-overflow: ellipsis }
  .acts { display: flex; flex-wrap: wrap; gap: .5rem } .acts > * { flex: 1 1 8.5rem; min-height: 52px; white-space: nowrap } .acts > .main { flex-basis: 100% }
  label { position: relative } label:focus-within { outline: 3px solid var(--focus); outline-offset: 2px }
</style>
