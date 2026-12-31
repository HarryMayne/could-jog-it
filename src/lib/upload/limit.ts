/** Gives up on something that may never answer. Counted in seconds that the page was awake for, because a locked phone is not a slow one. */
export function within<T>(seconds: number, p: PromiseLike<T>, or: () => unknown = () => new Error('It took too long.')): Promise<T> {
  return new Promise((yes, no) => {
    let left = seconds, timer: ReturnType<typeof setTimeout>
    const tick = () => { if (left-- > 0) timer = setTimeout(tick, 1000); else no(or()) }
    tick(); p.then(x => { clearTimeout(timer); yes(x) }, e => { clearTimeout(timer); no(e) })
  })
}
