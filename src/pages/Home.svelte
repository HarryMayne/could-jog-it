<script lang="ts" module>
  import type { Stop } from '../lib/ui/Sheet.svelte'
  // Kept here, not in the page: the big route map replaces the page, and Close brings it back.
  type Spot = { top: number; picked: string | null; /** The member whose tile is open. */ person: string | null; trail: string[]; /** How many runs were marked then. */ marked: number }
  let trail = $state.raw<string[]>([]), view = $state<'diagram' | 'geographic'>('diagram'), left: Stop = 'half'
  // By address, for Close, and by step of the history, for Back: the same page can be in it twice.
  const spots = new Map<string, Spot>(), steps = new Map<string, Spot>()
</script>
<script lang="ts">
  import '../lib/ui/ui.css'
  import { tick, untrack } from 'svelte'
  import { SITE } from '../lib/config'
  import type { World } from '../lib/data'
  import { logs } from '../lib/logs.svelte'
  import { progress } from '../lib/progress'
  import { came, go, leave } from '../lib/router.svelte'
  import DemoBar from '../lib/ui/DemoBar.svelte'
  import Front from '../lib/ui/Front.svelte'
  import { hold } from '../lib/ui/hold'
  import Guests from '../lib/ui/Guests.svelte'
  import { runName } from '../lib/ui/helpers'
  import TubeMap from '../lib/map/TubeMap.svelte'
  import NoLog from '../lib/ui/NoLog.svelte'
  import RunPanel from '../lib/ui/RunPanel.svelte'
  import RunsList from '../lib/ui/RunsList.svelte'
  import Top from '../lib/ui/Top.svelte'
  import Sheet, { type Inset } from '../lib/ui/Sheet.svelte'
  import StationPanel from '../lib/ui/StationPanel.svelte'
  let { world, page = '', id = '', query }: { world: World; page?: string; id?: string; query: URLSearchParams } = $props()
  const p = $derived(progress(world.net, world.log, world.routes))
  const run = $derived(page === 'run' ? world.run.get(id) : undefined), station = $derived(page === 'station' ? world.station.get(id) : undefined)
  const planned = $derived([...new Set(world.log.planned.map(x => x.runId).filter(r => world.run.has(r) && !p.runsDone.has(r)))])
  const address = (page: string, id: string) => `#/${page}${id && '/' + encodeURIComponent(id)}`, kind = (a: string) => a.split('/')[1], deep = (a: string) => kind(a) === 'run' || kind(a) === 'station'
  const reopened = untrack(() => came.again && steps.get(came.step!) || (came.from?.startsWith('#/route/') ? spots.get(address(page, id)) : undefined))
  let stop = $state<Stop>(reopened ? left : 'half'), inset = $state<Inset>(), scroller = $state<HTMLElement>(), picked = $state<string | null>(reopened?.picked ?? null), person = $state<string | null>(reopened?.person ?? null)
  // Close goes back to wherever this was opened from, at the same place and with the same run open.
  const back = $derived(trail.at(-1) ?? '#/')
  let key: string | undefined, step: string | undefined, typed = false
  const put = (top: number) => { const s = { top, picked, person, trail, marked: world.log.entries.length }; spots.set(key!, s); if (step) steps.set(step, s) }
  const keep = () => { if (key !== undefined) put(scroller?.scrollTop ?? 0) }
  // Settled before the new page is drawn, so a list comes back with its run already open.
  $effect.pre(() => {
    const k = address(page, id); if (k === key) { step = came.step; return }
    untrack(() => {
      const was = key; if (was !== undefined) keep(); key = k; step = came.step
      if (!deep(k)) trail = []
      if (was === undefined) return put(reopened?.top ?? 0)
      const closed = k === trail.at(-1) || deep(was) && !deep(k), spot = came.again && steps.get(step!) || (closed ? spots.get(k) : undefined)
      // Home is a different page once a run is marked: its count and new selfies are at the top.
      const top = spot && (k !== '#/' || spot.marked === world.log.entries.length) ? spot.top : 0
      typed = matchMedia('(hover: hover)').matches && !!document.activeElement?.matches(':focus-visible')
      // Hopping between runs, or between stations, on the map is one step. Coming round to a page again drops the loop.
      if (deep(k)) { const on = kind(was) === kind(k) ? trail : [...trail, was], i = on.indexOf(k); trail = i < 0 ? on : on.slice(0, i) }
      // A run left by a tab and come back to still closes to where it was opened from.
      if (came.again && spot && deep(k) && !deep(was)) trail = spot.trail
      // Closing a run closes it in the list as well, so the map goes back to where it was.
      picked = spot?.picked && address('run', spot.picked) !== was ? spot.picked : null
      person = spot?.person ?? null
      put(top)
      if (stop === 'peek') stop = 'half'
      tick().then(() => { restore(top); if (closed && typed) refocus(was); else if (deep(k)) scroller?.querySelector('h1')?.focus({ preventScroll: true }) })
    })
  })
  $effect(() => { if (reopened) untrack(() => restore(reopened.top)) })
  $effect(() => { left = stop })
  $effect(() => { const el = scroller; el?.addEventListener('scroll', keep, { passive: true }); return () => el?.removeEventListener('scroll', keep) })
  $effect(() => { void picked; void person; untrack(() => put(spots.get(key!)!.top)) })
  /** Some of a page arrives late, such as its map, so a place far down may take a moment to exist. */
  function restore(top: number) {
    const el = scroller, k = key, until = performance.now() + 1500, stop = new AbortController()
    for (const e of ['touchstart', 'wheel', 'keydown', 'pointerdown', 'click']) addEventListener(e, () => stop.abort(), { passive: true, signal: stop.signal })
    if (!el) return
    // What arrives above it must not push it down: the browser's own hold is let go until all is there.
    el.style.overflowAnchor = 'none'; stop.signal.addEventListener('abort', () => { el.style.overflowAnchor = '' })
    const step = () => { if (stop.signal.aborted || !el.isConnected || key !== k) return stop.abort(); if (Math.abs(el.scrollTop - top) > 1) el.scrollTo(0, top); if (top && performance.now() < until) requestAnimationFrame(step); else stop.abort() }
    step()
  }
  /** Closed by keyboard: on to the link that opened it, or its row in the list. */
  function refocus(was: string) {
    const all = (q: string) => [...scroller?.querySelectorAll<HTMLElement>(q) ?? []], order = p.place.get(world.net.runs.find(r => address('run', r.id) === was)?.id ?? '')
    const to = all(`a[href="${was}"]`)[0] ?? all('.item > button').find(b => order && b.querySelector('.key')?.textContent?.match(/\d+/)?.[0] === `${order}`) ?? all('h1')[0]
    to?.focus({ preventScroll: true })
  }
  // Close steps back through the browser's history when it can, so its Back button does not open the same thing again.
  const closing = (e: MouseEvent) => { if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !(run || station)) return; if ((e.target as Element).closest('a')?.getAttribute('href') === back) { e.preventDefault(); leave(back) } }
  /** Choosing somebody can add a line further up. */
  const steadily = (e: MouseEvent) => { const el = (e.target as Element).closest('.people [aria-pressed]'); if (el) hold(el) }
  const still = () => { if (scrollY) scrollTo(0, 0) }
  $effect(still)
  const esc = (e: KeyboardEvent) => { if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return; if (run || station) leave(back); else picked = null }
