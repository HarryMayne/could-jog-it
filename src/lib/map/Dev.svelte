<!-- Options: view, run, station, at, part, plan, anim, it/ir/ib/il (insets), all, static, demo. -->
<script lang="ts">
  import { loadWorld, type World } from '../data'
  import { progress } from '../progress'
  import type { Log } from '../types'
  import TubeMap from './TubeMap.svelte'
  const q = new URLSearchParams(location.search)
  let view = $state<any>(q.get('view') ?? 'diagram'), world = $state.raw<World>(), sel = $state(q.get('run')), stn = $state(q.get('station')), at = $state<number | null>(q.has('at') ? +q.get('at')! : null), last = $state('')
  loadWorld().then(w => { if (q.has('all')) w.log = { version: 1, planned: [], entries: w.net.runs.map(r => ({ id: r.id, runId: r.id, date: '2027-01-01', done: [[0, r.stations.length - 1]], guests: [], photos: [] })) } as Log; world = w })
  const inset = { top: +(q.get('it') ?? 0), right: +(q.get('ir') ?? 0), bottom: +(q.get('ib') ?? 0), left: +(q.get('il') ?? 0) }
  Object.assign(window, { setView: (v: string) => view = v, setRun: (v: string | null) => sel = v, setAt: (v: number | null) => at = v, last: () => last })
</script>
{#if world}<TubeMap {world} progress={progress(world.net, world.log)} bind:view selectedRun={sel} selectedStation={stn} {at} part={q.has('part') ? q.get('part')!.split(',').map(Number) as [number, number] : null} {inset} planned={(q.get('plan') ?? '').split(',').filter(Boolean)} animateRun={q.get('anim')} interactive={!q.has('static')} onrun={r => last = 'run ' + r} onstation={s => last = 'station ' + s} />{/if}
