<script lang="ts">
  import { SITE } from '../config'
  let { at }: { at: '' | 'runs' | 'guests' } = $props()
  const pages = [['', 'Map'], ['runs', 'Runs'], ['guests', 'Guests']] as const
</script>
<header><h1 tabindex="-1">{SITE.name}</h1>
  <nav aria-label="Pages">{#each pages as [k, t]}<a href="#/{k}" aria-current={at === k ? 'page' : undefined}>{t}</a>{/each}</nav></header>
<style>
  header { display: flex; justify-content: space-between; align-items: center; gap: .6rem }
  h1 { font-size: 1.35rem; letter-spacing: -.01em; white-space: nowrap } h1:focus { outline: none }
  nav { display: flex; margin-right: -.75rem }
  a { display: grid; place-items: center; min-height: 44px; padding: 0 .75rem; border-radius: 99px; color: inherit; font-weight: 500; text-decoration: none }
  [aria-current] { background: var(--soft) }
  @media (max-width: 759px) { h1 { font-size: 1.2rem } nav { margin-right: -.4rem } a { padding: 0 .68rem } }
</style>
