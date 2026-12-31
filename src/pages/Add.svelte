<script lang="ts">
  // A deep link. #/add/<entry id> edits, #/add?run=<id> marks a run as done, #/add lists what can be edited.
  import '../lib/ui/ui.css'
  import { isDemo, type World } from '../lib/data'
  import { SITE } from '../lib/config'
  import { go } from '../lib/router.svelte'
  import DemoBar from '../lib/ui/DemoBar.svelte'
  import { dayMonth, lineStyle } from '../lib/ui/helpers'
  import Done from '../lib/upload/Done.svelte'
  import { runName } from '../lib/upload/names'
  import { currentToken, forget, loadVault, recall } from '../lib/upload/session'
  let { world, id = '', query }: { world: World; id?: string; query?: URLSearchParams } = $props()
  const entry = $derived(world.log.entries.find(e => e.id === id)), run = $derived(world.run.get(entry?.runId ?? query?.get('run') ?? ''))
  const entries = $derived(world.log.entries.filter(e => world.run.has(e.runId)).sort((a, b) => b.date.localeCompare(a.date)))
  let known = $state(false)
  if (!isDemo()) loadVault().then(v => { known = !!v && !!(currentToken() ?? recall(v)) }).catch(() => {})
</script>
<svelte:head><title>Edit - {SITE.name}</title></svelte:head>
<DemoBar />
<main>
  <a class="btn plain" href={run ? `#/run/${run.id}` : '#/'}>Close</a>
  {#if run}
    <h1 style={lineStyle(world.line.get(run.line)!)}>{runName(world, run.id)}</h1>
    {#key run.id + id}<Done {world} {run} {entry} editing={!!entry} onclose={() => go(`/run/${run.id}`)} />{/key}
  {:else}
    <h1>{id ? 'This run is gone' : entries.length ? 'Edit' : 'Nothing to edit yet'}</h1>
    {#if !id}<ul>{#each entries as e (e.id)}<li><a href={`#/add/${e.id}`} style={lineStyle(world.line.get(world.run.get(e.runId)!.line)!)}><b>{runName(world, e.runId)}</b><span>{dayMonth(e.date)}</span></a></li>{/each}</ul>{/if}
    {#if known}<button class="btn plain" onclick={() => { forget(); known = false }}>Forget the password here</button>{/if}
  {/if}
</main>
<style>
  main { max-width: 30rem; margin: 0 auto; padding: .7rem 1.1rem 2rem }
  h1 { margin: 1.4rem 0 1.2rem; font-size: clamp(2.2rem, 9.6vw, 3rem); line-height: 1; letter-spacing: -.035em; font-weight: 680 }
  h1[style] { padding: 1.3rem 1.4rem; border-radius: 28px; background: var(--line); color: var(--on-line); font-size: 1.9rem }
  ul { display: grid; gap: 3px; list-style: none; margin: 0 0 1.5rem; padding: 0 }
  li a { display: flex; justify-content: space-between; align-items: center; gap: 1rem; min-height: 56px; padding: .6rem 1.2rem; border-radius: 8px; background: var(--line); color: var(--on-line); line-height: 1.2; text-decoration: none }
  li:first-child a { border-radius: 26px 26px 8px 8px } li:last-child a { border-radius: 8px 8px 26px 26px } li:only-child a { border-radius: 26px } li span { white-space: nowrap }
</style>
