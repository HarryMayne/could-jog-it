// What was tapped stays under the finger while things above and below it open and close. Browsers do some of this themselves, Safari none.
let release: (() => void) | undefined, drop: (() => void) | undefined
/** Something else is about to scroll the page. */
export const letGo = () => release?.()
/** Call before the change that moves things. A finger, wheel or key that scrolls takes over at once, and then `after` is not run. `glide` is how far up it has to go all the same: smoothly, or in one step with reduced motion. */
export function hold(el: Element, ms = 700, after?: () => void, glide = 0) {
  release?.()
  const s = el.closest<HTMLElement>('.scroll'), pad = s?.firstElementChild as HTMLElement | null; if (!s || !pad) return
  const at = () => el.getBoundingClientRect().top - s.getBoundingClientRect().top, top = at(), t0 = performance.now(), until = t0 + ms, still = matchMedia('(prefers-reduced-motion: reduce)').matches, stop = new AbortController()
  const end = release = () => { stop.abort(); pad.style.overflowAnchor = ''; if (release === end) release = undefined }
  for (const e of ['touchmove', 'wheel', 'keydown', 'hashchange']) addEventListener(e, end, { passive: true, signal: stop.signal })
  pad.style.overflowAnchor = 'none'
  const step = () => {
    if (stop.signal.aborted) return
    if (!el.isConnected) return end()
    const left = still ? 0 : Math.max(0, 1 - (performance.now() - t0) / 400), by = at() - top + glide * (1 - left ** 3)
    if (Math.abs(by) >= .5) {
      const was = s.scrollTop; s.scrollTop = was + by
      // The page has become too short to stay where it is: leave the space until it is scrolled away.
      const short = by - (s.scrollTop - was)
      if (short >= 1) { pad.style.minHeight = `${Math.ceil(pad.offsetHeight + short)}px`; s.scrollTop = was + by; spare(s, pad) }
    }
    if (performance.now() < until) requestAnimationFrame(step); else { end(); after?.() }
  }
  requestAnimationFrame(step)
}
function spare(s: HTMLElement, pad: HTMLElement) {
  if (drop) return
  const stop = new AbortController(), clear = drop = () => { stop.abort(); pad.style.minHeight = ''; drop = undefined }
  s.addEventListener('scroll', () => {
    const need = s.scrollTop + s.clientHeight - parseFloat(getComputedStyle(s).paddingBottom)
    if (s.scrollTop <= 0) clear(); else if (need < parseFloat(pad.style.minHeight) - 1) pad.style.minHeight = `${Math.ceil(need)}px`
  }, { passive: true, signal: stop.signal })
  addEventListener('hashchange', clear, { signal: stop.signal })
}
