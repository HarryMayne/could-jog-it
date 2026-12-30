<script lang="ts">
  import type { World } from '../data'
  import type { Log } from '../types'
  import type { PhotoRepo } from './github'
  import { setPlan, type RawLog } from './log'
  import RunPicker from './RunPicker.svelte'
  import { lineColor, niceDate, runName, say, today } from './names'
  let { world, log, repo, onsaved, onproblem }: { world: World; log: Log; repo: PhotoRepo; onsaved: (r: RawLog) => void; onproblem: (e: unknown) => void } = $props()
  let runId = $state(''), date = $state(''), busy = $state(false), error = $state(''), said = $state('')
  const planned = $derived([...log.planned].sort((a, b) => a.date.localeCompare(b.date)))
  async function put(id: string, d: string | null) {
    if (busy) return
    busy = true; error = said = ''
    try {
      onsaved(await repo.commit({ message: `${d ? 'Plan' : 'Clear plan for'} ${id}${d ? ` on ${d}` : ''}`, plan: raw => setPlan(raw, id, d) }))
      said = d ? `${runName(world, id)} is planned for ${niceDate(d)}. It can take up to five minutes to show for everyone else.` : `${runName(world, id)} is no longer planned.`
      if (d) { runId = ''; date = '' }
    } catch (e) { error = say(e); onproblem(e) } finally { busy = false }
  }
  function submit(e: SubmitEvent) {
    e.preventDefault()
    if (!runId) error = 'Choose a run first.'; else if (!date) error = 'Choose a date.'; else put(runId, date)
  }
</script>
<form onsubmit={submit}>
  <p>The site shows the run and the date, nothing else. Keep meeting points and times to messages.</p>
  <RunPicker {world} {log} bind:value={runId} />
  <label class="field">Date <input type="date" bind:value={date} min={today()} /></label>
  <p class="problem" role="alert">{error}</p>
  <p role="status">{said}</p>
  <button class="main" disabled={busy}>{busy ? 'Saving' : 'Save the plan'}</button>
</form>
<h2>Planned so far</h2>
{#each planned as p (p.runId + p.date)}
  <div class="row" style:--line={lineColor(world.line.get(world.run.get(p.runId)!.line))}>
    <span><b>{runName(world, p.runId)}</b><br />{niceDate(p.date)}</span>
    <button class="quiet" disabled={busy} onclick={() => put(p.runId, null)} aria-label={`Clear the plan for ${runName(world, p.runId)}`}>Clear</button>
  </div>
{:else}<p>Nothing is planned.</p>{/each}
<style>
  h2 { margin-top: 2.5rem; margin-bottom: .8rem; font-size: 1.3rem }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: .6rem 0 .6rem .9rem; border-left: 8px solid var(--line); margin-bottom: .6rem }
</style>
