// Several phones share one pretend GitHub and play out a run day. Started by rehearse.sh, which builds the site first.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve, launch, Phone, into, net, PORT } from './phones.mjs'
import { Hub } from './hub.mjs'
import { photos, identify } from './photos.mjs'
/** Builds, made-up photos and screenshots go here. */
const HERE = process.env.WORK ?? join(tmpdir(), 'could-jog-it-rehearsal'); into(join(HERE, 'shots'))
const only = process.argv.slice(2)
const RUN = 'waterloo-city-waterloo-bank', ID = `2027-01-02-${RUN}-0-1`, INVITE = `#/join/${RUN}?name=Dom&name=Griffiths&on=2027-01-02`
const EVE = '2026-12-31T20:00:00', NEW = '2027-01-01T11:00:00', NINE = '2027-01-02T09:00:00', NOON = '2027-01-02T12:00:00', LATE = '2027-01-02T23:59:20', NEXT = '2027-01-03T00:01:00', WEEK = '2027-01-09T10:00:00'
let browser, pics, results = [], now, open = []
const ok = (yes, what, saw) => { results.push({ scene: now, ok: !!yes, what }); console.log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${yes || saw === undefined ? '' : '\n         saw: ' + (typeof saw === 'string' ? saw : JSON.stringify(saw)).slice(0, 700)}`) }
const note = (...a) => console.log('      ', ...a.map(x => typeof x === 'string' ? x : JSON.stringify(x)))
const fresh = (guests = [], more = {}) => { const h = new Hub(); h.push({ 'log.json': JSON.stringify({ version: 1, entries: [], planned: [{ runId: RUN, date: '2027-01-02', ...(guests.length && { guests }) }], ...more }) }); return h }
/** Another build of the site, on a phone that has had it open since before this one was published. */
const OLD = process.env.OLD && join(HERE, process.env.OLD, 'dist')
const phone = async (name, hub, t, hash, old) => { const p = new Phone(name, hub, browser); if (old) p.old = OLD; open.push(p); return p.open(t, hash) }
const entry = hub => hub.log().entries.filter(e => e.runId === RUN)
const came = hub => (entry(hub)[0]?.guests ?? []).map(g => g.name).sort().join(), coming = hub => { const p = hub.log().planned.find(p => p.runId === RUN); return p && [p.date, ...(p.guests ?? []).slice().sort()].join() }
/** Opens the picker, taps these, and closes it. */
async function tick(p, ...names) { if (!await p.sees('Done')) await p.tap('Add someone'); for (const n of names) await p.tap(n); await p.tap('Done') }
async function member(p, name) { if (!await p.sees('Done')) await p.tap('Add someone'); await p.tap('New member'); await p.page.getByLabel('Their first name').fill(name); await p.tap('Save') }
async function stored(hub, p, want, what) {
  const f = hub.files(), l = hub.log(), named = l.entries.flatMap(e => e.photos.map(x => x.src)), there = Object.keys(f).filter(k => k.startsWith('photos/')), who = []
  for (const s of there) { const r = await identify(p.page, hub.read(s)); who.push(r); if (r.meta.length) ok(false, `${s} has no location data in it`, r.meta); if (r.w > r.h) ok(false, `photo ${r.n} is the right way up`, r) }
  const got = who.map(r => r.n).sort((a, b) => a - b)
  ok(got.join() === want.slice().sort((a, b) => a - b).join(), `${what}: each photo is stored once`, got); ok(named.slice().sort().join() === there.sort().join(), `${what}: the log names every stored photo and no other`, { named, there })
}
const scenes = {}, scene = (k, f) => scenes[k] = f

scene('night', async () => {
  const hub = fresh(['Dom']), a = await phone('harry', hub, EVE), b = await phone('hal', hub, EVE)
  await a.shot('night/1-harry')
  await a.tap('Add someone'); await a.shot('night/2-harry-picking'); await b.tap('Add someone')
  await Promise.all([a.tap('Griffiths'), b.tap('Dom')]); await Promise.all([a.quiet(), b.quiet()])
  ok(coming(hub) === '2027-01-02,Griffiths', 'one adds Griffiths while the other takes Dom off', coming(hub))
  await Promise.all([a.tap('Dom'), b.tap('Dom')]); await Promise.all([a.quiet(), b.quiet()]); note('harry then hal see', await a.text(), await b.text())
  note('after both tapped Dom', coming(hub))
  await Promise.all([a.tap('Done'), b.tap('Done')])
  await a.kill(); await b.kill()
  await Promise.all([member(a, 'Priya'), member(b, 'Priya')]); await Promise.all([a.quiet(), b.quiet()]); await a.shot('night/3-both-add-priya'); await b.shot('night/3-both-add-priya-hal')
  note('words', await a.words(), await b.words())
  ok((hub.log().people ?? []).filter(p => p.name === 'Priya').length === 1, 'both add Priya at once: one Priya', hub.log().people); ok(coming(hub).includes('Priya'), 'and she is coming', coming(hub))
  await a.page.waitForTimeout(800); for (const p of [a, b]) for (const n of ['Cancel', 'Done']) if (await p.sees(n)) await p.tap(n)
  await member(a, 'Sam'); await a.quiet(); await member(b, 'Sam'); await b.quiet(); await b.shot('night/4-hal-adds-sam-too'); note('hal, who has not reloaded, adds Sam', await b.words())
  ok(hub.log().people.filter(p => p.name === 'Sam').length === 1 && coming(hub).includes('Sam'), 'a member added by one and by the other before it reloads: one Sam, coming', [hub.log().people, coming(hub)])
  await a.kill(); await b.kill(); await a.shot('night/5-harry'); await b.shot('night/5-hal'); const [x, y] = [await a.text(), await b.text()]; ok(x === y, 'both phones agree', [x, y]); note(x)
  ok(hub.log().planned.length === 1, 'one plan'); note(hub.history())
})

scene('offline-tick', async () => { // ticked with no signal, and the other phone marks the run first
  const hub = fresh(['Griffiths']), a = await phone('harry', hub, NINE), b = await phone('hal', hub, NINE)
  await a.lose(); await tick(a, 'Dom'); await a.settle(4500); await a.shot('offline-tick/1-harry-no-signal'); note('harry with no signal', await a.words())
  await b.clock(NOON); await b.tap('Mark as done'); await b.quiet()
  await a.clock(NOON); await a.regain(); await a.wake(); await a.quiet(); await a.settle(1500); await a.shot('offline-tick/2-harry-after'); note('harry after', await a.text(), await a.words())
  ok(came(hub) === 'Dom,Griffiths', 'somebody ticked with no signal is on the run after the other phone marks it', came(hub))
})

scene('undo-other', async () => { // Hal takes back a run that Harry marked
  const hub = fresh(['Dom', 'Griffiths']), a = await phone('harry', hub, NEW.replace('01-01', '01-02')), b = await phone('hal', hub, NINE)
  await a.tap('Mark as done'); await a.quiet(); await b.kill('#/run/' + RUN); await b.shot('undo-other/1-hal-run'); note(await b.text())
  await b.tap('Undo'); await b.quiet(); await b.settle(1200); await b.shot('undo-other/2-hal-after'); note(await b.text())
  ok(coming(hub) === '2027-01-02,Dom,Griffiths', 'the date and who was coming are back when the other phone undoes', hub.log().planned)
  await b.go('#/'); await b.shot('undo-other/3-hal-home'); await a.kill(); await a.shot('undo-other/4-harry-home'); note(await a.text())
})

scene('both-mark', async () => {
  const hub = fresh(['Dom', 'Griffiths']), a = await phone('harry', hub, NOON), b = await phone('hal', hub, NOON)
  await Promise.all([a.tap('Mark as done'), b.tap('Mark as done')]); await Promise.all([a.quiet(), b.quiet()])
  ok(entry(hub).length === 1, 'both mark at the same moment: one run', entry(hub)); ok(came(hub) === 'Dom,Griffiths', 'nobody lost', came(hub)); ok(!hub.log().planned.length, 'the plan is used up')
  await a.shot('both-mark/1-harry'); await b.shot('both-mark/1-hal')
})

scene('mark-later', async () => { // Harry marks and takes Dom off; Hal's phone still says Mark as done
  const hub = fresh(['Dom', 'Griffiths']), a = await phone('harry', hub, NOON), b = await phone('hal', hub, NOON)
  await b.lose(); await b.tap('Mark as done'); await b.settle(4500); await b.shot('mark-later/1-hal-no-signal'); note('hal', await b.words())
  await a.tap('Mark as done'); await a.quiet(); await tick(a, 'Dom'); await a.quiet(); ok(came(hub) === 'Griffiths', 'Harry takes Dom off', came(hub))
  await b.clock('2027-01-02T13:00:00'); await b.regain(); await b.wake(); await b.quiet(); await b.settle()
  ok(came(hub) === 'Griffiths', 'Dom, who did not come, stays off after Hal’s late mark', came(hub)); ok(entry(hub).length === 1, 'one run')
  await b.shot('mark-later/2-hal-after')
  const h2 = fresh(['Dom', 'Griffiths']), c = await phone('harry2', h2, NOON), d = await phone('hal2', h2, NOON)
  await c.tap('Mark as done'); await tick(c, 'Dom'); await c.quiet(); await d.tap('Mark as done'); await d.quiet(); ok(came(h2) === 'Griffiths', 'nor does he come back when both have signal and Hal taps a few seconds later', came(h2))
})

scene('undo-photos', async () => { // one undoes while the other adds photos
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON), b = await phone('hal', hub, NOON)
  await a.tap('Mark as done'); await a.quiet(); await b.kill('#/run/' + RUN)
  let go; b.hold = { when: l => l === 'PATCH /git/refs/heads/main', until: new Promise(r => go = r) }
  await b.pick(pics.n(1, 2, 3)); await b.btn('Save').waitFor(); await b.page.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.innerText === 'Save' && !x.disabled), null, { timeout: 60000 }); await b.shot('undo-photos/1-hal-form'); await b.btn('Save').tap(); await b.settle(2500)
  await a.tap('Undo'); await a.quiet(); await a.settle(); note('harry after undo', await a.text()); go(); b.hold = null
  await b.settle(6000); await b.shot('undo-photos/2-hal-told'); note('hal', await b.words(), await b.page.$$eval('.end button', l => l.map(x => x.innerText)))
  if (await b.sees('Save it as a new run')) { await b.tap('Save it as a new run'); await b.saved() }
  await b.settle(); ok(entry(hub).length === 1, 'the run is there', entry(hub)); await stored(hub, b, [1, 2, 3], 'undone under Hal'); ok(came(hub) === 'Dom', 'Dom is on it', came(hub))
  ok(!hub.log().planned.some(p => p.runId === RUN), 'a finished run is not also still planned', hub.log().planned)
  await a.kill(); await a.shot('undo-photos/3-harry'); note(await a.text())
})

scene('undo-draft', async () => { // Hal has photos waiting for signal; Harry undoes
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON), b = await phone('hal', hub, NOON)
  await a.tap('Mark as done'); await a.quiet(); await b.kill('#/run/' + RUN); await b.lose(); await b.pick(pics.n(4, 5)); await b.settle(5000); await b.tap('Save'); await b.settle(13000); await b.shot('undo-draft/1-hal-no-signal'); note('hal', await b.words())
  await b.shot('undo-draft/2-hal-closed'); note(await b.words())
  await a.tap('Undo'); await a.quiet(); await b.clock('2027-01-02T13:00:00'); await b.regain(); await b.kill(); await b.settle(1500); await b.shot('undo-draft/3-hal-home'); note('hal home', await b.text()); ok(await b.sees('Carry on'), 'and from Home', await b.text())
  await b.go('#/run/' + RUN); await b.shot('undo-draft/4-hal-run'); const t = await b.text(); note('hal run', t); ok(/carry on|photos? (is|are) waiting/i.test(t), 'photos waiting for a run the other phone undid can still be reached', t)
  await b.tap('Carry on'); await b.settle(1500); await b.tap('Save'); await b.saved(); ok(entry(hub).length === 1 && came(hub) === 'Dom' && !hub.log().planned.length, 'Save makes the run again', hub.log()); await stored(hub, b, [4, 5], 'saved after an undo'); await b.shot('undo-draft/5-hal-saved')
})

scene('photos-offline', async () => { // photos saved with no signal: what is said, and do they go
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON)
  await a.tap('Mark as done'); await a.quiet(); await a.lose(); await a.pick([...pics.n(1, 4), pics.heic, pics.broken]); await a.settle(6000); await a.shot('photos-offline/1-form'); note('two that cannot be read', await a.words())
  await a.tap('Save'); ok(await a.page.locator('form .pickfile').waitFor({ state: 'detached', timeout: 3000 }).then(() => true, () => false), 'with no signal Save lets go at once'); await a.settle(13000); await a.shot('photos-offline/2-no-signal'); note(await a.words()); note(await a.text(), await a.words())
  await a.regain(); await a.wake('2027-01-02T12:30:00'); await a.settle(6000); await a.shot('photos-offline/4-signal-back'); note('signal back', await a.text(), await a.words())
  ok(await a.formsGone(30000), 'photos saved with no signal go by themselves when it is back'); await a.settle(); await a.shot('photos-offline/4-sent'); note(await a.text(), await a.words()); await stored(hub, a, [1, 4], 'kept with no signal')
  await a.kill(); await a.settle(); await a.shot('photos-offline/5-reopened'); ok(!await a.sees('Carry on'), 'and there is nothing left to do', await a.text())
  await a.go('#/run/' + RUN); await a.lose(); await a.pick(pics.n(5, 6)); await a.settle(5000); await a.tap('Close'); await a.shot('photos-offline/6-not-saved'); note(await a.words()); await a.regain(); await a.wake(); await a.settle(4000); await a.kill(); await a.settle(2000); ok(await a.sees('Carry on') && /not saved yet/.test((await a.words()).join()), 'photos nobody pressed Save on wait, and it says so', await a.words()); await stored(hub, a, [1, 4], 'not saved')
  await a.tap('Carry on'); await a.settle(1500); await a.tap('Save'); await a.saved(); await stored(hub, a, [1, 4, 5, 6], 'carried on')
})

scene('hang', async () => { // station Wi-Fi: every request goes out and nothing ever comes back
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON); let go = () => {}
  await a.tap('Mark as done'); await a.quiet(); await a.pick(pics.n(1, 2)); await a.settle(5000)
  a.hold = { when: () => true, until: new Promise(r => { go = r }) }; await a.tap('Save'); await a.settle(2500); await a.shot('hang/1-sending')
  await a.btn('Close').tap({ timeout: 3000 }); ok(await a.page.locator('form .pickfile').waitFor({ state: 'detached', timeout: 3000 }).then(() => true, () => false), 'the form can be closed while nothing answers'); await a.settle(); await a.shot('hang/2-closed'); note(await a.text())
  a.hold = null; go(); ok(await a.formsGone(40000), 'and the photos go once it answers'); await a.settle(); await stored(hub, a, [1, 2], 'closed while it hung'); ok(entry(hub).length === 1, 'the run is there once', entry(hub))
})

scene('thirty', async () => { // thirty at once, the phone locks half way, the page is thrown away, and it is opened again
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON); let n = 0
  await a.tap('Mark as done'); await a.quiet(); const t0 = Date.now(); await a.pick(pics.range(1, 30)); await a.settle(1000); await a.shot('thirty/1-reading'); await a.page.waitForFunction(() => [...document.querySelectorAll('.end button')].some(x => x.innerText === 'Save'), null, { timeout: 120000 }); note('read in', Date.now() - t0, 'ms'); await a.shot('thirty/2-read')
  a.slow = 150; a.hold = { when: l => l === 'POST /git/blobs' && ++n > 12, until: new Promise(() => {}) }; await a.tap('Save'); await a.settle(5000); await a.shot('thirty/3-sending'); await a.lock(); await new Promise(r => setTimeout(r, 1500)); a.hold = null; a.slow = 0; a.signal = true
  await a.kill(); await a.settle(1500); await a.shot('thirty/4-reopened'); note(await a.text()); const before = 12; ok(await a.formsGone(120000), 'the rest go by themselves'); await a.settle(); await a.shot('thirty/5-saved')
  note('photos sent again after reopening', a.log.filter(l => l === 'POST /git/blobs').length - before, 'first go', before); await stored(hub, a, Array.from({ length: 30 }, (_, i) => i + 1), 'thirty at once')
  note('stations', entry(hub)[0].photos.map(p => p.station ?? '-').join(' '))
})

scene('killed-reading', async () => { // the page dies while thirty photos are being read
  const hub = fresh(), a = await phone('harry', hub, NOON); await a.tap('Mark as done'); await a.quiet(); await (await a.ctx.newCDPSession(a.page)).send('Emulation.setCPUThrottlingRate', { rate: 3 }); await a.pick(pics.range(1, 30)); await a.page.waitForFunction(() => /Reading (1[2-9]|2\d) /.test(document.body.innerText), null, { timeout: 60000 }); note(await a.page.evaluate(() => /Reading \d+ of \d+/.exec(document.body.innerText)[0]))
  await a.kill(); await a.settle(); const t = await a.text(); note(t); await a.shot('killed-reading/1'); ok(/Carry on/.test(t), 'photos already read are kept when the page dies', t)
})

scene('both-photos', async () => { // both add photos at once, one loses the answer after the write went through
  const hub = fresh(['Dom', 'Griffiths']), a = await phone('harry', hub, NOON), b = await phone('hal', hub, NOON)
  await a.tap('Mark as done'); await a.quiet(); await b.kill('#/run/' + RUN); await Promise.all([a.pick(pics.n(1, 2, 3, 4)), b.pick(pics.n(5, 6, 7, 8))]); await a.settle(9000)
  let n = 0; a.drop = l => l.startsWith('PATCH') && ++n <= 4
  await Promise.all([a.tap('Save'), b.tap('Save')]); await b.saved(); await a.settle(14000); await a.shot('both-photos/1-harry-lost-answer'); note('harry', await a.words()); a.drop = null
  await a.wake(); ok(await a.formsGone(40000), 'and what lost its answer is settled'); await a.settle()
  await stored(hub, a, [1, 2, 3, 4, 5, 6, 7, 8], 'both at once with a lost answer'); ok(came(hub) === 'Dom,Griffiths', 'nobody lost', came(hub))
})

scene('who-both', async () => { // who came, changed on both
  const hub = fresh(['Dom', 'Griffiths']), a = await phone('harry', hub, NOON), b = await phone('hal', hub, NOON)
  await a.tap('Mark as done'); await a.quiet(); await b.wake('2027-01-02T12:05:00'); await b.shot('who-both/1-hal-woken'); note('hal woken', await b.text())
  if (!await b.sees('Add someone') || !/Who came/.test(await b.text())) await b.kill('#/run/' + RUN)
  await a.tap('Add someone'); note(await b.text())
  if (await b.sees('Add someone')) { await b.tap('Add someone'); await member(b, 'Zoe'); await Promise.all([a.tap('Dom'), b.tap('Griffiths')]); await Promise.all([a.quiet(), b.quiet()]); ok(came(hub) === 'Zoe', 'one takes off Dom, the other adds Zoe and takes off Griffiths', came(hub)) }
  else { ok(false, 'the other phone can say who came', await b.text()); await b.shot('who-both/2-hal-run') }
})

scene('join', async () => { // the button in the email: each puts themselves on the run
  const hub = fresh(['Dom']), link = `#/join/${RUN}?on=2027-01-02`, a = await phone('dom', hub, DAY, link), b = await phone('zoe', hub, DAY, link)
  ok(/^Join us/.test(await a.text()), 'the email opens Join us', await a.text())
  await a.tap('Dom'); await a.quiet(); ok(/^You’re in/.test(await a.text()) && coming(hub) === '2027-01-02,Dom', 'already on it: tapping yourself keeps you on', coming(hub))
  await b.tap('Add yourself'); await b.page.getByLabel('Their first name').fill('Zoe'); await b.page.locator('input[type=email]').fill('zoe@example.com'); await b.tap('Save'); await b.settle(2500); await b.quiet()
  const z = (hub.log().people ?? []).find(p => p.name === 'Zoe'); ok(coming(hub) === '2027-01-02,Dom,Zoe', 'somebody new is a member and on the run', coming(hub)); ok(/^[A-Za-z0-9+/]{512}$/.test(z?.mail ?? '') && !JSON.stringify(hub.log()).includes('example.com'), 'with an email nobody can read', z); await b.shot('join/1-in')
  const two = fresh(['Dom']), c = await phone('ben', two, DAY, link); await c.tap('Dom'); await c.quiet(); await c.tap('Add yourself'); await c.page.getByLabel('Their first name').fill('Ben'); await c.tap('Save'); await c.settle(2500); await c.quiet(); ok(coming(two) === '2027-01-02,Ben,Dom' && two.log().planned[0].yes?.join() === 'Ben', 'a wrong face, then New: only the new one has said yes', two.log().planned)
  await a.kill(link); await a.lose(); await a.tap('Dom'); await a.settle(2500); ok(/^Join us/.test(await a.text()), 'off again with no signal', await a.text()); await a.regain(); await a.kill(link); await a.quiet(); ok(coming(hub) === '2027-01-02,Zoe', 'and it is sent once there is signal', coming(hub)); await a.shot('join/2-off')
})
scene('confirm', async () => { // somebody added is faded until they say yes themselves
  const hub = fresh(['Dom', 'Griffiths']), yes = () => (hub.log().planned[0]?.yes ?? []).join(), out = p => p.page.$$eval('.tile.out > b', l => l.map(x => x.textContent).join())
  const h = await phone('harry', hub, DAY, '#/run/' + RUN), d = await phone('dom', hub, DAY, `#/join/${RUN}?name=Dom&on=2027-01-02`), g = await phone('griffiths', hub, DAY, INVITE)
  ok(await out(h) === 'Dom,Griffiths', 'both are faded at first', await out(h)); await h.shot('confirm/1-asked')
  const top = () => d.page.locator('.acts .btn').first().boundingBox().then(b => Math.round(b.y)), y = await top(); await d.tap('I accept'); await d.quiet(); ok(await d.sees('Accepted') && yes() === 'Dom', 'Dom accepts and it is saved', [yes(), await d.text()]); ok(await top() === y, 'and the button stays where it was', [y, await top()]); await d.kill(`#/join/${RUN}?name=Dom&on=2027-01-02`); ok(/^You’re in/.test(await d.text()), 'opened again it says so', await d.text()); await d.shot('confirm/2-dom')
  await g.shot('confirm/3-two-names'); await g.tap('Griffiths'); await g.quiet(); ok(/^You’re in/.test(await g.text()) && yes() === 'Dom,Griffiths', 'an invite to two asks which one this is', [yes(), await g.text()])
  await h.kill('#/run/' + RUN); ok(await out(h) === '', 'then nobody is faded', await out(h))
  await h.tap('Add someone'); await member(h, 'Zoe'); await h.quiet(); await h.tap('Done'); await h.quiet(); ok(await out(h) === 'Zoe' && yes() === 'Dom,Griffiths', 'somebody added is, and nobody else', [await out(h), yes()]); await h.shot('confirm/4-zoe')
  await h.go('#/'); await h.tap('Mark as done'); await h.quiet(); ok(came(hub) === 'Dom,Griffiths,Zoe', 'all three came', came(hub)); await h.tap('Undo'); await h.quiet(); ok(coming(hub) === '2027-01-02,Dom,Griffiths,Zoe' && yes() === 'Dom,Griffiths', 'undone: who had said yes is kept', [coming(hub), yes()])
})
scene('confirm-slips', async () => { // a yes is to one day, and a slip takes nobody off
  const hub = fresh(['Dom', 'Griffiths']), yes = () => (hub.log().planned[0]?.yes ?? []).join(), move = date => hub.push({ 'log.json': JSON.stringify({ ...hub.log(), planned: [{ runId: RUN, date, guests: ['Dom', 'Griffiths'] }] }) })
  const g = await phone('dom', hub, DAY, INVITE); await g.tap('Griffiths'); await g.quiet(); ok(yes() === 'Griffiths', 'the wrong face', yes()); await g.tap('Griffiths'); await g.quiet(); ok(coming(hub) === '2027-01-02,Dom,Griffiths' && yes() === '', 'tapped again: still invited, not confirmed', hub.log().planned)
  await g.tap('Dom'); await g.quiet(); ok(yes() === 'Dom', 'then the right one', yes())
  const h = await phone('harry', hub, DAY, '#/run/' + RUN); await h.tap('Add someone'); await h.tap('Dom'); await h.quiet(); ok(coming(hub) === '2027-01-02,Griffiths', 'Harry takes Dom off by a slip', coming(hub)); await h.tap('Dom'); await h.quiet(); ok(coming(hub) === '2027-01-02,Dom,Griffiths' && yes() === 'Dom', 'and back: still confirmed', hub.log().planned)
  move('2027-01-02'); const d = await phone('dom2', hub, DAY, `#/join/${RUN}?name=Dom&on=2027-01-02`); move('2027-01-09'); await d.tap('I accept'); await d.quiet(); await d.settle(1500)
  ok(coming(hub) === '2027-01-09,Dom,Griffiths' && yes() === '' && !/^You’re in/.test(await d.text()) && await d.sees('I accept'), 'a yes to the old day is not one to the new day', [hub.log().planned, await d.text()]); await d.shot('confirm-slips/1-moved')
  await d.tap('I accept'); await d.quiet(); ok(yes() === 'Dom', 'asked again, Dom can say yes to it', yes())
})
scene('week-after', async () => { // a run nobody marked, and one done over two days
  const DLR = 'dlr-canning-town-stratford-international', part = (date, a, b, name) => ({ id: `${date}-${DLR}-${a}-${b}`, runId: DLR, date, done: [[a, b]], guests: [{ name, from: a, to: b }], photos: [] })
  const hub = fresh([], { entries: [{ id: ID, runId: RUN, date: '2027-01-02', done: [[0, 1]], guests: [], photos: [] }], planned: [{ runId: 'district-earls-court-kensington-olympia', date: '2027-01-09' }, { runId: 'liberty-romford-upminster', date: '2027-01-23' }] })
  const a = await phone('harry', hub, '2027-01-23T09:00:00'); ok(/Romford to Upminster/.test(await a.text()) && !/Earl.s Court to Kensington/.test(await a.text()), 'today’s run is on Home, not the one missed', await a.text()); await a.shot('week-after/1-home')
  const two = fresh([], { entries: [part('2027-01-02', 0, 3, 'Dom'), part('2027-01-09', 3, 6, 'Sam')], planned: [] }), b = await phone('hal', two, '2027-01-10T10:00:00', '#/run/' + DLR)
  await b.pick(pics.n(1, 2)); await b.btn('Save').waitFor(); await b.page.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.innerText === 'Save' && !x.disabled), null, { timeout: 60000 }); await b.btn('Save').tap(); await b.settle(4000); await b.quiet(); ok(two.log().entries.map(e => e.photos.length).join() === '2,0', 'late photos go on the day they were taken', two.log().entries.map(e => [e.date, e.photos.length]))
  const d = await phone('dom', two, '2027-01-10T10:00:00', `#/join/${DLR}?name=Dom&on=2027-01-02`); ok(/This was run on/.test(await d.text()) && await d.page.getByText('Dom', { exact: true }).count() > 0, 'an old link says it was run, with Dom', await d.text()); await d.shot('week-after/2-link')
})
scene('new-offline', async () => { // somebody nobody expected, at Bank with no signal
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON); await a.lose(); await a.tap('Mark as done'); await a.settle(1500); await a.page.evaluate(() => dispatchEvent(new Event('offline'))); await member(a, 'Priya'); await a.settle(1200)
  ok(await a.page.locator('.people i').count() === 2, 'Priya is ticked at once', await a.text()); await a.shot('new-offline/1-ticked'); await a.regain(); await a.kill(); await a.quiet(); ok(came(hub) === 'Dom,Priya', 'and is on the run once there is signal', came(hub))
})
scene('faults', async () => { // GitHub refuses in every way
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON)
  a.fail = l => l.startsWith('OPTIONS') ? null : { status: 403, message: 'API rate limit exceeded for user', headers: { 'retry-after': '1800' } }
  await a.tap('Mark as done'); await a.settle(5000); await a.shot('faults/1-rate-limit'); note('rate limit', await a.text(), await a.words(), await a.page.$$eval('.acts button, .acts a', l => l.map(x => x.innerText)))
  a.fail = null; await a.clock('2027-01-02T12:45:00'); await a.settle(25000); ok(entry(hub).length === 1, 'the run goes by itself once the limit is over and the page stays open', await a.words())
  await a.kill(); await a.settle(2000); ok(entry(hub).length === 1, 'or at least when the page is opened again'); note(await a.words())
  for (const [status, message] of [[409, 'Conflict'], [422, 'Validation failed'], [500, ''], [403, 'Resource not accessible by personal access token'], [401, 'Bad credentials']]) {
    const h2 = fresh(['Dom']), p = await phone('hal' + status, h2, NOON); p.fail = l => /POST \/git\/trees|PATCH/.test(l) ? { status, message } : null
    await p.tap('Mark as done'); await p.settle(status === 500 ? 17000 : 6000); await p.shot('faults/2-' + status); note(status, await p.words()); p.fail = null; await p.kill(); await p.settle(2500); ok(entry(h2).length === 1, `after ${status} the run is sent on the next visit`, await p.text()); await p.close()
  }
})

