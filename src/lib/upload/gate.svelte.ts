// The way to the photo repo, shared by everything that edits: asks for the password only if this device does not have it.
import { isDemo, keepLog, keepPhoto, type World } from '../data'
import type { FakeGitHub } from './fake'
import { PhotoRepo, UploadError } from './github'
import { cleanLog, putPerson, type RawLog } from './log'
import { say } from './names'
import { currentToken, forget, loadVault, recall, signIn } from './session'
import type { Vault } from './vault'

export class Gate {
  view = $state<'open' | 'locked' | 'off'>('open'); busy = $state(''); notice = $state(''); error = $state('')
  vault = $state.raw<Vault>(); repo = $state.raw<PhotoRepo>(); fake = $state.raw<FakeGitHub>()
  /** What to carry on with once the password is in. */
  next: () => void = () => {}
  demo = isDemo()
  private world: World
  constructor(world: World) { this.world = world }

  private real(token: string) { const r = new PhotoRepo(token); r.saved = (path, b) => { keepPhoto(path, new Uint8Array(b)) }; return r }

  async ready(then: () => void) {
    if (this.busy) return
    this.next = then; this.notice = this.error = ''; this.view = 'open'
    if (!this.repo || (!this.demo && !currentToken())) {
      this.busy = 'Loading'
      try {
        if (this.demo) {
          const g = globalThis as { couldJogItDemo?: FakeGitHub }       // one pretend repo per page load, so edits carry across pages
          if (!g.couldJogItDemo) { const { FakeGitHub } = await import('./fake'); g.couldJogItDemo ??= new FakeGitHub(); if (!g.couldJogItDemo.main) g.couldJogItDemo.push({ 'log.json': JSON.stringify(this.world.log) }) }
          this.fake = g.couldJogItDemo; this.repo = new PhotoRepo('demo', this.fake.fetch)
        } else {
          const v = await loadVault()
          if (!v) { this.view = 'off'; return }
          this.vault = v
          const t = recall(v) ?? (v.open ? await signIn(v, v.open, true) : null)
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
  /** Put someone on the board, or change their photo. The photo has already been cropped and stripped. */
  async person(who: { name: string; host?: boolean }, face?: Uint8Array<ArrayBuffer>) {
    const hash = face && [...new Uint8Array(await crypto.subtle.digest('SHA-256', face))].slice(0, 4).map(b => b.toString(16).padStart(2, '0')).join('')
    this.show(await this.repo!.commit({ message: `Board: ${who.name}`, plan: raw => putPerson(raw, who, hash), photos: face ? [{ key: 'face', bytes: () => face }] : [] }))
  }
}
