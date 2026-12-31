#!/usr/bin/env node
// The email to members about one run: a poster in the line's colour, on which the run draws itself. Everybody gets the same one, with the addresses hidden.
// Works only on Harry's Mac: private/ has the key that opens the emails. It writes private/email.html, email-1.gif, email-2.png and email-to.json
// (the addresses); Claude sends them from Harry's Gmail, because Gmail no longer takes the app password that the physio emails used.
//   node tools/email.mjs                          the next run, for everybody who has not had it
//   node tools/email.mjs --at "11 am"             the start time, in the headline. It is only ever in the email, never on the site
//   node tools/email.mjs --meet "under the clock" where to meet at the first station, also only in the email
//   node tools/email.mjs --say "..."              one more line, also only in the email
//   node tools/email.mjs --run 2                  another run, by number or id; it needs a date on the site first
//   node tools/email.mjs --only Dom,Hal           only these members
//   node tools/email.mjs --sent                   once it has gone: nobody gets the same run and date twice, unless --again
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => join(ROOT, ...p), read = f => JSON.parse(readFileSync(f, 'utf8'))
const SITE = 'https://harrymayne.github.io/could-jog-it/', LOG = 'https://raw.githubusercontent.com/HarryMayne/could-jog-it-photos/main/log.json', SENT = at('private', 'emails-sent.json'), TO = at('private', 'email-to.json')
const { values: o } = parseArgs({ options: { run: { type: 'string' }, at: { type: 'string' }, meet: { type: 'string' }, say: { type: 'string' }, only: { type: 'string' }, sent: { type: 'boolean' }, again: { type: 'boolean' }, log: { type: 'string' } } })
const stop = why => { console.error(why); process.exit(1) }, same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

const log = o.log ? read(o.log) : await fetch(`${LOG}?${Date.now()}`, { signal: AbortSignal.timeout(20_000) }).then(r => r.ok ? r.json() : stop(`Could not read the list of members: ${r.status}`))
const net = read(at('public', 'data', 'network.json')), routes = read(at('public', 'data', 'routes.json')), name = id => net.stations.find(s => s.id === id).name
const today = new Date().toLocaleDateString('sv', { timeZone: 'Europe/London' }), plan = log.planned.filter(p => p.date >= today && (!o.run || p.runId === o.run || net.runs.find(r => r.id === p.runId)?.order === Number(o.run))).sort((a, b) => a.date.localeCompare(b.date))[0]
if (!plan) stop(o.run ? 'That run has no date yet. Set one on the site first.' : 'No run has a date yet. Set one on the site first.')
const run = net.runs.find(r => r.id === plan.runId), line = net.lines.find(l => l.id === run.line).name, title = `${name(run.from)} to ${name(run.to)}`, km = routes[run.id]?.km ?? run.straightKm
const day = opts => new Date(plan.date + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', ...opts })

const jwk = read(at('private', 'email-key.json')), key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt'])
const only = o.only?.split(','), to = [], missing = []
for (const p of log.people ?? []) {
  if (only && !only.some(n => same(n, p.name))) continue
  if (!p.mail) { missing.push(p.name); continue }
  // Anybody can write to the log, so what comes out is checked before it goes near a header.
  const mail = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, key, Buffer.from(p.mail, 'base64')).then(b => new TextDecoder().decode(b), () => '')
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]{2,}$/.test(mail)) { console.log(`${p.name}: the email could not be read, so it is left out.`); continue }
  if (!to.some(t => same(t.mail, mail))) to.push({ name: p.name, mail })
}
for (const n of only ?? []) if (!(log.people ?? []).some(p => same(n, p.name))) stop(`${n} is not a member.`)
const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const sent = existsSync(SENT) ? read(SENT) : [], was = t => sent.some(s => s.run === run.id && s.date === plan.date && same(s.mail, t.mail)), due = o.again ? to : to.filter(t => !was(t))
for (const t of to) if (!due.includes(t)) console.log(`${t.name} has had this one.`)
if (missing.length) console.log(`No email yet: ${missing.join(', ')}`)
if (o.sent) {
  const list = existsSync(TO) ? read(TO) : {}; if (o.log || list.run !== run.id || list.date !== plan.date) stop('That is not the email that was made last.')
  writeFileSync(SENT, JSON.stringify([...sent, ...list.to.map(mail => ({ run: run.id, date: plan.date, mail, at: new Date().toISOString() }))], null, 1), { mode: 0o600 }); console.log(`Noted: ${list.to.length} sent`); process.exit(0)
}

