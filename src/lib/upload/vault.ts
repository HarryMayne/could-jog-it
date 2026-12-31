// The upload token, locked with the shared password. Also imported by tools/set-password.mjs under
// plain Node, so no imports and no syntax that needs compiling.
/** `open` is there while uploads need no password: it is the password, for all to see, and the site types it itself. */
export interface Vault { v: 1; kdf: 'PBKDF2-SHA256'; iterations: number; salt: string; iv: string; data: string; open?: string }
export const ITERATIONS = 1_000_000
export const MIN_ITERATIONS = 600_000
export const MIN_PASSWORD = 16
export class WrongPassword extends Error { constructor() { super('That password is not right.') } }

const AAD = new TextEncoder().encode('could-jog-it upload token v1')
export function toBase64(b: Uint8Array): string {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
export const fromBase64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), c => c.charCodeAt(0))
/** Phones like to add a space after a word, so spacing never matters. Capitals do. */
export const tidyPassword = (p: string) => p.normalize('NFKC').trim().replace(/\s+/g, ' ')

async function key(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(tidyPassword(password)), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
export async function lock(token: string, password: string): Promise<Vault> {
  if (tidyPassword(password).length < MIN_PASSWORD) throw new Error(`The password needs at least ${MIN_PASSWORD} characters.`)
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, await key(password, salt, ITERATIONS), new TextEncoder().encode(token))
  return { v: 1, kdf: 'PBKDF2-SHA256', iterations: ITERATIONS, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(data)) }
}
export function isVault(x: any): x is Vault {
  return !!x && x.v === 1 && x.kdf === 'PBKDF2-SHA256' && Number.isInteger(x.iterations) && x.iterations >= MIN_ITERATIONS && x.iterations <= 10_000_000
    && (x.open === undefined || typeof x.open === 'string' && !!x.open) && [x.salt, x.iv, x.data].every(s => typeof s === 'string' && /^[A-Za-z0-9+/]+=*$/.test(s))
}
export async function unlock(v: Vault, password: string): Promise<string> {
  if (!isVault(v)) throw new Error('The upload settings file is damaged.')
  const k = await key(password, fromBase64(v.salt), v.iterations)
  let out: ArrayBuffer
  try { out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(v.iv), additionalData: AAD }, k, fromBase64(v.data)) } catch { throw new WrongPassword() }
  return new TextDecoder().decode(out)
}