scene('full', async () => { // storage full
  const hub = fresh(['Dom']), a = await phone('harry', hub, NINE); await a.ctx.addInitScript(() => { const e = () => { throw new DOMException('full', 'QuotaExceededError') }; Storage.prototype.setItem = function (k) { if (this === localStorage) e() }; IDBObjectStore.prototype.put = e })
  await a.page.reload(); await a.settle(); await a.lose(); await a.tap('Mark as done'); await a.settle(5000); await a.shot('full/1-marked'); const w = await a.words(); note(w)
  await a.regain(); a.signal = false; a.site = true; await a.kill(); a.signal = true; await a.settle(2500); ok(entry(hub).length === 1 || !/It will be sent/.test(w.join()), 'storage full: a run it says will be sent is sent, even after the page is lost', w)
  if (!entry(hub).length) { await a.tap('Mark as done'); await a.settle(3000) } else await a.kill('#/run/' + RUN); await a.pick(pics.n(1)); await a.settle(3500); await a.shot('full/2-photo'); note(await a.words()); await a.tap('Save'); await a.saved(); await stored(hub, a, [1], 'storage full')
})

scene('undo-late', async () => { // Harry's page has not heard that Hal has added photos, and he taps Undo
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON), b = await phone('hal', hub, NOON)
  await a.tap('Mark as done'); await a.quiet(); await b.kill('#/run/' + RUN); await b.pick(pics.n(1, 2)); await b.settle(4000); await b.tap('Save'); await b.saved()
  await a.tap('Undo'); const t0 = await a.text(); await a.quiet(); await a.settle(1500); await a.shot('undo-late/1-harry'); note('straight after', t0); note('then', await a.text(), await a.words())
  await stored(hub, b, [1, 2], 'undone after photos'); ok((await a.words()).length, 'Harry is told why the run is still there', await a.text())
})