const me = read(at('private', 'email.json')).reply, when = day({ weekday: 'long' }) + (o.at ? `, ${o.at}` : ''), link = `${SITE}#/run/${encodeURIComponent(run.id)}`, end = 'Reply to stop these emails.'
const subject = `Join us: ${title}, ${when}`, yes = `mailto:${me}?${new URLSearchParams({ subject: `I'm in for ${title}` })}`.replace(/\+/g, '%20')
const meet = [o.at, o.meet].filter(Boolean).join(', '), blurb = routes[run.id]?.blurb?.replace(/^(North|South|East|West|Up|Down|Along|Out|From|Through|Over|Across)\b/, w => `We go ${w.toLowerCase()}`), hello = `Our ${log.entries.length ? 'next' : 'first'} run is ${title}, and we would love you to come.`
const text = ['Join us', when, o.meet && `Meet ${o.meet} at ${name(run.from)}.`, 'Hi all,', [hello, blurb].filter(Boolean).join(' '), 'Harry and Hal', `${title}, ${km} km`, o.say, `Reply if you are in.`, link, end].filter(Boolean).join('\n\n') + '\n'
/** The headline, and the run drawing itself. The first picture of the film is the whole run, for mail apps that show only that one, and it stops on it too. */
async function draw() {
  const [{ createServer }, { chromium }] = await Promise.all([import('vite'), import('playwright-core')]), dir = mkdtempSync(join(tmpdir(), 'email-')), site = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5403, watch: null } })
  let b
  try {
    await site.listen(); b = await chromium.launch({ channel: 'chrome' }); const p = await b.newPage({ viewport: { width: 600, height: 1600 }, deviceScaleFactor: 2 }), head = ['Join us', day({ weekday: 'short', month: 'short' }).replace(/[.,]/g, '') + (o.at ? `, ${o.at}` : '')].join('|')
    await p.goto(`${site.resolvedUrls.local[0]}tools/email-art.html?${new URLSearchParams({ run: run.id, head, meet: meet || day({ weekday: 'long' }) })}`); await p.waitForSelector('body[data-done]', { state: 'attached', timeout: 30_000 })
    const shot = (id, path) => p.locator(id).screenshot({ path }), N = 34; await shot('#stops', at('private', 'email-2.png'))
    for (let i = 0; i <= N; i++) { await p.evaluate(f => frame(f), i / N); await shot('#map', join(dir, `${String(i).padStart(3, '0')}.png`)) }
    const last = String(N).padStart(3, '0'), list = [[last, .7], ...Array.from({ length: N }, (_, i) => [String(i).padStart(3, '0'), .07]), [last, 3.2]]
    writeFileSync(join(dir, 'list.txt'), [...list.map(([f, t]) => `file ${f}.png\nduration ${t}`), `file ${last}.png`].join('\n'))
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-i', join(dir, 'list.txt'), '-vsync', 'vfr', '-lavfi', 'split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', '-loop', '2', at('private', 'email-1.gif')])
  } finally { await b?.close(); await site.close(); rmSync(dir, { recursive: true }) }
}
const { color: bg } = net.lines.find(l => l.id === run.line), lum = [1, 3, 5].map(i => parseInt(bg.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0)
const [ink, on] = 1.05 / (lum + .05) >= 3 ? ['#ffffff', '#121317'] : ['#121317', '#ffffff'], hex = [1, 3, 5].map(i => Math.round(parseInt(bg.slice(i, i + 2), 16) * .82 + parseInt(ink.slice(i, i + 2), 16) * .18).toString(16).padStart(2, '0')).join('')
const font = `font-family:'Google Sans Flex','Google Sans',-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:${ink}`, fill = c => `background-color:${c};background-image:linear-gradient(${c},${c})`     // the second stops dark mode from turning it round
const button = (to, words, back, colour, round, top) => `<tr><td style="padding-top:${top}px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${back}" style="${fill(back)};border-radius:${round}"><a href="${esc(to)}" style="${font};display:block;padding:20px;font-size:21px;line-height:26px;font-weight:700;color:${colour};text-decoration:none">${words}</a></td></tr></table></td></tr>`
const picture = (src, alt) => `<tr><td><a href="${esc(link)}" style="${font};font-size:26px;line-height:1.3;font-weight:700;text-decoration:none"><img src="${src}" width="600" alt="${esc(alt)}" style="display:block;width:100%;height:auto;border:0"></a></td></tr>`
// Tables and styles on each part, because that is all some mail apps understand.
const html = (a, b) => `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head><body style="margin:0;padding:0;${fill(bg)}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bg}" style="${fill(bg)}"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
${picture(a, `Join us. ${when}. ${title}, ${km} km`)}
<tr><td style="${font};font-size:19px;line-height:1.45;font-weight:500;padding:22px 5.33% 6px">
<p style="margin:0 0 14px">Hi all,</p><p style="margin:0 0 14px">${esc(hello)}</p>${blurb ? `<p style="margin:0 0 14px">${esc(blurb)}</p>` : ''}${o.say ? `<p style="margin:0 0 14px">${esc(o.say).replace(/\n/g, '<br>')}</p>` : ''}<p style="margin:0">Harry and Hal</p></td></tr>
${picture(b, `${name(run.from)}, ${meet || when}, to ${name(run.to)}`)}
<tr><td style="padding:0 5.33% 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${button(yes, 'I’m in', ink, on, '33px 33px 8px 8px', 6)}
${button(link, 'See the route', '#' + hex, ink, '8px 8px 33px 33px', 3)}
<tr><td align="center" style="${font};font-size:15px;line-height:1.45;font-weight:500;padding-top:20px">${end}</td></tr>
</table></td></tr></table></td></tr></table></body></html>`

await draw(); const data = (f, type) => `data:image/${type};base64,${readFileSync(at('private', f)).toString('base64')}`
writeFileSync(at('private', 'email-preview.html'), html(data('email-1.gif', 'gif'), data('email-2.png', 'png')))
if (!o.log) { writeFileSync(at('private', 'email.html'), html('cid:att0', 'cid:att1')); writeFileSync(TO, JSON.stringify({ run: run.id, date: plan.date, subject, text, to: due.map(t => t.mail) }, null, 1), { mode: 0o600 }) }
console.log(`To: ${due.map(t => t.name).join(', ') || 'nobody yet'}\nSubject: ${subject}\n\n${text}\nIt looks like private/email-preview.html. Nothing has been sent.`)
