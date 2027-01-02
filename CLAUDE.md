# TFUltra

Harry and Hal are running every London Tube, DLR, Overground and Elizabeth line, with a selfie at every station. This is the public site: a tube-style map that starts grey and fills in as they run, with photos, guests, GPX routes, invites and share images. Live at https://harrymayne.github.io/could-jog-it/

## Rules of the challenge
- 19 lines (each Overground line counts separately). Each line is split by the longest trip a train really makes, then the longest real trip of what is left, and so on: **45 runs**, 770 km station to station in straight lines, 420 stations.
- Westferry to West India Quay (500 m) would be left over, so Lewisham to Stratford goes there and back. The Circle also passes one stretch twice.
- A run can take several days, in either direction, and can be done in parts.
- Shared track is run again for each line, so it fills in one line at a time.
- Order is mostly short to long, mixing areas of London; long ones from late 2027.
- Pass a station and it counts. Missing photos are fine.

## Stack
Vite, Svelte 5 (runes), TypeScript, plain CSS. Hash routes, static build, GitHub Pages. As few libraries as possible.
`npm run dev`, `npm test`, `npm run build`. Screenshot helper: `node tools/shot.mjs <port> "?demo#/" out.png 390 844`.
`?demo` loads `public/data/demo-log.json` (made-up runs with drawn placeholder photos) instead of the real log.

## Layout
| Path | What |
|---|---|
| `public/data/network.json` | Stations, lines, runs. Built by `tools/network`. Ids are stable: never rename them |
| `public/data/schematic.json` | Diagram layout, our own drawing |
| `routes/<run-id>.json` | Hand-designed route specs; `tools/route.sh build <id>` writes `public/gpx` and `public/geo`; `tools/route.sh index` writes `public/data/routes.json` |
| `src/lib/ran.json`, `public/geo/ran`, `public/gpx/ran` | The ways really run, from Garmin. Written by `tools/ran.py` |
| `src/lib/types.ts` | The data contract. Read it first |
| `src/lib/progress.ts` | All progress maths. Do not recompute it elsewhere |
| `src/lib/config.ts` | Names, repos, people |
| `src/lib/map/` | `TubeMap.svelte`: the map and the diagram/geographic morph |
| `src/lib/upload/` | Password, encryption and writing to the photo repo |
| `src/pages/` | One file per page |

The real log and photos live in a second repo, `could-jog-it-photos` (`log.json`, `photos/<entry-id>/*.jpg`), read over raw.githubusercontent.com, so uploads need no redeploy and never touch code.

## Design
The map is the site. Beside it, one fixed sidebar with three tabs that never move. Home: one statement ("48 of 420 stations"), a strip with one piece for each run, one card for the next run, then a wall of every selfie. While the next run has no date, the newest run's selfies sit above the card. Runs: every run in order, opening in place. Members: the board of people, called guests in the code. The map goes to an open run and comes back when it closes; scrolling the sidebar never moves it.
- Tokens are in `src/app.css`. Use them; add no new colours except line colours, which mean only that line. `lineStyle` and `textOn` pick white or ink for text on a line colour.
- Google Sans (`src/fonts`, a subset with its licence) for everything. Hierarchy comes from size and weight.
- Unrun track is the line's colour at 26%, with faded stations and names. Run track is wider, in full colour with a dark edge: what is done must be clear at a glance.
- No boxes in boxes. A card holds text and buttons directly: never a panel, tray or framed form inside another card.
- One plain statement per screen. No taglines, subtitles, captions that explain the page, grey asides, quotes or slogans.
- No all-caps labels, middle dots, arrows, emoji, borders, gradients or shadows on the page itself. Pill buttons, one primary, symmetric: equal widths in pairs or full width. The primary keeps its place and size when a press changes the state. Joined blocks read as one rectangle: rounded outside, square inside, 3px gaps, and still so when one is open.
- Station names never touch each other or a track they do not belong to.
- Phone first: people use this mid-run, one-handed. Tap targets 44px. Light and dark both. Keyboard and reduced motion work.
- Copy: British English, plain, short. No em dashes. "Overground", "Elizabeth line".
- Do not use the TfL roundel, TfL's map artwork or their typeface, or imply TfL is involved. The footer says it is unofficial.

## Privacy: this repo is public
Never add surnames for Hal or guests, home addresses, meeting points or start times. Planned runs show a date only. Strip location data from every photo. Never commit a token or the upload password.

## Shared agent coordination
Read AGENTS.md, docs/STATUS.md and agents/README.md before working. Claude main coordinates; assignments and file ownership are in agents/BOARD.md.
