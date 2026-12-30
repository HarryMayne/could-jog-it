// The poster SVG as a big PNG. An SVG drawn as an image cannot fetch anything, so fonts and photos go in with it.
import display from '@fontsource/hammersmith-one/files/hammersmith-one-latin-400-normal.woff2?url'
import body from '@fontsource-variable/cabin/files/cabin-latin-wght-normal.woff2?url'
import hand from '@fontsource/reenie-beanie/files/reenie-beanie-latin-400-normal.woff2?url'
import { loadPhoto } from './shared'

const dataUrl = async (u: string) => { const b = await (await fetch(u)).blob(); return new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(b) }) }

/** Photos print a few centimetres across: 900px is plenty and keeps the file openable. */
async function small(src: string) {
  const img = await loadPhoto({ src, w: 0, h: 0 }), s = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas')
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.9)
}

export async function posterPng(svg: SVGSVGElement): Promise<{ blob: Blob; width: number }> {
  const copy = svg.cloneNode(true) as SVGSVGElement
  const faces = await Promise.all(([['Hammersmith One', display, '400'], ['Cabin Variable', body, '400 700'], ['Reenie Beanie', hand, '400']] as const).map(async ([f, u, w]) => `@font-face{font-family:"${f}";font-weight:${w};src:url(${await dataUrl(u)}) format("woff2")}`))
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style'); style.textContent = faces.join(''); copy.prepend(style)
  await Promise.all([...copy.querySelectorAll('image')].map(async i => i.setAttribute('href', await small(i.getAttribute('href')!).catch(() => ''))))
  const box = svg.viewBox.baseVal
  // 300 dpi on A2 first. Phones cap a canvas at 16.7 million pixels, which is still 300 dpi on A3.
  for (const width of [7016, 4860, 3400]) {
    const height = Math.round(width * box.height / box.width)
    copy.setAttribute('width', String(width)); copy.setAttribute('height', String(height))
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }))
    try {
      const img = new Image(); img.src = url; await img.decode()
      const c = document.createElement('canvas'); c.width = width; c.height = height
      const x = c.getContext('2d'); if (!x) continue
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, width, height); x.drawImage(img, 0, 0, width, height)
      if (!x.getImageData(width - 1, height - 1, 1, 1).data[3]) continue // too big: the canvas silently stayed empty
      const blob = await new Promise<Blob | null>(ok => c.toBlob(ok, 'image/png')); c.width = 0
      if (blob) return { blob, width }
    } catch (e) { if (width === 3400) throw e } finally { URL.revokeObjectURL(url) }
  }
  throw new Error('This browser could not make an image that large')
}
