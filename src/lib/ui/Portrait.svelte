<script lang="ts">
  // A round face, or an initial until there is one.
  import { photoUrl } from '../data'
  let { name, photo }: { name: string; photo?: string } = $props()
  let broken = $state<string>()
</script>
<span class="portrait" aria-hidden="true">{#if photo && broken !== photo}<img src={photoUrl(photo)} alt="" onerror={() => broken = photo} />{:else}<b>{[...name][0]?.toUpperCase()}</b>{/if}</span>
<style>
  .portrait { display: grid; place-items: center; width: 100%; aspect-ratio: 1; border-radius: 50%; overflow: hidden; background: var(--soft); container-type: inline-size }
  img { display: block; width: 100%; height: 100%; object-fit: cover }
  b { font-size: 46cqw; font-weight: 650; line-height: 1; letter-spacing: -.03em }
</style>
