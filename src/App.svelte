<script lang="ts">
  import { loadWorld } from './lib/data'
  import type { Log } from './lib/types'
  import { route } from './lib/router.svelte'
  import Home from './pages/Home.svelte'
  const pages: Record<string, () => Promise<any>> = {
    join: () => import('./pages/Join.svelte'), add: () => import('./pages/Add.svelte'),
    card: () => import('./pages/Card.svelte'), poster: () => import('./pages/Poster.svelte'),
    route: () => import('./pages/Route.svelte'),
  }
  // Marking a run done, or a newer log arriving, replaces `world.log`, and every page follows.
  let newer: Log | undefined, set = (l: Log) => { newer = l }
  const world = loadWorld(l => set(l)).then(w => {
    let log = $state.raw(newer ?? w.log); set = l => { log = l }
    return Object.defineProperty(w, 'log', { get: () => log, set: v => { log = v }, enumerable: true })
  })
  const load = $derived(pages[route.current.page])
</script>
{#await world}<p class="boot" role="status">Loading the map</p>{:then w}
  {#if load}
    {#await load() then m}<m.default world={w} id={route.current.id} query={route.current.query} />{/await}
  {:else}
    <!-- Home owns the map and shows run and station pages as panels over it -->
    <Home world={w} page={route.current.page} id={route.current.id} query={route.current.query} />
  {/if}
{:catch e}<p class="boot">The map data did not load. Check your connection and refresh. ({e.message})</p>{/await}
