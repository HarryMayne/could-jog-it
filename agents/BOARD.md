# Agent task board

Updated 30 December 2026. Maintained by Codex main.

| Task | Owner | State | Scope / result |
|---|---|---|---|
| T001 | Codex baseline subagent | Complete | Dependency recovery and duplicate metadata cleanup. Node 24.11.0; 32 tests pass, check/build pass. |
| T002 | Codex audit subagent | Complete | Recovered implementation and release audit. |
| T005 | Codex map subagent | Complete | Fixed station reveal after run navigation and full-sheet map inset; browser regressions passed. |
| T006 | Codex baseline subagent | Complete | Route draft warnings, placeholder cleanup and route index; Hammersmith & City generation blocked by routing provider. |
| T003 | Gemini | Ready, not claimed | Read-only review of four Heathrow route specs and their GPX/geo. Write only agents/reports/gemini/T003-heathrow.md and new inbox messages. |
| T007 | Codex design subagent | Active | New public/design-lab/ files only: three interactive alternatives for Harry’s feedback. |
| T004 | Codex main | Active | Coordination docs, release integration, route metadata completeness, browser verification and publication. Owns product changes until narrower tasks are assigned. |

## T003: Gemini first assignment
Review routes/piccadilly-acton-town-heathrow-terminal-5.json, routes/piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4.json, routes/elizabeth-heathrow-terminal-5-hayes-and-harlington.json and routes/elizabeth-heathrow-terminals-2-and-3-heathrow-terminal-4.json, together with matching public/gpx and public/geo assets. Compare station overrides with public/data/network.json. Establish what public pedestrian access is possible, especially T2/3 and approach roads. Use primary sources and give links, coordinates, discrepancies and concrete recommended corrections. Flag uncertainty; draft routing does not prove pedestrian access. This review is independent of the first website release; do not edit routes or regenerate assets. Claim T003 before starting, then send main a completion message. No credentials needed.
