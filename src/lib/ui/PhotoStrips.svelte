<script lang="ts">
  // The signature: station selfies in photo-booth strips on the line's colour, taped down a little crooked.
  import type { World } from '../data'
  import type { Entry, Run } from '../types'
  import { lineStyle, shots, stName, strips } from './helpers'
  import Snap from './Snap.svelte'
  import Viewer from './Viewer.svelte'
  let { world, run, entry, limit = Infinity, note }: { world: World; run: Run; entry: Entry; limit?: number; note?: string } = $props()
  const line = $derived(world.line.get(run.line)!), blocks = $derived(strips(run, entry)), all = $derived(shots(run, entry))
  const few = $derived(all.filter(x => !x.loose).length < 4 && all.length < 6)
  let open = $state<number | null>(null)
  const name = (i: number) => stName(world, run.stations[i])
  const tilt = (i: number, k = 1) => ([-1.4, .9, -.5, 1.6, -1, .4][i % 6] * k).toFixed(2)
</script>
{#if note && !few}<p class="hand note">{note}</p>{/if}
<div class="wall" class:few style={lineStyle(line)}>
  {#each blocks.slice(0, limit) as b, i}
    {#if b.kind === 'strip'}
      <ol class="strip" style="rotate:{tilt(i)}deg;margin-top:{[0, 14, 5][i % 3]}px;--tape-tilt:{tilt(i + 2, 3)}deg">
        {#each b.pieces as p}
          {#if p.kind === 'shot'}
            <li><Snap photo={p.shot.photo} alt="{name(p.shot.at)}{p.shot.photo.caption ? `, ${p.shot.photo.caption}` : ''}" onopen={() => open = p.n} /><span class="name">{name(p.shot.at)}</span></li>
          {:else}
            <li class="gap">{p.stations.length > 3 ? `${p.stations.length} stations` : p.stations.map(name).join(', ')}<br />no photo</li>
          {/if}
        {/each}
      </ol>
    {:else}
      <div class="pile">{#each b.snaps as { shot, n }, j}<figure class="loose" style="rotate:{tilt(i + j + 1, 2.4)}deg;--tape-tilt:{tilt(i + j, 4)}deg">
        <Snap photo={shot.photo} cover={false} alt={shot.photo.caption ?? `Between stations, near ${name(Math.floor(shot.at))}`} onopen={() => open = n} />
        {#if shot.photo.caption}<figcaption class="hand">{shot.photo.caption}</figcaption>{/if}
      </figure>{/each}</div>
    {/if}
  {/each}
  {#if note && few}<p class="hand note">{note}</p>{/if}
</div>
{#if open !== null}<Viewer {world} shots={all} start={open} onclose={() => open = null} />{/if}
<style>
  .wall { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 1.5rem .75rem; padding: 1rem 0 .5rem }
  .strip, .pile { flex: 0 0 calc((100% - 1.5rem) / 3); margin: 0 }
  .pile { display: grid; gap: 1.6rem; padding-top: 1.5rem }
  .strip, .loose { position: relative; box-shadow: 0 1px 2px rgb(16 20 46 / .35), 0 5px 10px rgb(16 20 46 / .16) }
  .few .strip { flex-basis: min(52%, 215px) }
  .note { margin: .8rem 0 0; rotate: -1deg; max-width: 24ch; font-size: 1.9rem } .few .note { flex: 1 1 35%; min-width: 0; margin-top: 1.6rem; rotate: -3deg }
  .strip { list-style: none; padding: 9px 9px 4px; background: var(--line); color: var(--on-line) }
  .strip::before, .loose::before { content: ''; position: absolute; z-index: 1; top: -10px; left: 50%; width: 58px; height: 20px; translate: -50% 0; rotate: var(--tape-tilt); background: var(--tape); opacity: .88 }
  .name { display: block; padding: 4px 0 8px; font: 400 .82rem/1.15 var(--display); text-align: center; overflow-wrap: anywhere }
  .few .name { font-size: 1.05rem; padding: 6px 0 11px }
  .gap { margin: 0 0 8px; padding: 4px 2px; border-block: 1px dashed currentColor; font-size: .75rem; line-height: 1.2; text-align: center; overflow-wrap: anywhere }
  .loose { z-index: 1; margin: 0 -8%; padding: 7px 7px 5px; background: #fff; color: #1a1f4d }
  .few .pile { flex-basis: 42% }
  .loose figcaption { font-size: 1.45rem; padding: 5px 2px 2px; text-align: center }
  @media (max-width: 400px) { .strip, .pile { flex-basis: calc((100% - .75rem) / 2) } }
</style>