scene('delete-again', async () => { // a run with photos is deleted, and the other phone marks it again
  const hub = fresh(['Dom', 'Griffiths']), a = await phone('harry', hub, NOON), b = await phone('hal', hub, NOON)
  await a.tap('Mark as done'); await a.quiet(); await a.pick(pics.n(1, 2)); await a.settle(4000); await a.tap('Save'); await a.saved(); await b.kill('#/run/' + RUN); await b.settle()
  await b.tap('Edit'); await b.settle(); await b.tap('More'); await b.tap('Delete'); await b.shot('delete-again/1-ask'); note(await b.text()); await b.page.locator('.btn.stop').tap(); await b.settle(3000); await b.shot('delete-again/2-gone')
  ok(coming(hub) === '2027-01-02,Dom,Griffiths', 'deleted on the day by the other phone: the date and people are back', hub.log().planned)
  await a.wake('2027-01-02T12:30:00'); await a.kill(); note('harry', await a.text()); await a.tap('Mark as done'); await a.quiet(); await b.kill('#/run/' + RUN); await b.pick(pics.n(3, 4)); await b.settle(4000); await b.tap('Save'); await b.saved(); await stored(hub, b, [3, 4], 'after deleting')
  await a.clock('2027-01-02T12:40:00'); await a.kill('#/run/' + RUN); await a.settle(2000); await a.page.locator('.grid').scrollIntoViewIfNeeded(); await a.settle(1500); await a.shot('delete-again/3-harry-photos')
  const seen = []; for (const s of await a.page.$$eval('.grid img', l => Promise.all(l.map(async i => { const b = new Uint8Array(await (await fetch(i.src)).arrayBuffer()); let t = ''; for (const x of b) t += String.fromCharCode(x); return btoa(t) })))) seen.push((await identify(a.page, Buffer.from(s, 'base64'))).n)
  ok(seen.join() === '3,4', 'Harry sees the new photos, not the deleted ones', seen)
})

