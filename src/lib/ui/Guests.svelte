<script lang="ts">
  import type { World } from '../data'
  import type { Progress } from '../progress'
  import type { Entry, Guest, Run } from '../types'
  import { isWhole, lineStyle, nextRun, runName, shots, stretch } from './helpers'
  import Footer from './Footer.svelte'
  import Snap from './Snap.svelte'
  import Top from './Top.svelte'
  let { world, progress }: { world: World; progress: Progress } = $props()
  type Did = { entry: Entry; run: Run; g: Guest }
  const people = $derived.by(() => {
    const m = new Map<string, Did[]>()
    for (const entry of [...world.log.entries].sort((a, b) => a.date.localeCompare(b.date))) { const run = world.run.get(entry.runId); if (run) for (const g of entry.guests) m.set(g.name, [...m.get(g.name) ?? [], { entry, run, g }]) }
    return [...m]
  })
  const next = $derived(nextRun(world, progress))
  const photo = (x: Did) => shots(x.run, x.entry).filter(s => !s.loose && s.at >= Math.min(x.g.from, x.g.to) && s.at <= Math.max(x.g.from, x.g.to)).at(-1)?.photo
</script>
<div class="wide">
  <Top at="guests" />
  <p class="say">{#if people.length}<b>{people.length}</b> {people.length === 1 ? 'guest' : 'guests'} so far{:else}No guests yet{/if}</p>
  {#if people.length}<div class="people">{#each people as [name, did]}
    <section><h2>{name}</h2>{#each did as d}{@const p = photo(d)}
      <a href="#/run/{d.run.id}" style={lineStyle(world.line.get(d.run.line)!)}><span class="pic">{#if p}<Snap photo={p} alt="" />{/if}</span><strong>{runName(world, d.run)}</strong>{#if !isWhole(d.run, d.g.from, d.g.to)}<span>{stretch(world, d.run, d.g.from, d.g.to)}</span>{/if}</a>{/each}</section>{/each}</div>{/if}
  {#if next}<a class="btn" href="#/run/{next.run.id}?invite">Invite someone</a>{/if}
  <Footer />
</div>
<style>
  .say { margin: 2rem 0 1.7rem }
  .people { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr)); gap: 2.2rem; margin-bottom: 2.2rem } h2 { font-size: 1.8rem; margin-bottom: .7rem }
  section a { display: grid; grid-template-columns: 84px 1fr; column-gap: 1rem; margin-bottom: .6rem; align-content: center; color: inherit; line-height: 1.25; text-decoration: none }
  .pic { grid-row: 1 / 3; width: 84px; height: 84px; border-radius: 20px; overflow: hidden; background: var(--line) } .pic :global(img), .pic :global(.broken) { height: 84px; aspect-ratio: 1; border-radius: 0 }
  strong { align-self: end } strong:last-child { align-self: center; grid-row: 1 / 3 }
</style>
