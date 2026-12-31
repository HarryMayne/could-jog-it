// Pictures of the diagram drawn by the site's own engine, every line coloured in and every name shown.
// node tools/schematic/render.mjs <output-directory> [name=x0,y0,x1,y1[,scale] ...] [--sch=file.json] [--grid]
import { readFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { rolldown } from 'rolldown'
import { createScene } from './collision.mjs'
const root = new URL('../../', import.meta.url), read = f => JSON.parse(readFileSync(new URL(f, root)))
const args = process.argv.slice(2), opt = k => args.find(a => a.startsWith(`--${k}=`))?.split('=')[1], free = args.filter(a => !a.startsWith('--'))
const output = resolve(free.shift() ?? 'agents/reports/claude/diagram'); mkdirSync(output, { recursive: true })
const net = read('public/data/network.json'), sch = opt('sch') ? JSON.parse(readFileSync(resolve(opt('sch')))) : read('public/data/schematic.json')
// names go exactly where the audit has them, at the engine's own size
const names = (await createScene(net, sch, { size: 1.12 })).labels().map(q => ({ x: q.layout.x, ys: q.layout.ys, lines: q.layout.lines, align: { start: 'left', end: 'right', middle: 'center' }[q.layout.anchor] }))
const xs = Object.values(sch.stations).flatMap(s => s.p.filter((_, i) => i % 2 === 0)), ys = Object.values(sch.stations).flatMap(s => s.p.filter((_, i) => i % 2))
const B = [Math.min(...xs) - 12, Math.min(...ys) - 5, Math.max(...xs) + 12, Math.max(...ys) + 5]
const regions = free.map(a => { const [name, v] = a.split('='), q = v.split(',').map(Number); return { name, box: q.slice(0, 4), z: q[4] ?? 12 } })
if (!regions.length) { regions.push({ name: 'full', box: B, z: 9 }); const w = (B[2] - B[0]) / 4, h = (B[3] - B[1]) / 3; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) regions.push({ name: `r${r + 1}c${c + 1}`, box: [B[0] + c * w - 2, B[1] + r * h - 2, B[0] + (c + 1) * w + 2, B[1] + (r + 1) * h + 2], z: 14 }) }
const bundle = await rolldown({ input: fileURLToPath(new URL('src/lib/map/engine.ts', root)), logLevel: 'silent' })
const { output: [{ code }] } = await bundle.generate({ format: 'iife', name: 'Engine' }); await bundle.close()
const font = readFileSync(new URL('src/fonts/google-sans-flex.woff2', root)).toString('base64')
const css = readFileSync(new URL('src/app.css', root), 'utf8').match(/:root\s*\{[^}]*\}/)?.[0] ?? ''
const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage()
page.on('pageerror', e => { console.error(String(e)); process.exitCode = 1 })
await page.setContent(`<html><head><style>${css} html{color-scheme:light} body{margin:0} #b{position:relative} canvas{display:block;width:100%;height:100%}</style></head><body><div id="b"><canvas></canvas></div></body></html>`)
await page.evaluate(async f => { const q = new FontFace('Google Sans Flex', `url(data:font/woff2;base64,${f})`, { weight: '500' }); document.fonts.add(await q.load()) }, font)
await page.addScriptTag({ content: code + ';window.Engine=Engine' })
for (const r of regions) {
  const [x0, y0, x1, y1] = r.box, width = Math.ceil((x1 - x0) * r.z), height = Math.ceil((y1 - y0) * r.z)
  await page.setViewportSize({ width, height })
  await page.evaluate(({ net, sch, names, r, width, height, grid }) => {
    const box = document.querySelector('#b'); box.style.width = width + 'px'; box.style.height = height + 'px'; box.innerHTML = '<canvas></canvas>'
    const by = a => new Map(a.map(x => [x.id, x])), key = (a, b) => a < b ? `${a}|${b}` : `${b}|${a}`
    const progress = { edges: new Map(net.lines.map(l => [l.id, new Set(l.edges.map(e => key(...e)))])), stations: new Set(net.stations.map(s => s.id)) }
    const e = new Engine.MapEngine(box.firstChild, box, { net, station: by(net.stations), line: by(net.lines), run: by(net.runs) }, sch, { progress, view: 'diagram', selectedRun: null, selectedStation: null, planned: [], inset: { top: 0, right: 0, bottom: 0, left: 0 }, interactive: true, animateRun: null, at: null, part: null }, { run() {}, station() {}, fit() {} })
    e.home = 'free'; e.cam = { x: (r.box[0] + r.box[2]) / 2, y: (r.box[1] + r.box[3]) / 2, z: r.z }; e.labels = () => {}; e.dirty = false; e.render(performance.now()); e.destroy()
    { const c = e.ctx; c.globalAlpha = 1; c.setTransform(r.z, 0, 0, r.z, -r.box[0] * r.z, -r.box[1] * r.z); c.font = '500 1.12px "Google Sans Flex"'; c.fillStyle = '#1b2350'; for (const l of names) { c.textAlign = l.align; l.lines.forEach((t, i) => c.fillText(t, l.x, l.ys[i])) } c.setTransform(1, 0, 0, 1, 0, 0) }
    if (grid) { const c = e.ctx, step = 10; c.font = '10px sans-serif'; c.lineWidth = .5; c.strokeStyle = c.fillStyle = '#f0f'; for (let x = Math.ceil(r.box[0] / step) * step; x < r.box[2]; x += step) { c.beginPath(); c.moveTo((x - r.box[0]) * r.z, 0); c.lineTo((x - r.box[0]) * r.z, height); c.stroke(); c.fillText(x, (x - r.box[0]) * r.z + 2, 10) } for (let y = Math.ceil(r.box[1] / step) * step; y < r.box[3]; y += step) { c.beginPath(); c.moveTo(0, (y - r.box[1]) * r.z); c.lineTo(width, (y - r.box[1]) * r.z); c.stroke(); c.fillText(y, 2, (y - r.box[1]) * r.z - 2) } }
  }, { net, sch, names, r, width, height, grid: args.includes('--grid') })
  await page.screenshot({ path: `${output}/${r.name}.png` })
}
await browser.close(); console.log(`${regions.length} pictures in ${output}`)
