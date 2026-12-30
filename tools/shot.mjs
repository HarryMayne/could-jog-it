// node tools/shot.mjs <port> "<path e.g. ?demo#/run/x>" out.png [width] [height] [dark]
import { chromium } from 'playwright-core'
const [port, path, out, w = 1280, h = 800, dark] = process.argv.slice(2)
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +w < 600 ? 2 : 1, isMobile: +w < 600, hasTouch: +w < 600, colorScheme: dark ? 'dark' : 'light' })
p.on('console', m => m.type() === 'error' && console.log('console:', m.text())); p.on('pageerror', e => console.log('pageerror:', e.message))
await p.goto(`http://localhost:${port}/${path}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) console.log('horizontal overflow', o)
await p.screenshot({ path: out }); await b.close(); console.log(out)
