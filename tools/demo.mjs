// node tools/demo.mjs: draws the placeholder pictures and writes public/data/demo-log.json. Nobody in it is real.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
const net = JSON.parse(readFileSync('public/data/network.json', 'utf8'))
const runs = new Map(net.runs.map(r => [r.id, r])), lines = new Map(net.lines.map(l => [l.id, l]))
const PEOPLE = ['Harry', 'Hal']
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0 }
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
/** p% of one colour in another, as a plain hex so the pictures also work on a canvas. */
const mix = (a, p, b) => '#' + rgb(a).map((x, i) => Math.round((x * p + rgb(b)[i] * (100 - p)) / 100).toString(16).padStart(2, '0')).join('')
const W = 600, H = 750
const SCENES = [
  (c, n) => `<path d="M0 430h${70 + n % 60}V300h90v90h130V240h80v150h${60 + n % 50}V330h110v100h200V750H0z" fill="${c}"/>`,
  (c, n) => `<circle cx="${120 + n % 360}" cy="165" r="64" fill="${c}"/><path d="M0 560h600v190H0z" fill="${c}"/>`,
  (c, n) => `<path d="M0 ${430 + n % 70}Q170 300 350 410T600 ${330 + n % 60}V750H0z" fill="${c}"/>`,
  (c, n) => `<path d="M0 440Q${200 + n % 200} 170 600 440V750H0z" fill="${c}"/>`,
]
/** Two people from the shoulders up, in the line's colour. The same picture always gets the same two. */
function draw(file, color) {
  const n = hash(file), bit = (at, of) => (n >>> at) % of
  const pale = mix(color, 22, '#ffffff'), scene = mix(color, 38, '#ffffff')
  const black = rgb(color).every(x => x < 40), front = black ? '#50535c' : mix(color, 82, '#101319'), back = black ? '#1b1d23' : mix(color, 50, '#101319')
  const person = (x, y, r, fill, edge) => `<g fill="${fill}"${edge ? ` stroke="${pale}" stroke-width="16" paint-order="stroke"` : ''}><path d="M${x - r * 2.05} 770C${x - r * 2.05} ${y + r * 2.1} ${x - r * 1.2} ${y + r * 1.32} ${x} ${y + r * 1.32}S${x + r * 2.05} ${y + r * 2.1} ${x + r * 2.05} 770z"/><circle cx="${x}" cy="${y}" r="${r}"/></g>`
  const flip = bit(3, 2), near = 205 + bit(5, 40), far = 405 + bit(9, 35), at = x => flip ? W - x : x
  const people = person(at(far), 335 + bit(13, 65), 88 + bit(17, 10), back) + person(at(near), 375 + bit(7, 70), 100 + bit(20, 12), front, true)
  writeFileSync(`public/demo/${file}`, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${pale}"/>${SCENES[bit(24, 4)](scene, n >>> 10)}${people}</svg>`)
  return { src: `demo/${file}`, w: W, h: H }
}
/** One person, for the board. */
function face(name, line) {
  const color = lines.get(line).color, n = hash(name), r = 128 + n % 12, x = 300, y = 262 + (n >>> 5) % 20, file = `face-${name.toLowerCase()}.svg`
  const black = rgb(color).every(x => x < 40)
  writeFileSync(`public/demo/${file}`, `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="${mix(color, 26, '#ffffff')}"/><g fill="${black ? '#50535c' : mix(color, 82, '#101319')}"><circle cx="${x}" cy="${y}" r="${r}"/><path d="M${x - 250} 640C${x - 250} ${y + 250} ${x - 150} ${y + 172} ${x} ${y + 172}S${x + 250} ${y + 250} ${x + 250} 640z"/></g></svg>`)
  return `demo/${file}`
}
rmSync('public/demo', { recursive: true, force: true }); mkdirSync('public/demo', { recursive: true })
/** photos: 'all' or station ids; extra: after which station, caption or ''. Loose photos sit in the log between the stations they were taken between. */
function entry(runId, date, o) {
  const run = runs.get(runId), line = lines.get(run.line), id = `${date}-${run.line}`
  const done = o.done ?? [[0, run.stations.length - 1]], guests = o.guests ?? [], photos = []
  run.stations.forEach((s, i) => {
    if (!done.some(([a, b]) => i >= a && i <= b)) return
    if (!(o.skip ?? []).includes(s)) photos.push({ ...draw(`${id}-${i}.svg`, line.color), station: s, ...(o.captions?.[s] && { caption: o.captions[s] }), by: PEOPLE[i % 3 ? 0 : 1] })
    if (o.extra && s in o.extra) photos.push({ ...draw(`${id}-${i}-extra.svg`, line.color), ...(o.extra[s] && { caption: o.extra[s] }), by: 'Harry' })
  })
  return { id, runId, date, km: o.km, minutes: o.minutes, done, guests, ...(o.note && { note: o.note }), photos }
}
const log = { version: 1, entries: [
  entry('waterloo-city-waterloo-bank', '2027-01-02', { km: 5.8, minutes: 36 }),
  entry('liberty-romford-upminster', '2027-01-09', { km: 6.4, minutes: 41 }),
  entry('dlr-bank-woolwich-arsenal', '2027-01-24', { km: 16.3, minutes: 104, extra: { shadwell: '' } }),
  entry('weaver-liverpool-street-cheshunt', '2027-02-07', { km: 27.2, minutes: 186, guests: [{ name: 'Sam', from: 2, to: 4 }], skip: ['bethnal-green-overground', 'stamford-hill', 'turkey-street'], extra: { 'london-fields': 'London Fields park' } }),
  entry('windrush-highbury-and-islington-west-croydon', '2027-03-14', { km: 28.4, minutes: 197, guests: [{ name: 'Priya', from: 0, to: 6 }], skip: ['haggerston', 'rotherhithe', 'penge-west'], captions: { wapping: 'Wapping High Street' }, extra: { wapping: '' } }),
  entry('victoria-brixton-walthamstow-central', '2027-04-18', { km: 24.6, minutes: 171, guests: [{ name: 'Theo', from: 0, to: 5 }, { name: 'Sam', from: 8, to: 15 }], skip: ['pimlico', 'warren-street', 'euston', 'highbury-and-islington', 'blackhorse-road'], extra: { 'green-park': 'Theo stopped here', 'seven-sisters': '' }, note: 'Dry all day. We ran through Green Park and stopped for lunch at Seven Sisters.' }),
  entry('northern-battersea-power-station-edgware', '2027-05-09', { km: 13.1, minutes: 88, done: [[0, 10]], skip: ['nine-elms', 'goodge-street'], note: 'Stopped at Camden Town.' }),
], planned: [{ runId: 'district-earls-court-kensington-olympia', date: '2027-05-23' }, { runId: 'northern-battersea-power-station-edgware', date: '2027-06-06' }], people: [
  { id: 'harry', name: 'Harry', photo: face('Harry', 'victoria'), host: true }, { id: 'hal', name: 'Hal', photo: face('Hal', 'central'), host: true },
  { id: 'sam', name: 'Sam', photo: face('Sam', 'district') }, { id: 'priya', name: 'Priya', photo: face('Priya', 'metropolitan') }, { id: 'mia', name: 'Mia' }, { id: 'ben', name: 'Ben' },
] }
for (const e of log.entries) for (const p of e.photos) if (p.station && !runs.get(e.runId).stations.includes(p.station)) throw p
writeFileSync('public/data/demo-log.json', JSON.stringify(log, null, 1)); console.log(log.entries.map(e => `${e.id} ${e.photos.length}`).join('\n'))
