// The way to the photo repo, shared by everything that edits: asks for the password only if this device does not have it.
import { isDemo, keepLog, keepPhoto, type World } from '../data'
import type { FakeGitHub } from './fake'
import { ours, PhotoRepo, UploadError } from './github'
import { arrange, cleanLog, putPerson, type RawLog } from './log'
import { say } from './names'
import { currentToken, enter, forget, loadVault } from './session'
import type { Vault } from './vault'

/** `lost`: the last thing asked of GitHub went unanswered. */
export const signal = $state({ lost: false })

export class Gate {
  view = $state<'open' | 'locked' | 'off'>('open'); busy = $state(''); notice = $state(''); error = $state('')
  vault = $state.raw<Vault>(); repo = $state.raw<PhotoRepo>(); fake = $state.raw<FakeGitHub>()
  /** What to carry on with once the password is in. */
  next: () => void = () => {}
  demo = isDemo()
  private world: World
  constructor(world: World) { this.world = world }

  private real(token: string) { const r = new PhotoRepo(token); r.heard = yes => { signal.lost = !yes }; r.saved = (path, b) => { keepPhoto(path, new Uint8Array(b)) }; return r }

  /** Call when a form opens: gets the slow part of ready() out of the way. Says nothing, whatever happens, and can be called any number of times. */
  warm() { if (!this.demo) enter().then(({ token }) => { if (token) return this.real(token).warm() }).catch(() => {}) }
  async ready(then: () => void) {
    if (this.busy) return
    this.next = then; this.notice = this.error = ''; this.view = 'open'
    if (!this.repo || (!this.demo && !currentToken())) {
      this.busy = 'Loading'
      try {
        if (this.demo) {
          const g = globalThis as { couldJogItDemo?: FakeGitHub }       // one pretend repo per page load, so edits carry across pages
          if (!g.couldJogItDemo) { const { FakeGitHub } = await import('./fake'); g.couldJogItDemo ??= new FakeGitHub(); if (!g.couldJogItDemo.main) g.couldJogItDemo.push({ 'log.json': JSON.stringify(this.world.log) }) }
          this.fake = g.couldJogItDemo; this.repo = new PhotoRepo('demo', this.fake.fetch, undefined, ours)
        } else {
          const { vault: v, token: t } = await enter()
          if (!v) { this.view = 'off'; return }
          this.vault = v
          if (!t) { this.view = 'locked'; return }
          this.repo = this.real(t)
        }
      } catch (e) { this.error = say(e); return } finally { this.busy = '' }
    }
    then()
  }
  unlocked = (token: string) => { this.repo = this.real(token); this.view = 'open'; this.notice = this.error = ''; this.next() }
  /** A dead key logs this device out, and asks for the password again. */
  problem = (e: unknown) => {
    if (this.demo || !(e instanceof UploadError) || e.kind !== 'token') return
    forget(); this.repo = undefined
    if (this.vault?.open) { this.error = e.message; return }       // there is no password to ask for
    this.notice = e.message
    if (this.vault) this.view = 'locked'; else loadVault().then(v => { if (v) { this.vault = v; this.view = 'locked' } }).catch(() => {})
  }
  /** Show it straight away on this device, and after a reload: the public copy lags by up to five minutes. */
  show = (raw: RawLog) => {
    if (!this.demo) keepLog(raw)
    const log = cleanLog(raw, this.world.net), here = (src: string) => this.fake?.dataUrl(src) ?? src
    this.world.log = { ...log, entries: log.entries.map(e => ({ ...e, photos: e.photos.map(p => ({ ...p, src: here(p.src) })) })), ...(log.people && { people: log.people.map(p => p.photo ? { ...p, photo: here(p.photo) } : p) }) }
  }
  /** Keep the board in this order. Call it through ready(), like person(). */
  async arrange(names: string[]) { this.show(await this.repo!.commit({ message: 'Board: new order', plan: raw => arrange(raw, names) })) }
  /** Put someone on the board, or change their photo or their locked email. The photo has already been cropped and stripped. */
  async person(who: { name: string; host?: boolean; mail?: string; fresh?: boolean }, face?: Uint8Array<ArrayBuffer>) {
    const hash = face && [...new Uint8Array(await crypto.subtle.digest('SHA-256', face))].slice(0, 4).map(b => b.toString(16).padStart(2, '0')).join('')
    this.show(await this.repo!.commit({ message: `Board: ${who.name}`, plan: raw => putPerson(raw, who, hash), photos: face ? [{ key: 'face', bytes: () => face }] : [] }))
  }
}
