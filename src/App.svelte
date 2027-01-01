<script lang="ts">
  import './lib/ui/ui.css'
  import { loadWorld } from './lib/data'
  import type { Log } from './lib/types'
  import { calm, keepUp } from './lib/upload/outbox.svelte'
  import { came, leave, route } from './lib/router.svelte'
  import Home from './pages/Home.svelte'
  const pages: Record<string, () => Promise<any>> = {
    join: () => import('./pages/Join.svelte'), add: () => import('./pages/Add.svelte'),
    poster: () => import('./pages/Poster.svelte'),
    route: () => import('./pages/Route.svelte'),
  }
  // A photo or a card was open when the page was reloaded: its step back would do nothing.
  if (history.state?.viewer || history.state?.card) history.back()
  // Marking a run done, or a newer log arriving, replaces `world.log`, and every page follows.
  function start() {
    let newer: Log | undefined, set = (l: Log) => { newer = l }
    return loadWorld(l => set(l)).then(async w => { set = await keepUp(w, () => newer ?? w.log); return w })
  }
  const first = start(); let world = $state.raw(first), tries = $state(0), lost = false
  const page = $derived(route.current.page), load = $derived(pages[page])
  const got = $derived.by(() => { void tries; const p = load?.(); lost = false; p?.catch(() => { lost = true }); return p })
  first.catch(() => { lost = true })
  /** Some browsers remember that a part of the site did not load, and only a reload gets past that. */
  async function again(asked = true) {
    if (!lost) return
    lost = false
    const w = await world.catch(() => null)
    if (!w) { world = start(); world.catch(() => { lost = true }); return }
    const at = page
    if (await load?.().then(() => true, () => false)) { if (page === at) tries++; return }
    lost = true
    if (asked && page === at && await fetch('index.html', { cache: 'no-store' }).then(r => r.ok, () => false)) location.reload()
  }
  /** A page left open keeps its old code, which can undo what newer pages save. Back after five minutes, it gets what has been published since, unless something on it is unsaved. */
  let away = 0
  const bare = () => calm() && !history.state?.viewer && !history.state?.card && ![...document.querySelectorAll<HTMLInputElement>('input:not([type=checkbox], [type=radio]), textarea')].some(x => x.value)
  async function renew() {
    if (document.hidden) { away = Date.now(); return }
    const long = away && Date.now() - away > 300_000; away = 0
    if (!long || !bare()) return
    const code = /assets\/index-[\w-]+\.js/, mine = code.exec([...document.scripts].map(s => s.src).join(' '))?.[0], now = code.exec(await fetch('index.html', { cache: 'no-store' }).then(r => r.ok ? r.text() : '', () => ''))?.[0]
    if (mine && now && mine !== now && !document.hidden && bare()) location.reload()
  }
  const gone = () => navigator.onLine ? 'T' : 'No signal, so t'
  // The big route is wanted most out on a run, where the signal may be gone.
  first.then(() => setTimeout(() => { if (navigator.onLine) pages.route().catch(() => {}) }, 2500), () => {})
</script>
<svelte:window ononline={() => again(false)} />
<svelte:document onvisibilitychange={renew} />
{#snippet wrong(text: string, close: boolean)}
  <main class="wrong"><p role="status">{text}</p><div class={{ two: close }}><button class="btn" onclick={() => again()}>Try again</button>{#if close}<button class="btn plain" onclick={() => leave(came.from ?? '#/')}>Close</button>{/if}</div></main>
{/snippet}
{#await world}<p class="boot" role="status">Loading the map</p>{:then w}
  {#if got}
    {#await got}<main class="wrong late"><p role="status">Loading</p><div><button class="btn plain" onclick={() => leave(came.from ?? '#/')}>Close</button></div></main>
    {:then m}<m.default world={w} id={route.current.id} query={route.current.query} />
    {:catch}{@render wrong(`${gone()}his page did not load.`, true)}{/await}
  {:else}
    <!-- Home owns the map and shows run and station pages as panels over it -->
    <Home world={w} page={route.current.page} id={route.current.id} query={route.current.query} />
  {/if}
{:catch}{@render wrong(`${gone()}he map did not load.`, false)}{/await}
<style>
  .wrong { display: grid; place-content: center; grid-template-columns: min(100%, 20rem); gap: 1.4rem; min-height: 100dvh; padding: 2rem; text-align: center } p { font-size: 1.3rem; font-weight: 600; line-height: 1.25; text-wrap: balance }
  .wrong > div { display: grid; gap: .5rem } .two { grid-template-columns: 1fr 1fr }
  /* Only if it takes a while. */
  .late { animation: late .2s .6s backwards } @keyframes late { from { opacity: 0 } }
</style>
