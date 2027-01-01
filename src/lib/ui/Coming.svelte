<script lang="ts">
  // Who is coming on a run, or came: one row of faces. Add brings in everybody else, to tap; the row and its heading stay where they are.
  import { tick, untrack, type Snippet } from 'svelte'
  import { PEOPLE } from '../config'
  import type { World } from '../data'
  import { board, invitation, reveal, sameName, type Face } from '../people'
  import type { Entry, Run } from '../types'
  import { failed, merged, sure, tap, unsaved } from '../upload/coming.svelte'
  import { Gate } from '../upload/gate.svelte'
  import { flush, post, waiting, wording } from '../upload/outbox.svelte'
  import PersonForm from '../upload/PersonForm.svelte'
  import Unlock from '../upload/Unlock.svelte'
  import { copy, stName } from './helpers'
  import Portrait from './Portrait.svelte'
  /** With an `entry`, who came on it. `parts` offers an invite to only some of the run. `children` are the buttons that make way while people are picked. */
  let { world, run, entry, start = false, parts = false, children }: { world: World; run: Run; entry?: Entry; start?: boolean; parts?: boolean; children?: Snippet } = $props()
  // svelte-ignore state_referenced_locally
  const gate = new Gate(world)
  const key = $derived(entry?.id ?? run.id), plan = $derived(world.log.planned.find(p => p.runId === run.id)), saves = $derived(!!entry || !!plan)
  const names = $derived(merged(key, entry?.guests.map(g => g.name) ?? plan?.guests ?? []))
  /** Added to a run still to come, but they have not said so themselves. */
  const yes = $derived(!entry && plan ? sure(key, plan) : []), asks = $derived((n: string) => !entry && !!plan && has(names, n) && !has(yes, n))
  const has = (l: string[], n: string) => l.some(x => sameName(x, n))
  let picking = $state(false), adding = $state(false), extra = $state<string[]>([]), first = $state<string[]>([]), asked = $state<string[]>([]), sworn = $state<string[]>([]), swornFor = $state<string>(), said = $state(''), part = $state(false), box = $state<HTMLElement>(), plus = $state<HTMLElement>(), from = $state(0), to = $state(0)
  // svelte-ignore state_referenced_locally
  if (start) open()
  const faces = $derived(board(world.log, world.run)), face = (name: string): Face => faces.find(f => sameName(f.name, name)) ?? { id: name, name, did: [], saved: false }
  const hosts = $derived(PEOPLE.map(face))
  // Whoever was in already comes first, and nobody moves while they are tapped.
  const all = $derived([...first, ...[...faces.filter(f => !f.host).map(f => f.name), ...extra, ...names].filter(n => !has(first, n))].filter((n, i, l) => l.findIndex(x => sameName(x, n)) === i).map(face))
  function open() { first = [...names]; sworn = [...yes]; swornFor = plan?.date; asked = []; said = ''; part = false; from = 0; to = run.stations.length - 1; picking = true }
  async function add() { gate.warm(); open(); await tick(); if (box) reveal(box) }
  function toggle(n: string) { const on = !has(names, n); said = ''; asked = on ? [...asked, n] : asked.filter(x => !sameName(x, n)); /* Off and on again by a slip: they had still said yes. */ tap(run.id, entry?.id, n, on && swornFor === plan?.date && has(sworn, n) ? 'yes' : on, saves, { day: plan?.date, done: entry?.done }); clearTimeout(soon); if (saves) soon = setTimeout(flush, 600) }
  let soon: ReturnType<typeof setTimeout> | undefined, told: ReturnType<typeof setTimeout> | undefined
  $effect(() => { if (post.shut && picking && unsaved(key)) untrack(() => gate.ready(() => { flush() })) })
  function added(n: string) { extra = [...extra, n]; closed(); if (!has(names, n)) toggle(n) }
  /** A form or a row of buttons that goes leaves a keyboard on the button that brought it. */
  function closed() { adding = false; plus?.focus({ preventScroll: true }) }
  /** Anyone just added is who the invite is for. */
  async function invite() {
    if (saves) flush()
    const who = asked.length ? asked : names, r = await copy(part ? invitation(world, run, who, from, to) : invitation(world, run, who))
    said = r === 'copied' ? 'Copied' : 'Could not copy'; clearTimeout(told); told = setTimeout(() => said = '', 2500)
  }
  async function done() {
    if (failed[run.id]) { delete failed[run.id]; await flush(); if (failed[run.id] || gate.view !== 'open') return }
    else flush()
    picking = false; plus?.focus({ preventScroll: true })
    // A long list folding up would leave whoever scrolled down it further down the page.
    await tick(); const top = box?.querySelector('h3'); if (top) reveal(top)
  }