scene('slow', async () => { // very slow, not gone
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON); a.slow = 6000; await a.tap('Mark as done'); await a.settle(5000); await a.shot('slow/1'); note(await a.words()); ok(!/no signal|when there is signal/i.test((await a.words()).join()), 'a slow connection is not called no signal', await a.words()); ok(await a.quiet(60000), 'and the run gets there'); ok(entry(hub).length === 1, 'once')
})

scene('midnight', async () => {
  const hub = fresh(['Dom']), a = await phone('harry', hub, LATE), b = await phone('hal', hub, LATE); await b.lose()
  await a.tap('Mark as done'); await a.quiet(); await b.clock(NEXT); await b.tap('Mark as done'); await b.regain(); await b.wake(); await b.quiet(); ok(entry(hub).length === 1 && entry(hub)[0].date === '2027-01-02', '23:59 on one and 00:01 on the other: one run, on 2 January', entry(hub))
  await a.kill(); await b.kill(); await a.shot('midnight/1-harry'); note(await a.text())
})

scene('day-after', async () => {
  const hub = fresh(['Dom']), a = await phone('harry', hub, NEXT.replace('00:01', '10:00')); await a.shot('day-after/1-before'); note(await a.text()); await a.tap('Mark as done'); await a.quiet(); ok(entry(hub)[0]?.date === '2027-01-02' && came(hub) === 'Dom', 'marked the day after: dated 2 January, with Dom', entry(hub))
  for (const d of ['2027-01-04T09:00:00', WEEK]) { const h2 = fresh(['Dom']), p = await phone('hal', h2, d); await p.shot('day-after/2-late-' + d.slice(8, 10)); note(d, await p.text()); await p.tap('Mark as done'); await p.quiet(); await p.shot('day-after/3-late-marked-' + d.slice(8, 10)); const t = await p.text(); note(t, entry(h2).map(e => e.date)); ok(entry(h2)[0].date === '2027-01-02' || /January/.test(t), `marked on ${d.slice(0, 10)}: planned day kept, or the day it was given is shown`, [entry(h2)[0].date, t]); await p.close() }
})

