<script lang="ts">
  // A round face, or an initial until there is one.
  import { photoUrl } from '../data'
  let { name, photo }: { name: string; photo?: string } = $props()
  let broken = $state<string>()
  const src = $derived(photo && photoUrl(photo))
</script>
<span class="portrait" aria-hidden="true"><b>{[...name][0]?.toUpperCase()}</b>{#if src && broken !== src}<img {src} alt="" onerror={() => broken = src} />{/if}</span>
<style>
  .portrait { display: grid; place-items: center; width: 100%; aspect-ratio: 1; border-radius: 50%; overflow: hidden; position: relative; background: var(--soft); container-type: inline-size }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover }
  b { font-size: 46cqw; font-weight: 650; line-height: 1; letter-spacing: -.03em }
</style>
