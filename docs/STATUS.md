# Current project status

31 December 2026, 11:00, by Claude main. This page is the current state; git log is the history.

## Live
- Home: "0 of 420 stations, 0 of 1,190 km", then one card for the next run: its route, who is coming, See more, Mark as done, Download GPX, Card. Every selfie follows once there are any.
- Who's coming (`src/lib/ui/Coming.svelte`, `src/lib/upload/coming.svelte.ts`): one row of faces. Add brings in everybody else, a tap ticks them and saves by itself, and there are always the same two buttons, Share invite and Done. The same piece asks who came, once a run is marked as done.
- Card (`CardButton.svelte`, `print/card.ts`): pops up over the page, with Copy and Save to Photos. Works for any run, done or not.
- Runs: all 45 in order. They open in place; the map goes to the open one and comes back when it closes. Mark as done shows at once, saves behind, and can be undone later while it has nothing in it.
- Members: the board of people, with photos. `#/guests` links still work.
- Uploads are on, with no password: Harry's choice for now. `node tools/set-password.mjs` adds one. The key works only on `could-jog-it-photos`; if made with 90 days it expires about 31 March 2027.
- Full-screen route map: streets for all of Greater London, from the OpenStreetMap file Harry agreed to download, cut into squares by `tools/route-streets/build.py`. Seven runs go outside it and show only parks and rivers there; `tools/route-streets/outside.json` lists them.
- On iPhones the page runs on 120px under Safari's toolbar (`--under` in `app.css`). A fixed page is cut off above the toolbar and leaves a flat strip.

## Data
- 45 runs, 420 stations, 770 km station to station in straight lines, 1,190 km by the routes. Station positions were compared with OpenStreetMap on 31 December.
- People, planned dates (with who is coming) and photos live in `could-jog-it-photos`. Friends are adding themselves there: never remove anyone you did not add, and never test against it without cleaning up.

## Rules learned the hard way
- Tests must block `api.github.com` or use `?demo`: tapping a face saves.
- Commits to the photo store always carry "Could Jog It" and an `.invalid` address. GitHub's own commit call would use Harry's email, so it is not used.

## Not finished
- Routes: `agents/reports/claude/route-safety.md` checks all 45 against OpenStreetMap. 16 cannot be run exactly as drawn (station gates, locked gates); fixes are being made. Waterloo to Bank is fine as drawn. Four specs in the working tree are not built: do not publish them until they are.
- BRouter refused this machine at 07:10 on 31 December. Leave it for the rest of the day.
- Streets outside Greater London need the county files, which need Harry's OK.

## For Harry
- Heathrow: three of the four runs stop short of Terminals 2 & 3, because no way in on foot was found. Does close count?
- Willesden Green is on our Metropolitan line; TfL's map shows only the Jubilee stopping there. Remove it?
- What should happen on Home when all 45 are done?
