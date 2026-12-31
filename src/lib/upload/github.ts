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
/** The branch as last seen: enough to save on top of, because GitHub refuses if it has moved. `files` gives the id of what is in each. */
interface Seen { parent: string; baseTree: string; before: string | null; files: Map<string, string>; at: number }
/** What every way in from one device shares. Saves wait their turn, so an undo can never overtake the thing it undoes. */
export interface Device { tail: Promise<unknown>; seen?: Seen; noGraph?: boolean }
export const ours: Device = { tail: Promise.resolve() }
const plain: Fetch = (u, i) => fetch(u, i)
class HttpError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status } }

/** An iPhone that locks itself stops sending, so keep it awake while photos go up. */
const stayAwake = () => typeof navigator === 'undefined' ? undefined : navigator.wakeLock?.request('screen').catch(() => undefined)

interface Save {
  message: string; plan: (raw: RawLog, files: Map<string, string>) => Change; photos?: { key: string; bytes: () => Uint8Array }[]
  progress?: Progress; onprogress?: (done: number, total: number) => void
}
const LOOK = `query($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { ref(qualifiedName: "refs/heads/main") { target { ... on Commit {
  oid tree { oid } log: file(path: "log.json") { oid object { ... on Blob { text isTruncated } } }
  people: file(path: "people") { object { ... on Tree { entries { name oid } } } }
  photos: file(path: "photos") { object { ... on Tree { entries { name object { ... on Tree { entries { name oid } } } } } } } } } } } }`
/**
 * On every commit, as both author and committer. Left out, GitHub puts in the name and email of whoever owns the key,
 * for all to see. That is also why nothing here lets GitHub write a commit itself (GraphQL's createCommitOnBranch).
 */
const who = () => { const us = { name: SITE.name, email: 'uploads@could-jog-it.invalid', date: new Date().toISOString() }; return { author: us, committer: us } }

