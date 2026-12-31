// Actual Google Sans Flex 500 ink and advance metrics, measured by Chrome. No external font requests.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright-core'
const fontURL = new URL('../../src/fonts/google-sans-flex.woff2', import.meta.url)
const cacheURL = new URL('./font-metrics.json', import.meta.url)
export async function loadMetrics(net, {refresh = false} = {}) {
  const chunks = new Set()
  for (const {name} of net.stations) {
    const words = name.split(' ')
    for (let a=0; a<words.length; a++) for(let b=a+1; b<=words.length; b++) chunks.add(words.slice(a,b).join(' '))
  }
  const texts = [...chunks].sort(), font = readFileSync(fontURL)
  const key = createHash('sha256').update(font).update(JSON.stringify(texts)).update('Google Sans Flex|500|100|v1').digest('hex')
  if (!refresh) { try { const data=JSON.parse(readFileSync(cacheURL)); if(data.key===key) return data } catch {} }
  const browser=await chromium.launch({channel:'chrome',headless:true})
  let measured
  try {
    const page=await browser.newPage()
    measured=await page.evaluate(async({font,texts})=>{
      const face=new FontFace('SchematicAudit',`url(data:font/woff2;base64,${font})`,{weight:'500'})
      await face.load();document.fonts.add(face);await document.fonts.ready
      const ctx=document.createElement('canvas').getContext('2d');ctx.font='500 100px SchematicAudit';ctx.textBaseline='alphabetic';ctx.textAlign='left'
      return Object.fromEntries(texts.map(s=>{const m=ctx.measureText(s);return [s,{width:m.width,left:m.actualBoundingBoxLeft,right:m.actualBoundingBoxRight,ascent:m.actualBoundingBoxAscent,descent:m.actualBoundingBoxDescent}]}))
    },{font:font.toString('base64'),texts})
  } finally { await browser.close() }
  const data={key,family:'Google Sans Flex',weight:500,size:100,chunks:measured}
  writeFileSync(cacheURL,JSON.stringify(data,null,2)+'\n');return data
}
