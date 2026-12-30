<script lang="ts">
  // One photo as a button. Falls back to words if the file is missing.
  import { photoUrl } from '../data'
  import type { Photo } from '../types'
  let { photo, alt, onopen, cover = true }: { photo: Photo; alt: string; onopen?: () => void; cover?: boolean } = $props()
  let broken = $state(false)
</script>
{#snippet img()}{#if broken}<span class="broken">This photo did not load</span>{:else}<img class:cover src={photoUrl(photo.src)} width={photo.w} height={photo.h} {alt} loading="lazy" decoding="async" onerror={() => broken = true} />{/if}{/snippet}
{#if onopen}<button onclick={onopen} aria-label="Open photo: {alt}">{@render img()}</button>{:else}{@render img()}{/if}
<style>
  button { display: block; width: 100%; padding: 0; border: 0; background: none; cursor: zoom-in }
  img { display: block; width: 100%; height: auto; background: var(--unrun) }
  .cover { aspect-ratio: 4/5; object-fit: cover }
  .broken { display: grid; place-items: center; aspect-ratio: 4/5; padding: .5rem; background: var(--unrun); color: var(--ink); font-size: .8rem; line-height: 1.2; text-align: center }
</style>