scene('late-two-days', async () => { // Hal's phone marks and ticks with no signal, then dies; Harry marks two days later
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON), b = await phone('hal', hub, NOON); await b.lose(); await b.tap('Mark as done'); await tick(b, 'Griffiths'); await b.settle()
  await a.clock('2027-01-04T19:00:00'); await a.tap('Mark as done'); await a.quiet(); await b.clock('2027-01-04T20:00:00'); await b.regain(); await b.wake(); await b.quiet(); await b.settle()
  ok(entry(hub).length === 1, 'one run', entry(hub)); ok(came(hub) === 'Dom,Griffiths', 'who Hal said came is on it', came(hub)); await b.shot('late-two-days/1-hal'); note(await b.text())
})

scene('stale-tab', async () => { // open since Thursday evening
  const hub = fresh(['Dom']), a = await phone('harry', hub, EVE), b = await phone('hal', hub, NOON), c = await phone('dom', hub, EVE, INVITE); await c.shot('stale-tab/0-invite'); note(await c.text()); await c.tap('Dom'); await c.quiet(); await c.shot('stale-tab/0-accepted'); ok(/^You’re in/.test(await c.text()) && hub.log().planned[0].yes?.join() === 'Dom', 'tapping your face on an invite to two says yes', hub.log().planned); note(await c.text())
  await b.tap('Mark as done'); await b.quiet(); hub.thaw(); await a.wake('2027-01-02T13:00:00'); await a.settle(1500); await a.shot('stale-tab/1-harry'); note('harry', await a.text()); ok(/2 of 420/.test(await a.text()), 'a tab open since Thursday shows the run once woken')
  await c.wake('2027-01-02T13:00:00'); await c.settle(1500); await c.shot('stale-tab/2-invite'); note('invite', await c.text()); ok(/run on 2 January/.test(await c.text()), 'the open invite says it was run', await c.text())
  const h2 = fresh(['Dom']), d = await phone('harry2', h2, EVE), i = await phone('dom2', h2, EVE, INVITE); await d.wake(WEEK); await i.wake(WEEK); await d.settle(1200); await d.shot('stale-tab/3-week-later-home'); await i.shot('stale-tab/3-week-later-invite'); const t = await d.text(), u = await i.text(); note(t, u)
  ok(!/Next run, 2 January/.test(t), 'on 9 January an open tab does not say Next run, 2 January', t); ok(!/accept the challenge/.test(u), 'nor does an open invite still ask', u)
})

