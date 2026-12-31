<script lang="ts">
  // The date one run is planned for: set it, change it or take it away.
  import type { Run } from '../types'
  import type { PhotoRepo } from './github'
  import { forgetTaps, tapsFor } from './coming.svelte'
  import { fullYear, planProblem } from './form'
  import { setPlan, withTaps, type RawLog } from './log'
  import { say, today } from './names'
  import { seen } from './Unlock.svelte'
  let { repo, begin, waiting, off, run, was, onsaved, onproblem, onclose }: { repo?: PhotoRepo; begin: (then: () => void) => void; waiting: string; off: string; run: Run; was: string; onsaved: (r: RawLog) => void; onproblem: (e: unknown) => void; onclose: () => void } = $props()
  // svelte-ignore state_referenced_locally
  let date = $state(was), busy = $state(false), error = $state('')
  const put = (d: string | null) => { if (!busy && !waiting) begin(() => send(d)) }
  async function send(d: string | null) {
    if (busy || !repo) return
    busy = true; error = ''
    // Whoever was ticked before there was a date comes along.
    const taps = tapsFor(run.id)
    try {
      const saved = await repo.commit({ message: `${d ? 'Plan' : 'Clear plan for'} ${run.id}${d ? ` on ${d}` : ''}`, plan: raw => { const was = raw.planned.find(p => p?.runId === run.id)?.guests; return setPlan(raw, run.id, d, withTaps(Array.isArray(was) ? was : [], taps), taps) } })
      if (d) forgetTaps(run.id)     // first, or they would be sent again
      onsaved(saved)
      onclose()
    } catch (e) { error = say(e); onproblem(e) } finally { busy = false }
  }
  function submit(e: SubmitEvent) { e.preventDefault(); date = fullYear(date); error = planProblem(date, today()); if (!error) put(date) }
</script>
<form novalidate onsubmit={submit}>
  <label class="field"><span>Date</span><input type="date" bind:value={date} min={today()} max="9999-12-31" onblur={() => date = fullYear(date)} /></label>
  <div class="acts">
    <button class="btn" disabled={busy || !!waiting}>{busy || waiting ? 'Saving' : 'Save'}</button>
    <button type="button" class="btn plain" disabled={busy} onclick={onclose}>Cancel</button>
    {#if was}<button type="button" class="btn plain" disabled={busy} onclick={() => put(null)}>Remove</button>{/if}
  </div>
  {#if error || off}<p class="problem" role="alert" {@attach seen}>{error || off}</p>{/if}
</form>
