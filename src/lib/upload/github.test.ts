import { expect, test } from 'vitest'
import network from '../../../public/data/network.json'
import type { Entry, Network } from '../types'
import { FakeGitHub } from './fake'
import { PhotoRepo, saveEntry, UploadError, type Progress } from './github'
import { cleanLog, EntryGone, removeEntry, setPlan, type DraftEntry } from './log'
const net = network as unknown as Network, runs = new Map(net.runs.map(r => [r.id, r]))
const RUN = 'waterloo-city-waterloo-bank', LOG0 = JSON.stringify({ version: 1, entries: [], planned: [] })
const entry = (id: string, over: Partial<DraftEntry> = {}): DraftEntry => ({ id, runId: RUN, date: '2027-01-02', done: [[0, 1]], guests: [], photos: [], ...over })
const photo = (key: string, over = {}) => ({ key, w: 4, h: 3, ...over })
const repoFor = (gh: FakeGitHub) => new PhotoRepo('test', gh.fetch, async () => {})
const save = (gh: FakeGitHub, e: DraftEntry, base: Entry | null = null, progress: Progress = { blobs: {} }) =>
  saveEntry(repoFor(gh), { entry: e, base, runs, progress, message: 'm', bytes: k => new TextEncoder().encode(k) })
const start = (text: string | null = LOG0) => { const g = new FakeGitHub(); if (text !== null) g.push({ 'log.json': text }); return g }
const clean = (gh: FakeGitHub, id: string) => cleanLog(gh.log(), net).entries.find(e => e.id === id)!
const text = (b: Uint8Array | null) => b && new TextDecoder().decode(b)

