<script lang="ts">
  // A strip waiting for its photos: what the next run looks like before anyone has run it.
  import type { World } from '../data'
  import type { Run } from '../types'
  import { lineStyle, stName } from './helpers'
  let { world, run }: { world: World; run: Run } = $props()
  const show = $derived(run.stations.length <= 3 ? run.stations : [run.stations[0], run.stations[run.stations.length - 1]])
</script>
<div class="strip" style={lineStyle(world.line.get(run.line)!)} aria-hidden="true">
  {#each show as id, i}
    {#if i === 1 && show.length < run.stations.length}<p class="more">{run.stations.length - 2} more stations</p>{/if}
    <svg viewBox="0 0 100 84"><g class:swap={i % 2}><circle cx="35" cy="42" r="15" /><path d="M6 84q0 -24 29 -24t29 24z" /><circle cx="66" cy="38" r="15" /><path d="M39 84q0 -28 27 -28t27 28z" /></g></svg><p>{stName(world, id)}</p>
  {/each}
</div>
<style>
  .strip { position: relative; width: 132px; flex: none; rotate: -2deg; padding: 9px 9px 3px; background: var(--line); color: var(--on-line); box-shadow: 0 1px 2px rgb(16 20 46 / .35), 0 5px 10px rgb(16 20 46 / .16) }
  .strip::before { content: ''; position: absolute; top: -10px; left: 50%; width: 62px; height: 21px; translate: -50% 0; rotate: 4deg; background: var(--tape); opacity: .9 }
  svg { display: block; width: 100%; background: var(--card); fill: var(--unrun) } path, circle { stroke: var(--card); stroke-width: 3 }
  .swap { transform: translateX(100px) scaleX(-1) }
  p { margin: 0; padding: 4px 0 8px; font: 400 .9rem/1.15 var(--display); text-align: center } .more { padding-top: 0; font: 400 .8rem/1.2 var(--body) }
</style>
