// node tools/demo.mjs: draws the cartoon placeholder selfies and writes public/data/demo-log.json. Nobody in it is real.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
const net = JSON.parse(readFileSync('public/data/network.json', 'utf8'))
const st = new Map(net.stations.map(s => [s.id, s])), runs = new Map(net.runs.map(r => [r.id, r])), lines = new Map(net.lines.map(l => [l.id, l]))
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const pick = a => a[Math.floor(rnd() * a.length)], esc = s => s.replace(/&/g, '&amp;')
const PEOPLE = {
  Harry: { skin: '#f3c9a5', hair: '#8a5a2b', top: '#e8743b', style: 'quiff', glasses: true },
  Hal: { skin: '#e2ac83', hair: '#2b2320', top: '#2f7f86', style: 'curls', band: '#ffc83d' },
  Sam: { skin: '#8d5a3a', hair: '#1c1512', top: '#c94f7c', style: 'bun' },
  Priya: { skin: '#c68c5e', hair: '#241a1a', top: '#5a58b8', style: 'bob' },
  Theo: { skin: '#f6d5bd', hair: '#c4612d', top: '#4a7c3b', style: 'beard' },
}
function face(p, x, y, s, tilt, mood) {
  const h = p.hair, o = []
  o.push(`<path d="M-150 330Q-140 130 0 130T150 330z" fill="${p.top}"/><path d="M-34 80h68v70q-34 30-68 0z" fill="${p.skin}"/>`)
  if (p.style === 'bob') o.push(`<path d="M-108 -10Q-112 -122 0 -122T108 -10L104 82H-104z" fill="${h}"/>`)
  if (p.style === 'bun') o.push(`<circle cy="-136" r="44" fill="${h}"/>`)
  o.push(`<ellipse cx="-88" cy="6" rx="16" ry="22" fill="${p.skin}"/><ellipse cx="88" cy="6" rx="16" ry="22" fill="${p.skin}"/><ellipse rx="86" ry="104" fill="${p.skin}"/>`)
  if (p.style === 'quiff') o.push(`<path d="M-88 -26Q-92 -120 10 -128Q92 -122 88 -26Q70 -70 20 -68Q-50 -62 -88 -26z" fill="${h}"/>`)
  if (p.style === 'curls') o.push([[-72, -58], [-46, -92], [0, -106], [46, -92], [72, -58], [-20, -78], [22, -78]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="32" fill="${h}"/>`).join(''))
  if (p.style === 'bun' || p.style === 'bob') o.push(`<path d="M-86 -20Q-80 -108 0 -108T86 -20Q30 -78 -86 -20z" fill="${h}"/>`)
  if (p.style === 'beard') o.push(`<path d="M-86 0Q-84 112 0 116T86 0Q66 38 0 36T-86 0z" fill="${h}"/><path d="M-84 -34Q-78 -112 0 -112T84 -34Q0 -80 -84 -34z" fill="${h}"/>`)
  if (p.band) o.push(`<path d="M-84 -48Q0 -76 84 -48L85 -26Q0 -52 -85 -26z" fill="${p.band}"/>`)
  const eye = e => mood === 'wink' && e > 0 || mood === 'puffed' ? `<path d="M${e - 13} -4q13 -14 26 0" fill="none" stroke="#1a1f4d" stroke-width="7" stroke-linecap="round"/>` : `<circle cx="${e}" cy="-4" r="8" fill="#1a1f4d"/>`
  o.push(eye(-34), eye(34))
  if (p.glasses) o.push(`<g fill="none" stroke="#1a1f4d" stroke-width="6"><circle cx="-34" cy="-4" r="26"/><circle cx="34" cy="-4" r="26"/><path d="M-8 -6h16"/></g>`)
  o.push(`<ellipse cx="-52" cy="32" rx="15" ry="9" fill="#e5604d" opacity=".35"/><ellipse cx="52" cy="32" rx="15" ry="9" fill="#e5604d" opacity=".35"/>`)
  o.push(mood === 'puffed' ? `<ellipse cy="54" rx="14" ry="17" fill="#7a2430"/>` : mood === 'grin' || mood === 'wink'
    ? `<path d="M-34 42h68q-4 38 -34 38t-34 -38z" fill="#7a2430"/><path d="M-32 42h64l-3 12h-58z" fill="#fff"/>` : `<path d="M-28 48q28 26 56 0" fill="none" stroke="#7a2430" stroke-width="8" stroke-linecap="round"/>`)
  return `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${s})">${o.join('')}</g>`
}
const SCENES = [
  (w, h) => `<rect width="${w}" height="${h}" fill="#c9694a"/><path d="${Array.from({ length: Math.ceil(h / 46) }, (_, r) => `M0 ${r * 46}H${w}` + Array.from({ length: 9 }, (_, c) => `M${c * 100 + (r % 2) * 50} ${r * 46}v46`).join('')).join('')}" stroke="#e39b7c" stroke-width="5"/>`,
  (w, h) => `<rect width="${w}" height="${h}" fill="#e9efe6"/><path d="${Array.from({ length: Math.ceil(h / 60) }, (_, r) => `M0 ${r * 60}H${w}`).join('') + Array.from({ length: Math.ceil(w / 60) }, (_, c) => `M${c * 60} 0V${h}`).join('')}" stroke="#c4d1c4" stroke-width="4"/><path d="M0 ${h * .62}H${w}v44H0z" fill="#3f7f6b"/>`,
  (w, h) => `<rect width="${w}" height="${h}" fill="#bfe0f2"/><circle cx="${w * .8}" cy="150" r="52" fill="#ffdf7a"/><path d="M0 ${h * .55}q${w * .25} -90 ${w * .5} 0t${w * .5} 0V${h}H0z" fill="#7fb069"/><path d="M60 ${h * .57}v-120M${w - 70} ${h * .57}v-150" stroke="#6d4c33" stroke-width="18"/><circle cx="60" cy="${h * .57 - 160}" r="78" fill="#55924c"/><circle cx="${w - 70}" cy="${h * .57 - 190}" r="84" fill="#55924c"/>`,
  (w, h) => `<rect width="${w}" height="${h}" fill="#28305f"/><path d="M0 ${h * .3}h110v-90h100v60h130v-120h90v140h${w}V${h}H0z" fill="#3d4785"/><path d="M40 330h22M140 280h22M250 350h22M370 260h22M470 340h22" stroke="#ffdf7a" stroke-width="26"/>`,
  (w, h) => `<rect width="${w}" height="${h}" fill="#dfe3e8"/><path d="M0 ${h * .5}L${w} ${h * .36}V${h}H0z" fill="#b8c0cb"/><path d="M0 90h${w}M0 130h${w}" stroke="#98a3b3" stroke-width="10"/><path d="M90 0v${h}M${w - 90} 0v${h}" stroke="#7d8898" stroke-width="22"/>`,
]
rmSync('public/demo', { recursive: true, force: true }); mkdirSync('public/demo', { recursive: true })
function draw(file, { label, color, who, wide }) {
  const [w, h] = wide ? [800, 600] : [600, 750], n = who.length, sc = n > 3 ? .8 : n > 2 ? .92 : wide ? 1.05 : 1.25
  const xs = who.map((_, i) => w / 2 + (i - (n - 1) / 2) * (w / (n + .55)))
  const ink = ['#FFD300', '#95CDBA', '#F3A9BB', '#FAA61A'].includes(color) ? '#1a1f4d' : '#fff'
  const sign = label ? `<g transform="rotate(${(rnd() * 5 - 2.5).toFixed(1)} ${w / 2} 120)"><rect x="50" y="76" width="${w - 100}" height="88" rx="8" fill="${color}"/><text x="${w / 2}" y="134" fill="${ink}" font-family="Gill Sans, Cabin, Arial, sans-serif" font-size="${Math.min(46, 860 / label.length)}" font-weight="700" text-anchor="middle">${esc(label)}</text></g>` : ''
  writeFileSync(`public/demo/${file}`, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${pick(SCENES)(w, h)}${sign}${who.map((p, i) => face(PEOPLE[p], Math.round(xs[i]), Math.round(h * (wide ? .6 : .58) + rnd() * 50), sc, Math.round(rnd() * 22 - 11), pick(['grin', 'grin', 'smile', 'wink', 'puffed']))).join('')}</svg>`)
  return { src: `demo/${file}`, w, h }
}
/** photos: 'all' or station ids; extra: after which station, caption. Loose photos sit in the log between the stations they were taken between. */
function entry(runId, date, o) {
  const run = runs.get(runId), line = lines.get(run.line), id = `${date}-${run.line}`
  const done = o.done ?? [[0, run.stations.length - 1]], guests = o.guests ?? [], photos = []
  run.stations.forEach((s, i) => {
    if (!done.some(([a, b]) => i >= a && i <= b)) return
    const who = ['Harry', 'Hal', ...guests.filter(g => i >= g.from && i <= g.to).map(g => g.name)]
    if (!(o.skip ?? []).includes(s)) photos.push({ ...draw(`${id}-${i}.svg`, { label: st.get(s).name, color: line.color, who }), station: s, ...(o.captions?.[s] && { caption: o.captions[s] }), by: i % 3 ? 'Harry' : 'Hal' })
    if (o.extra?.[s]) photos.push({ ...draw(`${id}-${i}-extra.svg`, { color: line.color, who: who.slice(i % 2 ? 0 : 1), wide: true }), caption: o.extra[s], by: 'Harry' })
  })
  return { id, runId, date, km: o.km, minutes: o.minutes, done, guests, ...(o.note && { note: o.note }), photos }
}
const log = { version: 1, entries: [
  entry('waterloo-city-waterloo-bank', '2027-01-02', { km: 5.8, minutes: 36, note: 'One down. The train takes four minutes.', captions: { waterloo: 'Before', bank: 'After' } }),
  entry('liberty-romford-upminster', '2027-01-09', { km: 6.4, minutes: 41, note: 'Three stations and somehow still a wrong turn.', captions: { 'emerson-park': 'Whole station to ourselves' } }),
  entry('dlr-bank-westferry', '2027-01-24', { km: 5.6, minutes: 34, captions: { limehouse: 'Hal has found a boat he likes' }, extra: { shadwell: 'Pretending to drive the train' } }),
  entry('weaver-liverpool-street-hackney-downs', '2027-02-07', { km: 5.9, minutes: 38, guests: [{ name: 'Sam', from: 2, to: 4 }], skip: ['bethnal-green-overground'], extra: { 'london-fields': 'Bakery stop. Entirely necessary.' }, note: 'Sam joined at Cambridge Heath and was faster than both of us.' }),
  entry('windrush-highbury-and-islington-new-cross', '2027-03-14', { km: 14.2, minutes: 92, guests: [{ name: 'Priya', from: 0, to: 6 }], skip: ['haggerston', 'rotherhithe'], captions: { shadwell: 'Shadwell again, different line', wapping: 'Cobbles' }, extra: { wapping: 'The river is over there' } }),
  entry('victoria-brixton-walthamstow-central', '2027-04-18', { km: 24.6, minutes: 171, guests: [{ name: 'Theo', from: 0, to: 5 }, { name: 'Sam', from: 8, to: 15 }], skip: ['pimlico', 'warren-street', 'euston', 'highbury-and-islington', 'blackhorse-road'], captions: { brixton: 'Fresh as anything', 'walthamstow-central': 'Less fresh' }, extra: { 'green-park': 'Theo leaves us here', 'seven-sisters': 'Emergency crisps' }, note: 'The first proper long one. Never saying "it is only 16 stops" again.' }),
  entry('northern-battersea-power-station-edgware', '2027-05-09', { km: 13.1, minutes: 88, done: [[0, 10]], skip: ['nine-elms', 'goodge-street'], captions: { 'camden-town': 'Stopping here, too hot' }, note: 'Got as far as Camden. The rest another day.' }),
], planned: [{ runId: 'district-earls-court-kensington-olympia', date: '2027-05-23' }, { runId: 'northern-battersea-power-station-edgware', date: '2027-06-06' }] }
for (const e of log.entries) for (const p of e.photos) if (p.station && !runs.get(e.runId).stations.includes(p.station)) throw p
writeFileSync('public/data/demo-log.json', JSON.stringify(log, null, 1)); console.log(log.entries.map(e => `${e.id} ${e.photos.length}`).join('\n'))
