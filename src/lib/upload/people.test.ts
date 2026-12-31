import { expect, test } from 'vitest'
import network from '../../../public/data/network.json'
import { GUESTS } from '../config'
import { board, runCount } from '../people'
import type { Log, Network } from '../types'
import { FakeGitHub } from './fake'
import { PhotoRepo } from './github'
import { arrange, cleanLog, dropPerson, parseRaw, putPerson, setPlan } from './log'
const net = network as unknown as Network, runs = new Map(net.runs.map(r => [r.id, r]))
const run = net.runs.find(r => r.id === 'victoria-brixton-walthamstow-central')!
const old = { version: 1, entries: [{ id: 'a', runId: run.id, date: '2027-01-02', done: [[0, 3]], guests: [{ name: 'Sam', from: 0, to: 3 }, { name: 'dom', from: 0, to: 3 }], photos: [] }], planned: [] }

test('an old log loads, with the starting names and anyone a run names', () => {
  const log = cleanLog(old, net); expect(log).not.toHaveProperty('people')
  const b = board(log, runs); expect(b.map(f => f.name)).toEqual(['Harry', 'Hal', ...GUESTS, 'Sam'])
  expect(b.filter(runCount).map(f => [f.name, f.saved])).toEqual([['Dom', true], ['Sam', false]])
})
test('add, change the photo, take the photo off, remove', () => {
  let c = putPerson(parseRaw(JSON.stringify(old)), { name: ' Sam ' }, 'aa'); expect(c.files).toEqual([{ path: 'people/sam-aa.jpg', key: 'face' }]); expect(c.log.people).toHaveLength(GUESTS.length + 1)
  const again = putPerson(c.log, { name: 'Sam' }, 'aa'); expect(again.log).toEqual(c.log); expect(again.remove).toEqual([])
  c = putPerson(c.log, { name: 'sam' }, 'bb'); expect(c.remove).toEqual([]); expect(putPerson(c.log, { name: 'Sam' }, 'cc').remove).toEqual(['people/sam-aa.jpg']); expect(c.log.people).toHaveLength(GUESTS.length + 1)
  const off = dropPerson(c.log, 'Sam', true); expect(off.remove).toEqual(['people/sam-bb.jpg', 'people/sam-aa.jpg']); expect(off.log.people as object[]).toContainEqual({ id: 'sam', name: 'Sam' })
  expect(board(cleanLog(dropPerson(c.log, 'Sam', false).log, net), runs).find(f => f.name === 'Sam')!.did).toHaveLength(1)
  const host = putPerson(c.log, { name: 'Hal', host: true }, 'cc'); expect(board(cleanLog(host.log, net), runs)[1]).toMatchObject({ name: 'Hal', host: true, photo: 'people/hal-cc.jpg' })
})
test('two names with the same letters get different ids, and junk is dropped', () => {
  const a = putPerson(putPerson(parseRaw(null), { name: 'Zoe' }).log, { name: 'Zoe!' }).log.people as { id: string }[]; expect(new Set(a.map(p => p.id)).size).toBe(a.length)
  const log = cleanLog({ ...old, people: [null, { id: 'x', name: 'X', photo: 'https://elsewhere/x.jpg' }, { id: '../y', name: 'Y' }, { id: 'z', name: 'x' }] }, net) as Log; expect(log.people).toEqual([{ id: 'x', name: 'X' }])
})
test('a photo reaches the repo, and the one before stays until the next', async () => {
  const gh = new FakeGitHub(); gh.push({ 'log.json': JSON.stringify(old) }); const repo = new PhotoRepo('t', gh.fetch), add = (h: string) => repo.commit({ message: 'x', plan: r => putPerson(r, { name: 'Sam' }, h), photos: [{ key: 'face', bytes: () => new Uint8Array([1, 2]) }] })
  await add('aa'); await add('bb'); expect(Object.keys(gh.files()).sort()).toEqual(['log.json', 'people/sam-aa.jpg', 'people/sam-bb.jpg'])
  await add('cc'); expect(Object.keys(gh.files()).sort()).toEqual(['log.json', 'people/sam-bb.jpg', 'people/sam-cc.jpg'])
  await repo.commit({ message: 'x', plan: r => dropPerson(r, 'Sam', false) }); expect(Object.keys(gh.files())).toEqual(['log.json']); await add('dd'); expect(gh.log().entries).toEqual(old.entries)
})
test('keeps who is coming when only the date of a plan changes', () => {
  const at = (raw: any) => (raw.log as any).planned
  const a = setPlan({ version: 1, entries: [], planned: [] }, run.id, '2027-01-02', ['Dom']); expect(at(a)).toEqual([{ runId: run.id, date: '2027-01-02', guests: ['Dom'] }])
  const b = setPlan(a.log as any, run.id, '2027-01-09'); expect(at(b)).toEqual([{ runId: run.id, date: '2027-01-09', guests: ['Dom'] }])
  expect(at(setPlan(b.log as any, run.id, '2027-01-09', []))).toEqual([{ runId: run.id, date: '2027-01-09' }])
})
test('two phones add the same name at once: one person', async () => {
  const gh = new FakeGitHub(); gh.push({ 'log.json': JSON.stringify(old) }); const add = (name: string) => new PhotoRepo('t', gh.fetch, async () => {}).commit({ message: 'x', plan: r => putPerson(r, { name }) })
  await Promise.all([add('Zed'), add(' zed'), add('Jose\u0301'), add('Jos\u00e9')]); expect(gh.log().people.map((p: any) => p.name.toLowerCase()).filter((n: string) => /zed|jos/.test(n)).sort()).toEqual(['jos\u00e9', 'zed'])
})
test('a new order for the board: names in order, then the rest', () => {
  const who = (raw: any) => raw.people.map((p: any) => p?.name), raw = { version: 1 as const, entries: [], planned: [], people: ['Harry', 'Ann', 'Bo', 'Cy'].map(name => ({ id: name, name, extra: 1 })) }
  expect(who(arrange(raw, ['Cy', 'Bo', 'Ann']).log)).toEqual(['Cy', 'Bo', 'Ann', 'Harry']); expect(arrange(raw, ['Harry', 'Ann']).log).toBe(raw); expect(arrange(raw, []).log).toBe(raw)
  const newer = { ...raw, people: [...raw.people.filter(p => p.name !== 'Bo'), { id: 'z', name: 'Zed', extra: 1 }] }     // Bo was removed and Zed added on the other phone
  const done = arrange(newer, ['cy ', 'Bo', 'Ann', 'Cy', 'Harry']).log as any; expect(who(done)).toEqual(['Cy', 'Ann', 'Harry', 'Zed']); expect(done.people.every((p: any) => p.extra === 1)).toBe(true)
  expect(who(arrange({ ...raw, people: [null, ...raw.people, { id: 'a2', name: 'ann' }] as any }, ['Bo', 'Ann']).log)).toEqual(['Bo', 'Ann', 'ann', undefined, 'Harry', 'Cy'])
})
test('a new order puts the hosts and people who are only on a run on the board', () => {
  const names = ['Sam', 'Hal', ...GUESTS, 'Harry'], first = arrange(parseRaw(JSON.stringify(old)), names).log as any
  expect(first.people.map((p: any) => p.name)).toEqual(names); expect(first.people.filter((p: any) => p.host).map((p: any) => p.name)).toEqual(['Hal', 'Harry'])
  expect(cleanLog(first, net).people).toHaveLength(names.length); expect(arrange(first, names).log).toBe(first)     // every id is good, and again changes nothing
})
test('the board keeps the order it was given, hosts and all, once both hosts are on it', () => {
  const at = (names: string[]) => board(cleanLog({ version: 1, entries: old.entries, planned: [], people: names.map(name => ({ id: name.toLowerCase(), name })) }, net), runs).map(f => f.name)
  expect(at(['Dom', 'Hal', 'Zed', 'Harry'])).toEqual(['Dom', 'Hal', 'Zed', 'Harry', 'Sam']); expect(at(['Dom', 'Hal'])).toEqual(['Harry', 'Hal', 'Dom', 'Sam'])
})