</script>
<section bind:this={box}>
  <h3>{entry ? 'Who came?' : saves ? 'Who’s coming?' : 'Invite someone'}</h3>
  <div class="people">
    {#each hosts as f (f.name)}<span class="tile"><Portrait name={f.name} photo={f.photo} /><b>{f.name}</b></span>{/each}
    {#each picking ? all : names.map(face) as f (f.name)}{@const on = has(names, f.name)}
      <button type="button" class={["tile", (!on || asks(f.name)) && "out"]} aria-pressed={picking ? on : undefined} role={picking ? 'button' : undefined} {...asks(f.name) ? { 'aria-description': 'Not confirmed' } : {}} onclick={() => picking ? toggle(f.name) : add()}><span class="pic"><Portrait name={f.name} photo={f.photo} />{#if picking && on}<i class={{ going: saves && unsaved(key, f.name) && !failed[run.id] && !post.late }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" /></svg></i>{/if}</span><b>{f.name}</b></button>
    {/each}
    <button type="button" class="tile" bind:this={plus} aria-label={picking ? 'New member' : 'Add someone'} onclick={() => picking ? adding = true : add()}><Portrait name="+" /><b>{picking ? 'New' : 'Add'}</b></button>
  </div>
  {#if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={() => gate.view = 'open'} />
  {:else if adding}<PersonForm {world} onsaved={added} onoff={added} onclose={closed} />
  {:else if picking}
    <div class="acts">
      {#if !entry}<button type="button" class="btn" aria-live="polite" onclick={invite}>{said || 'Copy invite'}</button>{/if}
      <button type="button" class={["btn", (!entry || start) && "plain"]} onclick={done}>{failed[run.id] ? 'Try again' : 'Done'}</button>
      {#if parts && !entry && run.stations.length > 2}
        {#if part}{#snippet stops(not: number)}{#each run.stations as id, i}<option value={i} disabled={i === not}>{stName(world, id)}</option>{/each}{/snippet}
          <div class="part"><select aria-label="Joins at" bind:value={from} onchange={() => said = ''}>{@render stops(to)}</select><select aria-label="Leaves at" bind:value={to} onchange={() => said = ''}>{@render stops(from)}</select></div>
        {:else}<button type="button" class="btn plain" onclick={() => { part = true; said = '' }}>Only part of the run</button>{/if}
      {/if}
    </div>
    {#if failed[run.id] || gate.error}<p role="alert">{failed[run.id] || gate.error}</p>{:else if gate.view === 'off'}<p role="status">Uploads are not set up yet.</p>{/if}
  {/if}
  {#if post.late && saves && unsaved(key) && !waiting(run.id) && !failed[run.id]}<p role="status">{wording()}</p>{/if}
</section>
{#if !picking}{@render children?.()}{/if}
<style>
  section { display: flex; flex-direction: column; gap: 1.1rem; min-width: 0 } h3 { margin: 0 0 -.4rem; font-size: 1.1rem; font-weight: 620 } p { font-weight: 500 }
  .people { display: grid; grid-template-columns: repeat(auto-fill, 60px); gap: .8rem 1rem }
  .tile { display: grid; align-content: start; justify-items: center; gap: .35rem; width: 60px; padding: 0; border: 0; border-radius: 18px; background: none; color: inherit; line-height: 1.2; text-align: center } button.tile { cursor: pointer; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none }
  .tile b { max-width: 68px; overflow: hidden; text-overflow: ellipsis; font-size: 1rem; font-weight: 500; white-space: nowrap }
  /* Beside the map six fit in a row, so two of us, three friends and Add stay together. */
  @media (min-width: 760px) { .people { column-gap: 5.5px } .tile b { max-width: 60px; font-size: .92rem } }
  .pic { display: block; position: relative; width: 100%; transition: scale .3s var(--spring) } button:active > .pic { scale: .94 } .pic > :global(.portrait) { transition: opacity .2s } .out .pic > :global(.portrait) { opacity: .6 }
  /* In: full strength, with a tick. */
  i { position: absolute; right: -4px; bottom: -2px; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--ink); box-shadow: 0 0 0 3px var(--page); animation: pop .3s var(--spring) } @keyframes pop { from { scale: 0 } }
  svg { width: 16px; fill: none; stroke: var(--page); stroke-width: 3.2; stroke-linecap: round; stroke-linejoin: round } .going svg { animation: going .6s ease-in-out infinite alternate } @keyframes going { to { opacity: .2 } }
  .acts { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem } .acts > .btn { min-width: 0; padding-inline: .3rem } .acts > :last-child:nth-child(odd) { grid-column: 1 / -1 }
  /* Always in reach, however many faces there are, but never over the heading and the first row: a sticky box stops its margin at the top of its section. On a phone held sideways it would cover half of them. */
  @media (min-height: 450px) { .acts { position: sticky; bottom: 0; z-index: 1; margin-block: -.6rem; padding-block: .6rem; background: var(--page); box-shadow: 0 0 0 1px var(--page) } @supports selector(:has(+ a)) { .people:has(+ .acts) { margin-bottom: -8rem } .people + .acts { margin-top: 7.4rem } } }
  .part { display: grid; grid-template-columns: 1fr 1fr; gap: 3px }
  select { width: 100%; min-width: 0; height: 48px; padding: 0 1.1rem; border: 0; border-right: .8rem solid transparent; border-radius: 24px 6px 6px 24px; background: var(--soft); color: var(--ink); font-size: 1.0625rem; text-overflow: ellipsis } select + select { border-radius: 6px 24px 24px 6px }
</style>
