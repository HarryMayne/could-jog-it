<script lang="ts">
  import type { World } from '../data'
  import type { Run } from '../types'
  import { cleanName, lineName, share, stName, stretch } from './helpers'
  let { world, run, start = false }: { world: World; run: Run; start?: boolean } = $props()
  // svelte-ignore state_referenced_locally
  let open = $state(start), name = $state(''), from = $state(0), said = $state(''), field: HTMLInputElement | undefined = $state()
  // svelte-ignore state_referenced_locally
  let to = $state(run.stations.length - 1)
  const who = $derived(cleanName(name)), a = $derived(Math.min(from, to)), b = $derived(Math.max(from, to))
  const url = $derived(`${location.origin}${location.pathname}${location.search}#/join/${encodeURIComponent(run.id)}?${new URLSearchParams({ ...(who && { name: who }), from: String(a), to: String(b) })}`)
  const text = $derived(`${who ? who + ', come' : 'Come'} and run a bit of the ${lineName(world.line.get(run.line)!)} with us, ${stretch(world, run, a, b)}.`)
  const canShare = 'share' in navigator
  async function copy() { try { await navigator.clipboard.writeText(url); said = 'Link copied' } catch { said = 'Could not copy. Select the link below instead.' } }
  async function send() { const r = await share({ title: 'Could Jog It', text, url }); said = r === 'copied' ? 'Message and link copied' : r === 'failed' ? 'Could not share. Select the link below instead.' : '' }
  $effect(() => { if (open) field?.focus() })
  $effect(() => { void url; said = '' })
</script>
{#if !open}<button class="btn plain" onclick={() => open = true}>Invite someone</button>
{:else}
  <div class="box">
    <h2>Invite someone</h2>
    <label class="field"><span>Their first name</span><input bind:this={field} bind:value={name} maxlength="40" autocomplete="off" /></label>
    <div class="two">
      <label class="field"><span>Joins at</span><select bind:value={from}>{#each run.stations as id, i}<option value={i}>{stName(world, id)}</option>{/each}</select></label>
      <label class="field"><span>Leaves at</span><select bind:value={to}>{#each run.stations as id, i}<option value={i}>{stName(world, id)}</option>{/each}</select></label>
    </div>
    {#if a === b}<p class="msg">Pick two different stations.</p>{:else}
      <div class="row">{#if canShare}<button class="btn" onclick={send}>Share link</button>{/if}<button class="btn" class:plain={canShare} onclick={copy}>Copy link</button><a class="link tap" href={url.slice(url.indexOf('#'))}>See the invite</a></div>
      <p class="msg" role="status">{said}</p>
      <label class="field"><span>The link</span><input readonly value={url} onfocus={e => e.currentTarget.select()} /></label>
    {/if}
  </div>
{/if}
<style>
  .box { --line: var(--page); --on-line: var(--ink); flex: 1 1 100%; display: grid; gap: .9rem; padding: 1.3rem; background: var(--page); color: var(--ink); border-radius: 24px } h2 { font-size: 1.4rem }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: .7rem } .msg { margin: 0 } .msg:empty { display: none }
</style>
