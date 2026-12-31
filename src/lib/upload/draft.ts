// What is in the form, kept on this phone until it is saved. Photo bytes sit in their own store so that
// typing a caption does not rewrite every photo.
const open = () => new Promise<IDBDatabase>((yes, no) => {
  const r = indexedDB.open('could-jog-it', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('drafts'); r.result.createObjectStore('photos') }
  r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error)
})
let db: Promise<IDBDatabase> | undefined
async function tx<T>(mode: IDBTransactionMode, f: (drafts: IDBObjectStore, photos: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await (db ??= open().catch(e => { db = undefined; throw e }))
  return new Promise((yes, no) => {
    const t = d.transaction(['drafts', 'photos'], mode), r = f(t.objectStore('drafts'), t.objectStore('photos'))
    t.oncomplete = () => yes(r?.result); t.onerror = t.onabort = () => no(t.error)
  })
}
const range = (id: string) => IDBKeyRange.bound([id], [id, []])
export const saveDraft = (id: string, value: unknown) => tx('readwrite', d => { d.put(value, id) })
export const loadDraft = <T>(id: string) => tx<T>('readonly', d => d.get(id))
// Array buffers, not blobs: iPhones have a history of losing blobs from here.
export const savePhoto = (id: string, key: string, bytes: Uint8Array<ArrayBuffer>) => tx('readwrite', (_, p) => { p.put(bytes, [id, key]) })
export const loadPhoto = (id: string, key: string) => tx<Uint8Array<ArrayBuffer>>('readonly', (_, p) => p.get([id, key]))
export const dropPhoto = (id: string, key: string) => tx('readwrite', (_, p) => { p.delete([id, key]) })
export const dropDraft = (id: string) => tx('readwrite', (d, p) => { d.delete(id); p.delete(range(id)) })
/** Every form that was left unfinished, with how many photos in it have not been sent. */
export async function listDrafts(): Promise<{ id: string; photos: number }[]> {
  const ids = await tx<IDBValidKey[]>('readonly', d => d.getAllKeys()) ?? [], all = await tx<any[]>('readonly', d => d.getAll()) ?? []
  return ids.map((id, i) => ({ id: String(id), photos: (all[i]?.form?.photos ?? []).filter((p: any) => p?.key).length }))
}
