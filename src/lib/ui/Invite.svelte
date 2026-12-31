<script lang="ts">
  import type { World } from '../data'
  import type { Run } from '../types'
  import { cleanName, isWhole, share, stName, stretch } from './helpers'
  let { world, run, start = false }: { world: World; run: Run; start?: boolean } = $props()
  // svelte-ignore state_referenced_locally
  let open = $state(start), name = $state(''), part = $state(false), from = $state(0), said = $state(''), field: HTMLInputElement | undefined = $state()
  // svelte-ignore state_referenced_locally
  let to = $state(run.stations.length - 1)
  const who = $derived(cleanName(name)), a = $derived(Math.min(from, to)), b = $derived(Math.max(from, to))
  const q = $derived(new URLSearchParams({ ...(who ? { name: who } : {}), ...(part && !isWhole(run, a, b) ? { from: String(a), to: String(b) } : {}) }).toString())
  const url = $derived(`${location.origin}${location.pathname}${location.search}#/join/${encodeURIComponent(run.id)}${q && '?' + q}`)
  const text = $derived(`${who ? who + ', come' : 'Come'} and run ${part ? stretch(world, run, a, b) : stretch(world, run, 0, run.stations.length - 1)} with us.`)
  async function send(e: SubmitEvent) { e.preventDefault(); const r = await share({ title: 'Could Jog It', text, url }); said = r === 'copied' ? 'Copied' : r === 'failed' ? 'Could not copy' : '' }
  $effect(() => { if (open) field?.focus({ preventScroll: true }) })
  $effect(() => { void url; said = '' })
</script>
{#snippet stops(not: number)}{#each run.stations as id, i}<option value={i} disabled={i === not}>{stName(world, id)}</option>{/each}{/snippet}
{#if !open}<button class="btn plain" onclick={() => open = true}>Invite someone</button>
{:else}
  <form onsubmit={send}>
    <input bind:this={field} bind:value={name} aria-label="Their first name" placeholder="First name" maxlength="40" autocomplete="off" enterkeyhint="send" />
    <button class="btn" aria-live="polite">{said || 'Share link'}</button>
    {#if part}
      <select aria-label="Joins at" bind:value={from}>{@render stops(to)}</select>
      <select aria-label="Leaves at" bind:value={to}>{@render stops(from)}</select>
    {:else if run.stations.length > 2}<button type="button" class="link" onclick={() => part = true}>Only part of the run</button>{/if}
  </form>
{/if}
<style>
  form { flex: 1 1 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 3px }
  input, select { width: 100%; min-width: 0; min-height: 52px; padding: 0 1.2rem; border: 0; border-radius: 8px; background: var(--soft); color: var(--ink); font-size: 1.0625rem }
  input { border-radius: 26px 8px 8px 26px } form .btn { border-radius: 8px 26px 26px 8px }
  select { border-right: .8rem solid transparent } select:nth-of-type(1) { border-radius: 8px 8px 8px 26px } select:nth-of-type(2) { border-radius: 8px 8px 26px 8px }
  form:has(select) input { border-radius: 26px 8px 8px 8px } form:has(select) .btn { border-radius: 8px 26px 8px 8px }
  ::placeholder { color: var(--muted); opacity: 1 }
  .link { grid-column: 1 / -1; justify-self: start; min-height: 48px; padding: 0 1.2rem; border: 0; background: none; cursor: pointer }
</style>
