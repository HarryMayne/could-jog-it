<script lang="ts">
  // A round face, or an initial until there is one. `busy` draws a ring round it until it is saved; `leaving` fades the photo.
  import { photoUrl } from '../data'
  let { name, photo, busy = false, leaving = false }: { name: string; photo?: string; busy?: boolean; leaving?: boolean } = $props()
  let broken = $state<string>()
  // A photo still on its way up is a blob on this device. The log cannot name one.
  const src = $derived(photo && (photo.startsWith('blob:') ? photo : photoUrl(photo)))
  const settle = (_: Element) => ({ duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450, css: (t: number) => `opacity:${t};scale:${1 + (1 - t) * .09}` })
</script>
<span class="portrait" aria-hidden="true"><span class={{ leaving }}><b>{[...name][0]?.toUpperCase()}</b>{#if src && broken !== src}<img {src} alt="" draggable="false" onerror={() => broken = src} />{/if}</span>{#if busy}<svg viewBox="0 0 120 120" out:settle><circle cx="60" cy="60" r="58" pathLength="1" /></svg>{/if}</span>
<style>
  .portrait { display: block; width: 100%; aspect-ratio: 1; border-radius: 50%; position: relative; container-type: inline-size; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none }
  .portrait > span { display: grid; place-items: center; position: absolute; inset: 0; border-radius: 50%; overflow: hidden; background: var(--soft) }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; transition: opacity .6s } .leaving img { opacity: .25 }
  b { font-size: 46cqw; font-weight: 650; line-height: 1; letter-spacing: -.03em }
  /* The same ring as an open face, being drawn. */
  svg { position: absolute; inset: -7px; width: calc(100% + 14px); height: calc(100% + 14px); overflow: visible; rotate: -90deg; pointer-events: none }
  circle { fill: none; stroke: var(--ink); stroke-width: 4; stroke-dasharray: 1 1; animation: draw 1.7s cubic-bezier(.45, .1, .55, .9) infinite } @keyframes draw { from { stroke-dashoffset: 1 } to { stroke-dashoffset: -1 } }
  /* Held still, a broken ring says the same. */
  @media (prefers-reduced-motion: reduce) { circle { animation: none; stroke-dasharray: .025 .025 } }
</style>
