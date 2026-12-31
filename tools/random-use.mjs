// Uses the site at random, like people with thumbs, and checks it after every action: jumps, cut text, dead buttons, errors, stuck pages.
//   node tools/random-use.mjs                                  builds the site and gives it a quick check, about a minute
//   node tools/random-use.mjs --seeds 1-24 --actions 150       longer
//   node tools/random-use.mjs --seed 7 --size 393              the same walk again
//   node tools/random-use.mjs --shrink <key or part of one>    the shortest steps for something it found
//   node tools/random-use.mjs --fixed                          all 45 runs, their cards, and all 420 stations
//   node tools/random-use.mjs --leaks                          goes round and round, for memory that is never given back
//   node tools/random-use.mjs --selftest                       plants one fault of each kind and checks that each is caught
// Options: --no-build (use the last build), --port 5265, --size 320|393|430|laptop, --out <folder> (default: a temporary one)
// Always ?demo, and every address except localhost is blocked twice over, so nothing can be saved for real. Exits 1 if it finds anything new.
import { createServer } from 'node:http'
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join, extname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
const here = dirname(fileURLToPath(import.meta.url)), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1] }
const REPO = dirname(here)
/** Moves that are meant: where, what was pressed, and why. */
const KNOWN = [
  [/^jumped\|members\|div\.faces\.big/, /./, 'Members scroll on purpose to show the form or the buttons (reveal in people.ts)'],
  [/^jumped\|.*\|div\.people > button\.tile$/, /^"(Add someone|New member)"/, 'The + goes to the end of the row as everybody else comes in, and the form is brought up'],
]
const known = f => KNOWN.some(([key, name]) => key.test(f.key) && name.test(f.detail ?? ''))
const WORK = join(tmpdir(), 'could-jog-it-random-use'), PORT = +arg('port', 5265), OUT = typeof arg('out') === 'string' ? arg('out') : join(WORK, 'out'), DIST = join(WORK, 'dist')
if (!arg('no-build') || !existsSync(DIST)) execFileSync('npx', ['vite', 'build', '--outDir', DIST, '--emptyOutDir'], { cwd: REPO, stdio: 'ignore' })
const SIZES = { 320: { w: 320, h: 568, phone: true }, 393: { w: 393, h: 760, phone: true }, 430: { w: 430, h: 840, phone: true }, laptop: { w: 1280, h: 720, phone: false } }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.gpx': 'application/gpx+xml' }
const server = createServer(async (q, s) => { const p = normalize(decodeURIComponent(q.url.split('?')[0])); try { const f = join(DIST, p.endsWith('/') ? p + 'index.html' : p), b = await readFile(f); s.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); s.end(b) } catch { s.writeHead(404); s.end() } })
await new Promise((ok, no) => server.listen(PORT, '127.0.0.1', ok).on('error', no))
const BASE = `http://localhost:${PORT}/?demo`, INPAGE = `(${inPage})()`
const net = JSON.parse(readFileSync(join(DIST, 'data/network.json'), 'utf8'))
const rng = seed => { let a = seed * 0x9E3779B1 >>> 0; const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }; f.int = (a, b) => a + Math.floor(f() * (b - a + 1)); f.pick = l => l[Math.floor(f() * l.length)]; return f }
const launch = () => chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--js-flags=--expose-gc'] })
const nap = ms => new Promise(r => setTimeout(r, ms))
const JPG = join(WORK, 'photo.jpg')

