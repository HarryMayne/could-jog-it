<script lang="ts">
  import type { World } from '../data'
  import type { Log } from '../types'
  import { progress } from '../progress'
  import { lineColor, niceDate, runName, stationName } from './names'
  let { world, log, value = $bindable() }: { world: World; log: Log; value: string } = $props()
  let open = $state(false), find = $state(''), box = $state<HTMLInputElement>(), button = $state<HTMLButtonElement>()
  const run = $derived(world.run.get(value))
  const plans = $derived(new Map(log.planned.map(p => [p.runId, p.date])))
  const done = $derived(progress(world.net, log))
  const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9& ]/g, '')
  const rows = $derived.by(() => {
    const words = plain(find).split(' ').filter(Boolean)
    return [...world.net.runs]
      .filter(r => { const t = plain([world.line.get(r.line)?.name, ...r.stations.map(s => stationName(world, s))].join(' ')); return words.every(w => t.includes(w)) })
      .sort((a, b) => (plans.get(a.id) ?? '9').localeCompare(plans.get(b.id) ?? '9') || a.order - b.order)
  })
  const status = (id: string) => plans.has(id) ? `Planned for ${niceDate(plans.get(id)!)}` : done.runsDone.has(id) ? 'Already run' : done.runsStarted.has(id) ? 'Partly run' : ''
  function show() { open = true; find = ''; setTimeout(() => box?.focus({ preventScroll: true })) }
  function choose(id: string) { value = id; open = false; setTimeout(() => button?.focus({ preventScroll: true })) }
</script>
{#if !open}
  <button type="button" class="chosen" bind:this={button} onclick={show} style:--line={lineColor(run && world.line.get(run.line))}>
    <span class="bar"></span>
    <span class="words">{#if run}<b>{runName(world, run.id)}</b><small>{world.line.get(run.line)?.name}</small>{:else}<b>Choose a run</b><small>43 to pick from</small>{/if}</span>
    <span class="change">{run ? 'Change' : 'Choose'}</span>
  </button>
{:else}
  <div class="open" role="group" aria-label="Choose a run">
    <div class="search">
      <input type="search" bind:this={box} bind:value={find} aria-label="Search by line or station" placeholder="Line or station" autocomplete="off" enterkeyhint="search"
        onkeydown={e => { if (e.key === 'Escape') { e.preventDefault(); choose(value) } if (e.key === 'Enter') { e.preventDefault(); if (rows.length === 1) choose(rows[0].id) } }} />
      <button type="button" class="plain" onclick={() => choose(value)}>Close</button>
    </div>
    <ul>
      {#each rows as r (r.id)}
        <li><button type="button" aria-current={r.id === value} onclick={() => choose(r.id)} style:--line={lineColor(world.line.get(r.line))}>
          <span class="bar"></span>
          <span class="words"><b>{runName(world, r.id)}</b><small>{world.line.get(r.line)?.name}, {r.straightKm.toFixed(1)} km{#if status(r.id)}<em>{status(r.id)}</em>{/if}</small></span>
        </button></li>
      {:else}<li class="none">No run goes there. Try a station name.</li>{/each}
    </ul>
  </div>
{/if}
<style>
  button { display: flex; align-items: center; gap: .8rem; width: 100%; min-height: 60px; padding: .5rem .8rem; text-align: left; background: var(--card); border: 1px solid var(--rule); border-radius: 6px; cursor: pointer }
  .bar { align-self: stretch; width: 8px; border-radius: 4px; background: var(--line); flex: none }
  .words { flex: 1; min-width: 0; line-height: 1.25 }
  b { display: block; font-weight: 600 }
  small { color: var(--muted); font-size: .9rem }
  em { display: block; font-style: normal; color: var(--ink) }
  .change { text-decoration: underline; text-underline-offset: 3px }
  .open { background: var(--card); border: 1px solid var(--rule); border-radius: 6px; overflow: hidden }
  .search { display: flex; gap: .5rem; padding: .6rem; border-bottom: 1px solid var(--rule) }
  .search input { flex: 1; min-width: 0 }
  .search .plain { width: auto; min-height: 48px; border: 0; background: none; text-decoration: underline; text-underline-offset: 3px }
  ul { list-style: none; margin: 0; padding: 0; max-height: min(55vh, 30rem); overflow-y: auto; overscroll-behavior: contain }
  li button { border: 0; border-bottom: 1px solid var(--rule); border-radius: 0 }
  li button:focus-visible { outline-offset: -3px }
  li button[aria-current='true'] { background: var(--page) }
  .none { padding: 1rem }
</style>
