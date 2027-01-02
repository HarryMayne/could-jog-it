# Current project status

2 January 2027, 13:30, by Claude main. This page is the current state; git log is the history.

## Live
- Emails about runs: a member can have an email, added or changed on Members. It is locked in the browser (`src/lib/upload/mail.ts`), and only a key kept off this repo opens it. `tools/email.mjs` makes one email for everybody, a poster in the line's colour (`tools/email-art.html`). Start time and meeting place go in the email only. Harry approves each one before it is sent.
- The email's button opens `#/join/<run>?on=<date>` with no name in it (`src/lib/ui/AddMe.svelte`): tap your own face, or New, and you are on the run. Invites by name are as before.
- Home: "2 of 420 stations, 6 of 1,156 km", a strip with one piece for each run (finished ones first, in their line's colour; it opens Runs), the newest run's selfies while the next run has no date, then one card for the next run: its route, who is coming, See more, Mark as done, Download GPX, Card. Every other selfie follows.
- The map: run track is wider, in full colour with a dark edge (`DONE` and `edged` in `map/engine.ts`); track, stations and names still to do are faded.
- Who's coming (`src/lib/ui/Coming.svelte`, `src/lib/upload/coming.svelte.ts`): one row of faces. Add brings in everybody else, a tap ticks them and saves by itself, and there are always the same two buttons, Copy invite and Done. The same piece asks who came, once a run is marked as done.
- Card (`CardButton.svelte`, `print/card.ts`): pops up over the page, with Copy and Save to Photos. Works for any run, done or not.
- A finished run shows the way it was really run, with its photos on the map (`ranOf` and `wayOf` in `data.ts`, `photos` in `route/engine.ts`). After each run: `GARMIN_TOKENS=<folder> python tools/ran.py`, then publish. It writes a line with no times, cut off at the first and last station. A run done in parts keeps the planned way.
- Runs: all 45 in order. They open in place, one at a time; the map goes to the open one and comes back when it closes. What was tapped stays under the finger (`ui/hold.ts`). Mark as done shows at once, saves behind, and can be undone later while it has nothing in it.
- Waiting to be sent (`src/lib/upload/outbox.svelte.ts`): marks, undos and ticks are kept on the phone, laid over the log as if saved, and sent when there is signal. Both phones give the same run the same id, so marking it twice counts once. The entry keeps the plan it used up, so Undo or Delete on any phone puts the date and the people back. Photos that Save was pressed on send themselves too. A rehearsal of 2 January with four phones and a pretend GitHub passes (101 checks). `ui/steady.ts` ignores a second tap within half a second that lands on a different button, timed from when the finger landed.
- The log not loading (`src/lib/logs.svelte.ts`, `ui/NoLog.svelte`): the pages say so and count nothing.
- Invites (`Join.svelte`): links carry the run's date; a run that is done, or whose day has gone, does not ask. Accepting only sends a message: it does not tick the person.
- Close goes back to where a thing was opened from (`leave` and `came` in `router.svelte.ts`); closing a run also closes it in the list, so the map resets.
- No signal: a page that cannot load says so, with Try again and Close, and comes back by itself (`App.svelte`).
- Browsers: made to work from iOS 16 and Chrome 107 (`cssTarget` in `vite.config.ts`); older ones get one sentence. Inside other apps, where saving may do nothing, the buttons say what to do instead. Old browsers were imitated, not real.
- Members: the board of people, with photos. Invite to a run swaps the photo buttons for the list of runs, so nothing moves. `#/guests` links still work.
- Uploads are on, with no password: Harry's choice for now. `node tools/set-password.mjs` adds one. The key works only on `could-jog-it-photos`; if made with 90 days it expires about 31 March 2027.
- Full-screen route map: streets for all of Greater London, from the OpenStreetMap file Harry agreed to download, cut into squares by `tools/route-streets/build.py`. Seven runs go outside it and show only parks and rivers there; `tools/route-streets/outside.json` lists them.
- On iPhones the page runs on 120px under Safari's toolbar (`--under` in `app.css`). A fixed page is cut off above the toolbar and leaves a flat strip.

## Data
- 45 runs, 420 stations, 770 km station to station in straight lines, 1,160 km by the routes. Station positions were compared with OpenStreetMap on 31 December.
- People, planned dates (with who is coming) and photos live in `could-jog-it-photos`. Friends are adding themselves there: never remove anyone you did not add, and never test against it without cleaning up.

## Rules learned the hard way
- `node tools/random-use.mjs` taps around at random and reports jumps and errors. Run it before a big release.
- `tools/rehearse/rehearse.sh` plays the first run on four phones with a pretend GitHub, in about ten minutes. Run it after any change in `src/lib/upload/`.
- Tests must block `api.github.com` or use `?demo`: tapping a face saves.
- Commits to the photo store always carry "TFUltra" and an `.invalid` address. GitHub's own commit call would use Harry's email, so it is not used.

## Not finished
- iPhone Safari was checked in the simulator only: marks, ticks, photos from the library, Runs. The camera was not.
- Routes: `agents/reports/claude/route-safety.md` checks all 45 against OpenStreetMap. Every stretch inside Greater London is mended except two, which carry a warning: the Terminal 5 bridge to Longford bans walkers (Heathrow Terminal 5 to Hayes), and a New River gate near Cheshunt. About 120 km outside London (Reading, Chesham, Epping and others) is unchecked. Nobody has walked any of it. Mended stretches were routed locally with `tools/route_local.py`. On 31 December every run but Waterloo to Bank was looked over again for quieter, straighter ways, and now reaches the street entrance of its stations. `route.sh tidy --write` then cut the small stubs. Do not run `route.sh patch` on built files: mends are measured from the first built line.
- The page itself does not open without signal. Open it before setting off and keep the tab open; marks, ticks and photos are kept on the phone. An offline copy was built and left out: in 42 random runs one page mixed an old release with newer data. The work is in `private/offline-copy/` on Harry's Mac.
- BRouter refused this machine at 07:10 on 31 December. Leave it for the rest of the day.
- Streets outside Greater London need the county files, which need Harry's OK.

## For Harry
Decided while he was away, easy to change:
- See more stays first and black on Home. Marking a run as done changes only Mark as done (to Undo) and Download GPX (to Add photos).
- A run marked up to 14 days late takes its planned date.
- A run finished today stays on Home until midnight if it has no photos yet.
- Inviting somebody from Members also ticks them on that run, as Home does.
- While the next run has no date, the newest run's selfies (up to eight) sit above its card on Home. A friend sent the link that evening sees faces first.
- Copy invite and I accept both only copy. There is no share menu for words.
- If both phones changed the same thing on a run, a form that sends itself later leaves the saved value. Notes from both are kept.

Questions:
- May the OpenStreetMap files for Hertfordshire, Essex, Buckinghamshire and Berkshire be downloaded? They are needed to plan round the closed path near Cheshunt and to improve the ends outside London.
- Heathrow: three of the four runs stop short of Terminals 2 & 3, because no way in on foot was found. Does close count?
- Willesden Green is on our Metropolitan line; TfL's map shows only the Jubilee stopping there. Remove it?
- What should happen on Home when all 45 are done?
- On an iPhone, zooming into a photo and then swiping shows the page behind it. The only cure found so far stops photos zooming. Keep the zoom?
- Routes, 31 December: runs 15 to 45 were judged by somebody who did not draw them, then mended (stations crossed indoors, wrong doors, needless hooks) and given warnings with ways round. Not fit to run yet: Heathrow Terminal 5 to Hayes (bridge bans walkers, no pavement mapped) and Liverpool Street to Cheshunt (a gate by the M25 is mapped as locked). Terminals 2 and 3 cannot be reached on foot by any way found. Outside the map file and unchecked: Chalfont to Amersham and the outer ends of six more.
- Adding yourself from the email: "You're in" shows only once it is saved, a second friend with the same name is refused instead of replacing the first, and a slow or failed load says so. Harry's call: a tap made with no signal and never sent still adds that person if they open the site after the run; and if the date is taken off, the email's link shows the plain invite.
- Marking Saturday's run was tried start to finish in iPhone Safari (simulator, pretend GitHub, 11 mixed photos): nothing lost, photos upright and without location data. Use a normal tab, not a Private one: closing Safari in a Private tab loses what has not been sent. Not tried: a real iPhone, its camera, or a lock that pauses sending.
- Somebody added to a planned run is faded until they say yes themselves (Harry). `Planned.yes` holds the names that have. A yes comes from the email's link, or from I accept on an invite with their name; an invite to several people asks which one this is. Moving the date asks everybody again. Once a run is done nobody is faded.
- A yes is to one day: sent after the date moved, it only puts them on the list, faded. Known and left: a page opened before 31 December evening drops every yes if it saves the plan, so close old tabs; a yes that arrives after a run is marked is lost if the mark is undone. For Harry: a yes sent late puts back somebody he has taken off.
- After the first run: a run planned for today comes before one whose day went by unmarked; after today the unmarked one is next again. Photos added late to a run done over several days go on the day they were taken. Undo is not offered once a run has been cut to a part. An invite to a finished run shows everybody who came on any of its days.
- With no signal, somebody new can be put on a run by name alone; it goes with the run, and they can be given a photo later. Known and left: the same selfie added from both phones after a reload is stored twice (remove it with its X).
- Undo pressed while the upload key is still loading takes the mark back for good. Known and left, all rare: an invite to one part says it was run if another part was run that day; a yes not yet sent can count for a new date.
- iPhone Safari: the keyboard no longer hides the Note and Save, held sideways or with Page Zoom well up (simulator only). The smallest iPhone has not been tried.
- A page left open keeps its version until it is refreshed. Reloading it by itself was tried for one evening and taken out: with patchy signal it ended in an error page, and it lost photos being chosen.
- Known and left: a photo without a place, taken after the last one that has one, can be given the first station (change it in the form). Just after the run was turned round, a phone could show the old direction for ten minutes.
- Harry, 1 January: the first run goes from Bank to Waterloo (its id is still `waterloo-city-waterloo-bank`). Finished runs come first and are numbered in the order they were finished, then the rest as planned (`place` in progress.ts); `order` is only the plan.
- Decided on 1 January: phones will not make small copies of photos while uploading; it adds requests and waiting to every save. If walls feel slow once there are many photos, make the copies afterwards, in the photo repo, and let walls fall back to the full photo.
- Looks after the first run, known and left: at 1440x900 with no next date and five photos the next run's buttons need a scroll; an old invite with three guests can leave one face on a second row.
- A run's route, once shown, stays while the page is open, with or without signal (`geoOf` in data.ts). If the phone throws the page away, it needs signal to open again. Known and left: for five seconds after signal returns the page still says it is waiting for it.
- Saturday start to finish in Safari (simulator, 1 January): the run, guests, note and 15 photos arrived once, and the route lasted ten minutes without signal. Not tried: a real iPhone, and reloading without signal. Known and left: after typing a note the sheet stays fully up until its handle is tapped.
- Several people at once, and GitHub failing in every way tried (1 January, pretend GitHub, Chrome): nothing lost or doubled. Known and left: GitHub being down is called no signal; after a new upload key, an open form needs Close before its photos go; the time in "It will be sent in about 20 minutes" does not count down.
- Map: the closest zoom is 48 (was 24), and with nothing run every one of the 420 stations is named there on the real map. A name slides to its new place, so it is never drawn twice. Both ends of an open run have a ring. On the real map, lines that hid each other (Central under Elizabeth from Bond Street to Holborn, and ten or so places further out) run side by side. The Elizabeth line still lies over the Circle group from Farringdon to Liverpool Street: a lane there stretched the rings.
- Routes, second look (31 December, late): the judges swapped runs and checked the mends; none had broken anything. Run 1 is good as drawn. Lines tidied on 4, 5, 8, 12, 20, 21, 27, 28, 29, 37, 39, 40 and 45, and missing warnings added. Limehouse car park (26) is mapped private but has no gate mapped; the warning gives the way round. Still not fit to run: Heathrow Terminal 5 to Hayes (run 22) and Liverpool Street to Cheshunt (run 28). Specs with `straight: true` hold short hand-drawn steps: never run `route.sh patch` or `build` on them.
