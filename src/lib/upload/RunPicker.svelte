<script lang="ts">
  import type { World } from '../data'
  import type { Log } from '../types'
  import { progress } from '../progress'
  import { dayMonth, lineName, lineStyle, runKm } from '../ui/helpers'
  import { runName, stationName } from './names'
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
  const status = (id: string) => plans.has(id) ? dayMonth(plans.get(id)!) : done.runsDone.has(id) ? 'Done' : done.runsStarted.has(id) ? 'Part done' : ''
  function show() { open = true; find = ''; setTimeout(() => box?.focus({ preventScroll: true })) }
  function choose(id: string) { value = id; open = false; setTimeout(() => button?.focus({ preventScroll: true })) }
</script>
{#if !open}
  <button type="button" class={['chosen', run && 'on-line']} bind:this={button} onclick={show} style={run && lineStyle(world.line.get(run.line)!)}>
    {#if run}<span><strong>{runName(world, run.id)}</strong>{lineName(world.line.get(run.line)!)}, {runKm(world, run)} km</span><span class="btn plain">Change</span>
    {:else}<strong>Choose a run</strong>{/if}
  </button>
{:else}
  <div class="open" role="group" aria-label="Choose a run">
    <div class="search">
      <input type="search" bind:this={box} bind:value={find} aria-label="Search by line or station" placeholder="Line or station" autocomplete="off" enterkeyhint="search"
        onkeydown={e => { if (e.key === 'Escape') { e.preventDefault(); choose(value) } if (e.key === 'Enter') { e.preventDefault(); if (rows.length === 1) choose(rows[0].id) } }} />
      <button type="button" onclick={() => choose(value)}>Cancel</button>
    </div>
    <ul>
      {#each rows as r (r.id)}
        <li><button type="button" aria-current={r.id === value} onclick={() => choose(r.id)} style={lineStyle(world.line.get(r.line)!)}>
          <i aria-hidden="true"></i><span><b>{runName(world, r.id)}</b><span class="sr">, {lineName(world.line.get(r.line)!)}</span></span><span class="end">{status(r.id) || `${runKm(world, r)} km`}</span>
        </button></li>
      {:else}<li class="none">No run goes there</li>{/each}
    </ul>
  </div>
{/if}
<style>
  button { border: 0; background: var(--soft); text-align: left; cursor: pointer }
  .chosen { display: flex; justify-content: space-between; align-items: center; gap: 1rem; width: 100%; min-height: 84px; padding: 1.1rem 1.1rem 1.1rem 1.4rem; border-radius: 28px; line-height: 1.3 }
  .chosen.on-line { background: var(--line); color: var(--on-line) }
  strong { display: block; margin-bottom: .2rem; font-size: 1.4rem; line-height: 1.1; letter-spacing: -.02em; text-wrap: balance }
  .open { display: grid; gap: 3px; border-radius: 26px; overflow: hidden }
  .search { display: flex; gap: 3px }
  .search input { flex: 1; min-width: 0; min-height: 56px; padding: 0 1.2rem; border: 0; border-radius: 26px 8px 8px 8px; background: var(--soft); color: var(--ink); font-size: 1.0625rem }
  .search input:focus-visible, .search button:focus-visible { outline-offset: -3px }
  .search button { padding: 0 1.2rem; border-radius: 8px 26px 8px 8px; font-weight: 600 }
  ul { display: grid; gap: 3px; align-content: start; list-style: none; margin: 0; padding: 0; max-height: min(58vh, 30rem); overflow-y: auto; overscroll-behavior: contain }
  li button { display: grid; grid-template-columns: 14px 1fr auto; gap: .8rem; align-items: center; width: 100%; min-height: 56px; padding: .6rem 1.2rem; border-radius: 8px; line-height: 1.2 }
  li b { font-weight: 500 } i { width: 14px; height: 14px; border-radius: 50%; background: var(--line) } .end { white-space: nowrap }
  li button:focus-visible { outline-offset: -3px }
  li button[aria-current='true'] { background: var(--line); color: var(--on-line) } [aria-current='true'] i { background: var(--on-line) }
  .none { min-height: 56px; padding: 1rem 1.2rem; border-radius: 8px; background: var(--soft) }
</style>
