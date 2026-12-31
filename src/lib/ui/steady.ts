// A second tap that lands on a button which was not there for the first one is not meant for it: Undo where Mark as done was, Lose changes where Cancel was.
const LONG = 500
interface Tap { at: number; x: number; y: number; el: Element; name: string }
const pressed = (e: Event) => { const t = e.target instanceof Element ? e.target : null; return t && (t.closest('a, button, label, summary') ?? t) }
const nameOf = (el: Element) => el.getAttribute('aria-label') ?? el.textContent ?? ''
let on = false
export function steady() {
  if (on || typeof window === 'undefined' || !window.addEventListener) return
  on = true
  let last: Tap | undefined, down = 0
  // When the finger landed. A busy phone deals with a tap late, and by then two quick ones look far apart. An old landing is not this tap's: some screen readers click without one.
  addEventListener('pointerdown', e => { down = e.timeStamp }, true)
  addEventListener('click', e => {
    const el = pressed(e); if (!el || !e.isTrusted) return
    const b = el.getBoundingClientRect(), key = !e.detail && !e.clientX && !e.clientY, x = key ? b.left + b.width / 2 : e.clientX, y = key ? b.top + b.height / 2 : e.clientY, now = !key && e.timeStamp - down < 3000 ? down : e.timeStamp
    // The control inside a label gets a click of its own, straight after the label's.
    if (last && now - last.at < LONG && Math.hypot(x - last.x, y - last.y) < 40 && (last.el !== el || last.name !== nameOf(el))) { e.preventDefault(); e.stopImmediatePropagation(); return }
    const tap = last = el.matches('a, button, label, summary') ? { at: Infinity, x, y, el, name: nameOf(el) } : undefined
    // Counted from when the screen has changed, as nobody can mean a button they have not seen.
    if (tap) requestAnimationFrame(() => { tap.at = performance.now() })
  }, true)
}
