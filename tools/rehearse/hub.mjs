// One pretend GitHub shared by every phone: real SHA-1 objects, trees, commits, and a branch that refuses a stale update.
import { createHash } from 'node:crypto'
const sha = (type, b) => createHash('sha1').update(`${type} ${b.length}\0`).update(b).digest('hex')
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'Retry-After, X-RateLimit-Remaining, X-RateLimit-Reset' }
export class Hub {
  blobs = new Map(); trees = new Map(); commits = new Map(); main = null; writes = []; calls = []
  /** raw.githubusercontent.com: 'live', or the commit it is stuck on. */
  stuck = null
  put(b) { b = Buffer.from(b); const s = sha('blob', b); this.blobs.set(s, b); return s }
  tree(t) { const b = Buffer.from(JSON.stringify(Object.entries(t).sort())); const s = sha('tree', b); this.trees.set(s, t); return s }
  commit(tree, parent, message, author) { const s = sha('commit', Buffer.from(JSON.stringify([tree, parent, message, author, this.commits.size]))); this.commits.set(s, { tree, parent, message, author }); return s }
  push(files, message = 'seed') { const t = { ...this.files() }; for (const [k, v] of Object.entries(files)) if (v === null) delete t[k]; else t[k] = this.put(v); this.main = this.commit(this.tree(t), this.main, message, null) }
  files(at = this.main) { return at ? this.trees.get(this.commits.get(at).tree) : {} }
  read(p, at = this.main) { const s = this.files(at)[p]; return s && this.blobs.get(s) }
  log(at = this.main) { return JSON.parse(this.read('log.json', at).toString()) }
  freeze() { this.stuck = this.main } thaw() { this.stuck = null }
  has(from, s) { for (let c = from; c; c = this.commits.get(c)?.parent) if (c === s) return true; return false }
  history() { const out = []; for (let c = this.main; c; c = this.commits.get(c).parent) out.push(this.commits.get(c).message); return out.reverse() }
  /** Only what somebody has asked for before can be old: a new photo is there at once. */
  raw(path) { const b = this.read(decodeURIComponent(path), path === 'log.json' ? this.stuck ?? this.main : this.main); return b ? { status: 200, headers: { ...CORS, 'content-type': path.endsWith('.json') ? 'text/plain' : 'image/jpeg' }, body: b } : { status: 404, headers: CORS, body: '404: Not Found' } }
  api(method, url, text) {
    const j = (x, status = 200) => ({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(x) }), no = (s, message) => j({ message }, s)
    if (method === 'OPTIONS') return { status: 204, headers: CORS, body: '' }
    const u = new URL(url), p = u.pathname.replace(/^\/repos\/[^/]+\/[^/]+/, ''), b = text ? JSON.parse(text) : undefined
    if (u.pathname === '/graphql') return this.graph(j)
    if (p === '') return j({ full_name: 'fake' })
    if (method === 'GET' && p === '/git/ref/heads/main') return this.main ? j({ object: { sha: this.main } }) : no(409, 'Git Repository is empty.')
    let m
    if (method === 'GET' && p === '/contents/log.json') { const r = this.read('log.json', u.searchParams.get('ref')); return r ? { status: 200, headers: CORS, body: r } : no(404, 'Not Found') }
    if (method === 'GET' && (m = /^\/git\/commits\/(\w+)$/.exec(p))) { const c = this.commits.get(m[1]); return c ? j({ sha: m[1], tree: { sha: c.tree } }) : no(404, 'Not Found') }
    if (method === 'GET' && (m = /^\/git\/trees\/(\w+)$/.exec(p))) { const t = this.trees.get(m[1]) ?? this.files(m[1]); return j({ tree: Object.entries(t).map(([path, s]) => ({ path, type: 'blob', sha: s })) }) }
    if (method === 'GET' && (m = /^\/compare\/(\w+)\.\.\.main$/.exec(p))) { if (!this.commits.has(m[1])) return no(404, 'Not Found'); return j({ status: m[1] === this.main ? 'identical' : this.has(this.main, m[1]) ? 'ahead' : 'diverged' }) }
    if (method === 'POST' && p === '/git/blobs') return j({ sha: this.put(Buffer.from(b.content, b.encoding === 'base64' ? 'base64' : 'utf8')) }, 201)
    if (method === 'POST' && p === '/git/trees') {
      const base = this.trees.get(b.base_tree); if (!base) return no(422, 'base_tree is not a valid tree')
      const t = { ...base }
      for (const f of b.tree) if (f.sha === null) { if (!(f.path in t)) return no(422, 'GitRPC::BadObjectState'); delete t[f.path] } else if (f.content !== undefined) t[f.path] = this.put(f.content); else { if (!this.blobs.has(f.sha)) return no(422, 'tree.sha is not a valid blob'); t[f.path] = f.sha }
      return j({ sha: this.tree(t) }, 201)
    }
    if (method === 'POST' && p === '/git/commits') { if (!this.trees.has(b.tree)) return no(422, 'Tree SHA does not exist'); return j({ sha: this.commit(b.tree, b.parents[0], b.message, b.author) }, 201) }
    if (method === 'PATCH' && p === '/git/refs/heads/main') {
      if (!this.commits.has(b.sha)) return no(422, 'Object does not exist')
      if (!b.force && !this.has(b.sha, this.main)) return no(422, 'Update is not a fast forward')
      if (this.main !== b.sha) { this.main = b.sha; this.writes.push(this.commits.get(b.sha).message) }
      return j({ object: { sha: b.sha } })
    }
    throw new Error(`The pretend GitHub does not know ${method} ${p}`)
  }
  graph(j) {
    const f = this.files(), c = this.commits.get(this.main), under = d => Object.entries(f).filter(([k]) => k.startsWith(d + '/')).map(([k, oid]) => ({ name: k.slice(d.length + 1), oid })), ph = under('photos'), dirs = [...new Set(ph.map(x => x.name.split('/')[0]))], errors = []
    for (const [k, d] of [['people', 'people'], ['photos', 'photos']]) if (!under(d).length) errors.push({ type: 'NOT_FOUND', path: ['repository', 'ref', 'target', k], message: 'Could not resolve file' })
    return j({ data: { repository: { ref: { target: { oid: this.main, tree: { oid: c.tree }, log: { oid: f['log.json'], object: { text: this.read('log.json').toString(), isTruncated: false } }, people: under('people').length ? { object: { entries: under('people') } } : null, photos: dirs.length ? { object: { entries: dirs.map(name => ({ name, object: { entries: under('photos/' + name) } })) } } : null } } } }, ...(errors.length && { errors }) })
  }
}
