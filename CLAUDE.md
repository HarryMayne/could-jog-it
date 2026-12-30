# Could Jog It

Harry and Hal are running every London Tube, DLR, Overground and Elizabeth line, with a selfie at every station. This is the public site: a tube-style map that starts grey and fills in as they run, with photos, guests, GPX routes, invites and share images. Live at https://harrymayne.github.io/could-jog-it/

## Rules of the challenge
- 19 lines (each Overground line counts separately). Each line is split longest stretch first, then the longest stretch of what is left, and so on: **43 runs**, 771 km station to station in straight lines, 420 stations.
- Any continuous track counts, even if no train makes the trip (Reading to Shenfield). A run can take several days, in either direction, and can be done in parts.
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
| `src/lib/types.ts` | The data contract. Read it first |
| `src/lib/progress.ts` | All progress maths. Do not recompute it elsewhere |
| `src/lib/config.ts` | Names, repos, people |
| `src/lib/map/` | `TubeMap.svelte`: the map and the diagram/geographic morph |
| `src/lib/upload/` | Password, encryption and writing to the photo repo |
| `src/pages/` | One file per page |

The real log and photos live in a second repo, `could-jog-it-photos` (`log.json`, `photos/<entry-id>/*.jpg`), read over raw.githubusercontent.com, so uploads need no redeploy and never touch code.

## Design
Subject: a tube map somebody has been scrapbooking on. The one bold idea is the **photo-booth strip**: station selfies hang in strips like the ones from a station photo booth, on the line's colour, a little crooked, taped down. Everything else is quiet.
- Tokens are in `src/app.css`. Use them; add no new colours except line colours, which mean only that line.
- Hammersmith One for headings, Cabin for text, Reenie Beanie only for things a person wrote (captions, notes, guest names on photos).
- Unrun track is `--unrun`. Colour is earned by running it.
- No all-caps labels, no eyebrow headings, no middle-dot joined metadata, no arrows on buttons, no gradients, no identical card grids.
- Phone first: people use this mid-run, one-handed. Tap targets 44px. Light and dark both. Keyboard and reduced motion work.
- Copy: British English, plain, dry, short. No em dashes. "Overground", "Elizabeth line".
- Do not use the TfL roundel, TfL's map artwork or their typeface, or imply TfL is involved. The footer says it is unofficial.

## Privacy: this repo is public
Never add surnames for Hal or guests, home addresses, meeting points or start times. Planned runs show a date only. Strip location data from every photo. Never commit a token or the upload password.

## Shared agent coordination
Read AGENTS.md, docs/STATUS.md and agents/README.md before working. Codex main coordinates the first release; Gemini assignments and file ownership are in agents/BOARD.md.
