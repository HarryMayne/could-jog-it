<script lang="ts">
  // Everybody, to tap. With `picked` they are chosen; with `panel` one of them opens in place, under their row, and so does `add` under the + tile.
  import type { Snippet } from 'svelte'
  import { reveal, runCount, sameName, type Face } from '../people'
  import Portrait from './Portrait.svelte'
  let { faces, picked, open = null, onpick, onnew, panel, add, adding = false }: { faces: Face[]; picked?: string[]; open?: string | null; onpick: (f: Face) => void; onnew?: () => void; panel?: Snippet<[Face]>; add?: Snippet; adding?: boolean } = $props()
  const on = (f: Face) => !!picked?.some(n => sameName(n, f.name))
  // When one closes as another opens, the face that was tapped stays under the finger.
  let grid: HTMLElement, held: { el: Element; top: number } | undefined
  const hold = (e: MouseEvent) => { const el = e.currentTarget as Element; held = { el, top: el.getBoundingClientRect().top } }
  $effect(() => {
    void open; void adding; if (!panel) return
    if (held) grid.closest('.scroll')?.scrollBy({ top: held.el.getBoundingClientRect().top - held.top, behavior: 'instant' }); held = undefined
    const on = grid.querySelector('[aria-expanded=true]'); if (on) reveal(on.nextElementSibling ?? on, on)
  })
</script>
<div class={["faces", panel && "big"]} bind:this={grid}>
  {#each faces as f (f.name)}
    <button type="button" class={{ on: on(f) || open === f.name }} aria-pressed={picked ? on(f) : undefined} aria-expanded={panel ? open === f.name : undefined} onclick={e => { hold(e); onpick(f) }}>
      <Portrait name={f.name} photo={f.photo} /><strong>{f.name}</strong>{#if panel && runCount(f)}<span>{runCount(f)} {runCount(f) === 1 ? 'run' : 'runs'}</span>{/if}
    </button>
    {#if panel && open === f.name}<div class="panel">{@render panel(f)}</div>{/if}
  {/each}
  {#if onnew}<button type="button" class={["new", { on: adding }]} aria-label="New member" aria-expanded={add ? adding : undefined} onclick={e => { hold(e); onnew() }}><Portrait name="+" /><strong>New</strong></button>{/if}
  {#if add && adding}<div class="panel">{@render add()}</div>{/if}
</div>
<style>
  .faces { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); grid-auto-flow: dense; gap: 1rem .8rem } .big { grid-template-columns: repeat(3, 1fr); gap: 1.4rem 1.1rem; overflow-anchor: none }
  button { display: grid; align-content: start; justify-items: center; gap: .1rem; min-width: 0; padding: 0; border: 0; border-radius: 20px; background: none; color: inherit; line-height: 1.2; text-align: center; cursor: pointer }
  button > :global(.portrait) { margin-bottom: .45rem; transition: box-shadow .2s, scale .3s var(--spring) } button:active > :global(.portrait) { scale: .95 }
  .on > :global(.portrait) { box-shadow: 0 0 0 3px var(--page), 0 0 0 7px var(--ink) }
  strong { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; max-width: 100%; overflow-wrap: anywhere; font-size: 1rem; font-weight: 500 } .on strong { font-weight: 680 } .big strong { max-width: calc(100% + .8rem); margin-inline: -.4rem; font-size: 1.1rem; font-weight: 600 }
  .panel { grid-column: 1 / -1; min-width: 0; padding: .2rem 0 .9rem }
</style>
