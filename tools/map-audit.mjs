// Opens every run on the map, on a phone and a desktop, in both drawings, and reports names that cover the run's own line,
// track or names under the buttons, and ends without a name. Usage: npm run dev, then node tools/map-audit.mjs <port> [shots-dir]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const [port = '5173', shots] = process.argv.slice(2), runs = JSON.parse(fs.readFileSync('public/data/network.json', 'utf8')).runs
const b = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch())
const total = {}
await Promise.all([['phone', 393, 670], ['desktop', 1280, 800]].flatMap(([d, width, height]) => ['Diagram', 'Real map'].map(async view => {
  const c = await b.newContext({ viewport: { width, height }, isMobile: width < 760, hasTouch: width < 760, reducedMotion: 'reduce' }), p = await c.newPage(); p.setDefaultTimeout(6000)
  p.on('pageerror', e => console.log('ERR', d, view, e.message))
  await p.goto(`http://127.0.0.1:${port}/#/runs`); await p.waitForFunction(() => window.map?.shown?.length); await p.locator('.views button', { hasText: view }).click(); await p.waitForTimeout(1500)
  const sum = { covering: 0, hidden: 0, noEnd: 0, clean: 0, names: 0 }
  for (const r of runs) {
    await p.evaluate(id => { location.hash = '#/run/' + id }, r.id); await p.waitForTimeout(450)
    const o = await p.evaluate(r => {
      const m = window.map, q = m.strong(), pts = []
      for (const { e } of q) for (let j = 2, a = e.at; j < a.length; j += 2) { const n = Math.ceil(Math.hypot(a[j] - a[j - 2], a[j + 1] - a[j - 1]) / 2) || 1; for (let k = 0; k <= n; k++) pts.push([a[j - 2] + (a[j] - a[j - 2]) * k / n, a[j - 1] + (a[j + 1] - a[j - 1]) * k / n]) }
      const cv = document.querySelector('.map canvas').getBoundingClientRect(), rect = s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect()).filter(q => q.width).map(q => [q.x - cv.x, q.y - cv.y, q.width, q.height])
      const over = [...rect('.controls'), ...rect('.views')], inside = (x, y, b, g = 0) => x > b[0] + g && x < b[0] + b[2] - g && y > b[1] + g && y < b[1] + b[3] - g
      const mine = new Set(r.stations), names = m.shown.filter(n => mine.has(n.id))
      return { covering: names.filter(n => pts.some(([x, y]) => inside(x, y, [n.box[0], n.box[1] + n.box[3] * .15, n.box[2], n.box[3] * .7], 1))).map(n => n.id), hidden: pts.some(([x, y]) => over.some(b => inside(x, y, b))), noEnd: [r.from, r.to].filter(id => !names.some(n => n.id === id)), names: names.length }
    }, r)
    sum.covering += o.covering.length; sum.hidden += +o.hidden; sum.noEnd += o.noEnd.length; sum.names += o.names; if (!o.covering.length && !o.hidden && !o.noEnd.length) sum.clean++
    if (process.env.V && (o.covering.length || o.hidden || o.noEnd.length)) console.log(d, view, r.id, JSON.stringify(o))
    if (shots) await p.screenshot({ path: `${shots}/${d}-${view[0]}-${r.id}.png`, clip: { x: 0, y: 0, width, height: width < 760 ? 280 : height } })
  }
  total[`${d} ${view}`] = sum; await c.close()
})))
console.table(total); await b.close()
