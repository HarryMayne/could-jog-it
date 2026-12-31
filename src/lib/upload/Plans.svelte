<script lang="ts">
  // The date one run is planned for: set it, change it or take it away.
  import type { Run } from '../types'
  import type { PhotoRepo } from './github'
  import { setPlan, type RawLog } from './log'
  import { say, today } from './names'
  let { repo, run, was, onsaved, onproblem, onclose }: { repo: PhotoRepo; run: Run; was: string; onsaved: (r: RawLog) => void; onproblem: (e: unknown) => void; onclose: () => void } = $props()
  // svelte-ignore state_referenced_locally
  let date = $state(was), busy = $state(false), error = $state('')
  async function put(d: string | null) {
    if (busy) return
    busy = true; error = ''
    try {
      onsaved(await repo.commit({ message: `${d ? 'Plan' : 'Clear plan for'} ${run.id}${d ? ` on ${d}` : ''}`, plan: raw => setPlan(raw, run.id, d) }))
      onclose()
    } catch (e) { error = say(e); onproblem(e) } finally { busy = false }
  }
  function submit(e: SubmitEvent) { e.preventDefault(); if (date) put(date); else error = 'Choose a date.' }
</script>
<form onsubmit={submit}>
  <label class="field"><span>Date</span><input type="date" bind:value={date} min={today()} /></label>
  <p class="problem" role="alert">{error}</p>
  <div class="row">
    <button class="btn" disabled={busy}>{busy ? 'Saving' : 'Save'}</button>
    {#if was}<button type="button" class="btn plain" disabled={busy} onclick={() => put(null)}>Remove</button>{/if}
    <button type="button" class="btn plain" onclick={onclose}>Cancel</button>
  </div>
</form>
