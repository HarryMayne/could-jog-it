// Writes to the photo repo as one commit per save, through GitHub's Git data API.
import { SITE } from '../config'
import { parseRaw, putEntry, revOf, type Change, type DraftEntry, type RawLog } from './log'
import type { Entry, Run } from '../types'
import { toBase64 } from './vault'

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>
/** Kept with the draft, so a retry never uploads a photo twice or saves a run twice. */
export interface Progress { blobs: Record<string, string>; attempt?: { sha: string; entry?: Entry; files: Change['files'] } }
export class UploadError extends Error {
  kind: 'offline' | 'token' | 'other'
  constructor(message: string, kind: 'offline' | 'token' | 'other' = 'other') { super(message); this.kind = kind }
}
class HttpError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status } }

/** An iPhone that locks itself stops sending, so keep it awake while photos go up. */
const stayAwake = () => typeof navigator === 'undefined' ? undefined : navigator.wakeLock?.request('screen').catch(() => undefined)

export class PhotoRepo {
  /** Told about each photo once it is on the branch, so this device can show it before the public copy does. */
  saved?: (path: string, bytes: Uint8Array) => void
  private base = `https://api.github.com/repos/${SITE.owner}/${SITE.dataRepo}`
  private token: string; private fetch: Fetch; private wait: (ms: number) => Promise<void>
  constructor(token: string, fetcher: Fetch = (u, i) => fetch(u, i), wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))) {
    this.token = token; this.fetch = fetcher; this.wait = wait
  }
  private async call(method: string, path: string, body?: unknown, raw = false): Promise<any> {
    for (let go = 0; ; go++) {
      let r: Response
      try {
        r = await this.fetch(this.base + path, {
          method, cache: 'no-store', signal: AbortSignal.timeout(path === '/git/blobs' ? 240_000 : 30_000),   // a photo is half a megabyte, and signal can be a trickle
          headers: { Authorization: `Bearer ${this.token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
          body: body === undefined ? undefined : JSON.stringify(body),
        })
        if (r.ok) return raw ? await r.text() : await r.json()
      } catch {
        if (go < 3) { await this.wait(1500 * 2 ** go); continue }
        throw new UploadError('No signal, or GitHub is not answering.', 'offline')
      }
      const said = await r.json().then(j => String(j?.message ?? ''), () => '')
      const limited = r.status === 429 || (r.status === 403 && /rate limit|abuse/i.test(said))
      // GitHub says when to come back. A short wait is worth sitting through; a long one is not.
      const until = Number(r.headers.get('retry-after')) || (r.headers.get('x-ratelimit-remaining') === '0' ? Number(r.headers.get('x-ratelimit-reset')) - Date.now() / 1000 : 0)
      if (limited && until > 60) throw new UploadError(`GitHub says there have been too many uploads. Try again in ${Math.ceil(until / 60)} minutes.`)
      if ((r.status >= 500 || limited) && go < 3) { await this.wait((until > 0 ? until : 2 * 2 ** go) * 1000); continue }
      if (limited) throw new UploadError('GitHub says there have been too many uploads. Wait a few minutes and try again.')
      if (r.status === 401) throw new UploadError('The upload key has expired or been cancelled. Harry needs to make a new one: see docs/uploads.md.', 'token')
      if (r.status === 403) throw new UploadError('The upload key is not allowed to change the photo repo. See docs/uploads.md.', 'token')
      throw new HttpError(r.status, `GitHub refused (${r.status}${said ? `: ${said.slice(0, 120)}` : ''}).`)
    }
  }
  /** The newest commit, or null when the repo has nothing in it yet. */
  private async head(): Promise<string | null> {
    try { return (await this.call('GET', '/git/ref/heads/main')).object.sha } catch (e) {
      if (!(e instanceof HttpError)) throw e
      if (e.status === 409) return null
      if (e.status === 404) {
        await this.call('GET', '').catch(() => { throw new UploadError('The photo repo could not be found. See docs/uploads.md.', 'token') })
        return null
      }
      throw e
    }
  }
  private async text(commit: string): Promise<string | null> {
    try { return await this.call('GET', `/contents/log.json?ref=${commit}`, undefined, true) } catch (e) { if (e instanceof HttpError && e.status === 404) return null; throw e }
  }
  async readLog(): Promise<RawLog> { const h = await this.head(); return parseRaw(h && await this.text(h)) }

  /** Did an earlier try reach the branch, even though we never heard back? */
  async landed(sha: string): Promise<boolean> {
    try { return ['ahead', 'identical'].includes((await this.call('GET', `/compare/${sha}...main?per_page=1`)).status) } catch (e) { if (e instanceof HttpError && [404, 422].includes(e.status)) return false; throw e }   // any other trouble is not a no
  }
  /**
   * `plan` turns the log as it is right now into the log we want. It runs again on every conflict,
   * so it must work from what it is given: the log, and with photos every file there is and its content's id. Returns the log that ended up on the branch.
   */
  async commit(o: {
    message: string; plan: (raw: RawLog, files: Map<string, string>) => Change; photos?: { key: string; bytes: () => Uint8Array }[]
    progress?: Progress; onprogress?: (done: number, total: number) => void
  }): Promise<RawLog> {
    const p = o.progress ?? { blobs: {} }, photos = o.photos ?? []
    const earlier = p.attempt
    if (!await this.head()) {
      // An empty repo has no branch to add to. The contents API is the only way to make the first commit.
      try { await this.call('PUT', '/contents/log.json', { message: 'Start the log', content: toBase64(new TextEncoder().encode(write(parseRaw(null)))) }) } catch (e) { if (!(e instanceof HttpError) || ![409, 422].includes(e.status)) throw e }
    }
    const awake = photos.length ? stayAwake() : undefined
    try { return await this.send(o, p, photos, earlier) } finally { awake?.then(l => l?.release()).catch(() => {}) }
  }
  private async send(o: Parameters<PhotoRepo['commit']>[0], p: Progress, photos: { key: string; bytes: () => Uint8Array }[], earlier: Progress['attempt']): Promise<RawLog> {
    let done = 0
    const tell = () => o.onprogress?.(done, photos.length)
    const upload = async () => {
      const todo = photos.filter(f => !p.blobs[f.key]); done = photos.length - todo.length; tell()
      let failed = false
      const worker = async () => {
        for (let f; !failed && (f = todo.shift());) {
          try { p.blobs[f.key] = (await this.call('POST', '/git/blobs', { content: toBase64(f.bytes()), encoding: 'base64' })).sha } catch (e) { failed = true; throw e }
          done++; tell()
        }
      }
      const results = await Promise.allSettled([worker(), worker()])
      for (const r of results) if (r.status === 'rejected') throw r.reason
    }
    await upload()
    let reuploaded = false
    for (let go = 0; go < 8; go++) {
      if (go) await this.wait(300 * go + Math.random() * 700)
      const parent = await this.head()
      if (!parent) throw new UploadError('The photo repo has no main branch. See docs/uploads.md.')
      const before = await this.text(parent), raw = parseRaw(before)
      const baseTree = (await this.call('GET', `/git/commits/${parent}`)).tree.sha
      let files: Map<string, string> | undefined
      const listing = async () => files ??= new Map(((await this.call('GET', `/git/trees/${baseTree}?recursive=1`)).tree as { path: string; type: string; sha: string }[]).filter(f => f.type === 'blob').map(f => [f.path, f.sha]))
      const change = o.plan(raw, photos.length ? await listing() : new Map()), same = before !== null && JSON.stringify(change.log) === JSON.stringify(raw)
      const log = same ? change.log : { ...change.log, rev: revOf(raw) + 1 }, tree: object[] = same ? [] : [{ path: 'log.json', mode: '100644', type: 'blob', content: write(log) }]
      for (const f of change.files) tree.push({ path: f.path, mode: '100644', type: 'blob', sha: p.blobs[f.key] })
      if (change.remove.length) {
        // GitHub rejects the whole tree if asked to remove a file that is not there, so check first.
        const adding = new Set(change.files.map(f => f.path))
        for (const f of (await listing()).keys()) if (!adding.has(f) && change.remove.some(r => r.endsWith('/') ? f.startsWith(r) : f === r)) tree.push({ path: f, mode: '100644', type: 'blob', sha: null })
      }
      const landed = () => { for (const f of change.files) this.saved?.(f.path, photos.find(x => x.key === f.key)!.bytes()) }
      if (!tree.length) return log   // already as it should be
      let newTree: string
      try { newTree = (await this.call('POST', '/git/trees', { base_tree: baseTree, tree })).sha } catch (e) {
        // Photos sent days ago and never used get tidied away by GitHub. Send them again, once.
        if (e instanceof HttpError && [404, 422].includes(e.status) && photos.length && !reuploaded) { reuploaded = true; p.blobs = {}; await upload(); continue }
        throw e
      }
      if (newTree === baseTree) { landed(); return log }
      const who = { name: SITE.name, email: 'uploads@could-jog-it.invalid', date: new Date().toISOString() }
      const commit = (await this.call('POST', '/git/commits', { message: o.message, tree: newTree, parents: [parent], author: who })).sha
      p.attempt = { sha: commit, entry: change.entry, files: [...earlier?.files ?? [], ...change.files] }
      tell()   // the form keeps this with the draft, in case the page dies before GitHub answers
      try {
        await this.call('PATCH', '/git/refs/heads/main', { sha: commit, force: false })
        landed(); return log
      } catch (e) {
        if (!(e instanceof HttpError) || ![409, 422].includes(e.status)) throw e     // offline: p.attempt settles it next time
        if (await this.landed(commit)) { landed(); return this.readLog() }
        p.attempt = earlier
      }
    }
    throw new UploadError('Other people keep saving at the same moment. Try again.')
  }
}
/** Save one run. If an earlier try got through without us hearing, this carries on from it instead of adding everything again. */
export async function saveEntry(repo: PhotoRepo, o: {
  entry: DraftEntry; base: Entry | null; runs: Map<string, Run>; progress: Progress; message: string
  bytes: (key: string) => Uint8Array; onprogress?: (done: number, total: number) => void
}): Promise<RawLog> {
  let { entry, base } = o
  const p = o.progress
  if (p.attempt) {
    if (await repo.landed(p.attempt.sha)) {
      const at = new Map(p.attempt.files.map(f => [f.key, f.path]))
      base = p.attempt.entry ?? base
      for (const x of entry.photos) if (x.key !== undefined && at.has(x.key)) repo.saved?.(at.get(x.key)!, o.bytes(x.key))
      entry = { ...entry, photos: entry.photos.map(({ key, ...x }) => key === undefined ? { ...x, src: x.src! } : at.has(key) ? { ...x, src: at.get(key)! } : { ...x, src: undefined, key }) }
    } else p.attempt = undefined
  }
  /** Photos of ours already there, from a try we lost track of: the page died, or the save landed late. */
  const found = (raw: RawLog, files: Map<string, string>): DraftEntry => {
    const there = raw.entries.find(e => e?.id === entry.id)?.photos, used = new Set(base?.photos.map(x => x.src))
    return { ...entry, photos: entry.photos.map(({ key, ...x }) => {
      if (key === undefined) return { ...x, src: x.src! }
      const src = Array.isArray(there) && there.map(t => t?.src).find(s => typeof s === 'string' && !used.has(s) && files.get(s) === p.blobs[key])
      if (!src) return { ...x, src: undefined, key }
      used.add(src); repo.saved?.(src, o.bytes(key)); return { ...x, src }
    }) }
  }
  return repo.commit({
    message: o.message, progress: p, onprogress: o.onprogress, plan: (raw, files) => putEntry(raw, found(raw, files), base, o.runs),
    photos: entry.photos.flatMap(x => x.key === undefined ? [] : [{ key: x.key, bytes: () => o.bytes(x.key!) }]),
  })
}
const write = (l: RawLog) => JSON.stringify(l, null, 1) + '\n'
