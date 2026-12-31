<script lang="ts">
  import { SITE } from '../config'
  let { at, onagain }: { at: string; /** The page already open was pressed. */ onagain: () => void } = $props()
  const pages = [['', 'Home'], ['runs', 'Runs'], ['members', 'Members']] as const
</script>
<header><a class="name" href="#/" onclick={() => { if (at === '') onagain() }}>{SITE.name}</a>
  <nav aria-label="Pages">{#each pages as [k, t]}<a href="#/{k}" aria-current={at === k ? 'page' : undefined} onclick={() => { if (at === k) onagain() }}>{t}</a>{/each}</nav></header>
<style>
  header { flex: none; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .6rem; padding: 1rem 1rem .6rem }
  a { color: inherit; text-decoration: none } .name { display: grid; align-items: center; min-height: 44px; font-size: 1.35rem; font-weight: 680; letter-spacing: -.01em; white-space: nowrap }
  nav { display: flex; flex-wrap: wrap } nav a { display: grid; place-items: center; min-height: 44px; padding: 0 .8rem; border-radius: 99px; font-weight: 500; transition: background .2s }
  [aria-current] { background: var(--soft) }
  @media (max-width: 759px) { header { padding: .1rem .7rem .3rem 1.1rem } .name { font-size: 1.2rem } nav a { padding: 0 .68rem } }
  @media (max-width: 374px) { header { padding-inline: .8rem .4rem; gap: 0 .3rem } .name { font-size: 1.1rem } nav a { padding: 0 .5rem } }
  @media (max-width: 339px) { .name, nav a { font-size: 1rem } nav a { padding: 0 .4rem } }
</style>
