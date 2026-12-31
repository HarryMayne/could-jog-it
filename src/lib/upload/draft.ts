import { within } from './limit'
import type { Progress } from './github'
import type { DraftEntry, RawLog } from './log'
import type { Entry, Guest } from '../types'
// What is in the form, kept on this phone until it is saved. Photo bytes sit in their own store so that
// typing a caption does not rewrite every photo.
const open = () => new Promise<IDBDatabase>((yes, no) => {
  const r = indexedDB.open('could-jog-it', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('drafts'); r.result.createObjectStore('photos') }
  r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error)
})
let db: Promise<IDBDatabase> | undefined
/** An iPhone can close the database behind our back, or never answer, so anything but a full phone gets a second try on a new connection. Every step can safely be done twice. */
async function tx<T>(mode: IDBTransactionMode, f: (drafts: IDBObjectStore, photos: IDBObjectStore) => IDBRequest<T> | void, again = true): Promise<T | undefined> {
  const mine = db ??= open()
  try {
    const d = await within(5, mine)
    return await within(15, new Promise<T | undefined>((yes, no) => {
      const t = d.transaction(['drafts', 'photos'], mode), r = f(t.objectStore('drafts'), t.objectStore('photos'))
      t.oncomplete = () => yes(r?.result); t.onerror = t.onabort = () => no(t.error)
    }))
  } catch (e) {
    if ((e as Error | null)?.name === 'QuotaExceededError') throw e
    if (db === mine) db = undefined
    if (again) return tx(mode, f, false)
    throw e
  }
}
const range = (id: string) => IDBKeyRange.bound([id], [id, []])
/** The last thing asked of each draft. A slow save that is tried again must not undo what came after it: the words of a draft already sent would come back without their photos. */
const last = new Map<string, number>()
const next = (id: string) => { const n = (last.get(id) ?? 0) + 1; last.set(id, n); return () => last.get(id) === n }
export const saveDraft = (id: string, value: unknown) => { const still = next(id); return tx('readwrite', d => { if (still()) d.put(value, id) }) }
export const loadDraft = <T>(id: string) => tx<T>('readonly', d => d.get(id))
// Array buffers, not blobs: iPhones have a history of losing blobs from here.
export const savePhoto = (id: string, key: string, bytes: Uint8Array<ArrayBuffer>) => tx('readwrite', (_, p) => { p.put(bytes, [id, key]) })
export const loadPhoto = (id: string, key: string) => tx<Uint8Array<ArrayBuffer>>('readonly', (_, p) => p.get([id, key]))
export const dropPhoto = (id: string, key: string) => tx('readwrite', (_, p) => { p.delete([id, key]) })
export const dropDraft = (id: string) => { const still = next(id); return tx('readwrite', (d, p) => { if (still()) { d.delete(id); p.delete(range(id)) } }) }
/** Only the words. Its photos have each been taken out already, or are on their way in. */
export const dropForm = (id: string) => { const still = next(id); return tx('readwrite', d => { if (still()) d.delete(id) }) }
/** As it is kept. `ready` is what Save was pressed on, for as long as nothing has been changed since: it can be sent without the form. `came`: who came when the form was opened, with the taps that had not been sent. */
export interface Kept { form: { id: string; runId: string; date: string; parts: { from: number; to: number }[]; photos: { key?: string; hash?: string }[] }; base: Entry | null; progress: Progress; ready?: DraftEntry; came?: Guest[] }
/** What everybody else needs to know of a form not finished. `entry` is the run as it was when the form was opened. */
export interface Left { run: string; photos: number; ready: boolean; entry?: Entry }
/** Photos this phone has already sent, by entry, so that the same one is not added twice. */
const SENT = 'could-jog-it.sent'
const sentAll = (): Record<string, [string, string][]> => { try { return JSON.parse(localStorage.getItem(SENT)!) ?? {} } catch { return {} } }
export const sentTo = (id: string) => sentAll()[id] ?? []
export function remember(id: string, raw: RawLog, had: Set<string | undefined>, hashes: string[]) {
  // Ours are the new ones, in the order they were in the form.
  const ours = (raw.entries.find(e => e?.id === id)?.photos ?? []).map((p: any) => p?.src).filter((s: string) => !had.has(s)), all = sentAll()
  all[id] = [...all[id] ?? [], ...hashes.map((h, i): [string, string] => [h, ours[i]]).filter(x => x[1])]
  try { localStorage.setItem(SENT, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-20)))) } catch { /* private window */ }
}
/** Every form that was left unfinished, with how many photos in it have not been sent. */
export async function listDrafts(): Promise<(Left & { id: string })[]> {
  const ids = await tx<IDBValidKey[]>('readonly', d => d.getAllKeys()) ?? [], all = await tx<any[]>('readonly', d => d.getAll()) ?? []
  return ids.map((id, i) => {
    const d = all[i] as Kept | undefined, f = d?.form
    return { id: String(id), run: String(f?.runId ?? ''), photos: (f?.photos ?? []).filter(p => p?.key).length, ready: !!d?.ready, entry: d?.base ?? (f && { id: String(id), runId: f.runId, date: f.date, done: (f.parts ?? []).map((p): [number, number] => [p.from, p.to]), guests: [], photos: [] }) }
  })
}