test('two friends with one name: the second is refused, and a save whose answer was lost goes through again', () => {
  const none = { version: 1, planned: [], entries: [], people: [] } as any
  const one = putPerson(none, { name: 'Sam', mail: 'A', fresh: true }, 'aaaa').log as any
  expect(putPerson(one, { name: 'Sam', mail: 'A', fresh: true }, 'aaaa').log.people).toEqual(one.people)
  expect(() => putPerson(one, { name: 'sam', mail: 'B', fresh: true })).toThrow('Sam is already a member.')
  expect(() => putPerson(one, { name: 'sam', fresh: true }, 'bbbb')).toThrow('Sam is already a member.')
  expect((putPerson(one, { name: 'Sam', mail: 'B' }, 'bbbb').log as any).people[0]).toMatchObject({ mail: 'B', photo: expect.stringContaining('bbbb') })
})

test('somebody added is not confirmed until they say so, and a new day asks again', () => {
  const run = 'waterloo-city-waterloo-bank', none = { version: 1, entries: [], planned: [{ runId: run, date: '2027-01-02' }] } as any
  const at = (l: any) => l.planned.find((p: any) => p.runId === run)
  const added = setPlan(none, run, '2027-01-02', ['Dom', 'Sam'], { Dom: true, Sam: true }).log
  expect(at(added)).toEqual({ runId: run, date: '2027-01-02', guests: ['Dom', 'Sam'] })
  const yes = setPlan(added, run, '2027-01-02', undefined, { dom: 'yes' }).log
  expect(at(yes).yes).toEqual(['Dom'])
  expect(at(setPlan(yes, run, '2027-01-02', undefined, { Dom: true, Sam: true }).log).yes).toEqual(['Dom'])
  expect(at(setPlan(yes, run, '2027-01-02', undefined, { Dom: 'asked' }).log).yes).toBeUndefined()
  expect(at(setPlan(yes, run, '2027-01-02', ['Sam'], { Dom: false }).log)).toEqual({ runId: run, date: '2027-01-02', guests: ['Sam'] })
  expect(at(setPlan(yes, run, '2027-01-09').log)).toEqual({ runId: run, date: '2027-01-09', guests: ['Dom', 'Sam'] })
  expect(at(cleanLog({ ...yes, planned: [{ ...at(yes), yes: ['Dom', 'Nobody'] }] }, network as unknown as Network))).toMatchObject({ yes: ['Dom'] })
})
