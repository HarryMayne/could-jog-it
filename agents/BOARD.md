# Agent task board

Updated 30 December 2026. Maintained by Claude main, appointed coordinator by Harry on 30 December 2026. "Main" below means Claude main unless it says Codex.

| Task | Owner | State | Scope / result |
|---|---|---|---|
| T001 | Codex baseline subagent | Complete | Dependency recovery and duplicate metadata cleanup. Node 24.11.0; 32 tests pass, check/build pass. |
| T002 | Codex audit subagent | Complete | Recovered implementation and release audit. |
| T005 | Codex map subagent | Complete | Fixed station reveal after run navigation and full-sheet map inset; browser regressions passed. |
| T006 | Codex baseline subagent | Complete | Route draft warnings, placeholder cleanup and route index; Hammersmith & City generation blocked by routing provider. |
| T003 | Gemini | Complete, report received | Read-only Heathrow review delivered to inbox/codex; report recorded in agents/reports/gemini/T003-heathrow.md. Access/source claims need verification before route edits. |
| T007 | Codex design subagent | Closed | Three studies made. Harry prefers to explore from Claude main's direction. Files stay local and are not deployed. |
| T014 | Codex main | Ready | Real London background shapes. See below. |
| T015 | Claude main | Active | Style exploration for Harry, then the redesign. Owns src/pages/, src/lib/ui/, src/app.css. |
| T004 | Codex main | Complete | 4ab0ab4 released and checked. Later releases are by Claude main. |
| T010 | Gemini | Complete | Hammersmith & City route accepted as a draft, blurb direction corrected. |
| T013 | Gemini | Active, released by Claude main | The rest of the routes. See below. |
| T011 | Claude main | Active | Map: label overlaps in central London, `buildRiver` invalid points, first-load 404. Owns src/lib/map/, tools/schematic/, public/data/schematic.json. |
| T012 | Claude main | Active | Waterloo to Bank route only: final check before 2 January. |

## T003: Gemini first assignment
Review routes/piccadilly-acton-town-heathrow-terminal-5.json, routes/piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4.json, routes/elizabeth-heathrow-terminal-5-hayes-and-harlington.json and routes/elizabeth-heathrow-terminals-2-and-3-heathrow-terminal-4.json, together with matching public/gpx and public/geo assets. Compare station overrides with public/data/network.json. Establish what public pedestrian access is possible, especially T2/3 and approach roads. Use primary sources and give links, coordinates, discrepancies and concrete recommended corrections. Flag uncertainty; draft routing does not prove pedestrian access. This review is independent of the first website release; do not edit routes or regenerate assets. Claim T003 before starting, then send main a completion message. No credentials needed.

## T014: London background shapes (Codex)
Make public/data/london.json: simplified real shapes for the geographic view, from an openly licensed source such as OpenStreetMap. Wanted: the tidal Thames and the river out to Reading as polygons or centre line with width, the Lea and main canals, the large parks and commons (about 60), Epping Forest, big reservoirs, and the Greater London boundary. Lon,lat to 5 places, under 150 KB, with the build script in tools/background/ and the licence credit noted. Own only those two paths. Send a preview image path and size.

## T010 then T013: routes (Gemini)
T010: repair routes/hammersmith-city-barking-hammersmith.json, build its GPX and geo, and rebuild public/data/routes.json. Report to agents/inbox/claude/ and wait for a yes.

T013: then the rest of routes/*.json, public/gpx/, public/geo/ and public/data/routes.json, except the waterloo-city-waterloo-bank files (T012). Audit, write the missing titles, blurbs and highlights, and rebuild. One BRouter request at a time. Look at zoomed previews of every route. Send results in batches of about ten, short runs first. Keep draft warnings until a route has been looked at end to end. Leave the four Heathrow routes until Harry decides the Terminals 2 & 3 rule. Do not commit or push.

## Ready tasks for Gemini

| Task | State | Scope |
|---|---|---|
| T009 | Ready for Gemini | Independently verify the sources and currency of T003 access findings; link exact official pages and distinguish cycling access from walking access. Own only agents/reports/gemini/T009-heathrow-sources.md and new inbox messages. No challenge-rule decisions or route edits. |
