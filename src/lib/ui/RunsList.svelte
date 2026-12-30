<script lang="ts" module>
  // Kept while you visit a run and come back.
  const pick = $state<{ stage: 'all' | 'short' | 'half' | 'long'; line: string }>({ stage: 'all', line: '' })
</script>
<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import { lineName, lineStyle } from './helpers'
  import RunRow from './RunRow.svelte'
  let { world, progress }: { world: World; progress: Progress } = $props()
  const sorted = $derived([...world.net.runs].sort((a, b) => a.order - b.order))
  const shown = $derived(sorted.filter(r => (pick.stage === 'all' || r.stage === pick.stage) && (!pick.line || r.line === pick.line)))
  const stages = [['all', 'All'], ['short', 'Short'], ['half', 'Half'], ['long', 'Long']] as const
  let section: HTMLElement
  function only(id: string) { pick.line = pick.line === id ? '' : id; pick.stage = 'all'; section.scrollIntoView({ block: 'start' }) }
</script>
<section bind:this={section} aria-labelledby="runs-h" id="runs">
  <h2 id="runs-h">The 43 runs</h2>
  <p class="quiet intro">In roughly the order we mean to do them.</p>
  <div class="filters">
    <div class="stages" role="group" aria-label="Filter by length">{#each stages as [v, t]}<button aria-pressed={pick.stage === v} onclick={() => pick.stage = v}>{t}</button>{/each}</div>
    <select aria-label="Filter by line" bind:value={pick.line}><option value="">Every line</option>{#each world.net.lines as l}<option value={l.id}>{lineName(l)}</option>{/each}</select>
  </div>
  <ul>{#each shown as run (run.id)}<li><RunRow {world} {progress} {run} /></li>{:else}<li class="none">No {pick.stage} runs on this line. <button class="link" onclick={() => { pick.stage = 'all'; pick.line = '' }}>Show all 43</button></li>{/each}</ul>
</section>
<details>
  <summary>How far along each line is</summary>
  <ul class="lines">{#each world.net.lines as l}{@const got = progress.edges.get(l.id)!.size / l.edges.length}
    <li><button onclick={() => only(l.id)} style={lineStyle(l)} aria-label="{lineName(l)}, {Math.round(got * 100)}% run. Show its runs"><span>{lineName(l)}</span><span class="track"><i style="width:{got * 100}%"></i></span><span class="pc">{Math.round(got * 100)}%</span></button></li>{/each}</ul>
</details>
<style>
  h2 { font-size: 1.6rem }
  section { scroll-margin-top: .5rem }
  .intro { margin: .2rem 0 .8rem }
  .filters { display: flex; flex-wrap: wrap; gap: .6rem; margin-bottom: .5rem }
  .stages { display: flex; border: 2px solid var(--ink); border-radius: 6px; overflow: hidden; flex: 1 0 auto }
  .stages button { flex: 1; min-height: 42px; padding: 0 .75rem; border: 0; background: none; cursor: pointer }
  .stages button:focus-visible { outline-offset: -4px }
  .stages button[aria-pressed=true] { background: var(--ink); color: var(--card) }
  select { flex: 1 1 9rem; min-width: 0; min-height: 46px; padding: 0 .6rem; border: 2px solid var(--rule); border-radius: 6px; background: var(--card) }
  ul { list-style: none; margin: 0 -.3rem; padding: 0 } .none { padding: 1rem .3rem }
  .none button { border: 0; background: none; padding: .6rem 0; text-decoration: underline; cursor: pointer }
  details { margin-top: 1rem; border-block: 1px solid var(--rule) }
  summary { min-height: 48px; padding: .7rem 0; cursor: pointer; font-family: var(--display) }
  .lines { padding-bottom: .6rem }
  .lines button { display: grid; grid-template-columns: 11.2rem 1fr 2.6rem; gap: .6rem; align-items: center; width: 100%; min-height: 44px; padding: 0 .3rem; border: 0; background: none; text-align: left; cursor: pointer }
  .lines button:hover { background: var(--page) }
  .track { height: 8px; border-radius: 2px; background: var(--unrun); overflow: hidden } .track i { display: block; height: 100%; background: var(--line) }
  .pc { text-align: right; color: var(--muted) }
</style>
