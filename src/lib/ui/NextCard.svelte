<script lang="ts">
  // Home: the next run, with its route, who is coming and what you can do with it.
  import { PEOPLE } from '../config'
  import type { World } from '../data'
  import { board, invitation, sameName, type Face } from '../people'
  import type { Run } from '../types'
  import Done from '../upload/Done.svelte'
  import { Gate } from '../upload/gate.svelte'
  import { setPlan } from '../upload/log'
  import { say } from '../upload/names'
  import PersonForm from '../upload/PersonForm.svelte'
  import Unlock from '../upload/Unlock.svelte'
  import Faces from './Faces.svelte'
  import { dayMonth, lineName, lineStyle, plannedDate, runKm, runName, share } from './helpers'
  import Portrait from './Portrait.svelte'
  import RoutePreview from './RoutePreview.svelte'
  let { world, run, done = false }: { world: World; run: Run; done?: boolean } = $props()
  // svelte-ignore state_referenced_locally
  const gate = new Gate(world)
  const line = $derived(world.line.get(run.line)!), date = $derived(plannedDate(world, run.id))
  const geo = $derived(fetch(`geo/${run.id}.json`).then(r => r.ok ? r.json() : null).catch(() => null) as Promise<{ line: [number, number][] } | null>)
  const faces = $derived(board(world.log, world.run)), planned = $derived(world.log.planned.find(p => p.runId === run.id)?.guests ?? [])
  let picking = $state(false), adding = $state(false), names = $state<string[]>([]), extra = $state<string[]>([]), said = $state('')
  const has = (l: string[], n: string) => l.some(x => sameName(x, n))
  const face = (name: string): Face => faces.find(f => sameName(f.name, name)) ?? { id: name, name, did: [], saved: false }
  const coming = $derived([...PEOPLE, ...planned].map(face))
  const choice = $derived([...faces.filter(f => !f.host), ...extra.filter(n => !faces.some(f => sameName(f.name, n))).map(face)])
  function start() { names = [...planned]; said = ''; picking = true; adding = false }
  function toggle(n: string) { said = ''; names = has(names, n) ? names.filter(x => !sameName(x, n)) : [...names, n] }
  function added(n: string) { extra = [...extra, n]; adding = false; if (!has(names, n)) toggle(n) }
  async function invite() { const r = await share(invitation(world, run, names)); said = r === 'copied' ? 'Copied' : r === 'failed' ? 'Could not copy' : '' }
  const save = () => gate.ready(async () => {
    gate.busy = 'Saving'
    try { gate.show(await gate.repo!.commit({ message: `Who is coming to ${run.id}`, plan: raw => setPlan(raw, run.id, date ?? null, $state.snapshot(names)) })); picking = false } catch (e) { gate.error = say(e); gate.problem(e) } finally { gate.busy = '' }
  })
</script>
<article class="on-line" style={lineStyle(line)}>
  <header>
    <p>{done ? 'Done' : date ? `Next run, ${dayMonth(date)}` : 'Next run'}</p>
    <h2>{runName(world, run)}</h2>
    <p>{lineName(line)}, {runKm(world, run)} km</p>
  </header>
  {#await geo then g}{#if g}<div class="map"><RoutePreview {world} {run} route={g.line} bare /><a class="btn plain" href="gpx/{run.id}.gpx" download="could-jog-it-{run.id}.gpx">Download GPX</a></div>{/if}{/await}
  <div class="foot">
    {#if !done && !picking}
      <div class="people">
        {#each coming as f (f.name)}<span><Portrait name={f.name} photo={f.photo} /><b>{f.name}</b></span>{/each}
        <button type="button" onclick={start}><Portrait name="+" /><b>Add</b></button>
      </div>
    {/if}
    {#if picking && !done}
      <div class="pick">
        {#if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={() => gate.view = 'open'} />
        {:else if adding}<PersonForm {world} onsaved={added} onoff={added} onclose={() => adding = false} />
        {:else}
          <Faces faces={choice} picked={names} onpick={f => toggle(f.name)} onnew={() => adding = true} />
          <div class="row"><button class="btn" aria-live="polite" onclick={invite}>{said || 'Share invite'}</button>{#if date}<button class="btn plain" disabled={!!gate.busy} onclick={save}>{gate.busy || 'Save'}</button>{/if}<button class="btn plain" onclick={() => { picking = false; gate.view = 'open'; gate.error = '' }}>Close</button></div>
          {#if gate.error}<p role="alert">{gate.error}</p>{:else if gate.view === 'off'}<p role="status">Uploads are not set up yet.</p>{/if}
        {/if}
      </div>
    {:else}<Done {world} {run} more="#/run/{run.id}" />{/if}
  </div>
</article>
<style>
  article { border-radius: 28px; overflow: clip; background: var(--line); color: var(--on-line) }
  header { padding: 1.25rem 1.4rem 1.1rem } h2 { margin: .15rem 0 .4rem; font-size: clamp(1.9rem, 8vw, 2.3rem); line-height: 1.02; letter-spacing: -.03em; font-weight: 680 } p { font-weight: 500 }
  .map { position: relative } .map > .btn { position: absolute; right: 12px; bottom: 12px; min-height: 44px; background: light-dark(var(--page), var(--soft)); color: var(--ink) }
  .foot { display: grid; gap: 1.2rem; padding: 1.2rem 1.2rem 1.25rem }
  .people { display: flex; flex-wrap: wrap; gap: .7rem 1rem } .people > * { display: grid; justify-items: center; gap: .35rem; width: 60px; padding: 0; border: 0; background: none; color: inherit; line-height: 1.2; text-align: center } .people b { font-size: 1rem; font-weight: 500; max-width: 76px; white-space: nowrap }
  button { cursor: pointer; border-radius: 18px }
  /* On the colour, quiet things take their tone from the card. */
  .foot { --soft: color-mix(in oklab, var(--on-line) 17%, var(--line)); --ink: var(--on-line); --page: var(--line); --muted: var(--on-line); --signal: var(--on-line) }
  .pick { display: grid; gap: 1.1rem; min-width: 0 }
</style>
