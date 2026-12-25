# Geurie — Lantern Road checkpoint

Owner: DeepSeek Harness (lead) · Branch `feat/geurie-lantern-road-20261225` · Baseline `f7b78772`.

## Completed

- Canonical source identified (`JoshMemory/repository-town`); generated backup not edited.
- Real Geurie data generated: OSM streets/rail/reserve/water/public places; 518 Microsoft building footprints; SRTM elevation grid (299–448 m).
- 3D region: terrain, roads, railway, village buildings, hand-built public landmarks, reserve trees/rocks, fictional camp/ruin/cave/summit, inn and cave interiors.
- Lantern Road gameplay: player + three active companions (fourth recruit waits in reserve), dialogue, quest, trading, d20 skill checks, turn-based combat, camp rest, save/continue and choice-dependent ending.
- Region selector and travel hooks in the main Repository Town page.
- Real Chromium: full new-game → tutorial → inn → recruiting → shop → camp → ruin → cave → Warden → beacon/ending flow passes, and reload/Continue restores the completed save.
- Party canon corrected: only three active companions; roster supports all four and swaps via Party panel.
- Build and npm tests local; no page errors in full-flow Chromium run.

## In progress

- Visual quality passes (station/arrival composition improved; hill/interior screenshots still under review).
- Permanent Node/browser test scripts, quality-gate evidence and documentation.
- Main-page region-selector regression and mobile viewport tests.
- PR, merge and live deployment verification.

## Blockers

- None yet. Visual parity with Narromine not yet claimed.

## Next

- Inspect PR #636 for reusable Lantern Point systems/assets (do not merge blindly).
- Finish visual/mobile/main-selector tests, capture evidence, open PR, merge, verify live.
