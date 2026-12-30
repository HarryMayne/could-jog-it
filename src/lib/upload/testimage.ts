// Test helper: puts an EXIF block (time, place, orientation) and other metadata into a JPEG.
export function withExif(jpeg: Uint8Array, o: { lat?: number; lon?: number; time?: string; orientation?: number }): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(400), v = new DataView(b.buffer); let heap = 200
  v.setUint16(0, 0x4d4d); v.setUint16(2, 42); v.setUint32(4, 8)
  const ifd = (at: number, tags: [number, number, number, number | string][]) => {
    v.setUint16(at, tags.length)
    tags.forEach(([tag, type, n, val], i) => {
      const e = at + 2 + i * 12; v.setUint16(e, tag); v.setUint16(e + 2, type); v.setUint32(e + 4, n)
      if (typeof val === 'string') { const at = val.length > 4 ? heap : e + 8; if (val.length > 4) { v.setUint32(e + 8, heap); heap += val.length } [...val].forEach((c, k) => { b[at + k] = c.charCodeAt(0) }) }
      else if (type === 3) v.setUint16(e + 8, val)
      else if (type === 5) { v.setUint32(e + 8, heap); const d = Math.abs(val), m = (d % 1) * 60; [Math.floor(d), Math.floor(m), Math.round((m % 1) * 60e4)].forEach((x, k) => { v.setUint32(heap + k * 8, x); v.setUint32(heap + k * 8 + 4, k === 2 ? 10000 : 1) }); heap += 24 }
      else v.setUint32(e + 8, val)
    })
  }
  ifd(8, [[0x0112, 3, 1, o.orientation ?? 1], [0x8769, 4, 1, 60], [0x8825, 4, 1, 100]])
  ifd(60, o.time ? [[0x9003, 2, 20, o.time + '\0']] : [])
  ifd(100, o.lat === undefined ? [] : [[1, 2, 2, o.lat < 0 ? 'S\0' : 'N\0'], [2, 5, 3, o.lat], [3, 2, 2, o.lon! < 0 ? 'W\0' : 'E\0'], [4, 5, 3, o.lon!]])
  const seg = (m: number, body: Uint8Array) => [0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255, ...body], t = (s: string) => new TextEncoder().encode(s)
  return new Uint8Array([0xff, 0xd8, ...seg(0xe1, new Uint8Array([...t('Exif\0\0'), ...b])), ...seg(0xe1, t('http://ns.adobe.com/xap/1.0/\0SECRETXMP')), ...seg(0xfe, t('SECRETCOMMENT')), ...jpeg.subarray(2)])
}
