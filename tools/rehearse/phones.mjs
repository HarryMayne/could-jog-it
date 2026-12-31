// Phones: browser contexts with their own clock, signal and faults, all talking to one Hub.
import http from 'node:http'
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, extname } from 'node:path'
import { webcrypto as crypto } from 'node:crypto'
import { chromium } from 'playwright-core'
export const PORT = +(process.env.PORT ?? 5299), HOME = `http://localhost:${PORT}/`
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.gpx': 'application/gpx+xml' }
/** A vault of our own, so the real key is never even unlocked. */
async function vault() {
  const enc = s => new TextEncoder().encode(s), b64 = b => Buffer.from(b).toString('base64'), pw = 'rehearsal password not real', salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12))
  const raw = await crypto.subtle.importKey('raw', enc(pw), 'PBKDF2', false, ['deriveKey']), k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  return JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iterations: 600000, salt: b64(salt), iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc('could-jog-it upload token v1') }, k, enc('rehearsal-token'))), open: pw })
}
export async function serve(dist) {
  const v = await vault()
  const s = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]), f = join(dist, p === '/' ? 'index.html' : p); if (p === '/data/vault.json') return r.end(v); if (!f.startsWith(dist) || !existsSync(f)) { r.statusCode = 404; return r.end() } r.setHeader('content-type', TYPE[extname(f)] ?? 'application/octet-stream'); r.end(readFileSync(f)) })
  await new Promise((y, n) => s.on('error', n).listen(PORT, y)); return s
}
/** Every name but localhost goes nowhere, so even a hole in the pretend GitHub cannot reach the real one. */
export const launch = () => chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'] })
export const net = { api: 0, raw: 0, other: new Set(), leaked: [] }
const CLOCK = t => { if (location.protocol !== 'http:') return; const D = Date, at = Number(sessionStorage.__at ?? NaN); let off = (isNaN(at) ? t : at) - D.now()
  class F extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off) } static now() { return D.now() + off } }
  window.Date = F; window.__setClock = x => { off = x - D.now(); try { sessionStorage.__at = String(x) } catch {} }
  window.__shared = []; navigator.share = async d => { window.__shared.push({ title: d.title, text: d.text, url: d.url, files: d.files?.map(f => `${f.name} ${f.size}`) }) }; navigator.canShare = () => true }
