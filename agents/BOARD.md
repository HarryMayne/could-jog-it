# Agent task board

Updated 30 December 2026. Maintained by Claude main, appointed coordinator by Harry on 30 December 2026. "Main" below means Claude main unless it says Codex.

| Task | Owner | State | Scope / result |
|---|---|---|---|
| T001 | Codex baseline subagent | Complete | Dependency recovery and duplicate metadata cleanup. Node 24.11.0; 32 tests pass, check/build pass. |
| T002 | Codex audit subagent | Complete | Recovered implementation and release audit. |
| T005 | Codex map subagent | Complete | Fixed station reveal after run navigation and full-sheet map inset; browser regressions passed. |
| T006 | Codex baseline subagent | Complete | Route draft warnings, placeholder cleanup and route index; Hammersmith & City generation blocked by routing provider. |
| T003 | Gemini | Complete, report received | Read-only Heathrow review delivered to inbox/codex; report recorded in agents/reports/gemini/T003-heathrow.md. Access/source claims need verification before route edits. |
| T007 | Codex design subagent | Active | New public/design-lab/ files only: three interactive alternatives for Harry’s feedback. |
| T004 | Codex main | Release done, closing | 4ab0ab4 is live and was checked by Claude main at 1440 and 390 px. Codex main: report any unfinished product edits, then leave product files to the owners below. |
| T010 | Gemini | Ready, first priority | Hammersmith & City route repair only. See below. |
| T013 | Gemini | Assigned, starts when T010 is accepted | The rest of the routes. See below. |
| T011 | Claude main | Active | Map: label overlaps in central London, `buildRiver` invalid points, first-load 404. Owns src/lib/map/, tools/schematic/, public/data/schematic.json. |
| T012 | Claude main | Active | Waterloo to Bank route only: final check before 2 January. |

## T003: Gemini first assignment
Review routes/piccadilly-acton-town-heathrow-terminal-5.json, routes/piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4.json, routes/elizabeth-heathrow-terminal-5-hayes-and-harlington.json and routes/elizabeth-heathrow-terminals-2-and-3-heathrow-terminal-4.json, together with matching public/gpx and public/geo assets. Compare station overrides with public/data/network.json. Establish what public pedestrian access is possible, especially T2/3 and approach roads. Use primary sources and give links, coordinates, discrepancies and concrete recommended corrections. Flag uncertainty; draft routing does not prove pedestrian access. This review is independent of the first website release; do not edit routes or regenerate assets. Claim T003 before starting, then send main a completion message. No credentials needed.

## T010 then T013: routes (Gemini)
T010: repair routes/hammersmith-city-barking-hammersmith.json, build its GPX and geo, and rebuild public/data/routes.json. Report to agents/inbox/claude/ and wait for a yes.

T013: then the rest of routes/*.json, public/gpx/, public/geo/ and public/data/routes.json, except the waterloo-city-waterloo-bank files (T012). Audit, write the missing titles, blurbs and highlights, and rebuild. One BRouter request at a time. Look at zoomed previews of every route. Send results in batches of about ten, short runs first. Keep draft warnings until a route has been looked at end to end. Leave the four Heathrow routes until Harry decides the Terminals 2 & 3 rule. Do not commit or push.

## Ready tasks for Gemini

| Task | State | Scope |
|---|---|---|
| T008 | Ready for Gemini | Review the design studies once public/design-lab/index.html exists. Own only agents/reports/gemini/T008-design-review.md and new inbox messages. Compare against Harry’s feedback: clean personal app, no cartoon/TfL campaign styling, atmospheric map, contextual photos, clear animated view toggle. Browser-test 390px and 1440px. Report concrete visual/interaction issues; do not edit prototypes or product code. |
| T009 | Ready for Gemini | Independently verify the sources and currency of T003 access findings; link exact official pages and distinguish cycling access from walking access. Own only agents/reports/gemini/T009-heathrow-sources.md and new inbox messages. No challenge-rule decisions or route edits. |
