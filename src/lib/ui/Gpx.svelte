<script lang="ts">
  import { inApp } from './helpers'
  let { id, whole = false }: { id: string; /** Said when the page is about only part of the run. */ whole?: boolean } = $props()
  const href = $derived(`gpx/${id}.gpx`), name = $derived(`tfultra-${id.replace('ran/', '')}.gpx`), app = inApp()
  let stuck = $state(0), el: HTMLElement, file: File | undefined, timer: ReturnType<typeof setTimeout> | undefined
  // `stuck` is the button's width while it says so, so other words do not change its size.
  const say = () => { stuck ||= el.offsetWidth; clearTimeout(timer); timer = setTimeout(() => stuck = 0, 6000) }
  /** Inside another app a download may do nothing, and the page is never told. The phone's own menu can save the file there. */
  async function get(e: MouseEvent) {
    if (!app) return
    if (!navigator.canShare?.({ files: [new File([''], name, { type: 'application/gpx+xml' })] })) { say(); return }
    e.preventDefault()
    try {
      if (file?.name !== name) { const r = await fetch(href); if (!r.ok) throw new Error(`${r.status}`); file = new File([await r.blob()], name, { type: 'application/gpx+xml' }) }
      await navigator.share({ files: [file] })
    } catch (x) { if ((x as Error).name !== 'AbortError') say() }
  }
</script>
<a bind:this={el} class="btn plain" style={stuck ? `width:${stuck}px;padding-inline:.3rem` : undefined} {href} download={name} aria-live="polite" onclick={get}>{stuck ? 'Try your browser' : `Download ${whole ? 'whole ' : ''}GPX`}</a>
