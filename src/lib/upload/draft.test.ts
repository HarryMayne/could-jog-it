// The photos on this phone, when the browser closes their database or stops answering.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { FakeDB, FakeRange } from './testdb'
import { within } from './limit'
let db: FakeDB
const real = setTimeout
beforeEach(() => { vi.resetModules(); db = new FakeDB(); vi.stubGlobal('indexedDB', db); vi.stubGlobal('IDBKeyRange', FakeRange); vi.stubGlobal('setTimeout', (f: () => void, ms = 0) => real(f, ms / 500)) })
afterEach(() => vi.unstubAllGlobals())
const bytes = new Uint8Array([1, 2, 3])
test('a database that was closed is opened again', async () => {
  const s = await import('./draft'); await s.saveDraft('a', { x: 1 }); await s.savePhoto('a', 'k', bytes); expect(db.opened).toBe(1)
  db.drop(); expect(await s.loadDraft('a')).toEqual({ x: 1 }); db.drop(); expect(await s.loadPhoto('a', 'k')).toEqual(bytes); expect(db.opened).toBe(3)
})
test('a full phone is not asked twice', async () => { const s = await import('./draft'); db.full = true; await expect(s.saveDraft('a', 1)).rejects.toMatchObject({ name: 'QuotaExceededError' }); expect(db.opened).toBe(1) })
test('a database that never answers is given up on, and works again when it does', async () => {
  const s = await import('./draft'); db.dead = true; await expect(s.loadDraft('a')).rejects.toThrow(); db.dead = false; await s.saveDraft('a', 1); expect(await s.loadDraft('a')).toBe(1)
})
test('a limit lets the answer through, and passes on what went wrong', async () => {
  expect(await within(5, Promise.resolve(1))).toBe(1); await expect(within(5, Promise.reject(new Error('no')))).rejects.toThrow('no'); await expect(within(2, new Promise(() => {}))).rejects.toThrow('too long')
})
test('a slow save that is tried again does not bring back a draft that has been sent', async () => {
  const s = await import('./draft'); await s.savePhoto('a', 'k', bytes)
  db.dead = true; const slow = s.saveDraft('a', 1); await new Promise(r => real(r, 5)); db.dead = false
  await s.dropDraft('a'); await slow; expect(await s.loadDraft('a')).toBeUndefined()
  await s.saveDraft('a', 2); expect(await s.loadDraft('a')).toBe(2)
})
