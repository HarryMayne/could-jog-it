// Who is unlocked on this phone. The token stays in this module's memory unless "remember" is ticked.
import { isVault, unlock, type Vault } from './vault'
const KEY = 'could-jog-it:upload'
let token: string | null = null
/** null means there is no vault.json yet: uploads have not been switched on. */
export async function loadVault(): Promise<Vault | null> {
  const load = () => fetch('data/vault.json', { cache: 'no-cache', signal: AbortSignal.timeout(20_000) })
  const r = await load().catch(() => load()).catch(() => { throw new Error('No signal. Try again.') })
  // A phone that has been let in before knows that there is one, so this is only a bad answer.
  const none = () => { try { if (localStorage.getItem(KEY)) throw new Error() } catch { throw new Error('The upload settings did not load.') } return null }
  if (r.status === 404) return none()
  if (!r.ok) throw new Error(`The upload settings did not load (${r.status}).`)
  // The dev server answers a missing file with the home page, so look before parsing.
  const text = await r.text()
  if (text.trimStart().startsWith('<')) return none()
  let v: unknown
  try { v = JSON.parse(text) } catch { v = null }
  if (!isVault(v)) throw new Error('The upload settings file is damaged. Run the password script again.')
  return v
}
export const currentToken = () => token
/** A remembered token only counts while vault.json is the one it came from, so a new password logs phones out. */
export function recall(v: Vault): string | null {
  if (token) return token
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (s && s.vault === v.iv && typeof s.token === 'string') return token = s.token
    if (s) localStorage.removeItem(KEY)
  } catch { /* storage blocked */ }
  return null
}
export async function signIn(v: Vault, password: string, remember: boolean) {
  token = await unlock(v, password)
  if (remember) try { localStorage.setItem(KEY, JSON.stringify({ vault: v.iv, token })) } catch { /* storage blocked: memory only */ }
  return token
}
let going: Promise<Entered> | undefined
export interface Entered { vault: Vault | null; token: string | null }
/** The vault, and the token if this device can open it alone. Everybody who asks while it is on its way shares the one try, and a try that worked is kept. */
export function enter(): Promise<Entered> {
  const mine = going ??= loadVault().then(async vault => ({ vault, token: vault && (recall(vault) ?? (vault.open ? await signIn(vault, vault.open, true) : null)) }))
  mine.then(e => { if (!e.token && going === mine) going = undefined }, () => { if (going === mine) going = undefined })
  return mine
}
export function forget() { token = null; going = undefined; try { localStorage.removeItem(KEY) } catch { /* nothing kept */ } }
