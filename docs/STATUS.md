# Current project status

Updated 30 December 2026 by Claude main, now the coordinator.

## Priority
Get the recovered Claude website published and verify it, then resume feature work. Harry has requested cleaner design alternatives; prototype them separately while publishing the current implementation. All providers share this repository; see ../agents/README.md and ../agents/BOARD.md.

## Recovery baseline
Branch: codex/continue-could-jog-it. Recovered base: ebd4e51. Previous deployed revision: 827e376. Release 4ab0ab4 has been pushed to main; GitHub Pages deployment succeeded. Live mobile home, animated view toggle, run view and route index verified without page errors. Claude's map, page and route work is present but much is uncommitted. Dependencies repaired without changing the lockfile. Removed an accidental nested metadata-only app directory.

Use Node 22.12+ or Node 24 (the system Node 16 is too old). With Node 24.11.0, npm test passes 32 tests across four files; npm run check has zero errors and 23 existing Svelte deprecation warnings; npm run build passes. These checks do not replace browser or published-site verification.

## Release validation
- Read late Claude logs: most features were saved, with map/page screenshot refinement interrupted.
- Browser checks passed for desktop/mobile, real/demo data, dark mode, run/station/invitation links, GPX download, share-card download and poster rendering; no page errors or horizontal overflow on checked pages. Fixed and browser-verified selected-station reveal after run navigation and full-sheet map inset.
- Route recovery: 43 specs and 42 GPX/geo pairs, now indexed in public/data/routes.json. Literal placeholder blurbs cleared; every route labelled as a draft. Hammersmith & City generation failed with BRouter HTTP 400 (target island); its page correctly says the route is not drawn yet. Heathrow T2/3 approaches remain unresolved and have explicit warnings.
- Photo uploads remain disabled until the owner creates the private vault; never create or commit credentials on their behalf.

## Next work
Gemini completed the read-only Heathrow review through the shared inbox. Coordinate discrepancies are recorded; access/source claims remain pending verification. Gemini has been offered the bounded Hammersmith & City repair as its next priority, with design/source review tasks also available. Claude main owns release integration. Gemini owns routes (T010); Claude main owns the map (T011). The design subagent owns only public/design-lab/ for three interactive visual studies; no redesign is applied to the main site before feedback.
