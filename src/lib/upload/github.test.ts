import { expect, test } from 'vitest'
import network from '../../../public/data/network.json'
import type { Entry, Network } from '../types'
import { FakeGitHub } from './fake'
import { PhotoRepo, saveEntry, UploadError, type Progress } from './github'
import { cleanText, cleanLog, EntryGone, putEntry, putPerson, removeEntry, revOf, setPlan, type DraftEntry } from './log'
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

// Failures a real Saturday could bring
const reply = (status: number, message: string, headers: Record<string, string> = {}) => new Response(JSON.stringify({ message }), { status, headers })
test('every save counts up, and saving nothing new does not', async () => {
  const gh = start(); expect((await save(gh, entry('a', { note: 'x' }))).rev).toBe(1); const r = await save(gh, entry('b', { date: '2027-01-09' })); expect(r.rev).toBe(2); expect(gh.log().rev).toBe(2)
  const base = clean(gh, 'a'), n = gh.commits.size; expect((await save(gh, base, base)).rev).toBe(2); expect(gh.commits.size).toBe(n)
  expect(revOf({ rev: 'x' })).toBe(0); expect(revOf({ rev: 1e300 })).toBe(0); expect(revOf(null)).toBe(0)
})
test('page dies after sending the save: the draft knows, and trying again changes nothing', async () => {
  const gh = start(); await save(gh, entry('a')); const base = clean(gh, 'a'), progress: Progress = { blobs: {} }; let draft = ''
  const e = { ...base, photos: [photo('p1'), photo('p2')] }, args = { entry: e, base, runs, message: 'm', bytes: (k: string) => new TextEncoder().encode(k) }
  await saveEntry(repoFor(gh), { ...args, progress, onprogress: () => { draft = JSON.stringify(progress) } })
  expect(JSON.parse(draft).attempt.sha).toBe(gh.main)
  await saveEntry(repoFor(gh), { ...args, progress: JSON.parse(draft) }); expect(clean(gh, 'a').photos).toHaveLength(2)
})
test('a save we lost track of altogether still does not double the photos', async () => {
  const gh = start(); await save(gh, entry('a')); const base = clean(gh, 'a'), e = { ...base, photos: [photo('p1'), photo('p2')] }
  await save(gh, e, base, { blobs: {} }); await save(gh, { ...e, photos: [photo('p1', { caption: 'hi' }), photo('p2'), photo('p3')] }, base, { blobs: {} })
  expect(clean(gh, 'a').photos.map(p => [text(gh.read(p.src)), p.caption])).toEqual([['p1', 'hi'], ['p2', undefined], ['p3', undefined]])
})
test('GitHub in trouble while we ask whether a save landed: not taken as a no', async () => {
  const gh = start(); gh.before = (_, p) => p.startsWith('/compare') ? reply(502, 'Bad gateway') : undefined
  await expect(repoFor(gh).landed('c1')).rejects.toThrow('not answering')
})
test('both tap Mark as done: one run', async () => {
  const gh = start(); await Promise.all([save(gh, entry('harry')), save(gh, entry('hal'))]); expect(gh.log().entries).toHaveLength(1)
  await save(gh, entry('later', { date: '2027-01-03' })); await save(gh, entry('more', { photos: [photo('p')] })); expect(gh.log().entries).toHaveLength(3)
})
test('a number is never used for a second photo', async () => {
  const gh = start(); await save(gh, entry('a', { photos: [photo('1'), photo('2')] })); let base = clean(gh, 'a')
  await save(gh, { ...base, photos: [base.photos[0]] }, base); base = clean(gh, 'a')
  await save(gh, { ...base, photos: [...base.photos, photo('3')] }, base); expect(clean(gh, 'a').photos.map(p => p.src)).toEqual(['photos/a/1.jpg', 'photos/a/3.jpg'])
})
test('two phones add the same guest over different stretches: one guest', () => {
  const raw = { version: 1 as const, planned: [], entries: [entry('a')] }, base = cleanLog(raw, net).entries[0], VIC = 'victoria-brixton-walthamstow-central'
  const wide = { ...raw, entries: [{ ...base, runId: VIC, done: [[0, 5]], guests: [{ name: 'Sam', from: 0, to: 5 }] }] }, b = { ...base, runId: VIC, done: [[0, 5]] as [number, number][] }
  expect(putEntry(wide, { ...b, guests: [{ name: 'sam ', from: 1, to: 2 }] }, b, runs).entry!.guests).toEqual([{ name: 'sam ', from: 1, to: 2 }])
})
test('25 photos on a signal that drops one request in four', async () => {
  const gh = start(), progress: Progress = { blobs: {} }, keys = Array.from({ length: 25 }, (_, i) => `photo ${i}`); let n = 0, tries = 0
  gh.before = () => { if (++n % 4 === 0) throw new TypeError('Load failed') }; gh.after = () => { if (n % 7 === 0) throw new TypeError('Load failed') }
  for (; tries < 9; tries++) try { await save(gh, entry('a', { photos: keys.map(k => photo(k)) }), null, progress); break } catch (e) { expect(e).toMatchObject({ kind: 'offline' }) }
  expect(tries).toBeLessThan(9); gh.before = gh.after = undefined
  expect(gh.log().entries).toHaveLength(1); expect(clean(gh, 'a').photos.map(p => text(gh.read(p.src)))).toEqual(keys)
})
test('photos sent are handed over to show at once, also when the reply is lost', async () => {
  const gh = start(), got = new Map<string, string>(), repo = repoFor(gh); repo.saved = (p, b) => got.set(p, text(b)!); let lose = true
  gh.after = m => { if (m === 'PATCH' && lose) { lose = false; throw new TypeError('gone') } }
  await saveEntry(repo, { entry: entry('a', { photos: [photo('p1')] }), base: null, runs, progress: { blobs: {} }, message: 'm', bytes: k => new TextEncoder().encode(k) })
  expect([...got]).toEqual([['photos/a/1.jpg', 'p1']])
})
test('rate limits: a short wait is waited out, a long one says how long', async () => {
  const gh = start(), waits: number[] = [], repo = new PhotoRepo('t', gh.fetch, async ms => { waits.push(ms) }); let n = 0
  gh.before = () => n++ ? undefined : reply(403, 'You have exceeded a secondary rate limit', { 'retry-after': '30' }); await repo.readLog(); expect(waits).toEqual([30_000])
  gh.before = () => reply(403, 'API rate limit exceeded', { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Date.now() / 1000 + 1190) }); await expect(repo.readLog()).rejects.toThrow('20 minutes'); expect(waits).toHaveLength(1)
})
test('a silly log is cut down to size and has nothing in it twice', () => {
  const g = (name: unknown) => ({ name, from: 0, to: 1 }), pic = { src: 'photos/a/1.jpg', w: 1, h: 20000 }, html = '<img src=x onerror=alert(1)>'
  const l = cleanLog({ version: 1, entries: Array.from({ length: 3000 }, (_, i) => ({ ...entry('e' + i), note: 'x'.repeat(1e4), guests: [g('Sam'), g(' sam'), g('\u200b'), g('\ud800'), ...Array.from({ length: 90 }, (_, k) => g(`${i} ${k}`))], photos: [pic, pic] })),
    planned: [{ runId: RUN, date: '2027-01-02', guests: ['Harry', 'Dom', 'dom', html, 'y'.repeat(1e6), 7] }, { runId: RUN, date: '2027-01-03' }] }, net)
  expect(l.entries).toHaveLength(1000); expect(l.entries[0]).toMatchObject({ photos: [{ src: 'photos/a/1.jpg', w: 4, h: 3 }] }); expect(l.entries.flatMap(e => e.photos)).toHaveLength(1)   // pages list photos by path, over every run
  expect(l.entries[0].note).toHaveLength(2000); expect(l.entries[0].guests.map(x => x.name).slice(0, 2)).toEqual(['Sam', '0 0']); expect(l.entries.flatMap(e => e.guests)).toHaveLength(2000)
  expect(l.planned).toEqual([{ runId: RUN, date: '2027-01-02', guests: ['Dom', html, 'y'.repeat(40)] }])   // HTML is only text: Svelte escapes it
})