scene('mistake', async () => { // marked by mistake on 1 January
  const hub = fresh(['Dom', 'Griffiths']), a = await phone('harry', hub, NEW), b = await phone('hal', hub, NEW)
  await a.tap('Mark as done'); await a.quiet(); await a.shot('mistake/1-marked'); note(await a.text(), hub.log().planned); await a.tap('Undo'); await a.quiet(); ok(!entry(hub).length && coming(hub) === '2027-01-02,Dom,Griffiths', 'marked and undone on 1 January: as it was', hub.log())
  await a.tap('Mark as done'); await a.quiet(); await a.clock(NOON); await b.clock(NOON); await a.kill(); await b.kill(); await a.shot('mistake/2-left-until-saturday'); note('left marked, on Saturday', await a.text())
  await b.go('#/run/' + RUN); note(await b.text()); await b.tap('Undo'); await b.quiet(); ok(coming(hub) === '2027-01-02,Dom,Griffiths', 'undone by the other phone on Saturday: plan and people are back', hub.log().planned)
  await b.tap('Mark as done'); await b.quiet(); ok(entry(hub).length === 1 && entry(hub)[0].date === '2027-01-02' && came(hub) === 'Dom,Griffiths', 'then marked properly', entry(hub))
})

scene('after', async () => { // everything agrees, with the public copy five minutes behind
  const hub = fresh(['Dom', 'Griffiths']), a = await phone('harry', hub, NOON), b = await phone('hal', hub, NOON), c = await phone('dom', hub, NOON, INVITE), d = await phone('griffiths', hub, NOON, INVITE)
  hub.freeze(); await a.tap('Mark as done'); await a.quiet(); await a.pick(pics.n(1, 2, 3, 4, 5)); await a.settle(7000); await a.tap('Save'); await a.saved(); await a.settle(); await a.shot('after/0-harry-saved'); note('harry', await a.text(), await a.words())
  await a.kill(); await a.shot('after/1-harry-lag'); ok(/2 of 420/.test(await a.text()), 'Harry still sees it after a reload, with the public copy behind', await a.text())
  await a.page.locator('.wall').scrollIntoViewIfNeeded(); await a.settle(1500); await a.shot('after/1-harry-lag-photos'); const lost = await a.page.$$eval('.wall img', l => l.filter(i => !i.naturalWidth).length); ok(!lost, 'and his photos show', lost)
  await b.kill(); await b.shot('after/1-hal-lag'); note('hal, five minutes behind', await b.text()); if (await b.sees('Mark as done')) { await b.tap('Mark as done'); await b.quiet(); await b.page.locator('.wall').scrollIntoViewIfNeeded().catch(() => {}); await b.settle(1500); await b.shot('after/2-hal-marks-too'); note(await b.text()) }
  hub.thaw(); ok(entry(hub).length === 1 && came(hub) === 'Dom,Griffiths', 'one run, both guests', entry(hub)); await stored(hub, a, [1, 2, 3, 4, 5], 'after'); ok(!hub.log().planned.length, 'no plan left')
  const seen = {}
  for (const p of [a, b, c, d]) { await p.clock('2027-01-02T18:00:00'); const all = {}
    for (const [k, h] of [['home', '#/'], ['runs', '#/runs'], ['run', '#/run/' + RUN], ['members', '#/members'], ['poster', '#/poster'], ['invite', INVITE]]) { await p.page.goto('about:blank'); await p.page.goto(`http://localhost:${PORT}/` + h); await p.settle(1600); all[k] = (k === 'poster' ? await p.page.locator('body').innerText() : await p.text()).replace(/\s+/g, ' '); await p.shot(`after/3-${p.name}-${k}`) }
    await p.page.goto('about:blank'); await p.page.goto(`http://localhost:${PORT}/#/run/` + RUN); await p.settle(1200); await p.tap('Card'); await p.settle(1500); await p.shot(`after/4-${p.name}-card`); seen[p.name] = all }
  for (const k of Object.keys(seen.harry)) { const l = Object.entries(seen).map(([n, x]) => [n, x[k]]); ok(l.every(x => x[1] === l[0][1]), `${k} is the same on all four`, l); note(k, l[0][1].slice(0, 500)) }
})

scene('old-page', async () => { // one phone still has the site as it was before this version open
  if (!OLD) return note('left out: no older build given')
  const hub = fresh(['Dom', 'Griffiths']), a = await phone('new', hub, NOON), b = await phone('old', hub, NOON, '', true)
  await a.tap('Mark as done'); await a.quiet(); await b.kill('#/run/' + RUN); ok(/2 January 2027, with Dom and Griffiths/.test(await b.text()), 'the old page reads what the new one wrote', await b.text())
  await b.pick(pics.n(1, 2)); await b.settle(4000); await b.tap('Save'); await b.saved(); ok(entry(hub)[0].plan?.date === '2027-01-02', 'the plan survives a save by the old page', entry(hub)); await stored(hub, b, [1, 2], 'sent by the old page')
  await a.kill('#/run/' + RUN); await a.tap('Edit'); await a.settle(); await a.tap('More'); await a.tap('Delete'); await a.page.locator('.btn.stop').tap(); await a.settle(3000); ok(coming(hub) === '2027-01-02,Dom,Griffiths', 'and the new page can put it back', hub.log())
  await b.wake('2027-01-02T12:30:00'); await b.kill(); ok(/Next run, 2 January/.test(await b.text()), 'the old page sees the plan again', await b.text()); await b.tap('Mark as done'); await b.quiet(); await b.pick(pics.n(3)); await b.settle(4000); await b.tap('Save'); await b.saved(); await stored(hub, b, [3], 'the old page marks it again')
  await a.wake('2027-01-02T13:00:00'); await a.kill('#/run/' + RUN); ok(/with Dom and Griffiths/.test(await a.text()), 'the new page reads what the old one wrote', await a.text()); await a.pick(pics.n(4)); await a.settle(4000); await a.tap('Save'); await a.saved(); await stored(hub, a, [3, 4], 'the new page adds to it')
  await b.go('#/'); await b.kill(); ok(/2 of 420/.test(await b.text()), 'and the old page still reads it all', await b.text())
})

scene('new-version', async () => { // a page left open while a newer version is published
  if (!OLD) return note('left out: no older build given')
  const hub = fresh(['Dom']), a = await phone('left', hub, NOON, '#/run/' + RUN), same = () => a.page.evaluate(() => window.__same === 1), leave = async mins => { await a.page.evaluate(() => { window.__same = 1 }); await a.lock(); a.signal = true; await a.clock(a.t + mins * 60000); await a.unlock(); await a.settle(1500) }
  await leave(20); ok(await same(), 'nothing new: the page stays as it is'); a.old = OLD
  await leave(2); ok(await same(), 'away for two minutes: left alone')
  await a.tap('Mark as done'); await a.quiet(); await a.tap('Edit'); await a.tap('More'); await a.page.getByLabel('Note').fill('Cold.'); await leave(20); ok(await same() && await a.page.getByLabel('Note').inputValue() === 'Cold.', 'with a form open it is left alone')
  await a.tap('Save'); await a.saved(); await leave(20); ok(!await same() && /2 January 2027, with Dom/.test(await a.text()), 'otherwise it opens the new version on the same run', await a.text()); ok(entry(hub).length === 1 && entry(hub)[0].note === 'Cold.', 'and the run is there once', entry(hub))
})

