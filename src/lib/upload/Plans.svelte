<script lang="ts">
  import type { World } from '../data'
  import type { Log } from '../types'
  import type { PhotoRepo } from './github'
  import { setPlan, type RawLog } from './log'
  import RunPicker from './RunPicker.svelte'
  import { lineStyle } from '../ui/helpers'
  import { niceDate, runName, say, today } from './names'
  let { world, log, repo, onsaved, onproblem }: { world: World; log: Log; repo: PhotoRepo; onsaved: (r: RawLog) => void; onproblem: (e: unknown) => void } = $props()
  let runId = $state(''), date = $state(''), busy = $state(false), error = $state(''), said = $state('')
  const planned = $derived([...log.planned].sort((a, b) => a.date.localeCompare(b.date)))
  async function put(id: string, d: string | null) {
    if (busy) return
    busy = true; error = said = ''
    try {
      onsaved(await repo.commit({ message: `${d ? 'Plan' : 'Clear plan for'} ${id}${d ? ` on ${d}` : ''}`, plan: raw => setPlan(raw, id, d) }))
      said = d ? `${runName(world, id)} is planned for ${niceDate(d)}. Everyone else will see it within five minutes.` : `${runName(world, id)} is no longer planned.`
      if (d) { runId = ''; date = '' }
    } catch (e) { error = say(e); onproblem(e) } finally { busy = false }
  }
  function submit(e: SubmitEvent) {
    e.preventDefault()
    if (!runId) error = 'Choose a run first.'; else if (!date) error = 'Choose a date.'; else put(runId, date)
  }
</script>
<form onsubmit={submit}>
  <RunPicker {world} {log} bind:value={runId} />
  <label class="field"><span>Date</span><input type="date" bind:value={date} min={today()} /></label>
  <p class="problem" role="alert">{error}</p>
  <button class="btn full" disabled={busy}>{busy ? 'Saving' : 'Save the plan'}</button>
  <p role="status">{said}</p>
</form>
{#if planned.length}
  <h2>Planned</h2>
  <div class="joined">{#each planned as p (p.runId + p.date)}
    <div class="plan on-line" style={lineStyle(world.line.get(world.run.get(p.runId)!.line)!)}>
      <span><b>{runName(world, p.runId)}</b><br />{niceDate(p.date)}</span>
      <button class="btn plain" disabled={busy} onclick={() => put(p.runId, null)} aria-label={`Clear the plan for ${runName(world, p.runId)}`}>Clear</button>
    </div>{/each}</div>
{/if}
<style>
  [role='status']:empty { display: none }
  .plan { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: .8rem .8rem .8rem 1.2rem; background: var(--line); color: var(--on-line); line-height: 1.25 }
  .joined { margin-bottom: 2rem }
</style>