// Quick saves
const plan = (r: PhotoRepo, d: string | null) => r.commit({ message: 'm', plan: raw => setPlan(raw, RUN, d) }), counted = async (gh: FakeGitHub, f: () => Promise<unknown>) => { const n = gh.calls.length; await f(); return gh.calls.slice(n) }
const face = (r: PhotoRepo, name: string) => r.commit({ message: 'm', plan: raw => putPerson(raw, { name }, 'aabbccdd'), photos: [{ key: 'face', bytes: () => new Uint8Array([1, 2, 3]) }] })
test('a small save is four calls in a row, and three straight after a look or another save', async () => {
  const gh = start(), r = repoFor(gh); expect(await counted(gh, () => plan(r, '2027-01-02'))).toHaveLength(4)
  expect(await counted(gh, () => plan(r, '2027-01-09'))).toHaveLength(3); expect(await counted(gh, () => face(r, 'Sam'))).toHaveLength(4)     // the face itself is the fourth
  const w = repoFor(gh); await w.warm(); expect(await counted(gh, () => w.commit({ message: 'm', plan: x => removeEntry(x, 'never') }))).toHaveLength(1)     // looks again before doing nothing
 ; expect(gh.log().rev).toBe(3); expect(gh.read('people/sam-aabbccdd.jpg')).toEqual(new Uint8Array([1, 2, 3]))
  gh.push({ 'other.txt': 'x' }); await plan(r, null); expect(gh.log().planned).toEqual([]); expect(gh.files()['other.txt']).toBeTruthy()     // the branch moved after we looked
})
test('undo straight after marking waits its turn, and undoing nothing does nothing', async () => {
  const gh = start(), r = repoFor(gh), mark = saveEntry(r, { entry: entry('a'), base: null, runs, progress: { blobs: {} }, message: 'm', bytes: () => new Uint8Array() }), undo = () => r.commit({ message: 'm', plan: x => removeEntry(x, 'a') })
  const [one, two] = await Promise.all([mark, undo()]); expect(one.entries).toHaveLength(1); expect(two.entries).toEqual([]); expect(gh.log().entries).toEqual([])
  const n = gh.commits.size; await undo(); await repoFor(gh).commit({ message: 'm', plan: x => removeEntry(x, 'never') }); expect(gh.commits.size).toBe(n)
  gh.before = () => { throw new TypeError('Load failed') }; await expect(undo()).rejects.toMatchObject({ kind: 'offline' }); gh.before = undefined; await plan(r, '2027-01-09'); expect(gh.log().planned).toHaveLength(1)     // one failure does not block the next
})
test('quick save, reply lost: once in the history, and somebody else’s later change stands', async () => {
  const gh = start(), r = repoFor(gh); let lose = true; await r.readLog()
  gh.after = m => { if (m === 'PATCH' && lose) { lose = false; gh.push({ 'log.json': JSON.stringify({ ...gh.log(), planned: [{ runId: RUN, date: '2027-02-02' }] }) }); throw new TypeError('gone') } }
  expect((await plan(r, '2027-01-09')).planned).toEqual([{ runId: RUN, date: '2027-02-02' }]); expect(gh.commits.size).toBe(3)
})
test('quick save, every reply lost, page closed: the next try finds it', async () => {
  const gh = start(), progress: Progress = { blobs: {} }; let dead = false
  gh.after = m => { if (m === 'PATCH') dead = true; if (dead) throw new TypeError('gone') }; gh.before = () => { if (dead) throw new TypeError('gone') }
  await expect(save(gh, entry('a', { note: 'one' }), null, progress)).rejects.toMatchObject({ kind: 'offline' }); gh.before = gh.after = undefined; expect(progress.attempt!.sha).toBe(gh.main)
  await save(gh, entry('a', { note: 'two' }), null, JSON.parse(JSON.stringify(progress))); expect(gh.log().entries).toMatchObject([{ id: 'a', note: 'two' }])
})
test('two phones making quick saves at once, both with a look already in hand', async () => {
  const gh = start(), a = repoFor(gh), b = repoFor(gh); await Promise.all([a.warm(), b.warm()]); await Promise.all([face(a, 'Ann'), face(b, 'Bo'), plan(a, '2027-01-09')])
  expect(gh.log().people.map((p: any) => p.name)).toEqual(expect.arrayContaining(['Ann', 'Bo'])); expect(gh.log().planned).toHaveLength(1); expect(gh.log().rev).toBe(3)
})
test('GraphQL reads refused: the long way, and it is not asked again', async () => {
  const gh = start(), r = repoFor(gh); gh.noGraph = true; await face(r, 'Sam'); expect(gh.log().people.some((p: any) => p.name === 'Sam')).toBe(true); expect(await counted(gh, () => plan(r, '2027-01-09'))).not.toContain('POST /graphql')
  const g2 = start(); g2.before = (_, p) => p === '/graphql' ? reply(403, 'Resource not accessible by personal access token') : undefined; await plan(repoFor(g2), '2027-01-09'); expect(g2.log().planned).toHaveLength(1)
})
test('deleting a run with photos still takes its photos', async () => {
  const gh = start(), r = repoFor(gh); await save(gh, entry('a', { photos: [photo('1')] })); await r.warm(); await r.commit({ message: 'm', plan: x => removeEntry(x, 'a') }); expect(Object.keys(gh.files())).toEqual(['log.json'])
})
test('no commit ever carries anybody’s own name or email', async () => {
  const US = 'Could Jog It <uploads@could-jog-it.invalid>', all: FakeGitHub[] = []
  for (const noGraph of [false, true]) for (const gh of [start(null), start()]) {
    const theirs = gh.commits.size, r = repoFor(gh); gh.noGraph = noGraph; all.push(gh)
    await face(r, 'Sam'); await plan(r, '2027-01-09'); await saveEntry(r, { entry: entry('a', { photos: [photo('1'), photo('2'), photo('3')] }), base: null, runs, progress: { blobs: {} }, message: 'm', bytes: k => new TextEncoder().encode(k) })
    gh.push({ 'other.txt': 'x' }); await plan(r, null); await r.commit({ message: 'm', plan: x => removeEntry(x, 'a') })     // a conflict, then a delete
    const made = [...gh.commits.values()].slice(theirs).filter(c => c.message !== 'someone else'); expect(made.length).toBeGreaterThan(4)
    for (const c of made) expect(c.by).toEqual([US, US])
    expect(gh.calls.filter(c => !c.startsWith('GET')).map(c => c.split('/').slice(0, 3).join('/')).filter(c => !['POST /git/blobs', 'POST /git/trees', 'POST /git/commits', 'PATCH /git/refs', 'PUT /contents/log.json', 'POST /graphql'].includes(c))).toEqual([])
  }
})
test('trouble reading the log is never taken for an empty log', async () => {
  const gh = start(); await save(gh, entry('a', { note: 'keep me' })); const target = { oid: gh.main, tree: { oid: 'x' }, log: null, people: null, photos: null }
  for (const bad of [{ errors: [{ type: 'NOT_FOUND', path: ['repository', 'ref', 'target', 'log'] }] }, { errors: [{ message: 'Something went wrong' }] }, {}]) {
    gh.before = (_, p) => p === '/graphql' ? new Response(JSON.stringify({ data: { repository: { ref: { target } } }, ...bad })) : undefined
    await plan(repoFor(gh), '2027-01-09'); expect(gh.log().entries).toMatchObject([{ id: 'a', note: 'keep me' }])
  }
  gh.before = (_, p) => p === '/graphql' ? reply(502, 'x') : p.startsWith('/contents') ? reply(500, 'x') : undefined; const n = gh.main; await expect(plan(repoFor(gh), '2027-01-10')).rejects.toThrow(); expect(gh.main).toBe(n)
})