// The edit form, and what goes wrong behind it.
const FORM = 'form', LONG = 'dlr-canning-town-stratford-international', DAY = '2027-01-02T20:00:00'
const run = (id, more = {}) => ({ id: `2027-01-02-${id}-x`, runId: id, date: '2027-01-02', done: [[0, id === RUN ? 1 : 6]], guests: [], photos: [], ...more })
const holding = (...entries) => { const h = new Hub(); h.push({ 'log.json': JSON.stringify({ version: 1, rev: 1, entries, planned: [] }) }); return h }
const kept = hub => hub.log().entries[0], openForm = p => p.page.locator('form').filter({ has: p.page.locator('.pickfile') }).count()
const readAll = async p => { await p.page.waitForFunction(() => { const b = document.querySelector('form .pickfile'); return b && !/Reading/.test(b.innerText) }, null, { timeout: 60000 }); await p.settle(500) }
const put = async (p, label, text) => { await p.page.getByLabel(label, { exact: true }).fill(text) }
/** What the page has in its photo database, asked for without the page's own connection. */
const inside = p => p.page.evaluate(() => new Promise(y => { const r = window.__open('could-jog-it', 1); r.onsuccess = () => { const t = r.result.transaction(['drafts', 'photos']), a = t.objectStore('drafts').getAll(), b = t.objectStore('photos').getAllKeys(); t.oncomplete = () => { r.result.close(); y({ drafts: a.result.length, photos: b.result.length }) } } }))
/** Keeps hold of the page's connections, so that they can be closed as an iPhone does. `more` runs before the page does. */
const watched = async (name, hub, t, hash = '', more) => {
  const p = await phone(name, hub, t, hash)
  await p.ctx.addInitScript(() => { const o = IDBFactory.prototype.open; window.__open = (...a) => o.apply(indexedDB, a); window.__conns = []; IDBFactory.prototype.open = function (...a) { const r = o.apply(this, a); r.addEventListener('success', () => window.__conns.push(r.result)); return r } })
  if (more) await p.ctx.addInitScript(more); await p.page.reload(); await p.settle(); return p
}