test('one commit holds the photos and the log', async () => {
  const gh = start(), before = gh.commits.size
  await save(gh, entry('a', { photos: [photo('p1', { station: 'bank' }), photo('p2')] }))
  expect(gh.commits.size).toBe(before + 1)
  expect(gh.log().entries[0].photos).toEqual([{ src: 'photos/a/1.jpg', w: 4, h: 3, station: 'bank' }, { src: 'photos/a/2.jpg', w: 4, h: 3 }])
  expect(text(gh.read('photos/a/2.jpg'))).toBe('p2')
})
test('empty repo, and a repo with no log.json', async () => {
  const empty = start(null); await save(empty, entry('a')); expect(empty.log().entries).toHaveLength(1)
  const noLog = new FakeGitHub(); noLog.push({ 'README.md': 'x' }); await save(noLog, entry('a', { date: '2027-01-01' }))
  expect(noLog.log().entries).toHaveLength(1); expect(noLog.files()['README.md']).toBeTruthy()
  expect(noLog.log().planned).toEqual([{ runId: RUN, date: '2027-01-02' }])   // the plan the site shows by default survives
})
test('two people saving at the same moment both get in', async () => {
  const gh = start(); let raced = false
  gh.before = async (m) => { if (m === 'PATCH' && !raced) { raced = true; await save(gh, entry('b', { photos: [photo('hal')] })) } }
  await save(gh, entry('a', { photos: [photo('harry')] }))
  expect(gh.log().entries.map((e: Entry) => e.id).sort()).toEqual(['a', 'b'])
  expect(text(gh.read('photos/a/1.jpg'))).toBe('harry'); expect(text(gh.read('photos/b/1.jpg'))).toBe('hal')
  expect(gh.calls.filter(c => c === 'POST /git/blobs')).toHaveLength(2)     // conflict does not resend photos
})
test('eight at once', async () => {
  const gh = start()
  await Promise.all([...'abcdefgh'].map(id => save(gh, entry(id, { photos: [photo(id)] }))))
  expect(gh.log().entries).toHaveLength(8)
  for (const id of 'abcdefgh') expect(text(gh.read(`photos/${id}/1.jpg`))).toBe(id)
})
test('two people editing the same run: both sets of changes are kept', async () => {
  const gh = start(); await save(gh, entry('a', { photos: [photo('one'), photo('two')] })); const base = clean(gh, 'a')
  await save(gh, { ...base, note: 'windy', guests: [{ name: 'Sam', from: 0, to: 1 }], photos: [...base.photos, photo('theirs')] }, base)
  await save(gh, { ...base, km: 2.5, photos: [{ ...base.photos[1], caption: 'hi' }, photo('mine')] }, base)
  const e = clean(gh, 'a')
  expect(e).toMatchObject({ note: 'windy', km: 2.5, guests: [{ name: 'Sam' }] })
  expect(e.photos.map(p => text(gh.read(p.src)))).toEqual(['two', 'mine', 'theirs']); expect(e.photos[0].caption).toBe('hi')
  expect(gh.files()['photos/a/1.jpg']).toBeUndefined()
})
test('clearing a value counts as a change', async () => {
  const gh = start(); await save(gh, entry('a', { km: 3, note: 'x' })); const base = clean(gh, 'a')
  await save(gh, { ...base, km: undefined, note: undefined }, base)
  expect(gh.log().entries[0]).not.toHaveProperty('km'); expect(gh.log().entries[0]).not.toHaveProperty('note')
})
test('signal lost after the save went through: retry does not double up, and later edits still count', async () => {
  const gh = start(), progress: Progress = { blobs: {} }; let lose = true
  gh.after = m => { if (m === 'PATCH' && lose) throw new TypeError('gone') }
  gh.before = m => { if (m === 'GET' && lose && gh.calls.some(c => c.startsWith('PATCH'))) throw new TypeError('gone') }
  const e = entry('a', { photos: [photo('p1')] })
  await expect(save(gh, e, null, progress)).rejects.toMatchObject({ kind: 'offline' })
  expect(gh.log().entries).toHaveLength(1); lose = false
  const kept = JSON.parse(JSON.stringify(progress))    // as it comes back out of the draft
  await save(gh, { ...e, note: 'added later', photos: [photo('p1'), photo('p2')] }, null, kept)
  expect(gh.log().entries).toHaveLength(1); expect(gh.log().entries[0].note).toBe('added later')
  expect(gh.log().entries[0].photos.map((p: any) => p.src)).toEqual(['photos/a/1.jpg', 'photos/a/2.jpg'])
})
test('signal lost half way: sent photos are not sent again', async () => {
  const gh = start(), progress: Progress = { blobs: {} }; let n = 0, down = true
  gh.before = (_, p) => { if (p === '/git/blobs' && ++n > 2 && down) throw new TypeError('offline') }
  const e = entry('a', { photos: ['1', '2', '3', '4'].map(k => photo(k)) })
  await expect(save(gh, e, null, progress)).rejects.toBeInstanceOf(UploadError)
  expect(gh.log().entries).toHaveLength(0); expect(Object.keys(progress.blobs)).toHaveLength(2); down = false
  await save(gh, e, null, progress); expect(gh.blobs.size).toBeGreaterThan(0)
  expect(gh.log().entries[0].photos.map((p: any) => text(gh.read(p.src)))).toEqual(['1', '2', '3', '4'])
})
test('blobs GitHub has tidied away are sent again', async () => {
  const gh = start(); await save(gh, entry('a', { photos: [photo('p')] }), null, { blobs: { p: 'long-gone' } })
  expect(text(gh.read('photos/a/1.jpg'))).toBe('p')
})
test('editing a run somebody deleted stops and says so', async () => {
  const gh = start(); await save(gh, entry('a')); const base = clean(gh, 'a')
  await repoFor(gh).commit({ message: 'm', plan: r => removeEntry(r, 'a') })
  await expect(save(gh, { ...base, note: 'x' }, base)).rejects.toBeInstanceOf(EntryGone)
})
test('delete removes the run and only its photos, and can be repeated', async () => {
  const gh = start(); await save(gh, entry('a', { photos: [photo('1')] })); await save(gh, entry('ab', { photos: [photo('2')] }))
  const del = () => repoFor(gh).commit({ message: 'm', plan: r => removeEntry(r, 'a') })
  await del(); const n = gh.commits.size; await del()
  expect(gh.commits.size).toBe(n); expect(Object.keys(gh.files()).sort()).toEqual(['log.json', 'photos/ab/1.jpg'])
})
test('plans: set, move, clear, and done once run', async () => {
  const gh = start(), plan = (d: string | null) => repoFor(gh).commit({ message: 'm', plan: r => setPlan(r, RUN, d) })
  await plan('2027-01-09'); await plan('2027-01-02'); expect(gh.log().planned).toEqual([{ runId: RUN, date: '2027-01-02' }])
  await plan(null); expect(gh.log().planned).toEqual([]); await plan('2027-01-02'); await save(gh, entry('a')); expect(gh.log().planned).toEqual([])
})
test('a damaged log is never written over, and unknown data is left alone', async () => {
  const bad = start('{"version":1,"entr'); await expect(save(bad, entry('a'))).rejects.toThrow('damaged'); expect(bad.commits.size).toBe(1)
  const odd = start(JSON.stringify({ version: 1, extra: 1, entries: [{ id: 'weird', future: true }], planned: [] })); await save(odd, entry('a'))
  expect(odd.log()).toMatchObject({ extra: 1, entries: [{ id: 'weird', future: true }, { id: 'a' }] })
})
test('expired token', async () => {
  const gh = start(); gh.before = () => new Response('{"message":"Bad credentials"}', { status: 401 })
  await expect(save(gh, entry('a'))).rejects.toMatchObject({ kind: 'token' })
})
test('hostile log entries are dropped or cleaned', () => {
  const ok = { ...entry('ok'), note: 'a\u202eb\u0000' }
  const l = cleanLog({ entries: [null, 7, { ...ok, id: '../x' }, { ...ok, runId: '__proto__' }, { ...ok, date: '2027-02-31' }, ok, ok,
    { ...ok, id: 'p', km: 1e99, done: [[0, 99], [1, 0], 'x'], guests: [{ name: { a: 1 }, from: 0, to: 1 }], photos: [{ src: 'javascript:alert(1)' }, { src: 'https://evil.example/x.jpg' }, { src: 'photos/a/../../x.jpg' }, { src: 'photos/p/1.jpg', station: 'nowhere', caption: 5 }] }],
    planned: [{ runId: RUN, date: 'soon' }, { runId: RUN, date: '2027-01-02' }] }, net)
  expect(l.entries.map(e => e.id)).toEqual(['ok', 'p']); expect(l.entries[0].note).toBe('ab')
  expect(l.entries[1]).toMatchObject({ done: [[0, 1]], guests: [], photos: [{ src: 'photos/p/1.jpg' }] }); expect(l.entries[1].km).toBeUndefined()
  expect(l.entries[1].photos[0].station).toBeUndefined(); expect(l.planned).toHaveLength(1)
  expect(cleanLog('nonsense', net).entries).toEqual([])
})