// A run taken back while the other phone still had photos for it
const late = async (gh: FakeGitHub, anew: boolean, e: DraftEntry, base: Entry, progress: Progress = { blobs: {} }) => saveEntry(repoFor(gh), { entry: e, base, runs, progress, anew, message: 'm', bytes: k => new TextEncoder().encode(k) })
test('3: photos for a run that was undone are saved when asked for, with the plan used up and everybody on it', async () => {
  const gh = start(JSON.stringify({ version: 1, entries: [], planned: [{ runId: RUN, date: '2027-01-02', guests: ['Dom'] }] })); await save(gh, entry('a', { guests: [{ name: 'Dom', from: 0, to: 1 }] })); const base = clean(gh, 'a')
  await repoFor(gh).commit({ message: 'm', plan: r => setPlan(removeEntry(r, 'a').log, RUN, '2027-01-02', ['Dom', 'Zoe']) })
  const e = { ...base, photos: [photo('p1'), photo('p2')] }; await expect(late(gh, false, e, base)).rejects.toBeInstanceOf(EntryGone)
  const progress: Progress = { blobs: {} }; await late(gh, true, e, base, progress); await late(gh, true, e, base, { blobs: progress.blobs }); await late(gh, true, e, base, progress)     // and again, as if the answer had been lost
  const [now, more] = cleanLog(gh.log(), net).entries; expect(more).toBeUndefined(); expect(now.id).not.toBe('a'); expect(progress.attempt!.entry!.id).toBe(now.id)
  expect(now.photos.map(p => text(gh.read(p.src)))).toEqual(['p1', 'p2']); expect(now.guests.map(g => g.name).sort()).toEqual(['Dom', 'Zoe']); expect(now.plan).toEqual({ date: '2027-01-02', guests: ['Dom', 'Zoe'] }); expect(gh.log().planned).toEqual([])
})
test('3: undone and marked again under another name: the photos join it', async () => {
  const gh = start(); await save(gh, entry('a')); const base = clean(gh, 'a'); await repoFor(gh).commit({ message: 'm', plan: r => removeEntry(r, 'a') }); await save(gh, entry('b', { guests: [{ name: 'Sam', from: 0, to: 1 }] }))
  await late(gh, false, { ...base, photos: [photo('p1')] }, base); expect(gh.log().entries).toHaveLength(1); expect(clean(gh, 'b')).toMatchObject({ guests: [{ name: 'Sam' }], photos: [{ src: 'photos/b/1.jpg' }] })
})
test('3: saved, then deleted by the other phone before we heard: the photos are still ours to save', async () => {
  const gh = start(), progress: Progress = { blobs: {} }; await save(gh, entry('a')); const base = clean(gh, 'a'), e = { ...base, photos: [photo('p1')] }
  await late(gh, true, e, base, progress); await late(gh, true, e, base, progress); expect(clean(gh, 'a').photos).toHaveLength(1); await repoFor(gh).commit({ message: 'm', plan: r => removeEntry(r, 'a') }); await late(gh, true, e, base, progress)
  expect(gh.log().entries).toHaveLength(1); expect(text(gh.read(gh.log().entries[0].photos[0].src))).toBe('p1')
})
test('the answer was lost, and the save had taken in what the other phone added: trying again takes nothing of theirs away', async () => {
  const gh = start(), progress: Progress = { blobs: {} }; await save(gh, entry('a')); const base = clean(gh, 'a')
  await save(gh, { ...base, km: 6, guests: [{ name: 'Zoe', from: 0, to: 1 }], photos: [photo('theirs')] }, base); const e = { ...base, photos: [photo('mine')] }
  await save(gh, e, base, progress); await save(gh, e, base, progress)
  expect(clean(gh, 'a')).toMatchObject({ km: 6, guests: [{ name: 'Zoe' }] }); expect(clean(gh, 'a').photos.map(p => text(gh.read(p.src))).sort()).toEqual(['mine', 'theirs'])
})
test('a run deleted and marked again never uses a photo’s name twice', async () => {
  const gh = start(), del = () => repoFor(gh).commit({ message: 'm', plan: r => removeEntry(r, 'a') }); await save(gh, entry('a', { photos: [photo('1'), photo('2')] })); await del(); await save(gh, entry('a')); await del(); await save(gh, entry('a')); const base = clean(gh, 'a')
  await save(gh, { ...base, photos: [photo('3')] }, base); expect(clean(gh, 'a').photos.map(p => p.src)).toEqual(['photos/a/3.jpg'])
})
test('words typed on two phones are both kept, even when the answer to the first try is lost', async () => {
  const gh = start(); await save(gh, entry('a', { note: 'Cold.', minutes: 30 })); const base = clean(gh, 'a')
  await save(gh, { ...base, note: 'Cold. Laptop.', minutes: 36 }, base)
  await save(gh, { ...base, note: 'Cold. Phone.' }, base); expect(gh.log().entries[0]).toMatchObject({ note: 'Cold. Laptop.\n\nPhone.', minutes: 36 })
  const g2 = start(); await save(g2, entry('a', { note: 'Cold.', minutes: 30 })); const was = clean(g2, 'a'), progress: Progress = { blobs: {} }, mine = { ...was, note: 'Cold. Phone.', minutes: 40 }, late = (e: DraftEntry) => saveEntry(repoFor(g2), { entry: e, base: was, runs, progress, late: true, message: 'm', bytes: k => new TextEncoder().encode(k) })
  await save(g2, { ...was, note: 'Cold. Laptop.', minutes: 36 }, was); let dead = false
  g2.after = m => { if (m === 'PATCH') dead = true; if (dead) throw new TypeError('gone') }; g2.before = () => { if (dead) throw new TypeError('gone') }
  await expect(late(mine)).rejects.toMatchObject({ kind: 'offline' }); g2.before = g2.after = undefined; await late(mine)
  expect(g2.log().entries).toMatchObject([{ note: 'Cold. Laptop.\n\nPhone.', minutes: 36 }])     // sent by itself, so the time saved since is not replaced unseen
  await late({ ...mine, note: 'Cold. Phone. More.' }); expect(g2.log().entries[0].note).toMatch(/Laptop/); expect(g2.log().entries[0].note).toMatch(/More/)
})

