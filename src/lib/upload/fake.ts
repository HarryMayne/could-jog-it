// A pretend GitHub, in memory. Used by ?demo and by the tests, so both run the real upload code.
import { toBase64, fromBase64 } from './vault'
type Tree = Record<string, string>
export class FakeGitHub {
  blobs = new Map<string, Uint8Array>(); trees = new Map<string, Tree>()
  commits = new Map<string, { tree: string; parent?: string; message: string; by?: string[] }>()
  /** Whose key it is: GitHub signs with this wherever a commit does not say who made it. */
  static OWNER = 'Account Owner <private@example.com>'
  main: string | null = null
  calls: string[] = []
  /** Called before each request: return a Response to answer instead, or throw to drop the connection. */
  before?: (method: string, path: string) => Response | void | Promise<Response | void>
  /** Called after a request took effect: throw to lose the reply. */
  after?: (method: string, path: string) => void
  slow = 0
  private n = 0
  private id = (k: string) => k + String(++this.n).padStart(8, '0')
  /** Named after what is in it, as Git does. */
  private blob(b: Uint8Array) { let h = 7, g = 11; for (const x of b) { h = Math.imul(h ^ x, 16777619); g = Math.imul(g + x, 1540483477) ^ g >>> 13 } const s = `b${(h >>> 0).toString(16)}-${(g >>> 0).toString(16)}-${b.length}`; this.blobs.set(s, b); return s }
  /** Straight to the branch, as somebody else would. */
  push(files: Record<string, string | null>, message = 'someone else') {
    const t: Tree = { ...(this.main ? this.trees.get(this.commits.get(this.main)!.tree) : {}) }
    for (const [k, v] of Object.entries(files)) if (v === null) delete t[k]; else t[k] = this.blob(new TextEncoder().encode(v))
    const tree = this.id('t'); this.trees.set(tree, t)
    const c = this.id('c'); this.commits.set(c, { tree, parent: this.main ?? undefined, message }); this.main = c
  }
  files(at = this.main): Tree { return at ? this.trees.get(this.commits.get(at)!.tree)! : {} }
  read(path: string) { const s = this.files()[path]; return s ? this.blobs.get(s)! : null }
  log() { return JSON.parse(new TextDecoder().decode(this.read('log.json')!)) }
  dataUrl(path: string) { const b = this.read(path); return b && `data:image/jpeg;base64,${toBase64(b)}` }
  private has(from: string | null | undefined, sha: string) { for (let c = from; c; c = this.commits.get(c)?.parent) if (c === sha) return true; return false }

  fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const method = init.method ?? 'GET', path = url.endsWith('/graphql') ? '/graphql' : url.replace(/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/?]+/, '')
    this.calls.push(`${method} ${path}`)
    if (this.slow) await new Promise(r => setTimeout(r, this.slow))
    const early = await this.before?.(method, path)
    if (early) return early
    const res = this.answer(method, path, init.body ? JSON.parse(String(init.body)) : undefined)
    this.after?.(method, path)
    return res
  }
  /** Set to refuse this way of reading. */
  noGraph = false
  private graph(b: any): Response {
    const ok = (data: unknown, errors?: object[]) => new Response(JSON.stringify({ data, errors }))
    if (this.noGraph || !b.query.startsWith('query')) return new Response(JSON.stringify({ data: null, errors: [{ type: 'FORBIDDEN', message: 'Resource not accessible by personal access token' }] }))
    if (!this.main) return ok({ repository: { ref: null } })
    const f = this.files(), under = (d: string) => Object.entries(f).filter(([k]) => k.startsWith(d + '/')).map(([k, oid]) => ({ name: k.slice(d.length + 1), oid })), dirs = [...new Set(under('photos').map(x => x.name.split('/')[0]))]
    // As the real one does: what is there, and an error for each path that is not.
    const errors = Object.entries({ log: 'log.json', people: 'people', photos: 'photos' }).filter(([, d]) => !f[d] && !under(d).length).map(([key, d]) => ({ type: 'NOT_FOUND', path: ['repository', 'ref', 'target', key], message: `Could not resolve file for path '${d}'.` }))
    return ok({ repository: { ref: { target: { oid: this.main, tree: { oid: this.commits.get(this.main)!.tree }, log: f['log.json'] ? { oid: f['log.json'], object: { text: new TextDecoder().decode(this.read('log.json')!), isTruncated: false } } : null,
      people: under('people').length ? { object: { entries: under('people') } } : null, photos: dirs.length ? { object: { entries: dirs.map(name => ({ name, object: { entries: under('photos/' + name) } })) } } : null } } } }, errors.length ? errors : undefined)
  }
  private answer(method: string, path: string, b: any): Response {
    const sign = (x: any) => x ? `${x.name} <${x.email}>` : FakeGitHub.OWNER, by = [sign(b?.author), sign(b?.committer ?? (path === '/git/commits' ? b?.author : undefined))]
    const ok = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status })
    const no = (status: number, message: string) => ok({ message }, status)
    const [p] = path.split('?'), last = p.split('/').pop()!
    if (p === '') return ok({ full_name: 'demo' })
    if (method === 'PUT' && p === '/contents/log.json') { this.push({ 'log.json': new TextDecoder().decode(fromBase64(b.content)) }, b.message); this.commits.get(this.main!)!.by = by; return ok({}, 201) }
    if (p === '/graphql') return this.graph(b)
    if (!this.main) return no(409, 'Git Repository is empty.')
    if (method === 'GET') {
      if (p === '/git/ref/heads/main') return ok({ object: { sha: this.main } })
      if (p === '/contents/log.json') { const s = this.files(new URLSearchParams(path.split('?')[1]).get('ref'))['log.json']; return s ? new Response(new TextDecoder().decode(this.blobs.get(s)!)) : no(404, 'Not Found') }
      if (p.startsWith('/git/commits/')) { const c = this.commits.get(last); return c ? ok({ sha: last, tree: { sha: c.tree } }) : no(404, 'Not Found') }
      if (p.startsWith('/git/trees/')) { const t = this.trees.get(this.commits.get(last)?.tree ?? last); return t ? ok({ tree: Object.entries(t).map(([path, sha]) => ({ path, sha, type: 'blob' })) }) : no(404, 'Not Found') }
      if (p.startsWith('/compare/')) { const sha = last.split('...')[0]; return this.commits.has(sha) ? ok({ status: sha === this.main ? 'identical' : this.has(this.main, sha) ? 'ahead' : 'diverged' }) : no(404, 'Not Found') }
    }
    if (method === 'POST' && p === '/git/blobs') return ok({ sha: this.blob(fromBase64(b.content)) }, 201)
    if (method === 'POST' && p === '/git/trees') {
      const t: Tree = { ...this.trees.get(b.base_tree) }
      for (const f of b.tree) {
        if (f.sha === null) { if (!t[f.path]) return no(422, 'GitRPC::BadObjectState'); delete t[f.path] }
        else if (f.content !== undefined) t[f.path] = this.blob(new TextEncoder().encode(f.content))
        else if (!this.blobs.has(f.sha)) return no(422, `tree.sha ${f.sha} is not a valid blob`)
        else t[f.path] = f.sha
      }
      const old = [...this.trees].find(([, x]) => JSON.stringify(Object.entries(x).sort()) === JSON.stringify(Object.entries(t).sort()))?.[0], s = old ?? this.id('t'); this.trees.set(s, t); return ok({ sha: s }, 201)
    }
    if (method === 'POST' && p === '/git/commits') { const s = this.id('c'); this.commits.set(s, { tree: b.tree, parent: b.parents[0], message: b.message, by }); return ok({ sha: s }, 201) }
    if (method === 'PATCH' && p === '/git/refs/heads/main') { if (!this.has(b.sha, this.main!)) return no(422, 'Update is not a fast forward'); this.main = b.sha; return ok({ object: { sha: b.sha } }) }
    return no(404, 'Not Found')
  }
}