scene('form-return', async () => { // Return never saves
  const hub = holding(run(RUN)), a = await phone('harry', hub, DAY, '#/run/' + RUN); await a.pick(pics.n(1, 2)); await readAll(a); await a.tap('More')
  await a.page.locator('.caption').first().tap(); await a.page.keyboard.type('One'); await a.page.keyboard.press('Enter'); await a.page.keyboard.type('Two'); await a.page.keyboard.press('Enter'); await a.settle()
  ok(await openForm(a) && !kept(hub).photos.length, 'Return after a caption leaves the form open'); await a.shot(FORM + '/return')
  await put(a, 'Distance, km', '5.7 km'); await a.page.getByLabel('Distance, km').press('Enter'); ok(await a.page.evaluate(() => document.activeElement.closest('label')?.innerText.trim()) === 'Hours', 'and Return after the distance goes to Hours'); await put(a, 'Minutes', '36:12')
  await a.tap('Save'); await a.saved(); const e = kept(hub); ok(e.km === 5.7 && e.minutes === 36 && e.photos.map(p => p.caption).join() === 'One,Two', 'Save saves it all: 5.7 km, 36:12 and both captions', e)
})
scene('form-year', async () => {
  const hub = holding(run(RUN)), a = await phone('harry', hub, DAY, '#/run/' + RUN); await a.tap('Edit'); const type = async t => { await a.page.locator('input[type=date]').focus(); await a.page.keyboard.type(t, { delay: 40 }) }
  await type('01011999'); await a.tap('Save'); ok(/2026/.test((await a.words()).join()) && kept(hub).date === '2027-01-02', '1999 is refused', await a.words()); await a.shot(FORM + '/year')
  await a.page.locator('.end').tap({ position: { x: 2, y: 2 } }).catch(() => {}); await a.page.locator('input[type=date]').evaluate(e => e.blur()); await type('010127'); await a.tap('Save'); await a.settle(1500); ok(kept(hub).date === '2027-01-01', 'a year typed as 27 is 2027', kept(hub).date)
})
scene('form-stretch', async () => {
  const hub = holding(run(LONG, { done: [[1, 4]], guests: [{ name: 'Dom', from: 1, to: 3 }] })), a = await phone('harry', hub, DAY, '#/run/' + LONG); await a.tap('Edit'); await a.tap('Dom'); await a.tap('Dom'); await a.tap('More')
  const y = async () => (await a.btn('Save').boundingBox()).y, was = await y(); await a.tap('Add another stretch'); await a.shot(FORM + '/stretch-1'); await a.tap('Add another stretch'); await a.shot(FORM + '/stretch-2'); ok(!await a.sees('Add another stretch'), 'no more stretches are offered once all is covered'); ok(await y() === was, 'Save has not moved')
  await a.tap('Save'); await a.saved(); ok(JSON.stringify(kept(hub).done) === '[[1,4],[0,1],[4,6]]', 'each new stretch is the next part not covered', kept(hub).done); ok(JSON.stringify(kept(hub).guests) === '[{"name":"Dom","from":1,"to":3}]', 'a face tapped off and on keeps its part', kept(hub).guests)
  const h2 = holding(run(LONG, { done: [[1, 4]], guests: [{ name: 'Dom', from: 1, to: 3 }] })), b = await phone('hal', h2, DAY, '#/run/' + LONG); await b.tap('Edit'); await b.page.getByLabel('Stretch 1 from').selectOption('4'); await b.page.getByLabel('Stretch 1 to').selectOption('6'); await b.tap('Save'); await b.shot(FORM + '/stretch-guest')
  ok(/Dom/.test((await b.words()).join()) && kept(h2).done[0][0] === 1, 'a friend on a stretch nobody ran is not saved', await b.words())
})
scene('form-two', async () => { // a draft on the phone, then the laptop writes about the same run
  const hub = holding(run(RUN, { note: 'Cold.' })), a = await phone('phone', hub, DAY, '#/run/' + RUN), b = await phone('laptop', hub, DAY, '#/run/' + RUN)
  await a.tap('Edit'); await a.tap('More'); await put(a, 'Note', 'Cold. From the phone.'); await put(a, 'Minutes', '40'); await a.settle(600); await a.go('#/')
  await b.tap('Edit'); await b.tap('More'); await put(b, 'Note', 'Cold. The long version.'); await put(b, 'Minutes', '36'); await put(b, 'Distance, km', '5'); await b.tap('Save'); await b.saved()
  await a.kill('#/run/' + RUN); await a.tap('Carry on'); await a.shot(FORM + '/two'); ok(await a.page.getByLabel('Minutes').inputValue() === '36', 'the form shows the time that was saved')
  await a.tap('Save'); await a.saved(); const e = kept(hub); ok(e.note === 'Cold. The long version.\n\nFrom the phone.' && e.minutes === 36 && e.km === 5, 'both notes are kept, and nothing saved is replaced', e)
})
scene('form-again', async () => {
  const hub = holding(run(RUN)), a = await phone('harry', hub, DAY, '#/run/' + RUN); await a.tap('Edit'); await a.tap('More'); await put(a, 'Note', 'Windy'); await a.settle(600); await a.go('#/'); await a.go('#/run/' + RUN); await a.tap('Carry on'); await a.tap('Start again'); await a.shot(FORM + '/again')
  ok(await a.sees('Lose changes?'), 'Start again asks first, with only words to lose'); await a.tap('Lose changes?'); ok(!await a.sees('Start again'), 'and then it does')
})
scene('form-files', async () => {
  const hub = holding(run(RUN)), a = await watched('harry', hub, DAY, '#/run/' + RUN), odd = join(HERE, 'photos'), cut = join(odd, 'cut.jpg'), clip = join(odd, 'clip.mov'); writeFileSync(cut, readFileSync(pics.n(3)[0]).subarray(0, 400000)); writeFileSync(clip, Buffer.alloc(3000, 7))
  await a.pick(pics.n(1)); await readAll(a); await a.pick(pics.n(1)); await readAll(a); ok((await a.words()).includes('Already added.'), 'the same photo again: Already added', await a.words()); await a.shot(FORM + '/twice')
  await a.pick([cut, clip]); await readAll(a); const w = (await a.words()).join(); ok(/cut\.jpg could not be opened\. clip\.mov is not a photo\./.test(w) && !/memory/.test(w), 'a damaged photo and a video are named', w); await a.shot(FORM + '/odd')
  await a.pick(pics.n(...Array.from({ length: 11 }, (_, i) => i + 2))); await a.settle(600); await a.tap('Close'); await a.page.waitForFunction(() => !/Reading \d/.test(document.body.innerText), null, { timeout: 60000 }); await a.settle(); ok((await a.words()).some(x => /^12 photos/.test(x)), 'closed while reading: all 12 are counted', await a.words())
  const h2 = holding(run(RUN)), b = await watched('hal', h2, DAY, '#/run/' + RUN); await b.tap('Edit'); await b.pick(pics.n(...Array.from({ length: 12 }, (_, i) => i + 1))); await b.page.waitForFunction(() => /Reading \d/.test(document.body.innerText)); const c = b.btn('Cancel'); if (await c.count()) await c.tap(); if (await b.sees('Lose changes?')) await b.tap('Lose changes?'); const early = await b.sees('Close'); if (!early) { await b.settle(2500); ok(!/Reading \d/.test(await b.text()), 'Cancel stops the reading', await b.text()); const i = await inside(b); ok(!i.drafts && !i.photos, 'and leaves nothing behind', i) } else note('it had read one before Cancel could be tapped')
  const h3 = holding(run(RUN)), d = await watched('dom', h3, DAY, '#/run/' + RUN); await d.pick(pics.n(1)); await readAll(d); await d.page.getByLabel('Remove photo 1').tap(); await d.settle(); await d.go('#/runs'); await d.go('#/run/' + RUN); ok(!await d.sees('Carry on') && !(await d.words()).join(), 'a photo taken out again leaves no draft', [await d.words(), await inside(d)])
})
scene('photo-store', async () => { // the browser closes the photo database, or never opens it
  const hub = fresh(['Dom']), a = await watched('harry', hub, NOON); await a.tap('Mark as done'); await a.quiet(); await a.lose(); await a.pick(pics.n(1, 2)); await readAll(a); await a.tap('Save'); await a.saved(); await a.settle()
  await a.page.evaluate(() => window.__conns.forEach(c => c.close())); await a.regain(); await a.wake(); await a.settle(12000); await stored(hub, a, [1, 2], 'closed behind the page’s back')
  await a.page.evaluate(() => window.__conns.forEach(c => c.close())); await a.pick(pics.n(3)); await readAll(a); ok(!/Keep this page open/.test((await a.words()).join()), 'and a new photo can still be kept', await a.words())
  const h2 = holding(run(RUN)), b = await phone('hal', h2, NOON); await b.ctx.addInitScript(() => { IDBFactory.prototype.open = () => ({}) }); await b.page.reload(); await b.go('#/run/' + RUN); await b.pick(pics.n(4)); await b.page.locator('form .pickfile').waitFor({ timeout: 20000 }); await readAll(b); await b.shot('photo-store/never'); await b.tap('Save'); await b.saved(); await stored(h2, b, [4], 'a database that never opens')
})
scene('photo-lost', async () => { // one of three did not fit, and the page was closed
  const hub = fresh(['Dom']), a = await watched('harry', hub, NOON, '', () => { const o = IDBObjectStore.prototype.put; let n = 0; IDBObjectStore.prototype.put = function (v, k) { if (this.name === 'photos' && ++n === 2 && !localStorage.__was) { localStorage.__was = 1; throw new DOMException('full', 'QuotaExceededError') } return o.call(this, v, k) } })
  await a.tap('Mark as done'); await a.quiet(); await a.lose(); await a.pick(pics.n(1, 2, 3)); await readAll(a); await a.tap('Save'); await a.settle(12000); await a.regain(); await a.kill('#/run/' + RUN); await a.settle(6000); await a.shot('photo-lost/1'); ok(/1 photo was not kept/.test((await a.words()).join()), 'the missing one is mentioned', [await a.words(), entry(hub)[0].photos.length])
})
scene('settings-gone', async () => { // one 404 for vault.json
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON); await a.lose(); await a.tap('Mark as done'); await a.settle(); await a.ctx.route('**/data/vault.json', r => r.fulfill({ status: 404, body: 'x' })); await a.regain(); await a.kill(); await a.settle(3000); await a.shot('settings-gone/1')
  ok(/2 of 420/.test(await a.text()), 'the run is still marked', [await a.text(), await a.words()]); await a.ctx.unroute('**/data/vault.json'); await a.kill(); await a.quiet(); ok(entry(hub).length === 1, 'and is sent on the next good visit')
})
scene('untick', async () => { // ticked, photos saved, unticked, all with no signal
  const hub = fresh([]), a = await phone('harry', hub, NOON); await a.tap('Mark as done'); await a.quiet(); await a.lose(); await a.go('#/run/' + RUN); await tick(a, 'Dom', 'Griffiths'); await a.pick(pics.n(1)); await readAll(a); await a.tap('Save'); await a.saved(); await a.settle(); await tick(a, 'Dom')
  await a.regain(); await a.wake(); await a.quiet(); await a.formsGone(); await a.settle(); ok(came(hub) === 'Griffiths' && entry(hub)[0].photos.length === 1, 'who was taken off stays off, who was not stays on, and the photo is there', entry(hub))
})
scene('asked-to-wait', async () => {
  const hub = fresh(['Dom']), a = await phone('harry', hub, NOON); a.fail = l => l.startsWith('OPTIONS') ? null : { status: 403, message: 'You have exceeded a secondary rate limit', headers: { 'retry-after': '1800' } }
  await a.tap('Mark as done'); await a.settle(3000); const n = () => a.log.filter(l => !/log.json/.test(l)).length, was = n(); for (let i = 0; i < 6; i++) { await a.wake(); await a.settle(300) } ok(n() === was, 'waking does not ask GitHub before the time it gave', n() - was); a.fail = null; await a.wake('2027-01-02T12:31:00'); ok(await a.quiet(), 'and it goes once that has passed')
})

const picked = only.length ? only : Object.keys(scenes)
const server = await serve(join(HERE, process.env.SITE ?? 'site', 'dist'))
browser = await launch(); pics = await photos(browser, join(HERE, 'photos'), 36)
for (now of picked) {
  if (!scenes[now]) { console.log('No scene called', now, 'in', Object.keys(scenes).join(' ')); process.exit(2) }
  console.log(`\n${now}`); const t = Date.now()
  try { await scenes[now]() } catch (e) { ok(false, 'the scene ran to its end', e.message.split('\n').slice(0, 6).join(' ')); for (const p of open) await p.shot(`${now}/stopped-${p.name}`).catch(() => {}) }
  for (const p of open) if (p.errors.length) ok(false, `${p.name}: no errors on the page`, [...new Set(p.errors)].slice(0, 5))
  for (const p of open) await p.close().catch(() => {}); open = []; console.log(`       ${Math.round((Date.now() - t) / 1000)} s`)
}
now = 'network'; console.log('\nnetwork'); ok(!net.leaked.length, `nothing reached GitHub: ${net.api} API and ${net.raw} raw requests were all answered here, and Chrome could look up no name but localhost`)
if (net.other.size) note('other sites asked for and blocked', [...net.other])
const bad = results.filter(r => !r.ok); console.log(`\n${results.length - bad.length} of ${results.length} right`); for (const r of bad) console.log(`  ${r.scene}: ${r.what}`)
await browser.close(); server.close(); process.exit(bad.length ? 1 : 0)
