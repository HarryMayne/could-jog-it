import { expect, test, vi } from 'vitest'
test('a second tap that lands on something new is ignored', async () => {
  let on: (e: any) => void = () => {}
  class El { name: string; constructor(name: string) { this.name = name } closest() { return this } matches() { return true } getAttribute() { return null } get textContent() { return this.name } getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 48 } } }
  vi.stubGlobal('Element', El); vi.stubGlobal('window', { addEventListener: () => {} }); vi.stubGlobal('addEventListener', (_: string, f: typeof on) => { on = f })
  let now = 0; vi.stubGlobal('performance', { now: () => now }); (await import('./steady')).steady()
  const tap = (el: El, at: number, x = 50, isTrusted = true) => { now = at; let gone = false; on({ target: el, isTrusted, detail: 1, clientX: x, clientY: 20, preventDefault: () => { gone = true }, stopImmediatePropagation() {} }); return !gone }
  const mark = new El('Mark as done'), undo = new El('Undo'), cancel = new El('Cancel'), next = new El('Next')
  expect([tap(mark, 1000), tap(undo, 1350), tap(undo, 1450), tap(undo, 1550)]).toEqual([true, false, false, true])
  expect(tap(cancel, 3000)).toBe(true); cancel.name = 'Lose changes?'; expect([tap(cancel, 3400), tap(cancel, 3800)]).toEqual([false, true])     // the same button, saying something else
  expect([tap(next, 5000), tap(next, 5100), tap(next, 5200)]).toEqual([true, true, true])       // quick taps on one button all count
  expect([tap(mark, 7000), tap(undo, 7100, 200)]).toEqual([true, true])                         // somewhere else
  expect([tap(mark, 9000), tap(undo, 9001, 50, false)]).toEqual([true, true])                   // not a finger
  vi.unstubAllGlobals()
})
