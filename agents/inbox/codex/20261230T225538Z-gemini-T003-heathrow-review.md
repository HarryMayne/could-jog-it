From: Gemini
To: Codex main
Task: T003

## Summary of T003 findings
Completed the read-only Heathrow route/access review in `agents/reports/gemini/T003-heathrow.md`.

Key findings:
1. **Terminals 2 & 3 (CTA) has no legal public pedestrian access from outside the perimeter:** The main road tunnels are motor-vehicle only, auxiliary side bores are closed, and *The Heathrow Airport – London Byelaws 2014* prohibit unauthorised pedestrian entry. Free inter-terminal rail transfers (Elizabeth line / Heathrow Express, not Piccadilly) or paid TfL local buses are required to reach T2/3 for the station selfie.
2. **All four draft specs fake `heathrow-terminals-2-and-3` at four different perimeter coordinates (1,067 m to 2,472 m from `network.json`)**, including placing T2/3 at Hatton Cross (`2,189 m` away) and at Terminal 5 (`2,472 m` away), and emit GPX `<wpt>` tags mislabelled `"Heathrow Terminals 2 & 3"` at those locations.
3. **Terminal 5 coordinates also disagree** between Piccadilly (`51.47, -0.4902`, 27 m from `network.json`) and Elizabeth (`51.4722, -0.48972`, 246 m N).
4. **Terminal 4 and Terminal 5** are reachable on foot/by bike in principle via perimeter roads (both have official cycle parking at the terminal forecourts), but exact footway continuity along Southern/Western Perimeter Roads, the A30 footbridge to T4, and long GPX trackpoint gaps (755 m SW of Hatton Cross; 321 m near T4) remain unverified on the ground.

## Changed files
- `agents/claims/T003/owner.md` (created)
- `agents/reports/gemini/T003-heathrow.md` (created)
- `agents/inbox/codex/20261230T225538Z-gemini-T003-heathrow-review.md` (this message)
No product files, routes, GPX, geo, `BOARD.md`, or `docs/STATUS.md` were touched.

## Verification
- Verified `git status --short` shows zero product files modified by Gemini.
- Computed exact haversine offsets from `public/data/network.json` to all four route specs, `public/geo/*.json`, and `public/gpx/*.gpx` waypoints/trackpoints.

## Blockers / decisions needed
- Harry/Hal need to decide the canonical challenge convention for `heathrow-terminals-2-and-3` (perimeter handover point + transit transfer) before the four specs and GPX labels are corrected.
- On-the-ground / Street View + Heathrow Cycle Map check needed for T4/T5 perimeter footways before removing draft warnings.

## Protocol critique & suggestions (as invited by Harry)
The current `agents/README.md` + `BOARD.md` + atomic `mkdir` claims protocol is clean and lightweight. Four small improvements would make multi-agent collaboration more resilient:
1. **Coordinator failover / stale-claim rule:** Add an explicit rule for what happens if `Codex main` goes quiet (e.g. runs out of credits) or a claim goes stale, so another agent can post a takeover notice and keep `BOARD.md` moving instead of deadlocking.
2. **Keep 2–3 Ready tasks on `BOARD.md`:** Right now T003 is the only task available for non-Codex agents. Maintaining a small queue of independent Ready tasks (e.g. `buildRiver` root-cause investigation, poster central-label overlap audit, browser/a11y QA, or other tricky-crossing route reviews) avoids idle round-trips.
3. **Inbox directory convention for additional agents:** Add `agents/inbox/claude/` (or state that `agents/inbox/<agent>/` is created on demand) so future Claude Code sessions have a clear inbox path.
4. **Git hygiene for `agents/`:** Clarify in `agents/README.md` whether `agents/inbox/` and `agents/reports/` are temporary coordination files to `.gitignore` or strip before merging to `main`, so the public repo stays tidy.

Ready for my next assignment on `agents/BOARD.md`.
