# Mobile flight UX roadmap — 2026-12-28
Extends NR-AIR-FLIGHT-001 and Fly Now PR #673; not a replacement flight engine. User's physical Android screenshot shows airborne trainer at 233 km/h, AGL 14 ft, heading 121°, 100% power, version 7b33f2e. Portrait HUD covers much of scene, action labels wrap, and map toggle competes for attention. WebGL is visibly rendering; smoothness and landing not certified.
## Competitor evidence
- Infinite Flight: https://www.infiniteflight.com/guide/getting-started-guide/pilot-user-interface/flight-controls — tilt or touch joysticks, drag throttle, trim. https://www.infiniteflight.com/guide/getting-started-guide/pilot-user-interface/fly-screen — compact HUD, camera, pause, flight planning and autopilot.
- RFS: https://wiki.realflightsimulator.org/wiki/index.php?title=Real_Flight_Simulator — virtual joystick, sensitivity, inverted axis, optional HUD, resume.
- Aerofly FS: interactive cockpit and multiple perspectives; benchmark for later visual polish (not a claim of feature parity).
## Implementation sequence — existing canonical task IDs
This is the dated UX audit supplement to [the original 68-task roadmap](NARROMINE_FLIGHT_SIM_RESEARCH_ROADMAP_2026-11-05.md), not a second task registry. Preserve those task IDs.
1. NR-FSIM-005: compact safe-area layout and optional fullscreen — implementation committed; browser verification pending.
2. NR-FSIM-004: two-axis touch stick and hold-button fallback — implementation committed; browser verification pending.
3. NR-FSIM-002: continuous throttle target — partial implementation; separate brakes remain open.
4. NR-FSIM-008: knots/feet, heading and power — partial implementation; attitude horizon, VSI and differentiated speeds remain open.
5. NR-FSIM-044: existing cockpit/chase access retained; free camera and further model visibility pending.
6. NR-FSIM-006/007/009/010/012: guided takeoff/landing, warnings, pause, control settings and full acceptance — pending except existing runway reset and legacy browser coverage.
7. NR-FSIM-017/018/020: trim, flaps and brakes — pending.
8. NR-FSIM-032/034/035: flight map and approach guidance — pending.
9. NR-FSIM-043/044/045/046: audio, aircraft/camera/terrain polish, FPS and battery budgets — pending.
10. NR-FSIM-037–040, 047–053 and remaining canonical IDs: environment, lessons, missions and longer-term simulation — pending.
## Release guardrails
No changes to parking, ground entrances, town save/return, geometry fixtures, aircraft physics unless explicitly scoped. Retain existing hold-button input and keyboard. Test actual pointer capture/cancel, simultaneous power and stick, 360x640 portrait and 851x393 landscape, desktop, takeoff/landing/return, privacy and release checks. Verify both live hosts and record exact release revision; physical phone check separately. No feature marked verified before test evidence. Phase 1 targets NR-FSIM-004/005 and portions of 002/008. No completed task is claimed before evidence.

## Follow-up from physical Android preview (bfda86c)
User screenshots verified actual trainer takeoff, climb to 165 ft, joystick displacement, portrait/landscape and fullscreen. The second shot shows the exterior fuselage/canopy/prop blocking first-person vision at pitch/bank. Phase 2 uses the existing branch and IDs:
1. NR-FSIM-044: clear cockpit by hiding only the active exterior in first person, body-relative eye, restore exterior in chase/exit.
2. NR-FSIM-008/005: compact metric cards, live heading tape, artificial horizon, collapsible mobile flight menu.
3. NR-FSIM-039/041/045/046: flight-only gradient sky and modest lighting fill preserving town time; small deterministic mipmapped underlay texture (illustrative, no claimed real parcel or satellite imagery).
4. NR-FSIM-006/009/035: optional game descent assist with manual override, stall/low-speed and max-game-speed cues; no real runway autopilot, terrain collision, or surveyed approach. Full runway landing guidance remains open.
5. NR-FSIM-012: regression coverage of clear cockpit airborne, visible chase exterior, menu, descent, and sky restoration on return. New build/hosted verification pending.