export class PhotoRepo {
  /** Told about each photo once it is on the branch, so this device can show it before the public copy does. */
  saved?: (path: string, bytes: Uint8Array) => void
  private base = `https://api.github.com/repos/${SITE.owner}/${SITE.dataRepo}`
  private token: string; private fetch: Fetch; private wait: (ms: number) => Promise<void>; private device: Device
  constructor(token: string, fetcher: Fetch = plain, wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), device: Device = fetcher === plain ? ours : { tail: Promise.resolve() }) {
    this.token = token; this.fetch = fetcher; this.wait = wait; this.device = device
  }
  private async call(method: string, path: string, body?: unknown, raw = false): Promise<any> {
    for (let go = 0; ; go++) {
      let r: Response
      try {
        r = await this.fetch(path === '/graphql' ? 'https://api.github.com/graphql' : this.base + path, {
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
      if (r.status === 403 && path !== '/graphql') throw new UploadError('The upload key is not allowed to change the photo repo. See docs/uploads.md.', 'token')
      if (r.status >= 500) throw new UploadError('GitHub is not answering. Try again soon.', 'offline')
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
  /** Gets the first conversation with GitHub over with, before there is anything to save. */
  async warm() { if (!this.held()) await this.readLog().catch(() => {}) }
  /** The branch, its log and every file, in one question. Nothing if it has to be asked the long way. */
  private async glance(): Promise<Seen | null> {
    if (this.device.noGraph) return null
    try {
      const { data, errors } = await this.call('POST', '/graphql', { query: LOOK, variables: { owner: SITE.owner, repo: SITE.dataRepo } })
      const c = data?.repository?.ref?.target, log = c?.log?.object, files = new Map<string, string>()
      // It calls a folder that is not there yet an error. Anything else wrong, and above all no log, is never taken as an empty one: ask the long way.
      const missing = (e: any) => e?.type === 'NOT_FOUND' && ['people', 'photos', 'log'].includes(e.path?.at(-1))
      if (list(errors).some(e => !missing(e))) { this.device.noGraph = true; return null }
      if (!c || log?.isTruncated !== false || typeof log.text !== 'string') return null
      files.set('log.json', c.log.oid)
      for (const f of c.people?.object?.entries ?? []) files.set(`people/${f.name}`, f.oid)
      for (const d of c.photos?.object?.entries ?? []) for (const f of d.object?.entries ?? []) files.set(`photos/${d.name}/${f.name}`, f.oid)
      return { parent: c.oid, baseTree: c.tree.oid, before: log.text, files, at: Date.now() }
    } catch (e) { if (!(e instanceof HttpError)) throw e; this.device.noGraph = true; return null }
  }
  /** The branch as it is now. Null when the repo has nothing in it yet. */
  private async look(): Promise<Seen | null> {
    this.device.seen = undefined
    const quick = await this.glance(); if (quick) return this.device.seen = quick
    const parent = await this.head(); if (!parent) return null
    const tree = async (at: string) => new Map(((await this.call('GET', `/git/trees/${at}?recursive=1`)).tree as { path: string; type: string; sha: string }[]).filter(f => f.type === 'blob').map(f => [f.path, f.sha]))
    const [before, commit, files] = await Promise.all([this.text(parent), this.call('GET', `/git/commits/${parent}`), tree(parent).catch(e => { if (e instanceof HttpError) return null; throw e })])
    return this.device.seen = { parent, before, baseTree: commit.tree.sha, files: files ?? await tree(commit.tree.sha), at: Date.now() }
  }
  /** What we saw last, if that was a moment ago. If the branch has moved since, GitHub refuses the save and we look again. */
  private held() { const s = this.device.seen; return s && Date.now() - s.at < 5 * 60_000 ? s : undefined }
  private hand(o: Save, files: Change['files']) { for (const f of files) { const x = o.photos?.find(x => x.key === f.key); if (x) this.saved?.(f.path, x.bytes()) } }
  /** Waits for this device's own saves first, so it never misses one. */
  async readLog(): Promise<RawLog> { await this.device.tail; return this.read() }
  private async read(): Promise<RawLog> { return parseRaw((await this.look())?.before ?? null) }

  /** Did an earlier try reach the branch, even though we never heard back? */
  async landed(sha: string): Promise<boolean> {
    try { return ['ahead', 'identical'].includes((await this.call('GET', `/compare/${sha}...main?per_page=1`)).status) } catch (e) { if (e instanceof HttpError && [404, 422].includes(e.status)) return false; throw e }   // any other trouble is not a no
  }
  /**
   * `plan` turns the log as it is right now into the log we want. It runs again on every conflict,
   * so it must work from what it is given: the log, and with photos every file there is and its content's id. Returns the log that ended up on the branch.
   */
  commit(o: Save): Promise<RawLog> {
    const mine = this.device.tail.then(() => this.save(o)); this.device.tail = mine.catch(() => {})
    return mine
  }
  private async save(o: Save): Promise<RawLog> {
    const photos = o.photos ?? [], p = o.progress ?? { blobs: {} }, awake = photos.length ? stayAwake() : undefined
    try { return await this.send(o, p, photos) } finally { awake?.then(l => l?.release()).catch(() => {}) }
  }
  /** Three calls in a row when we have looked a moment ago: tree, commit, branch. */
  private async send(o: Save, p: Progress, photos: { key: string; bytes: () => Uint8Array }[]): Promise<RawLog> {
    const earlier = p.attempt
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
    let looked = false
    if (!this.held()) {
      // A photo or two go up while we look. An empty repo takes none, so then they wait for its first commit.
      const few = photos.filter(f => !p.blobs[f.key]).length < 3, [seen] = await Promise.allSettled([this.look(), few ? upload() : undefined])
      if (seen.status === 'rejected') throw seen.reason
      // An empty repo has no branch to add to. The contents API is the only way to make the first commit.
      if (!seen.value) try { await this.call('PUT', '/contents/log.json', { message: 'Start the log', content: toBase64(new TextEncoder().encode(write(parseRaw(null)))), ...who() }) } catch (e) { if (!(e instanceof HttpError) || ![409, 422].includes(e.status)) throw e }
      else looked = true
    }
    await upload()     // whatever has not gone yet
    let reuploaded = false
    for (let go = 0; go < 10; go++) {
      if (go > 1) await this.wait(150 * go + Math.random() * 300)
      let now = this.held()
      if (!now) { now = await this.look() ?? undefined; looked = true }
      if (!now) throw new UploadError('The photo repo has no main branch. See docs/uploads.md.')
      const { parent, before, baseTree, files } = now, again = () => { this.device.seen = undefined; looked = true }
      let raw: RawLog, change: Change
      // From memory, a run may only seem to be gone, or a change to be made already. Look before saying so.
      try { raw = parseRaw(before); change = o.plan(raw, files) } catch (e) { if (looked) throw e; again(); continue }
      const same = before !== null && JSON.stringify(change.log) === JSON.stringify(raw), log = same ? change.log : { ...change.log, rev: revOf(raw) + 1 }, text = write(log)
      const tree: { path: string; mode: string; type: string; sha?: string | null; content?: string }[] = same ? [] : [{ path: 'log.json', mode: '100644', type: 'blob', content: text }]
      for (const f of change.files) if (files.get(f.path) !== p.blobs[f.key]) tree.push({ path: f.path, mode: '100644', type: 'blob', sha: p.blobs[f.key] })
      // GitHub rejects the whole tree if asked to remove a file that is not there, so only those that are.
      const adding = new Set(change.files.map(f => f.path))
      if (change.remove.length) for (const f of files.keys()) if (!adding.has(f) && change.remove.some(r => r.endsWith('/') ? f.startsWith(r) : f === r)) tree.push({ path: f, mode: '100644', type: 'blob', sha: null })
      const landed = () => this.hand(o, change.files)
      if (!tree.length) { if (!looked) { again(); continue } landed(); return log }     // already as it should be
      let newTree: string
      try { newTree = (await this.call('POST', '/git/trees', { base_tree: baseTree, tree })).sha } catch (e) {
        // Photos sent days ago and never used get tidied away by GitHub. Send them again, once.
        if (e instanceof HttpError && [404, 422].includes(e.status) && photos.length && !reuploaded) { reuploaded = true; p.blobs = {}; await upload(); continue }
        throw e
      }
      if (newTree === baseTree) { landed(); return log }
      const commit = (await this.call('POST', '/git/commits', { message: o.message, tree: newTree, parents: [parent], ...who() })).sha
      p.attempt = { sha: commit, entry: change.entry, files: [...earlier?.files ?? [], ...change.files] }
      tell()   // the form keeps this with the draft, in case the page dies before GitHub answers
      try {
        await this.call('PATCH', '/git/refs/heads/main', { sha: commit, force: false })
        const after = new Map(files); after.delete('log.json')      // its id is not known, and nobody asks
        for (const f of tree) if (f.sha) after.set(f.path, f.sha); else after.delete(f.path)
        this.device.seen = { parent: commit, baseTree: newTree, before: same ? before : text, files: after, at: Date.now() }
        landed(); return log
      } catch (e) {
        this.device.seen = undefined
        if (!(e instanceof HttpError) || ![409, 422].includes(e.status)) throw e     // offline: p.attempt settles it next time
        const [there] = await Promise.all([this.landed(commit), this.look()]); looked = true
        if (there) { landed(); return parseRaw(this.device.seen!.before) }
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
const list = (x: unknown): any[] => Array.isArray(x) ? x : []
const write = (l: RawLog) => JSON.stringify(l, null, 1) + '\n'