</script>
<!-- The page runs on under Safari's toolbar, so it is a little taller than the screen. It must never scroll itself. -->
<svelte:window onkeydown={esc} onscroll={still} />
<svelte:head><title>{run ? `${runName(world, run)}, ${SITE.name}` : station ? `${station.name}, ${SITE.name}` : SITE.name}</title></svelte:head>
<div class="app">
  <DemoBar />
  <div class="stage">
    <Sheet bind:stop bind:inset bind:scroller label={SITE.name}>
      {#snippet top()}<Top at={page} onagain={() => { picked = null; if (stop === 'peek') stop = 'half'; scroller?.scrollTo(0, 0) }} />{/snippet}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="pad" onclickcapture={e => { closing(e); steadily(e) }}>
        {#if logs.at !== 'ready'}<NoLog />
        {:else if run}{#key run.id}<RunPanel {world} progress={p} {run} {back} inviting={query.has('invite')} />{/key}
        {:else if station}{#key station.id}<StationPanel {world} progress={p} {station} {back} bind:picked />{/key}
        {:else if page === 'runs'}<RunsList {world} progress={p} bind:picked />
        {:else if page === 'members'}<Guests {world} progress={p} bind:open={person} />
        {:else if page}<h1 tabindex="-1">That link does not match a run or a station</h1><p class="row"><a class="btn" href="#/">See the map</a></p>
        {:else}<Front {world} progress={p} />{/if}
      </div>
    </Sheet>
    <div class="map"><TubeMap {world} progress={p} bind:view selectedRun={run?.id ?? picked} selectedStation={station?.id ?? null} {planned} {inset} onrun={(r: string) => go(`/run/${r}`)} onstation={(s: string) => go(`/station/${s}`)} /></div>
    <div class="views" role="group" aria-label="Map style"><button aria-pressed={view === 'diagram'} onclick={() => view = 'diagram'}>Diagram</button><button aria-pressed={view === 'geographic'} onclick={() => view = 'geographic'}>Real map</button><i></i></div>
  </div>
</div>
<style>
  /* Not fixed: Safari cuts fixed things off above its toolbar and paints the rest a flat colour. Pinching belongs to the map alone, or a page zoomed from the sheet cannot be zoomed back; Safari ignores touch-action for this, so map/engine.ts stops it there. */
  .app { position: absolute; inset: 0 0 auto; height: calc(100dvh + var(--under)); padding-bottom: var(--under); display: flex; flex-direction: column; overflow: clip; touch-action: pan-x pan-y }
  .stage { position: relative; flex: 1; min-height: 0 } .map { position: absolute; inset: 0; z-index: 0; overflow: clip }
  .pad { padding: .2rem 1rem 1.2rem } .pad > h1 { margin: 2rem 0 1.2rem; font-size: 2rem }
  .views { position: absolute; z-index: 1; top: 16px; right: 16px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: calc(100% - 20px); padding: 4px; border-radius: 99px; background: var(--page); box-shadow: 0 2px 14px rgb(18 19 23 / .17) }
  .views button { position: relative; z-index: 1; min-height: 44px; padding: 0 min(1.2rem, 5.5vw); border: 0; border-radius: 99px; background: none; font-weight: 600; line-height: 1.1; cursor: pointer; transition: color .3s } .views button[aria-pressed=true] { color: var(--page) }
  .views i { position: absolute; inset: 4px 50% 4px 4px; border-radius: 99px; background: var(--ink); transition: translate .55s var(--spring) } .views button:nth-child(2)[aria-pressed=true] ~ i { translate: 100% }
  @media (min-width: 760px) { .pad { padding-bottom: 1rem } .views { background: light-dark(var(--page), var(--soft)) } }
  @media (max-width: 759px) { .pad { padding-inline: .8rem } .views { top: 10px; right: 10px } }
</style>
