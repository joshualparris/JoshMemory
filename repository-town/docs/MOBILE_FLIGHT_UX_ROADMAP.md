# Mobile flight UX roadmap — 2026-12-28
Extends NR-AIR-FLIGHT-001 and Fly Now PR #673; not a replacement flight engine. User's physical Android screenshot shows airborne trainer at 233 km/h, AGL 14 ft, heading 121°, 100% power, version 7b33f2e. Portrait HUD covers much of scene, action labels wrap, and map toggle competes for attention. WebGL is visibly rendering; smoothness and landing not certified.
## Competitor evidence
- Infinite Flight: https://www.infiniteflight.com/guide/getting-started-guide/pilot-user-interface/flight-controls — tilt or touch joysticks, drag throttle, trim. https://www.infiniteflight.com/guide/getting-started-guide/pilot-user-interface/fly-screen — compact HUD, camera, pause, flight planning and autopilot.
- RFS: https://wiki.realflightsimulator.org/wiki/index.php?title=Real_Flight_Simulator — virtual joystick, sensitivity, inverted axis, optional HUD, resume.
- Aerofly FS: interactive cockpit and multiple perspectives; benchmark for later visual polish (not a claim of feature parity).
## Numbered work (status tracked here)
1. Compact unobstructed HUD in portrait/landscape, safe areas, readable instruments.
2. Analogue two-axis touch stick, multitouch and release/cancel safety.
3. Continuous throttle slider; preserve keyboard and legacy accessible buttons.
4. Fullscreen optional, rotation-responsive layout, no forced orientation.
5. Attitude/heading display driven by actual game state.
6. Cockpit/chase camera access; later free camera.
7. Knots/feet, heading and power display.
8. Assisted takeoff/landing with explicit user control.
9. Stall/overspeed cues based on game model, not real aircraft limits.
10. Pause/recovery and restart.
11. Flaps, trim and brakes (requires flight-model design).
12. Map/runway guidance.
13. Cockpit/aircraft visual refinement.
14. Audio.
15. Altitude/heading hold.
16. Weather/wind.
17. Tutorial/challenges.
18. Logbook/replay.
19. More aircraft.
20. Adaptive graphics/FPS measurement.
## Release guardrails
No changes to parking, ground entrances, town save/return, geometry fixtures, aircraft physics unless explicitly scoped. Retain existing hold-button input and keyboard. Test actual pointer capture/cancel, simultaneous power and stick, 360x640 portrait and 851x393 landscape, desktop, takeoff/landing/return, privacy and release checks. Verify both live hosts and record exact release revision; physical phone check separately. No feature marked verified before test evidence. Phase 1 targets 1–4 and 7; remaining items pending.
