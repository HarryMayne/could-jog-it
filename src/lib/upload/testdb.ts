// The photo database, as far as draft.ts uses it, for tests. It can be closed behind the page's back, or stop answering.
export class FakeDB {
  stores = { drafts: new Map<string, unknown>(), photos: new Map<string, unknown>() }; opened = 0; dead = false; full = false
  private conns: { closed: boolean }[] = []
  /** As an iPhone does to a page that has been away. */
  drop() { this.conns.forEach(c => c.closed = true) }
  open = () => {
    const r: any = {}, conn = { closed: false }; this.opened++; this.conns.push(conn)
    r.result = { close() {}, transaction: () => { if (conn.closed) throw new DOMException('The database connection is closing.', 'InvalidStateError'); return this.tx() } }
    if (!this.dead) queueMicrotask(() => r.onsuccess?.()); return r
  }
  private tx() {
    const t: any = { objectStore: (n: 'drafts' | 'photos') => {
      const m = this.stores[n], key = (k: unknown) => JSON.stringify(k), ask = (result?: unknown) => ({ result: structuredClone(result) })
      return {
        put: (v: unknown, k: unknown) => { if (this.full) throw new DOMException('full', 'QuotaExceededError'); m.set(key(k), structuredClone(v)); return ask() }, get: (k: unknown) => ask(m.get(key(k))),
        delete: (k: any) => { if (k?.of !== undefined) { for (const x of m.keys()) if (JSON.parse(x)[0] === k.of) m.delete(x) } else m.delete(key(k)); return ask() },
        getAll: () => ask([...m.values()]), getAllKeys: () => ask([...m.keys()].map(k => JSON.parse(k))),
      }
    } }
    if (!this.dead) queueMicrotask(() => t.oncomplete?.()); return t
  }
}
export const FakeRange = { bound: (a: [string]) => ({ of: a[0] }) }
