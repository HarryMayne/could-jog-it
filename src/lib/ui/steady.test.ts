import { expect, test, vi } from 'vitest'
test('a second tap that lands on something new is ignored', async () => {
  const on: Record<string, (e: any) => void> = {}; let frame = () => {}
  class El { name: string; constructor(name: string) { this.name = name } closest() { return this } matches() { return true } getAttribute() { return null } get textContent() { return this.name } getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 48 } } }
  vi.stubGlobal('Element', El); vi.stubGlobal('window', { addEventListener: () => {} }); vi.stubGlobal('addEventListener', (k: string, f: (e: any) => void) => { on[k] = f }); vi.stubGlobal('requestAnimationFrame', (f: () => void) => { frame = f })
  let now = 0; vi.stubGlobal('performance', { now: () => now }); (await import('./steady')).steady()
  /** A finger down at one time, dealt with at another, and the screen drawn again after that. */
  const tap = (el: El, at: number, x = 50, isTrusted = true, handled = at, drawn = handled) => {
    let gone = false; now = handled; on.pointerdown?.({ timeStamp: at })
    on.click({ target: el, isTrusted, detail: 1, clientX: x, clientY: 20, timeStamp: handled, preventDefault: () => { gone = true }, stopImmediatePropagation() {} }); now = drawn; frame(); frame = () => {}; return !gone
  }
  const mark = new El('Mark as done'), undo = new El('Undo'), cancel = new El('Cancel'), next = new El('Next')
  expect([tap(mark, 1000), tap(undo, 1350), tap(undo, 1450), tap(undo, 1550)]).toEqual([true, false, false, true])
  expect(tap(cancel, 3000)).toBe(true); cancel.name = 'Lose changes?'; expect([tap(cancel, 3400), tap(cancel, 3800)]).toEqual([false, true])     // the same button, saying something else
  expect([tap(next, 5000), tap(next, 5100), tap(next, 5200)]).toEqual([true, true, true])       // quick taps on one button all count
  expect([tap(mark, 7000), tap(undo, 7100, 200)]).toEqual([true, true])                         // somewhere else
  expect([tap(mark, 9000), tap(undo, 9001, 50, false)]).toEqual([true, true])                   // not a finger
  expect([tap(mark, 11000, 50, true, 11000, 11700), tap(undo, 11120, 50, true, 11710), tap(undo, 12300)]).toEqual([true, false, true])  // a busy phone deals with the second one late
  expect([tap(mark, 13000, 50, true, 13000, 13700), tap(undo, 13650, 50, true, 13710)]).toEqual([true, false])                          // it had not been drawn yet
  // a click with no finger, long after the last one landed, as some screen readers do
  const bare = (el: El, at: number) => { let gone = false; now = at; on.click({ target: el, isTrusted: true, detail: 1, clientX: 50, clientY: 20, timeStamp: at, preventDefault: () => { gone = true }, stopImmediatePropagation() {} }); frame(); return !gone }
  expect([bare(mark, 20000), bare(undo, 21000)]).toEqual([true, true])
  vi.unstubAllGlobals()
})
