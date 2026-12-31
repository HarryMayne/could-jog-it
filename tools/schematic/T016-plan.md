# T016 label and join cleanup

Spec: agents/inbox/codex/20261230T234600Z-claude-T016-labels.md. Scope is tools/schematic/, public/data/schematic.json and src/lib/map/geometry.ts only. No commits or renderer edits.

- [ ] Native geometry worker: tested parseSide/full-side nudge support; reproduce and repair finite/shared geometry defects while preserving network topology.
- [ ] Native audit worker: measure Google Sans Flex500 in Chrome, share identical ink/track/station/river collision model between audit and solver. Audit must detect all real clashes without exceptions.
- [ ] Main: replace sampled/estimated placement in build.mjs with shared candidate rows and clash costs. Honour explicit SIDES nudges, choose nearby collision-free placements without obscuring station association.
- [ ] Main: inspect residual conflicts and adjust hand positions/sides/line breaks within layout.mjs where justified. Keep station IDs and graph edges intact.
- [ ] Main: audit 0 labels, build and tests pass, and render at least nine map areas at 9–14px/unit. Inspect joins, station rings, parallel spacing and river/name clearance. Hand off evidence; check inbox/board again for next assignment.

Main integration choices: deterministic greedy/local-search placement across eight directions and bounded nudges; exact metrics cached from project font. Candidate scoring first minimises clashes, then displacement and side preference. Tests must cover real glyph metrics, multi-line boxes, own station clearance, labels touching tracks/river, invalid side strings, repeated chain points and edge continuity. No suppression of hard labels, no font reduction, no shrinking the audit margins to reach zero.