export class Phone {
  constructor(name, hub, browser) { Object.assign(this, { name, hub, browser, signal: true, slow: 0, drop: null, fail: null, errors: [], log: [], hold: null }) }
  async open(t, hash = '', opt = {}) {
    this.t = +new Date(t)
    this.ctx = await this.browser.newContext({ viewport: { width: 393, height: 760 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, timezoneId: 'Europe/London', locale: 'en-GB', serviceWorkers: 'block', reducedMotion: 'reduce', ...opt })
    await this.ctx.addInitScript(CLOCK, this.t)
    await this.ctx.route('**/*', r => this.answer(r).catch(e => { if (!/closed|Target|disposed/i.test(e.message)) this.errors.push('route: ' + e.message) }))
    // An answer that came from a real server has an address. Ours have none.
    this.ctx.on('response', r => { if (!/localhost/.test(new URL(r.url()).hostname) && /^http/.test(r.url())) r.serverAddr().then(x => { if (x) net.leaked.push(r.url()) }, () => {}) })
    await this.tab(hash); return this
  }
  async tab(hash = '') {
    this.page = await this.ctx.newPage()
    this.page.on('pageerror', e => this.errors.push('pageerror: ' + e.message)); this.page.on('dialog', d => d.accept())
    this.page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) this.errors.push('console: ' + m.text()) })
    await this.page.goto(HOME + hash); await this.settle(); return this
  }
  async answer(route) {
    const q = route.request(), url = q.url(), u = new URL(url)
    if (['blob:', 'data:'].includes(u.protocol)) return route.continue()
    if (u.hostname === 'localhost' && this.old && u.pathname !== '/data/vault.json' && (this.signal || this.site)) { const f = join(this.old, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); return existsSync(f) ? route.fulfill({ body: readFileSync(f), headers: { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream' } }) : route.fulfill({ status: 404 }) }
    if (u.hostname === 'localhost') return this.signal || this.site ? route.continue() : route.abort('internetdisconnected')
    const api = u.hostname === 'api.github.com', raw = u.hostname === 'raw.githubusercontent.com'
    if (!api && !raw) { net.other.add(u.hostname); return route.abort() }
    net[api ? 'api' : 'raw']++
    const line = `${q.method()} ${u.pathname.replace(/^\/repos\/[^/]+\/[^/]+/, '')}`; if (q.method() !== 'OPTIONS') this.log.push(line)
    if (!this.signal) return route.abort('internetdisconnected')
    if (this.slow) await new Promise(r => setTimeout(r, this.slow))
    if (this.hold && this.hold.when(line)) { this.hold.hit?.(); await this.hold.until }
    if (!this.signal) return route.abort('internetdisconnected')
    if (raw) return route.fulfill(this.hub.raw(u.pathname.split('/').slice(4).join('/')))
    const bad = this.fail?.(line); if (bad) return route.fulfill({ status: bad.status, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Retry-After', 'content-type': 'application/json', ...bad.headers }, body: JSON.stringify({ message: bad.message ?? '' }) })
    const a = this.hub.api(q.method(), url, q.postData())
    if (this.drop?.(line)) return route.abort('connectionreset')
    return route.fulfill(a)
  }
  async settle(ms = 900) { await this.page.waitForTimeout(ms) }
  async lose() { this.signal = false; await this.ctx.setOffline(true) }
  async regain() { this.signal = true; await this.ctx.setOffline(false) }
  async clock(t) { this.t = +new Date(t); await this.page.evaluate(x => window.__setClock(x), this.t); await this.ctx.addInitScript(x => { window.__setClock?.(x) }, this.t) }
  /** As when a phone is unlocked and the page is still there. */
  async wake(t) { if (t) await this.clock(t); await this.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await this.settle() }
  /** Locked: hidden, and the connection goes. */
  async lock() { await this.page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => window.__hid ?? false, configurable: true }); window.__hid = true; document.dispatchEvent(new Event('visibilitychange')) }); this.signal = false }
  async unlock() { this.signal = true; await this.page.evaluate(() => { window.__hid = false; document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('pageshow')) }); await this.settle() }
  /** The phone throws the page away with no warning, and it is opened again. */
  async kill(hash = '') { const old = this.page; const cdp = await this.ctx.newCDPSession(old); cdp.send('Page.crash').catch(() => {}); await new Promise(r => setTimeout(r, 300)); const keep = this.ctx; this.page = await keep.newPage(); await old.close().catch(() => {}); const p = this.page; await p.close(); return this.tab(hash) }
  async go(hash) { await this.page.evaluate(h => { location.hash = h }, hash); await this.settle() }
  btn(name) { return this.page.getByRole('button', { name, exact: true }).filter({ visible: true }).first() }
  async tap(name) { const b = this.btn(name); await b.waitFor({ timeout: 8000 }); await b.scrollIntoViewIfNeeded(); await b.tap(); await this.page.waitForTimeout(650) }
  async sees(name) { return await this.btn(name).count() > 0 }
  async pick(files) { const i = this.page.locator('.pick input[type=file], .pickfile input[type=file]').first(); await i.setInputFiles(files) }
  async text() { return (await this.page.locator('.pad').first().innerText()).replace(/\s*\n\s*/g, ' | ') }
  async words() { return this.page.$$eval('[role=alert], [role=status], .problem, .off', l => [...new Set(l.filter(e => !e.classList.contains('sr') && e.offsetParent).map(e => e.innerText.trim()).filter(Boolean))]) }
  async stored() { return this.page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => /waiting|taps|plan|spent/.test(k)))) }
  async shot(f) { mkdirSync(join(DIR, ...f.split('/').slice(0, -1)), { recursive: true }); await this.page.screenshot({ path: join(DIR, f + '.png') }) }
  /** Everything sent, or the time is up. */
  async quiet(ms = 15000) { const end = Date.now() + ms; while (Date.now() < end) { const s = await this.stored(); if (!s['could-jog-it.waiting'] && !s['could-jog-it.taps']) return true; await this.page.waitForTimeout(200) } return false }
  /** Every form this phone has put away has been sent, or the time is up. */
  async formsGone(ms = 60000) { const end = Date.now() + ms; while (Date.now() < end) { if (!await this.page.evaluate(() => new Promise(y => { const r = indexedDB.open('could-jog-it', 1); r.onupgradeneeded = () => { r.transaction.abort() }; r.onerror = () => y(0); r.onsuccess = () => { const q = r.result.transaction('drafts').objectStore('drafts').getAllKeys(); q.onsuccess = () => { r.result.close(); y(q.result.length) } } }))) return true; await this.page.waitForTimeout(300) } return false }
  async saved(ms = 60000) { await this.page.locator('form').filter({ has: this.page.locator('.pickfile') }).waitFor({ state: 'detached', timeout: ms }) }
  close() { return this.ctx?.close() }
}
export let DIR = '.'; export const into = d => { DIR = d }
