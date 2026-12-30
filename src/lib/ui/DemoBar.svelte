<script lang="ts">
  import { isDemo } from '../data'
</script>
{#if isDemo()}<p>Demo with made-up runs <a href={location.pathname}>See the real site</a></p>{/if}
<style>
  p { margin: 0; flex: none; padding: 0 .5rem; display: flex; flex-wrap: wrap; justify-content: center; gap: 0 .7rem; font-size: min(1rem, 4.1vw); align-items: center; background: var(--tape); color: #1a1f4d; font-family: var(--display) }
  a { color: inherit; min-height: 44px; display: inline-flex; align-items: center }
  a:focus-visible { outline-color: #1a1f4d; outline-offset: -4px }
</style>
