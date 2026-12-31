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
  let picking = $state(false), adding = $state(false), asking = $state(false), names = $state<string[]>([]), extra = $state<string[]>([]), said = $state('')
  const has = (l: string[], n: string) => l.some(x => sameName(x, n))
  const face = (name: string): Face => faces.find(f => sameName(f.name, name)) ?? { id: name, name, did: [], saved: false }
  const ran = $derived(world.log.entries.filter(e => e.runId === run.id).flatMap(e => e.guests.map(g => g.name)))
  const coming = $derived([...PEOPLE, ...(done ? new Set(ran) : planned)].map(face))
  const choice = $derived([...faces.filter(f => !f.host), ...extra.filter(n => !faces.some(f => sameName(f.name, n))).map(face)])
  /** Unlike what is saved: kept until it is, even through Close. */
  const changed = $derived(names.length !== planned.length || planned.some(n => !has(names, n)))
  const entry = $derived(world.log.entries.filter(e => e.runId === run.id).at(-1))
  let kept = false
  function start() { if (!kept) names = [...planned]; said = ''; picking = true; adding = false }
  function toggle(n: string) { said = ''; kept = true; names = has(names, n) ? names.filter(x => !sameName(x, n)) : [...names, n] }
  function added(n: string) { extra = [...extra, n]; adding = false; if (!has(names, n)) toggle(n) }
  async function invite() { const r = await share(invitation(world, run, names)); said = r === 'copied' ? 'Copied' : r === 'failed' ? 'Could not copy' : '' }
  const save = () => gate.ready(async () => {
    gate.busy = 'Saving'
    try { gate.show(await gate.repo!.commit({ message: `Who is coming to ${run.id}`, plan: raw => setPlan(raw, run.id, date ?? null, $state.snapshot(names)) })); picking = kept = false } catch (e) { gate.error = say(e); gate.problem(e) } finally { gate.busy = '' }
  })
</script>
<article class="on-line" style={lineStyle(line)}>
  <header>
    <p>{done ? 'Done' : date ? `Next run, ${dayMonth(date)}` : 'Next run'}</p>
    <h2>{runName(world, run)}</h2>
    <p>{lineName(line)}, {runKm(world, run)} km</p>
  </header>
  {#await geo then g}{#if g}<div class="map"><RoutePreview {world} {run} route={g.line} bare /></div>{/if}{/await}
  <div class="foot">
    {#if done || !picking}
      <h3>{done ? 'Who came?' : 'Who’s coming?'}</h3>
      <div class="people">
        {#each coming as f (f.name)}<span><Portrait name={f.name} photo={f.photo} /><b>{f.name}</b></span>{/each}
        <button type="button" aria-expanded={done ? asking : undefined} onclick={() => done ? asking = !asking : start()}><Portrait name="+" /><b>Add</b></button>
      </div>
    {/if}
    {#if picking && !done}
      <div class="pick">
        {#if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={() => gate.view = 'open'} />
        {:else if adding}<PersonForm {world} onsaved={added} onoff={added} onclose={() => adding = false} />
        {:else}
          <Faces faces={choice} picked={names} onpick={f => toggle(f.name)} onnew={() => adding = true} />
          <div class="acts"><button class="btn" aria-live="polite" onclick={invite}>{said || 'Share invite'}</button><button class="btn plain" onclick={() => { picking = false; gate.view = 'open'; gate.error = '' }}>Close</button>{#if date && changed}<button class="btn plain" disabled={!!gate.busy} onclick={save}>{gate.busy || 'Save'}</button>{/if}</div>
          {#if gate.error}<p role="alert">{gate.error}</p>{:else if gate.view === 'off'}<p role="status">Uploads are not set up yet.</p>{/if}
        {/if}
      </div>
    {:else}<Done {world} {run} more="#/run/{run.id}" card="#/card/{encodeURIComponent(entry?.id ?? run.id)}" gpx asks={asking} />{/if}
  </div>
</article>
<style>
  article { border-radius: 28px; overflow: clip; background: var(--line); color: var(--on-line) }
  header { padding: 1.25rem 1.4rem 1.1rem } h2 { margin: .15rem 0 .4rem; font-size: clamp(1.9rem, 8vw, 2.3rem); line-height: 1.02; letter-spacing: -.03em; font-weight: 680 } p { font-weight: 500 }
  .map { position: relative }
  /* On a short laptop screen the map gives way, so the buttons are never cut off. */
  @media (min-width: 760px) and (max-height: 900px) { .map > :global(a:first-child) { height: max(120px, 100dvh - 654px) } }
  h3 { font-size: 1.1rem; font-weight: 620; margin: 0 0 -.45rem }
  .foot { display: grid; gap: 1.2rem; padding: 1.2rem 1.2rem 1.25rem }
  .people { display: flex; flex-wrap: wrap; gap: .7rem 1rem } .people > * { display: grid; justify-items: center; gap: .35rem; width: 60px; padding: 0; border: 0; background: none; color: inherit; line-height: 1.2; text-align: center } .people b { font-size: 1rem; font-weight: 500; max-width: 76px; white-space: nowrap }
  .people button { cursor: pointer; border-radius: 18px }
  /* On the colour, quiet things take their tone from the card. */
  .foot { --soft: color-mix(in oklab, var(--on-line) 17%, var(--line)); --ink: var(--on-line); --page: var(--line); --muted: var(--on-line); --signal: var(--on-line) }
  .acts { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem } .acts > .btn { min-width: 0; padding-inline: .3rem } .acts > .btn:last-child:nth-child(odd) { grid-column: 1 / -1 }
  /* The same faces, the same size, so the buttons under them stay put. */
  .pick > :global(.faces) { grid-template-columns: repeat(auto-fill, 60px); gap: .7rem 1rem } .pick > :global(.faces .portrait) { margin-bottom: .25rem } .pick > :global(.faces strong) { max-width: 76px; white-space: nowrap }
  .pick { display: grid; gap: 1.1rem; min-width: 0 }
</style>
