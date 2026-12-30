<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import type { Run } from '../types'
  import { lineName, lineStyle, n1, plannedDate, runName, shortDate, status } from './helpers'
  let { world, progress, run }: { world: World; progress: Progress; run: Run } = $props()
  const line = $derived(world.line.get(run.line)!), s = $derived(status(world, progress, run.id)), date = $derived(plannedDate(world, run.id))
</script>
<a href="#/run/{run.id}" style={lineStyle(line)}>
  <span class="bar {s}" aria-hidden="true"></span>
  <span class="what"><b>{runName(world, run)}</b><span class="quiet">{lineName(line)}</span></span>
  <span class="num"><b>{n1(world.routes[run.id]?.km ?? run.straightKm)} km</b><span class="quiet">{s === 'done' ? 'Done' : s === 'part' ? 'Part done' : s === 'planned' ? shortDate(date!) : ''}</span></span>
</a>
<style>
  a { display: flex; gap: .8rem; align-items: stretch; padding: .5rem .3rem; min-height: 56px; color: inherit; text-decoration: none; border-radius: 6px }
  a:hover { background: var(--page) }
  b { font: 400 1.02rem/1.2 var(--display); display: block }
  .quiet { font-size: .92rem; line-height: 1.3 }
  .what { flex: 1; min-width: 0; align-self: center }
  .num { flex: none; text-align: right; align-self: center }
  /* An outline until it is run: colour is earned */
  .bar { flex: none; width: 12px; border: 2px solid var(--line); border-radius: 3px; position: relative; overflow: hidden }
  .bar { box-shadow: 0 0 0 1px light-dark(transparent, var(--muted)) }
  .bar.done { background: var(--line) }
  .bar.part::after { content: ''; position: absolute; inset: 50% 0 0; background: var(--line) }
</style>
