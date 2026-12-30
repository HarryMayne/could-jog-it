<script lang="ts">
  // One photo, as a button if it opens. A missing file leaves a plain block, so the page keeps its shape.
  import { photoUrl } from '../data'
  import type { Photo } from '../types'
  let { photo, alt, onopen, cover = true }: { photo: Photo; alt: string; onopen?: () => void; cover?: boolean } = $props()
  let broken = $state(false)
</script>
{#snippet img()}{#if broken}<span class="broken">{alt ? 'This photo did not load' : ''}</span>{:else}<img class:cover src={photoUrl(photo.src)} width={photo.w} height={photo.h} {alt} loading="lazy" decoding="async" onerror={() => broken = true} />{/if}{/snippet}
{#if onopen}<button onclick={onopen} aria-label="Open photo: {alt}">{@render img()}</button>{:else}{@render img()}{/if}
<style>
  button { display: block; width: 100%; padding: 0; border: 0; border-radius: 20px; background: none; cursor: zoom-in }
  img { display: block; width: 100%; height: auto; border-radius: 20px; background: var(--unrun) }
  .cover { aspect-ratio: 4/3; object-fit: cover }
  .broken { display: grid; place-items: center; aspect-ratio: 4/3; padding: .5rem; border-radius: 20px; background: var(--soft); color: var(--ink); line-height: 1.2; text-align: center }
</style>