/** One page with everything watched. */
async function open(browser, size, { hash = '#/', noAnchor = false } = {}) {
  const S = SIZES[size], ctx = await browser.newContext({ viewport: { width: S.w, height: S.h }, isMobile: S.phone, hasTouch: S.phone, deviceScaleFactor: 1, colorScheme: 'light', acceptDownloads: false, permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx.route(u => u.hostname !== 'localhost', r => r.abort())
  await ctx.addInitScript(INPAGE)
  // Safari does not hold the page still when something above grows; Chrome does. This makes Chrome behave like Safari.
  if (noAnchor) await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '*{overflow-anchor:none !important}'; document.head.append(s) }))
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), T = { ctx, page, cdp, size, S, errs: [], off: false, dark: false, turned: false }
  const err = (k, t) => { if (/404.*\/streets\//s.test(t)) return; if (/ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|FAILED|ABORTED|NETWORK_CHANGED)/.test(t) || T.off && /Failed to fetch|dynamically imported|Load failed/.test(t)) { if (!T.off || k === 'console') return } T.errs.push({ check: 'error', key: `error|${k}|${t.split('\n')[0].replace(/-[\w-]{8}\.(js|css)/g, '.$1').replace(/\d+/g, 'N').slice(0, 120)}`, name: k, detail: t.slice(0, 400) }) }
  page.on('console', m => m.type() === 'error' && err('console', m.text() + ' ' + (m.location().url ?? '')))
  page.on('pageerror', e => err('uncaught', String(e.stack ?? e.message)))
  page.on('crash', () => err('crash', 'the page crashed'))
  page.on('dialog', d => d.accept().catch(() => {}))
  await page.goto(BASE + hash, { waitUntil: 'load' }); await page.waitForSelector('.scroll, main', { timeout: 15000 }); await nap(400)
  return T
}
const touch = (T, type, pts) => T.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
async function drag(T, x0, y0, x1, y1, ms = 160, n = 8) {
  if (T.S.phone) { await touch(T, 'touchStart', [[x0, y0]]); for (let i = 1; i <= n; i++) { await touch(T, 'touchMove', [[x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]]); await nap(ms / n) } await touch(T, 'touchEnd', []) }
  else { await T.page.mouse.move(x0, y0); await T.page.mouse.down(); for (let i = 1; i <= n; i++) { await T.page.mouse.move(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); await nap(ms / n) } await T.page.mouse.up() }
}
const press = (T, x, y) => T.S.phone ? T.page.touchscreen.tap(x, y) : T.page.mouse.click(x, y)
const js = (T, f, a) => T.page.evaluate(f, a)

const WORDS = ['Sam', 'Alexandria-Rose Featherstone', 'Jo', ' ', 'Zoë', 'O’Neil', 'dom', '王小明', 'Bartholomewwwwwwwwwwwwwwwwwwwwwwwwwwww', '<b>Kit</b>']
const LINKS = ['#/', '#/runs', '#/members', '#/guests', '#/add', '#/poster', '#/run/nope', '#/station/nope', '#/nonsense', '#/join/waterloo-city-waterloo-bank?name=Sam', '#/join/victoria-brixton-walthamstow-central?name=Alexandria&name=Bo&from=2&to=5', '#/join/nope']
/** Picks something a person might do next. The result is plain data, so it can be written down and done again. */
async function choose(T, r) {
  const s = await js(T, () => __c.state()), x = r()
  const fast = r() < .15 ? 1 : 0
  if (s.dialog && x > .75 && x < .93) return { do: 'back' }
  if (x < .5 || s.dialog) {
    const all = (await js(T, () => __c.targets())).filter(t => !/real site/.test(t.name))
    if (!all.length) return { do: 'back' }
    // Rarely used things get as good a chance as the long lists.
    const kinds = [...new Set(all.map(t => t.kind))], k = r.pick(kinds), t = r.pick(all.filter(t => t.kind === k))
    const target = { tag: t.tag, name: t.name, n: t.n }
    if (t.file) return { do: 'file', target }
    if (t.tag === 'SELECT') return { do: 'select', target, i: r.int(0, 50) }
    if (t.tag === 'INPUT' && ['text', 'search', ''].includes(t.type) || t.tag === 'TEXTAREA') return { do: 'type', target, text: r.pick(WORDS), enter: r() < .5 }
    return { do: r() < .1 ? 'double' : 'tap', target, fast }
  }
  if (x < .64 && s.scroll) { const { y0, y1, x0, x1 } = s.scroll, X = x0 + (x1 - x0) * (.2 + r() * .6), up = r() < .68, a = y0 + (y1 - y0) * (up ? .85 : .15), b = y0 + (y1 - y0) * (up ? .1 + r() * .3 : .6 + r() * .38); return { do: 'scroll', x0: X, y0: a, x1: X + r.int(-15, 15), y1: b, ms: r.int(60, 300), fast } }
  if (x < .7 && s.grip) return r() < .3 ? { do: 'poke', x: s.grip.x, y: s.grip.y } : { do: 'pull', by: r.int(-500, 500), ms: r.int(60, 400) }
  if (x < .76 && s.canvas) { const X = T.S.phone ? r.int(15, s.w - 15) : r.int(500, s.w - 20), hi = T.S.phone ? Math.max(130, (s.sheet > 100 ? s.sheet : s.h) - 20) : s.h - 20, Y = r.int(115, hi), k = r(); return k < .45 ? { do: 'point', x: X, y: Y } : k < .8 || !T.S.phone ? { do: 'pan', x0: X, y0: Y, x1: r.int(10, s.w - 10), y1: r.int(115, hi), ms: r.int(80, 300) } : { do: 'pinch', x: X, y: Y, from: r.int(20, 120), to: r.int(20, 120) } }
  if (x < .85) return { do: 'back', fast }
  if (x < .88) return { do: 'forward', fast }
  if (x < .90) return { do: 'reload' }
  if (x < .92) return { do: T.off ? 'online' : 'offline' }
  if (x < .94) return { do: 'theme' }
  if (x < .96) return { do: 'turn' }
  if (x < .98 || T.S.phone) return { do: 'go', hash: r() < .5 ? r.pick(LINKS) : r() < .6 ? '#/run/' + r.pick(net.runs).id : r() < .7 ? '#/station/' + r.pick(net.stations).id : '#/route/' + r.pick(net.runs).id }
  return { do: 'key', key: r.pick(['Escape', 'Tab', 'Tab', 'Enter', 'ArrowDown', '+']) }
}
/** Does one action. Returns findings only the action itself can tell. */
async function act(T, a) {
  const { page } = T, out = [], find = (check, what, detail) => out.push({ check, key: `${check}|${what}`, name: what, detail })
  let jump = false
  const at = a.target && await js(T, t => __c.locate(t), a.target)
  if (a.target && !at) return { skipped: true, out }
  if (a.target && a.do !== 'file') { await js(T, ([t, p]) => { __c.arm(t); if (__c.last) Object.assign(__c.last, p) }, [a.target, at]) }
  if (a.do === 'tap') { await press(T, at.x, at.y); jump = true }
  else if (a.do === 'double') { await press(T, at.x, at.y); await nap(70); await press(T, at.x, at.y); jump = true }
  else if (a.do === 'file') { const [c] = await Promise.all([page.waitForEvent('filechooser', { timeout: 1500 }).catch(() => null), press(T, at.x, at.y)]); if (c) await c.setFiles(JPG); else if (!await js(T, () => !!document.querySelector('input[type=file]:disabled'))) find('file', 'chooser', `"${a.target.name}" did not open the photo chooser`); await nap(250) }
  else if (a.do === 'select') { await js(T, ([t, i]) => { const el = [...document.querySelectorAll('select')].find(e => __c.name(e) === t.name) ?? document.querySelector('select'); const o = [...el.options].filter(o => !o.disabled); el.value = o[i % o.length].value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) }, [a.target, a.i]) }
  else if (a.do === 'type') { await press(T, at.x, at.y); await page.keyboard.press('Meta+A'); await page.keyboard.insertText(a.text); if (a.enter) await page.keyboard.press('Enter') }
  else if (a.do === 'scroll') { const b = await js(T, () => __c.state()); if (!b.scroll || b.dialog) return { skipped: true, out }
    if (T.S.phone) await drag(T, a.x0, a.y0, a.x1, a.y1, a.ms); else { await page.mouse.move(a.x0, a.y0); await page.mouse.wheel(0, (a.y0 - a.y1) * 1.5) }
    await nap(120); await js(T, () => __c.settle(900)); const c = await js(T, () => __c.state()), want = a.y0 - a.y1
    if (c.scroll && c.url === b.url && !T.fast && Math.abs(want) > 60 && a.y0 > b.scroll.y0 && (want > 0 ? b.scroll.top < b.scroll.max - 30 : b.scroll.top > 30) && c.scroll.top === b.scroll.top && Math.abs(c.sheet - b.sheet) < 3 && b.h - b.sheet > 190) find('no-scroll', b.url.split('#')[1].split('/')[1] || 'home', `dragged ${Math.round(want)}px at ${Math.round(b.scroll.top)} of ${Math.round(b.scroll.max)}, nothing moved`) }
  else if (a.do === 'poke' || a.do === 'point') { await js(T, () => { __c.last = null }); await press(T, a.x, a.y); await nap(400) }
  else if (a.do === 'pull') { const g = (await js(T, () => __c.state())).grip; if (!g) return { skipped: true, out }; await drag(T, g.x, g.y, g.x, Math.max(5, Math.min(T.S.h - 5, g.y + a.by)), a.ms); await nap(80) }
  else if (a.do === 'pan') await drag(T, a.x0, a.y0, a.x1, a.y1, a.ms)
  else if (a.do === 'pinch') { const p = d => [[a.x - d / 2, a.y], [a.x + d / 2, a.y]]; await touch(T, 'touchStart', p(a.from)); for (let i = 1; i <= 6; i++) { await touch(T, 'touchMove', p(a.from + (a.to - a.from) * i / 6)); await nap(16) } await touch(T, 'touchEnd', []) }
  else if (a.do === 'back' || a.do === 'forward') {
    const b = await js(T, () => __c.state()), to = a.do === 'back' ? b.back : b.fwd
    if (!to) return { skipped: true, out }
    await js(T, d => { history[d]() }, a.do); await nap(150); await page.waitForLoadState('load').catch(() => {})
    const url = page.url(); if (!url.startsWith(BASE)) find('left-site', a.do, `${a.do} went to ${url}`)
    else { const c = await js(T, () => __c.state()); if (c.url !== to) find('back-wrong', a.do, `expected ${to}, got ${c.url}`); else if (a.do === 'back' && to === b.url && b.viewer === c.viewer && b.dialog === c.dialog) find('back-dead', 'viewer', `Back did nothing at ${b.url.split('#')[1]}`) }
  }
  else if (a.do === 'reload') { if (T.off) return { skipped: true, out }; await page.reload({ waitUntil: 'load' }); await page.waitForSelector('.scroll, main', { timeout: 15000 }).catch(() => find('load', 'reload', 'did not come back after a reload')); await nap(300) }
  else if (a.do === 'offline' || a.do === 'online') { T.off = a.do === 'offline'; await T.ctx.setOffline(T.off) }
  else if (a.do === 'theme') { T.dark = !T.dark; await page.emulateMedia({ colorScheme: T.dark ? 'dark' : 'light' }) }
  else if (a.do === 'turn') { T.turned = !T.turned; await page.setViewportSize(T.turned ? { width: T.S.h, height: T.S.w } : { width: T.S.w, height: T.S.h }); await nap(150) }
  else if (a.do === 'go') await js(T, h => { location.hash = h }, a.hash)
  else if (a.do === 'key') await page.keyboard.press(a.key)
  if (T.fast) jump = false   // the page was still moving from the action before
  T.fast = a.fast
  if (!a.fast) { await nap(60); await js(T, () => __c.settle(1100)) }
  return { out, jump: jump && !a.fast }
}
async function check(T, jump, fast) { const out = T.errs.splice(0); if (!fast) out.push(...await js(T, o => __c.audit(o), { jump, phone: T.S.phone })); return out }
async function shoot(T, f, file) {
  try { if (f.rect) await js(T, r => { const d = document.createElement('div'); d.id = '__mark'; d.style.cssText = `position:fixed;left:${r[0] - 3}px;top:${r[1] - 3}px;width:${r[2] - r[0] + 6}px;height:${r[3] - r[1] + 6}px;outline:3px solid magenta;z-index:2147483647;pointer-events:none`; (document.querySelector('dialog[open]') ?? document.body).append(d) }, f.rect); await T.page.screenshot({ path: file, timeout: 6000 }) } catch {} finally { await js(T, () => document.getElementById('__mark')?.remove()).catch(() => {}) }
}
const say = a => a.target ? `${a.do} "${a.target.name}"${a.target.n ? ` (no. ${a.target.n + 1})` : ''}${a.text !== undefined ? ` "${a.text}"` : ''}` : a.do === 'go' ? `open ${a.hash}` : a.do === 'scroll' ? `scroll ${Math.round(a.y0 - a.y1)}` : a.do === 'pull' ? `pull the sheet ${a.by}` : a.do === 'point' ? `tap the map at ${a.x},${a.y}` : a.key ? `key ${a.key}` : a.do

