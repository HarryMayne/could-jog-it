<script lang="ts" module>
  /** Who this phone belongs to, once they have said so on an invite. */
  const ME = 'could-jog-it.me'
  export const me = $state({ name: (() => { try { return localStorage.getItem(ME) ?? '' } catch { return '' } })() })
  function am(name: string) { me.name = name; try { if (name) localStorage.setItem(ME, name); else localStorage.removeItem(ME) } catch { /* storage blocked: only until a reload */ } }
</script>
<script lang="ts">
  // On an invite to anybody: tap your own face, or add yourself, and you are on the run.
  import { onMount, tick, untrack } from 'svelte'
  import type { World } from '../data'
  import { board, reveal, sameName } from '../people'
  import type { Planned, Run } from '../types'
  import { failed, merged, sure, tap, unsaved } from '../upload/coming.svelte'
  import { Gate } from '../upload/gate.svelte'
  import { flush, post, wording } from '../upload/outbox.svelte'
  import PersonForm from '../upload/PersonForm.svelte'
  import Unlock from '../upload/Unlock.svelte'
  import Portrait from './Portrait.svelte'
  let { world, run, plan, only, adding = $bindable(false) }: { world: World; run: Run; plan: Planned; /** The people this invite names. */ only?: string[]; /** Somebody is filling in the form. */ adding?: boolean } = $props()
  // svelte-ignore state_referenced_locally
  const gate = new Gate(world)
  /** Only those who said so themselves have a tick. Anybody else on the run was put there. */
  const names = $derived(merged(run.id, plan.guests ?? [])), yes = $derived(sure(run.id, plan)), has = (n: string) => yes.some(x => sameName(x, n))
  let extra = $state<string[]>([]), plus = $state<HTMLElement>(), box = $state<HTMLElement>()
  const faces = $derived(board(world.log, world.run).filter(f => !f.host)), all = $derived(only ? only.map(n => faces.find(f => sameName(f.name, n)) ?? { name: n, photo: undefined }) : [...faces, ...[...names, ...extra].filter((n, i, l) => !faces.some(f => sameName(f.name, n)) && l.findIndex(x => sameName(x, n)) === i).map(name => ({ name, photo: undefined }))])
  /** The face ticked here last. Tapping another means that one was a slip. */
  let mine = '', invited = false
  function face(n: string) { if (mine && !sameName(mine, n) && has(mine)) put(mine, false, invited); pick(n) }
  /** `back`: a slip leaves somebody who had been invited as they were. */
  function put(n: string, on: boolean, back = false) {
    if (on) invited = names.some(x => sameName(x, n))
    tap(run.id, undefined, n, on ? 'yes' : back ? 'asked' : false, true, { day: plan.date }); mine = on ? n : ''; flush()
    setTimeout(() => { if (unsaved(run.id)) post.late = true }, 4000)
  }
  /** Someone may have put you on it already, so the first tap on your own face never takes you off. */
  function pick(n: string) {
    const off = sameName(me.name, n) && has(n)
    am(off ? '' : n); if (off !== has(n)) { if (failed[run.id]) again(); return }
    put(n, !off, off && sameName(mine, n) && invited)
  }
  function again() { delete failed[run.id]; flush() }
  function added(n: string) { extra = [...extra, n]; closed(); if (!has(n)) face(n); else am(n) }
  function closed() { adding = false; plus?.focus({ preventScroll: true }) }
  async function fresh() { adding = true; await tick(); if (box) reveal(box) }
  onMount(() => gate.warm())
  $effect(() => { if (post.shut && unsaved(run.id)) untrack(() => gate.ready(() => { flush() })) })
</script>
<section bind:this={box}>
  <h2>Who are you?</h2>
  <div class="people">
    {#each all as f (f.name)}{@const on = has(f.name)}
      <button type="button" class="tile" aria-pressed={on} onclick={() => face(f.name)}><span class="pic"><Portrait name={f.name} photo={f.photo} />{#if on}<i class={{ going: unsaved(run.id, f.name) && !failed[run.id] && !post.late }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" /></svg></i>{/if}</span><b>{f.name}</b></button>
    {/each}
    {#if !only}<button type="button" class="tile" bind:this={plus} aria-label="Add yourself" aria-expanded={adding} onclick={fresh}><Portrait name="+" /><b>New</b></button>{/if}
  </div>
  {#if gate.view === 'locked' && gate.vault}<Unlock vault={gate.vault} notice={gate.notice} onopen={gate.unlocked} oncancel={() => gate.view = 'open'} />
  {:else if adding}<PersonForm {world} mails onsaved={added} onoff={added} onclose={closed} />
  {:else}<a class="btn plain" href="#/run/{encodeURIComponent(run.id)}">See the run</a>{/if}
  {#if failed[run.id] || gate.error}<p role="alert">{failed[run.id] || gate.error}</p><button type="button" class="btn" onclick={again}>Try again</button>
  {:else if post.late && unsaved(run.id)}<p role="status">{wording()}</p>{/if}
</section>
<style>
  section { display: grid; gap: 1.2rem; padding: 1.5rem .4rem .4rem } h2 { font-size: 1.6rem; letter-spacing: -.02em; line-height: 1.1; font-weight: 640 } p { font-weight: 500 } [role='alert'] { color: var(--signal) }
  .people { display: grid; grid-template-columns: repeat(auto-fill, minmax(68px, 1fr)); gap: 1rem .8rem }
  .tile { display: grid; align-content: start; justify-items: center; gap: .35rem; min-width: 0; padding: 0; border: 0; border-radius: 18px; background: none; color: inherit; line-height: 1.2; text-align: center; cursor: pointer; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none } .tile > :global(.portrait) { width: 68px }
  .tile b { max-width: 100%; overflow: hidden; text-overflow: ellipsis; font-size: 1rem; font-weight: 500; white-space: nowrap }
  .pic { display: block; position: relative; width: 68px; transition: scale .3s var(--spring) } button:active > .pic { scale: .94 }
  i { position: absolute; right: -3px; bottom: -2px; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--ink); box-shadow: 0 0 0 3px var(--page); animation: pop .3s var(--spring) } @keyframes pop { from { scale: 0 } }
  svg { width: 17px; fill: none; stroke: var(--page); stroke-width: 3.2; stroke-linecap: round; stroke-linejoin: round } .going svg { animation: going .6s ease-in-out infinite alternate } @keyframes going { to { opacity: .2 } }
  .btn { min-height: 52px }
</style>