test('emoji in a name or a note stay whole', () => {
  const runner = 'Sam \u{1F3C3}\u200d\u2640\ufe0f'; expect(cleanText(runner, 40)).toBe(runner); expect(cleanText('a'.repeat(39) + '\u{1F600}x', 40)).toBe('a'.repeat(39) + '\u{1F600}'); expect(cleanText('a\u202eb\ud800', 40)).toBe('ab')
})
test('signal that never answers is given up after one go, and sent once later', async () => {
  const gh = start(), progress: any = { blobs: {} }; let n = 0
  gh.before = () => { n++; throw new DOMException('The operation timed out.', 'TimeoutError') }
  await expect(save(gh, entry('a', { note: 'one' }), null, progress)).rejects.toMatchObject({ kind: 'offline' }); expect(n).toBe(1)
  gh.before = undefined; await save(gh, entry('a', { note: 'one' }), null, progress); expect(gh.log().entries.filter((e: any) => e.id === 'a')).toHaveLength(1)
})
test('only the quick way to look is down: the long way still saves', async () => {
  const gh = start(); gh.before = (_, p) => p === '/graphql' ? new Response('<html>Bad gateway</html>', { status: 502 }) : undefined
  await plan(repoFor(gh), '2027-01-09'); expect(gh.log().planned).toHaveLength(1)
})
