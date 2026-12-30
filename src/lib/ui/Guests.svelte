<script lang="ts">
  import type { World } from '../data'
  import type { Entry, Guest, Run } from '../types'
  import { isWhole, lineName, lineStyle, shortDate, shots, stretch } from './helpers'
  import Snap from './Snap.svelte'
  let { world, inviteTo }: { world: World; inviteTo?: string } = $props()
  const people = $derived.by(() => {
    const m = new Map<string, { entry: Entry; run: Run; g: Guest }[]>()
    for (const entry of [...world.log.entries].sort((a, b) => a.date.localeCompare(b.date))) { const run = world.run.get(entry.runId); if (run) for (const g of entry.guests) m.set(g.name, [...m.get(g.name) ?? [], { entry, run, g }]) }
    return [...m]
  })
  const photo = (x: { entry: Entry; run: Run; g: Guest }) => shots(x.run, x.entry).filter(s => !s.loose && s.at >= Math.min(x.g.from, x.g.to) && s.at <= Math.max(x.g.from, x.g.to)).at(-1)?.photo
</script>
<section aria-labelledby="guests-h" id="guests">
  <h2 id="guests-h">Guests</h2>
  {#if people.length}
    <ul>{#each people as [name, did], i}{@const p = did.map(photo).find(Boolean)}
      <li>{#if p}<div class="snap" style="rotate:{[-3, 2, -1.5][i % 3]}deg"><Snap photo={p} alt="{name} on a run" /></div>{/if}
        <div><h3>{name}</h3>{#each did as d}<a class="link" href="#/run/{d.run.id}" style={lineStyle(world.line.get(d.run.line)!)}><i></i><span>{lineName(world.line.get(d.run.line)!)}, {isWhole(d.run, d.g.from, d.g.to) ? 'the whole run' : stretch(world, d.run, d.g.from, d.g.to)}, {shortDate(d.entry.date)}</span></a>{/each}</div></li>{/each}</ul>
    <p>Anyone can join for a stretch. Pick a run and send someone a link.</p>
  {:else}
    <div class="empty"><div class="blank" aria-hidden="true"><svg viewBox="0 0 80 100"><circle cx="40" cy="44" r="17" /><path d="M8 100q0 -34 32 -34t32 34z" /></svg></div>
      <p>Nobody yet, so the first spot is open. Come for one stop or all of them, and your photo goes up here.</p></div>
  {/if}
  {#if inviteTo}<a class="btn plain" href="#/run/{inviteTo}">{people.length ? 'Invite someone to the next run' : 'See the next run'}</a>{/if}
</section>
<style>
  h2 { font-size: 1.6rem; margin-bottom: .7rem } h3 { font-size: 1.15rem; margin-bottom: .2rem }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 1.1rem }
  li, .empty { display: flex; gap: 1rem; align-items: flex-start }
  .snap, .blank { flex: none; width: 74px; padding: 5px 5px 14px; background: #fff; box-shadow: 0 1px 2px rgb(16 20 46 / .35), 0 4px 8px rgb(16 20 46 / .15) }
  .blank { rotate: -3deg } .blank svg { display: block; background: var(--unrun); fill: var(--card) }
  .empty { margin-bottom: 1.2rem } .empty p { margin: 0; align-self: center }
  a.link { display: flex; gap: .5rem; align-items: baseline; padding: .35rem 0 } i { flex: none; width: 10px; height: 10px; border-radius: 2px; background: var(--line) }
</style>
