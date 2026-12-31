<script lang="ts">
  // In place of anything that counts, until the log is here.
  import { logs } from '../logs.svelte'
  let tried = $state(false)
  $effect(() => { if (logs.at === 'lost') tried = true })
</script>
<div role="status">
  <h1 tabindex="-1">{tried || logs.at === 'lost' ? 'The runs did not load' : 'Loading the runs'}</h1>
  {#if tried || logs.at === 'lost'}<button class="btn" disabled={logs.at === 'loading'} onclick={() => logs.again()}>{logs.at === 'loading' ? 'Loading' : 'Try again'}</button>{/if}
</div>
<style>
  h1 { margin: 1.1rem 0 1.4rem; font-size: clamp(2.1rem, 9.2vw, 2.7rem); line-height: 1.06; letter-spacing: -.03em; font-weight: 680 } h1:focus { outline: none }
  .btn { width: 100%; margin-bottom: 1rem }
</style>
