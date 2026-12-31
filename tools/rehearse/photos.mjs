// Selfies of 3 to 8 MB with a place and a time in them. Each has its number drawn as black and white blocks, so it can be told apart after the site has shrunk it.
import { existsSync, mkdirSync, writeFileSync, readFileSync, statSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
function exif(n, turned) {
  const b = Buffer.alloc(400), w = (o, t, y, c, v) => { b.writeUInt16LE(t, o); b.writeUInt16LE(y, o + 2); b.writeUInt32LE(c, o + 4); if (y === 3) b.writeUInt16LE(v, o + 8); else b.writeUInt32LE(v, o + 8) }
  b.write('II'); b.writeUInt16LE(42, 2); b.writeUInt32LE(8, 4)
  b.writeUInt16LE(3, 8); w(10, 0x112, 3, 1, turned ? 6 : 1); w(22, 0x8769, 4, 1, 60); w(34, 0x8825, 4, 1, 110)
  b.writeUInt16LE(1, 60); w(62, 0x9003, 2, 20, 80); b.write(`2027:01:02 1${Math.floor(n / 60) % 10}:${String(n % 60).padStart(2, '0')}:00\0`, 80)
  b.writeUInt16LE(4, 110); w(112, 1, 2, 2, 0x4e); w(124, 2, 5, 3, 200); w(136, 3, 2, 2, 0x57); w(148, 4, 5, 3, 224)
  const f = n % 30 / 30, lat = 51.5031 + (51.5133 - 51.5031) * f, lon = .1132 + (.0886 - .1132) * f
  for (const [o, x] of [[200, lat], [224, lon]]) { const d = Math.floor(x), m = Math.floor((x - d) * 60), s = Math.round(((x - d) * 60 - m) * 60000); [[d, 1], [m, 1], [s, 1000]].forEach(([a, c], i) => { b.writeUInt32LE(a, o + i * 8); b.writeUInt32LE(c, o + i * 8 + 4) }) }
  const body = Buffer.concat([Buffer.from('Exif\0\0'), b]), h = Buffer.from([0xff, 0xe1, 0, 0]); h.writeUInt16BE(body.length + 2, 2); return Buffer.concat([h, body])
}
export async function photos(browser, dir, count) {
  mkdirSync(dir, { recursive: true }); const name = n => join(dir, `IMG_${String(n).padStart(4, '0')}.jpg`)
  if (!existsSync(name(count))) {
    const p = await browser.newPage()
    for (let n = 1; n <= count; n++) {
      const turned = n % 4 === 0, s = await p.evaluate(async ({ n, turned }) => {
        const W = 3024, H = 4032, c = document.createElement('canvas'); c.width = turned ? H : W; c.height = turned ? W : H; const x = c.getContext('2d')
        if (turned) { x.translate(0, W); x.rotate(-Math.PI / 2) }
        x.fillStyle = `hsl(${n * 47},60%,60%)`; x.fillRect(0, 0, W, H); for (let i = 0; i < 2600; i++) { x.fillStyle = `hsl(${Math.random() * 360},50%,${40 + Math.random() * 40}%)`; x.fillRect(Math.random() * W, Math.random() * H, 60, 60) }
        x.fillStyle = '#fc9'; x.beginPath(); x.arc(W / 2, H * .45, 800, 0, 7); x.fill(); x.fillStyle = '#111'; x.font = 'bold 700px sans-serif'; x.textAlign = 'center'; x.fillText(n, W / 2, H * .51)
        for (let i = 0; i < 8; i++) { x.fillStyle = n >> i & 1 ? '#fff' : '#000'; x.fillRect(i * W / 8, H - 500, W / 8, 500) }
        const d = x.getImageData(0, 0, c.width, c.height), a = d.data, amp = 30 + n % 3 * 26; for (let i = 0; i < a.length; i += 4) { const r = (Math.random() - .5) * amp; a[i] += r; a[i + 1] += r; a[i + 2] += r } x.putImageData(d, 0, 0)
        const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b) })
      }, { n, turned }), j = Buffer.from(s, 'base64')
      writeFileSync(name(n), Buffer.concat([j.subarray(0, 2), exif(n, turned), j.subarray(2)]))
    }
    await p.close()
    execFileSync('sips', ['-s', 'format', 'heic', name(2), '--out', join(dir, 'IMG_9001.HEIC')], { stdio: 'ignore' })
    writeFileSync(join(dir, 'IMG_9002.jpg'), readFileSync(name(3)).subarray(0, 90000).fill(0, 0, 300))
  }
  return { n: (...l) => l.map(name), range: (a, b) => Array.from({ length: b - a + 1 }, (_, i) => name(a + i)), heic: join(dir, 'IMG_9001.HEIC'), broken: join(dir, 'IMG_9002.jpg') }
}
/** Which photo each stored file is, whether it is upright, and anything in it besides the picture. */
export async function identify(page, bytes) {
  const meta = []; let i = 2; while (bytes[i] === 0xff && bytes[i + 1] !== 0xda) { if (bytes[i + 1] >= 0xe1 && bytes[i + 1] <= 0xef || bytes[i + 1] === 0xfe) meta.push(bytes[i + 1].toString(16)); i += 2 + (bytes[i + 2] << 8 | bytes[i + 3]) }
  if (bytes.includes(Buffer.from('Exif\0\0'))) meta.push('Exif')
  const r = await page.evaluate(async s => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0); let n = 0; for (let k = 0; k < 8; k++) if (x.getImageData((k + .5) * c.width / 8, c.height * .96, 1, 1).data[0] > 128) n |= 1 << k; return { n, w: c.width, h: c.height } }, bytes.toString('base64'))
  return { ...r, meta }
}
