<script lang="ts">
  import type { World } from '../data'
  import { board, invitation, sameName, type Face } from '../people'
  import type { Run } from '../types'
  import PersonForm from '../upload/PersonForm.svelte'
  import Faces from './Faces.svelte'
  import { share, stName } from './helpers'
  let { world, run, start = false }: { world: World; run: Run; start?: boolean } = $props()
  // svelte-ignore state_referenced_locally
  let open = $state(start), names = $state<string[]>([]), extra = $state<string[]>([]), adding = $state(false), part = $state(false), from = $state(0), said = $state('')
  // svelte-ignore state_referenced_locally
  let to = $state(run.stations.length - 1)
  const known = $derived(board(world.log, world.run).filter(f => !f.host))
  // Someone who could not be saved to the board can still be invited this once.
  const faces = $derived([...known, ...extra.filter(n => !known.some(f => sameName(f.name, n))).map((name): Face => ({ id: name, name, did: [], saved: false }))])
  const toggle = (name: string) => { said = ''; names = names.some(n => sameName(n, name)) ? names.filter(n => !sameName(n, name)) : [...names, name] }
  function added(name: string) { extra = [...extra, name]; adding = false; if (!names.some(n => sameName(n, name))) toggle(name) }
  async function send() { const r = await share(part ? invitation(world, run, names, from, to) : invitation(world, run, names)); said = r === 'copied' ? 'Copied' : r === 'failed' ? 'Could not copy' : '' }
</script>
{#snippet stops(not: number)}{#each run.stations as id, i}<option value={i} disabled={i === not}>{stName(world, id)}</option>{/each}{/snippet}
{#if !open}<button class="btn plain" onclick={() => open = true}>Invite someone</button>
{:else}
  <div class="invite">
    <Faces {faces} picked={names} onpick={f => toggle(f.name)} onnew={() => adding = true} />
    {#if adding}<PersonForm {world} onsaved={added} onoff={added} onclose={() => adding = false} />
    {:else}
      {#if part}<div class="part"><select aria-label="Joins at" bind:value={from} onchange={() => said = ''}>{@render stops(to)}</select><select aria-label="Leaves at" bind:value={to} onchange={() => said = ''}>{@render stops(from)}</select></div>{/if}
      <div class="row"><button class="btn" aria-live="polite" onclick={send}>{said || 'Share invite'}</button>{#if !part && run.stations.length > 2}<button class="link" onclick={() => part = true}>Only part of the run</button>{/if}</div>
    {/if}
  </div>
{/if}
<style>
  .invite { flex: 1 1 100%; display: grid; gap: 1.1rem; min-width: 0; margin-top: .6rem }
  .part { display: grid; grid-template-columns: 1fr 1fr; gap: 3px }
  select { width: 100%; min-width: 0; min-height: 52px; padding: 0 1.1rem; border: 0; border-right: .8rem solid transparent; border-radius: 26px 8px 8px 26px; background: var(--soft); color: var(--ink); font-size: 1.0625rem } select + select { border-radius: 8px 26px 26px 8px }
  .link { min-height: 48px; padding: 0 .6rem; border: 0; background: none; cursor: pointer }
</style>
