<script lang="ts">
  // Everybody, to tap. With `picked` they are chosen; with `panel` one of them opens in place, under their row.
  import type { Snippet } from 'svelte'
  import { runCount, sameName, type Face } from '../people'
  import Portrait from './Portrait.svelte'
  let { faces, picked, open = null, onpick, onnew, panel }: { faces: Face[]; picked?: string[]; open?: string | null; onpick: (f: Face) => void; onnew?: () => void; panel?: Snippet<[Face]> } = $props()
  const on = (f: Face) => !!picked?.some(n => sameName(n, f.name))
</script>
<div class={["faces", panel && "big"]}>
  {#each faces as f (f.name)}
    <button type="button" class={{ on: on(f) || open === f.name }} aria-pressed={picked ? on(f) : undefined} aria-expanded={panel ? open === f.name : undefined} onclick={() => onpick(f)}>
      <Portrait name={f.name} photo={f.photo} /><strong>{f.name}</strong>{#if panel && runCount(f)}<span>{runCount(f)} {runCount(f) === 1 ? 'run' : 'runs'}</span>{/if}
    </button>
    {#if panel && open === f.name}<div class="panel">{@render panel(f)}</div>{/if}
  {/each}
  {#if onnew}<button type="button" onclick={onnew}><Portrait name="+" /><strong>Someone new</strong></button>{/if}
</div>
<style>
  .faces { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); grid-auto-flow: dense; gap: 1rem .8rem } .big { grid-template-columns: repeat(3, 1fr); gap: 1.4rem 1.1rem }
  button { display: grid; align-content: start; justify-items: center; gap: .1rem; min-width: 0; padding: 0; border: 0; border-radius: 20px; background: none; color: inherit; line-height: 1.2; text-align: center; cursor: pointer }
  button > :global(.portrait) { margin-bottom: .45rem; transition: box-shadow .2s, scale .3s var(--spring) } button:active > :global(.portrait) { scale: .95 }
  .on > :global(.portrait) { box-shadow: 0 0 0 3px var(--page), 0 0 0 7px var(--ink) }
  strong { max-width: 100%; overflow-wrap: break-word; font-size: 1rem; font-weight: 500 } .on strong { font-weight: 680 } .big strong { font-size: 1.1rem; font-weight: 600 }
  .panel { grid-column: 1 / -1; min-width: 0; padding: .3rem 0 .8rem }
</style>