const found = new Map(), stats = { actions: 0, skipped: 0, byKind: {}, memory: [] }
async function measure(T) { await T.cdp.send('HeapProfiler.collectGarbage'); await T.cdp.send('Performance.enable'); const m = Object.fromEntries((await T.cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); return { nodes: m.Nodes, listeners: m.JSEventListeners, mb: +(m.JSHeapUsedSize / 1e6).toFixed(1), elements: await js(T, () => document.querySelectorAll('*').length) } }
async function walk(browser, seed, size, count, until = Infinity) {
  const r = rng(seed), noAnchor = seed % 2 === 0; let T
  try { T = await open(browser, size, { noAnchor }) } catch (e) { note({ check: 'load', key: 'load|start', detail: String(e) }); return }
  const steps = []
  try {
    for (let i = 0; i < count && Date.now() < until; i++) {
      const a = await choose(T, r); steps.push(a)
      const { out, jump, skipped } = await act(T, a); stats.actions++; if (skipped) { stats.skipped++; steps.pop() } else stats.byKind[a.do] = (stats.byKind[a.do] ?? 0) + 1
      for (const f of [...out, ...await check(T, jump, a.fast)]) await note({ ...f, seed, size, noAnchor, offline: T.off, turned: T.turned, dark: T.dark, step: steps.length, steps: [...steps] }, T)
      if (T.off && i % 6 === 5) { T.off = false; await T.ctx.setOffline(false); steps.push({ do: 'online' }) }
    }
  } catch (e) { await note({ check: 'tool', key: `tool|${String(e.message).split('\n')[0].slice(0, 90)}`, detail: String(e.stack).slice(0, 500), seed, size, steps, step: steps.length }, T) }
  await T.ctx.close().catch(() => {})
}
async function note(f, T) {
  const was = found.get(f.key); if (was) { was.count++; was.sizes = [...new Set([...was.sizes, f.size])]; if (f.steps && f.steps.length < was.steps?.length) Object.assign(was, { steps: f.steps, seed: f.seed, size: f.size, detail: f.detail, noAnchor: f.noAnchor, where: f.where }); return }
  const file = join(OUT, `${String(found.size + 1).padStart(3, '0')}-${f.check}-${f.size ?? ''}.png`)
  found.set(f.key, { count: 1, sizes: [f.size], shot: file, ...f }); if (T) await shoot(T, f, file)
}
/** Same steps again; true if the finding turns up. */
async function replay(browser, f, steps, shot) {
  const T = await open(browser, f.size, { noAnchor: f.noAnchor }); let hit = null
  try { for (const a of steps) { const { out, jump, skipped } = await act(T, a); if (skipped && a.target) break; const all = [...out, ...await check(T, jump, false)]; hit = all.find(x => x.key === f.key); if (hit) { if (shot) await shoot(T, hit, shot); break } } } catch {} finally { await T.ctx.close().catch(() => {}) }
  return hit
}
async function shrink(browser, f, budget = 90000) {
  const end = Date.now() + budget; let steps = f.steps.map(a => ({ ...a, fast: 0 }))
  const ok = async s => !!await replay(browser, f, s)
  // Most things need only the last few steps.
  let good = null; for (const n of [1, 2, 3, 5, 8, 13, 21]) { if (n >= steps.length || Date.now() > end) break; const s = steps.slice(-n); if (await ok(s)) { good = s; break } }
  if (!good) { if (!await ok(steps)) return null; good = steps }
  for (let size = Math.ceil(good.length / 2); size >= 1 && Date.now() < end; size = size === 1 ? 0 : Math.ceil(size / 2)) for (let i = 0; i < good.length && good.length > 1 && Date.now() < end;) { const s = good.toSpliced(i, size); if (s.length && await ok(s)) good = s; else i += size }
  return good
}

/** Every run and every station, one after another, at one size. */
async function fixed(browser, size, part = 0, parts = 1) {
  const T = await open(browser, size), { page } = T
  const go = async h => { await js(T, h => { location.hash = h }, h); await nap(25); await js(T, () => __c.settle(700)) }
  const look = async what => { for (const f of await check(T, false, false)) await note({ ...f, size, what }, T) }
  const say = (check, what, detail) => note({ check, key: `${check}|${what.split(' ')[0]}|${detail.replace(/[\d"].*$/, '')}`, detail: `${what}: ${detail}`, size, what }, T)
  const seen = [], mine = l => l.filter((_, i) => i % parts === part)
  for (const run of mine(net.runs)) {
    await go('#/run/' + run.id); const want = [run.stations[0], run.stations.at(-1)].map(s => net.stations.find(x => x.id === s).name).join(' to ')
    const h = await js(T, () => document.querySelector('main h1')?.innerText.replace(/\s+/g, ' ')); if (h !== want) await say('wrong', 'run ' + run.id, `title is ${h}`)
    for (let i = 0; i < 40; i++) { await look('run ' + run.id); const end = await js(T, () => { const s = document.querySelector('.scroll'), t = s.scrollTop; s.scrollTop += Math.max(150, innerHeight - s.getBoundingClientRect().top - 60); return s.scrollTop === t }); if (end) break; await nap(20) }
    await js(T, () => { document.querySelector('.scroll').scrollTop = 0 })
    for (const a of await js(T, () => [...document.querySelectorAll('main a[href]')].map(a => a.getAttribute('href')))) if (a.startsWith('gpx/') ? !existsSync(join(DIST, a)) : /^#\/station\//.test(a) && !net.stations.some(s => '#/station/' + s.id === a)) await say('dead-link', 'run ' + run.id, a)
    for (const d of ['geo', 'gpx']) if (!existsSync(join(DIST, d, `${run.id}.${d === 'geo' ? 'json' : 'gpx'}`))) await say('missing', 'run ' + run.id, `no ${d} file`)
    const t = (await js(T, () => __c.targets())).find(t => t.name === 'Card'); if (!t) await say('missing', 'run ' + run.id, 'no Card button on screen')
    else { await press(T, t.x, t.y); if (!await page.waitForSelector('dialog img', { timeout: 6000 }).catch(() => null)) await say('card', 'run ' + run.id, 'no picture within 6 s'); await js(T, () => __c.settle(700)); await look('card ' + run.id); seen.push(run.id); if (size === '393') await page.locator('dialog .pic').screenshot({ path: join(OUT, 'cards', `${String(run.order).padStart(2, '0')}.png`) }).catch(() => {}); await page.keyboard.press('Escape'); await js(T, () => __c.settle(500)); if (await js(T, () => !!document.querySelector('dialog'))) await say('card', 'run ' + run.id, 'did not close') }
    await go('#/route/' + run.id); await nap(150); await look('route ' + run.id)
  }
  if (part === 0) { await go('#/runs'); for (let i = 0; i < net.runs.length; i++) { const p = await js(T, i => { const b = document.querySelectorAll('.item > button')[i]; if (!b) return location.hash; const s = b.closest('.scroll'), q = s.getBoundingClientRect(), r = b.getBoundingClientRect(); s.scrollTop += (r.top + r.bottom - q.top - Math.min(q.bottom, innerHeight)) / 2; return __c.targets().find(t => t.name === __c.name(b)) ?? null }, i); if (!p?.name) { await say('wrong', 'row ' + (i + 1), p ? `the tap before it opened ${p}` : 'cannot be tapped'); if (p) await go('#/runs'); continue } await js(T, p => __c.arm(p), p); await press(T, p.x, p.y); await js(T, () => __c.settle(900)); for (const f of await check(T, true, false)) await note({ ...f, size, what: 'row ' + (i + 1) }, T) } }
  for (const st of mine(net.stations)) {
    await go('#/station/' + st.id); const g = await js(T, () => ({ h: document.querySelector('main h1')?.innerText.replace(/\s+/g, ' '), n: document.querySelectorAll('.item').length, map: !!document.querySelector('canvas') })), n = net.runs.filter(r => r.stations.includes(st.id)).length
    if (g.h !== st.name) await say('wrong', 'station ' + st.id, `title is ${g.h}`); if (g.n !== n || !n) await say('wrong', 'station ' + st.id, `lists runs: ${g.n} not ${n}`)
    await look('station ' + st.id)
  }
  stats.fixed = (stats.fixed ?? 0) + mine(net.runs).length + mine(net.stations).length; await T.ctx.close()
}
/** Goes round the same pages many times: anything still growing after the first rounds is kept by mistake. */
async function leaks(browser, size, rounds = 8) {
  const T = await open(browser, size), m = []
  for (let i = 0; i < rounds; i++) {
    for (const h of ['#/runs', '#/run/' + net.runs[i % 5].id, '#/station/' + net.stations[i].id, '#/members', '#/route/' + net.runs[i % 5].id, '#/join/waterloo-city-waterloo-bank?name=Sam', '#/add', '#/']) { await js(T, h => { location.hash = h }, h); await nap(120) }
    const c = (await js(T, () => __c.targets())).find(t => t.name === 'Card'); if (c) { await press(T, c.x, c.y); await nap(500); await T.page.keyboard.press('Escape'); await nap(150) }
    m.push(await measure(T))
  }
  stats.memory.push({ size, rounds: m }); const a = m[Math.floor(rounds / 2) - 1], b = m.at(-1), k = rounds - Math.floor(rounds / 2)
  for (const [w, lim] of [['nodes', 60], ['listeners', 6], ['mb', 1], ['elements', 5]]) if ((b[w] - a[w]) / k > lim) await note({ check: 'leak', key: 'leak|' + w, name: w, detail: `${w} ${a[w]} then ${b[w]} after ${k} more rounds (${m.map(x => x[w]).join(', ')})`, size }, T)
  await T.ctx.close()
}

const range = s => { const [a, b = a] = String(s).split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i) }
const pool = async (jobs, lanes) => { const bs = await Promise.all([launch(), launch()]); await Promise.all(Array.from({ length: lanes }, async (_, i) => { for (let j; j = jobs.shift();) await j(bs[i % 2]).catch(e => note({ check: 'tool', key: 'tool|' + e.message.slice(0, 80), detail: e.stack })) })); await Promise.all(bs.map(b => b.close())) }
if (!existsSync(JPG)) { const b = await launch(), p = await b.newPage({ viewport: { width: 900, height: 1200 } }); await p.setContent('<body style="margin:0;background:linear-gradient(#48c,#fc8);display:grid;place-items:center;height:100vh"><div style="width:300px;height:400px;border-radius:50%;background:#fff">'); await p.screenshot({ path: JPG, type: 'jpeg' }); await b.close() }
const t0 = Date.now(), wanted = arg('shrink')
if (wanted) {
  const all = JSON.parse(await readFile(join(OUT, 'findings.json'), 'utf8')).filter(f => f.steps && (wanted === true || f.key.includes(wanted))); await mkdir(join(OUT, 'short'), { recursive: true })
  const file = join(OUT, 'short.json'), res = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  await pool(all.map((f, i) => async b => { const s = await shrink(b, f), shot = join(OUT, 'short', f.key.replace(/\W+/g, '-').slice(0, 80) + '.png'); let twice = false; if (s) twice = !!await replay(b, f, s, shot); res[f.key] = { size: f.size, noAnchor: f.noAnchor, twice, steps: s, detail: f.detail, shot }; console.log(`\n${f.key} @${f.size}${f.noAnchor ? ' (Safari scrolling)' : ''}: ${s ? s.map(say).join(' > ') : 'could not repeat'}${s && !twice ? ' (not every time)' : ''}\n   ${f.detail}`) }), 4)
  await writeFile(file, JSON.stringify(res, null, 1))
} else {
  await rm(OUT, { recursive: true, force: true }); await mkdir(join(OUT, 'cards'), { recursive: true })
  const one = arg('seed'), sizes = arg('size') ? [String(arg('size'))] : ['393', '320', 'laptop', '430'], n = +arg('actions', 150)
  if (arg('selftest')) await pool([async b => {
    const T = await open(b, '393'), plant = async (want, f, wait = 0, undo) => { await js(T, f); if (wait) { await check(T, false, false); await nap(wait) } const got = (await check(T, false, false)).some(x => x.check === want); console.log(got ? 'caught ' : 'MISSED ', want); if (!got) process.exitCode = 1; await js(T, undo ?? (() => { document.getElementById('__t')?.remove(); document.body.style.width = '' })) }
    const put = html => `(() => { const d = document.createElement('div'); d.id = '__t'; d.innerHTML = ${JSON.stringify(html)}; document.querySelector('.pad').prepend(d) })()`
    await plant('small', put('<button style="width:30px;height:30px;padding:0">x</button>'))
    await plant('text-overlap', put('<p style="height:0">Some words here</p><p>Other words here</p>'))
    await plant('text-cut', put('<p style="width:60px;overflow:hidden;white-space:nowrap">Some words here</p>'))
    await plant('covered', put('<div style="position:relative"><button style="width:200px;height:60px">Press</button><i style="position:absolute;inset:0;background:red"></i></div>'))
    await plant('sideways', put('<div style="width:600px;height:20px"></div>'))
    await plant('image', put('<img src="data/none.png">'), 400)
    await plant('stuck', put('<button disabled style="height:50px">Saving</button>'), 10500)
    await plant('error', "setTimeout(() => { throw new Error('planted') })", 100)
    await plant('blank', "document.body.style.visibility = 'hidden'", 0, "document.body.style.visibility = ''")
    const was = net.runs; await js(T, () => { window.__keep = []; addEventListener('hashchange', () => { for (let i = 0; i < 300; i++) { const d = document.createElement('p'); __keep.push(d) } }) }); const m0 = await measure(T); for (let i = 0; i < 6; i++) { await js(T, i => { location.hash = i % 2 ? '#/' : '#/runs' }, i); await nap(100) } const m1 = await measure(T); console.log(m1.nodes - m0.nodes > 1500 ? 'caught ' : 'MISSED ', 'growth in memory')
  }], 1)
  else if (arg('fixed')) await pool(sizes.flatMap(s => [0, 1].map(p => b => fixed(b, s, p, 2))), 4)
  else if (arg('leaks')) await pool(sizes.map(s => b => leaks(b, s, +arg('rounds', 12))), 2)
  else if (one || arg('seeds')) await pool(range(one ?? arg('seeds')).map(s => b => walk(b, s, sizes[s % sizes.length], n)), 4)
  else { const until = Date.now() + 45000; await pool([b => leaks(b, '393', 6), ...sizes.flatMap((s, i) => [1, 2, 3].map(k => b => walk(b, i + 4 * k + (k > 1 ? 1 : 0), s, 70, until)))], 4) }
  const list = [...found.values()].sort((a, b) => a.check.localeCompare(b.check)); await writeFile(join(OUT, 'findings.json'), JSON.stringify(list, null, 1)); await writeFile(join(OUT, 'stats.json'), JSON.stringify(stats, null, 1))
  const fresh = list.filter(f => !known(f))
  console.log(`${stats.actions} actions (${stats.skipped} skipped), ${stats.fixed ?? 0} pages, ${Math.round((Date.now() - t0) / 1000)} s. ${list.length} findings, ${fresh.length} not known.`)
  for (const f of fresh) console.log(`\n[${f.check}] ${f.key.split('|').slice(1).join(' ')}  x${f.count} @${f.sizes.join(',')}${f.seed ? ` seed ${f.seed} step ${f.step}` : ''}${f.what ? ` (${f.what})` : ''}\n   ${f.detail}\n   ${f.shot}`)
  process.exitCode = fresh.length ? 1 : 0
}
server.close(); server.closeAllConnections?.()

/** Runs inside the page: everything the checker needs to see what a person would see. */
function inPage() {
  const C = window.__c = {}
  const TAP = 'a[href], button, select, input:not([type=file]), textarea, label:has(input), summary'
  C.stuck = new WeakMap(); C.seenBusy = []
  const clean = s => (s ?? '').replace(/\s+/g, ' ').trim()
  C.name = el => clean(el.getAttribute('aria-label') || (el.tagName === 'SELECT' ? 'select ' + (el.closest('label')?.firstChild?.textContent ?? '') : '') || el.innerText || el.placeholder || el.type || '').slice(0, 60)
  // Names with the changing parts taken out, so the same fault on another run or person counts once.
  C.where = () => { const [p, id] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/'); return (p === 'guests' ? 'members' : p || 'home') + (id ? '/*' : '') + (document.querySelector('dialog[open]') ? '+' + (document.querySelector('dialog[open]').getAttribute('aria-label') || 'dialog').split(' ')[0] : '') }
  C.kind = el => { const c = [...el.classList].filter(x => !x.startsWith('svelte-') && !['on', 'open', 'done'].includes(x)).join('.'), p = el.parentElement?.closest('[class],nav,header,article,li,main'), pc = p ? (p.tagName + '.' + [...p.classList].filter(x => !x.startsWith('svelte-') && !['on', 'open', 'done', 'part', 'phone'].includes(x)).join('.')).toLowerCase() : ''; return `${pc} > ${el.tagName.toLowerCase()}${c && '.' + c}` }
  const top = () => { const d = [...document.querySelectorAll('dialog[open]')]; return d.at(-1) ?? document.body }
  const hiddenBox = el => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0 || e.inert || s.clipPath.startsWith('inset(50%')) return true } return false }
  // What is left of a box after the things around it have cut it. `cut` is what a hidden overflow removed, `scrolled` what a scroller did.
  const clip = (el, r0) => {
    let r = { l: r0.left, t: r0.top, r: r0.right, b: r0.bottom }, cutX = 0, cutY = 0, by = null, scrolls = false
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e)
      if (s.position === 'fixed') break
      if (e === el && el.tagName !== 'INPUT' && s.display === 'inline') continue
      const ox = s.overflowX, oy = s.overflowY
      if (ox === 'visible' && oy === 'visible') continue
      const b = e.getBoundingClientRect(), sc = v => v === 'auto' || v === 'scroll'
      if (sc(ox) || sc(oy)) scrolls = true
      if (ox !== 'visible') { const x = Math.max(0, b.left - r.l) + Math.max(0, r.r - b.right); if (x > .5 && !sc(ox)) { cutX += x; by = e } r.l = Math.max(r.l, b.left); r.r = Math.min(r.r, b.right) }
      if (oy !== 'visible') { const y = Math.max(0, b.top - r.t) + Math.max(0, r.b - b.bottom); if (y > .5 && !sc(oy) && !e.matches('.app,.stage,.stage > main,.map')) { cutY += y; by = e } r.t = Math.max(r.t, b.top); r.b = Math.min(r.b, b.bottom) }
      if (r.r <= r.l || r.b <= r.t) return null
    }
    return { ...r, cutX, cutY, by, scrolls }
  }
  const inView = r => r.r > 0 && r.b > 0 && r.l < innerWidth && r.t < innerHeight
  const related = (hit, el) => hit && (hit === el || el.contains(hit) || hit.contains(el) || hit.closest?.('label')?.contains(el))
  const tappables = () => [...top().querySelectorAll(TAP)].filter(e => !e.classList.contains('sr') && !hiddenBox(e)).filter((e, i, all) => !(e.tagName === 'INPUT' && e.closest('label') && all.includes(e.closest('label'))))
  C.targets = () => {
    const names = new Map()
    return tappables().map(el => {
      const name = C.name(el), k = el.tagName + name, n = names.get(k) ?? 0; names.set(k, n + 1)
      const box = el.getBoundingClientRect(), r = clip(el, box); if (!r || !inView(r) || !box.width) return null
      const x = (Math.max(r.l, 0) + Math.min(r.r, innerWidth)) / 2, y = (Math.max(r.t, 0) + Math.min(r.b, innerHeight)) / 2
      if (!related(document.elementFromPoint(x, y), el)) return null
      return { tag: el.tagName, name, n, x, y, disabled: !!el.disabled, type: el.type ?? '', file: !!el.querySelector?.('input[type=file]'), kind: C.kind(el), href: el.getAttribute('href') }
    }).filter(Boolean)
  }
  const find = t => { let n = 0; for (const el of tappables()) if (el.tagName === t.tag && C.name(el) === t.name && n++ === t.n) return el }
  C.locate = t => { const el = find(t); if (!el) return null; let r = clip(el, el.getBoundingClientRect())
    if (!r || !inView(r)) return null
    const x = (Math.max(r.l, 0) + Math.min(r.r, innerWidth)) / 2, y = (Math.max(r.t, 0) + Math.min(r.b, innerHeight)) / 2
    return related(document.elementFromPoint(x, y), el) ? { x, y } : null }
  const main = el => el.closest('.acts')?.querySelector('.btn')
  // Before a press: remember where the pressed thing and its main button are.
  C.arm = t => {
    const el = find(t); C.last = null; if (!el) return
    const b = el.getBoundingClientRect(), m = main(el), acts = el.closest('.acts')
    C.last = { el, top: b.top, left: b.left, name: C.name(el), kind: C.kind(el), hash: location.hash, dialog: top() !== document.body, isMain: m === el, acts, card: acts?.closest('article,.item,.who'), m: m && m.getBoundingClientRect(), mname: m && C.name(m) }
  }
  C.settle = async (max = 1000) => {
    const t0 = performance.now(); let quiet = 0, was = ''
    while (performance.now() - t0 < max) {
      await new Promise(r => { const f = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(f); setTimeout(r, 40) }) })
      const run = document.getAnimations().filter(a => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity).length
      const s = document.querySelector('main'), now = run + '|' + (s?.getBoundingClientRect().top ?? 0) + '|' + (document.querySelector('.scroll')?.scrollTop ?? 0) + '|' + document.body.innerText.length
      quiet = !run && now === was ? quiet + 1 : 0; was = now
      if (quiet >= 2) return
    }
  }
  const box = r => r && [Math.round(r.l ?? r.left), Math.round(r.t ?? r.top), Math.round(r.r ?? r.right), Math.round(r.b ?? r.bottom)]
  // A run opened at the very bottom goes up just enough to show its first buttons, or until its name is at the top, and one near the top has no room to be held still. Anything else is a jump.
  const slid = (el, dy) => { const s = el.closest('.scroll'), b = el.closest('.item.open')?.querySelector('.acts .btn'); if (!s || !b || dy > 0) return false; const over = Math.min(s.getBoundingClientRect().bottom, innerHeight) - b.getBoundingClientRect().bottom; return s.scrollTop <= 1 || over >= 0 && over < 40 || Math.abs(el.getBoundingClientRect().top - s.getBoundingClientRect().top - 8) < 3 }
  C.audit = ({ jump = false, phone = true } = {}) => {
    const out = [], add = (check, el, detail, r) => out.push({ check, key: `${check}|${el.closest?.('nav,.controls,.views') || /grip|zoom/.test(el) ? 'any page' : C.where()}|${typeof el === 'string' ? el : C.kind(el)}`, name: typeof el === 'string' ? el : C.name(el), detail, rect: box(r ?? (el.getBoundingClientRect?.() ?? null)), where: location.hash })
    const root = top(), de = document.documentElement
    if (de.scrollWidth > innerWidth + 1) add('sideways', 'page', `page ${de.scrollWidth} wide in ${innerWidth}`)
    if ((scrollX || scrollY) && document.querySelector('.stage')) add('page-scrolled', 'page', `window scrolled to ${scrollX},${scrollY}`)
    for (const e of document.querySelectorAll('.scroll')) if (e.scrollLeft || e.scrollWidth > e.clientWidth + 1) add('sideways', e, `scroller ${e.scrollWidth} wide in ${e.clientWidth}, scrollLeft ${e.scrollLeft}`)
    if (!document.body.innerText.trim()) add('blank', 'page', 'nothing on the page')
    if (document.querySelector('.boot')) add('boot', 'page', document.querySelector('.boot').innerText)
    if (location.search.includes('demo') && document.querySelectorAll('dialog').length > 1) add('dialogs', 'page', document.querySelectorAll('dialog').length + ' dialogs in the page')
    // Text
    const texts = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n; n = walk.nextNode();) {
      const p = n.parentElement; if (!n.nodeValue.trim() || !p || p.closest('option,select,script,style,.sr,canvas') || hiddenBox(p)) continue
      const range = document.createRange(); range.selectNodeContents(n)
      for (const q of range.getClientRects()) {
        if (q.width < 2) continue
        const h = q.height, r0 = { left: q.left, right: q.right, top: q.top + h * .2, bottom: q.bottom - h * .2 }, r = clip(p, r0)
        if (!r || !inView(r)) continue
        if (r.cutX > 2 || r.cutY > 2) add('text-cut', p, `"${clean(n.nodeValue).slice(0, 50)}" loses ${Math.round(r.cutX)}x${Math.round(r.cutY)}px inside ${C.kind(r.by)}`, r)
        else if (r0.left < -1 || r0.right > innerWidth + 1) add('text-off', p, `"${clean(n.nodeValue).slice(0, 50)}" runs from ${Math.round(r0.left)} to ${Math.round(r0.right)} of ${innerWidth}`, r0)
        else if (root !== document.body && !r.scrolls && (r0.top < 0 || r0.bottom > innerHeight)) add('text-off', p, `"${clean(n.nodeValue).slice(0, 50)}" is off the top or bottom`, r0)
        texts.push({ p, r, s: clean(n.nodeValue).slice(0, 40) })
      }
    }
    for (const el of root.querySelectorAll('*')) { const s = getComputedStyle(el)
      if (s.textOverflow === 'ellipsis' && el.tagName !== 'SELECT' && el.scrollWidth > el.clientWidth + 1 && !hiddenBox(el) && inView(clip(el, el.getBoundingClientRect()) ?? { r: -1 })) add('text-cut', el, `"${clean(el.innerText)}" ends in dots`)
      if (s.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 4 && !hiddenBox(el)) add('text-cut', el, `"${clean(el.innerText)}" is cut after ${s.webkitLineClamp} lines`) }
    // A selected option wider than its box is cut too.
    const ctx = C.ctx ??= document.createElement('canvas').getContext('2d')
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i], b = texts[j]; if (a.p === b.p) continue
      const l = Math.max(a.r.l, b.r.l), r = Math.min(a.r.r, b.r.r), t = Math.max(a.r.t, b.r.t), d = Math.min(a.r.b, b.r.b)
      if (r - l < 2 || d - t < 2) continue
      const x = (l + r) / 2, y = (t + d) / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue
      // Both show if neither is behind something solid at that point.
      const stack = document.elementsFromPoint(x, y), solid = e => { const s = getComputedStyle(e); return +s.opacity > .9 && !/rgba\(.*, 0\)|transparent/.test(s.backgroundColor) || /IMG|CANVAS/.test(e.tagName) }
      const see = p => { let q = p; while (q && !stack.includes(q)) q = q.parentElement; const k = stack.indexOf(q); return k >= 0 && !stack.slice(0, k).some(e => solid(e)) }
      if (see(a.p) && see(b.p)) add('text-overlap', a.p, `"${a.s}" and "${b.s}" overlap by ${Math.round(r - l)}x${Math.round(d - t)}`, { l, t, r, b: d })
    }
    // Things to tap
    const now = performance.now()
    for (const el of tappables()) {
      const b = el.getBoundingClientRect(), r = clip(el, b)
      if (!r || !inView(r) || !b.width) continue
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2, inside = cx > r.l && cx < r.r && cy > r.t && cy < r.b && cx > 0 && cy > 0 && cx < innerWidth - 2 && cy < innerHeight - 2
      if (!inside) { if (!r.scrolls && phone && !el.closest('main')) add('tap-off', el, 'middle is off the screen'); continue }
      if (el.closest('.controls') && document.querySelector('main.phone')?.getBoundingClientRect().top < 190) continue
      const hit = document.elementFromPoint(cx, cy)
      if (!related(hit, el) && !hit?.closest('.end') && getComputedStyle(el).pointerEvents !== 'none' && !(hit?.closest('header')?.parentElement === el.closest('main'))) add('covered', el, `"${C.name(el)}" is under ${hit ? C.kind(hit) : 'nothing'}`)
      if (phone && (b.width < 43.5 || b.height < 43.5)) {
        const own = (x, y) => { const h = document.elementFromPoint(x, y); return h && (h === el || el.contains(h)) }
        let w = 0, h = 0; for (let d = 0; d < 40 && own(cx - d, cy); d++) w++; for (let d = 1; d < 40 && own(cx + d, cy); d++) w++; for (let d = 0; d < 40 && own(cx, cy - d); d++) h++; for (let d = 1; d < 40 && own(cx, cy + d); d++) h++
        const full = r.b - r.t > b.height - 1 && b.top > 8 && b.bottom < innerHeight - 8
        if (full && (Math.max(w, b.width) < 43 || Math.max(h, b.height) < 43)) add('small', el, `"${C.name(el)}" ${Math.round(Math.max(w, b.width))}x${Math.round(Math.max(h, b.height))}`)
      }
    }
    // Stuck: the same thing disabled, or the same busy word, for more than ten seconds.
    const busy = [...document.querySelectorAll('button:disabled, input:disabled, .boot, [role=status], .going, button')].filter(e => (e.disabled || /^(Loading|Saving|Undoing|Removing|Reading)/.test(clean(e.textContent))) && !hiddenBox(e) && !e.closest('footer,.zoom,.controls'))
    const live = new Set(busy); for (const e of C.seenBusy) if (!live.has(e)) C.stuck.delete(e); C.seenBusy = busy
    for (const e of busy) { const t = C.stuck.get(e) ?? (C.stuck.set(e, now), now); if (now - t > 10000) add('stuck', e, `"${clean(e.textContent)}" for ${Math.round((now - t) / 1000)} s`) }
    for (const i of root.querySelectorAll('img')) if (i.complete && !i.naturalWidth && i.src && navigator.onLine) add('image', i, 'image did not load: ' + i.src.slice(0, 90))
    // What was just pressed
    const L = C.last; if (jump && L) {
      const b = L.el.isConnected && L.el.getBoundingClientRect()
      if (b && b.width && L.hash === location.hash && L.dialog === (root !== document.body) && !hiddenBox(L.el)) { const dy = b.top - L.top, dx = b.left - L.left; if (Math.abs(dy) > 8 || Math.abs(dx) > 8) if (!L.el.matches('.grip, main > header a') && !slid(L.el, dy)) add('jumped', L.kind, `"${L.name}" moved ${Math.round(dx)},${Math.round(dy)} from under the finger`, b) }
      else if (!b && L.hash === location.hash && root === document.body && !L.dialog) { const h = document.elementFromPoint(L.x ?? 0, L.y ?? 0); C.vanished = L.name }
      if (L.m && L.acts?.isConnected && L.hash === location.hash && !hiddenBox(L.acts) && L.dialog === (root !== document.body)) { const m = L.acts.querySelector('.btn'), q = m?.getBoundingClientRect(); if (q && (Math.abs(q.top - L.m.top) > 3 || Math.abs(q.left - L.m.left) > 3 || Math.abs(q.width - L.m.width) > 3 || Math.abs(q.height - L.m.height) > 3)) add('main-moved', L.kind, `after "${L.name}", main "${L.mname}" ${box(L.m)} became "${C.name(m)}" ${box(q)}`, q) }
    }
    return out
  }
  C.state = () => { const s = document.querySelector('.scroll'), g = document.querySelector('.grip'), m = document.querySelector('main'); const nav = window.navigation, i = nav?.currentEntry?.index ?? 0
    return { url: location.href, back: i > 0 ? nav.entries()[i - 1]?.url : null, fwd: nav?.entries()[i + 1]?.url ?? null, w: innerWidth, h: innerHeight, dialog: !!document.querySelector('dialog[open]'), viewer: document.querySelector('dialog[open]')?.getAttribute('aria-label') === 'Photos',
      scroll: s && { top: s.scrollTop, max: s.scrollHeight - s.clientHeight, y0: s.getBoundingClientRect().top, y1: Math.min(innerHeight, s.getBoundingClientRect().bottom), x0: s.getBoundingClientRect().left, x1: s.getBoundingClientRect().right }, grip: g && !document.querySelector('dialog[open]') && { x: innerWidth / 2, y: g.getBoundingClientRect().top + 12 }, sheet: m?.getBoundingClientRect().top, canvas: !!document.querySelector('canvas') } }
}
