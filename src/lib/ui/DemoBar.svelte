<script lang="ts">
  import { isDemo } from '../data'
</script>
{#if isDemo()}<p>Made-up runs <a href={location.pathname}>See the real site</a></p>{/if}
<style>
  p { margin: 0; flex: none; padding: 0 .5rem; display: flex; flex-wrap: wrap; justify-content: center; gap: 0 .7rem; font-size: min(1rem, 4.1vw); align-items: center; background: var(--ink); color: var(--page) }
  a { color: inherit; min-height: 44px; display: inline-flex; align-items: center }
  a:focus-visible { outline-offset: -4px }
</style>
