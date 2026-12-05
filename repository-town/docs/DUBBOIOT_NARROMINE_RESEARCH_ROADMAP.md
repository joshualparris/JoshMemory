# DubboIOT Mode — comparative research, integration roadmap and acceptance register
5 December 2026. Research-only proposal. No runtime changes, archive backfill or endpoint activation verified. [Game brief](DUBBOIOT_NARROMINE_GAME_BRIEF.md) · [Deep research prompt](DUBBOIOT_NARROMINE_DEEP_RESEARCH_PROMPT.md).

## Evidence and lessons
| Reference (primary or project source) | What is documented | Transfer / caveat |
|---|---|---|
| [meteoblue / Microsoft Flight Simulator](https://www.meteoblue.com/en/blog/article/show/40088_meteoblue%20live%20weather%20data%20in%20Microsoft%20Flight%20Simulator) | Weather data feeds real-world atmospheric depiction | Separate data from visual renderer; no claim base game has exact historical rewind. |
| [Active Sky FS](https://www.hifitechinc.com/asfs/) and [developer announcement](https://forums.flightsimulator.com/t/2024-activesky-weather-program-main-thread/638086) | Live/historical/custom weather and dynamic playback, with simulator-time synchronisation described | Best analogy for clock-coupled historical playback; third-party commercial add-on, no code/assets reuse. |
| [X-Plane 12 developer documentation](https://developer.x-plane.com/article/sources-of-weather-information-in-x-plane-12/) | Internal simulated conditions may differ from external sources even with real weather | Provide internal environment state, mark reconstruction, never equate simulated cloud geometry with measured clouds. |
| [BeamNG.drive v0.39](https://www.beamng.com/game/news/patch/beamng-drive-v0-39/) | Replay improvements, procedural volumetric clouds, astronomy tied to geographic/time values | Preserve existing solar clock; use bounded graphics tiers and separate replay from physics. |
| [BeamNG.Earth community project](https://github.com/tecnagamer/beamng.earth) | Project README describes 1:1 streamed geography and player-position Open-Meteo weather | Candidate design reference, not independently playtested; review licence and performance before reuse. |
| [iRacing weather system](https://support.iracing.com/support/solutions/articles/31000172633-iracing-weather-system-rain) | Automatic conditions informed by historical track weather | Data-based believable surface state and driving; historical statistics do not imply exact-date replication. |
| [FlightGear weather](https://wiki.flightgear.org/Weather), [advanced weather](https://wiki.flightgear.org/Advanced_weather), [manual](https://flightgear.gitlab.io/getstart/next/en/HTML/getstart-ench4.html) | Real METAR fetch, weather scenarios, local cloud and transition systems | Study open implementation and licence boundaries; smooth data transitions without fabricating observations. |
| [DCS Real Weather community tool](https://github.com/evogelsa/dcs-real-weather) | Updates a mission with airport METAR | Small reproducible scenario export, not a continuous archive. |
| [Cesium time-dynamic data](https://cesium.com/learn/ion/stories-time-dynamic/) and [CZML guide](https://github.com/CesiumGS/cesium/wiki/CZML-Guide/f579e9d98cf26698cbc514195f550879bf739382) | Time-labelled geospatial properties and timeline controls | Use interval/event data model and coordinate conversion; don't add a second 3D engine. |
| [Gaffer deterministic lockstep](https://gafferongames.com/post/deterministic_lockstep/), [snapshot interpolation](https://gafferongames.com/post/snapshot_interpolation/), [Microsoft event sourcing](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing) | Fixed input/state discipline, interpolation, event logs plus checkpoints | Apply only to environmental replay initially; audit nondeterministic physics and player inputs before full rewind. |

These references establish feasibility of individual techniques, not evidence that any has already implemented the complete proposed town experience. No external source code copied. Review version, licence, dependencies and attribution if later reusing code.

## Current source audit
Canonical game source: JoshMemory/repository-town, not generated website repo. Existing [calendar](../src/world/town-calendar.js), [life](../src/world/life.js), [solar](../src/world/solar-position.js), [townlife](../src/world/townlife.js), [main loop](../src/main.js), [geography](../src/world/narromine-layout.js), [settings markup](../src/index.html), [new-game](../src/ui/new-game.js), [household](../src/world/household.js), [sun shadows](../src/world/sun-shadows.js), [electrical pilot](../src/world/electrical-pilot.js) are real source integration candidates. Current source search confirms weather enums and procedural temperature, not a complete rewind implementation. Existing weather consumers must be inventoried rather than overwritten. Three.js pinned per README; reuse it. Repo Town is also fictional Minore-area settlement; Narromine initially gets evidence-backed local data, not Dubbo-centre readings or real claims about fictional properties.

Canonical data system: [JoshHub](https://github.com/Parris-Tech-Services/JoshHub), [warehouse schema](https://github.com/Parris-Tech-Services/JoshHub/blob/main/supabase/warehouse/001_schema.sql), [warehouse serve](https://github.com/Parris-Tech-Services/JoshHub/blob/main/src/features/warehouse/serve.ts), [collectors](https://github.com/Parris-Tech-Services/JoshHub/blob/main/src/features/warehouse/collector.ts), [runners](https://github.com/Parris-Tech-Services/JoshHub/blob/main/src/features/warehouse/runners.ts), [history route](https://github.com/Parris-Tech-Services/JoshHub/blob/main/src/app/api/monitoring/dubbo-iot/history/route.ts), [lightning route](https://github.com/Parris-Tech-Services/JoshHub/blob/main/src/app/api/monitoring/dubbo-iot/lightning/route.ts), [lightning module](https://github.com/Parris-Tech-Services/JoshHub/blob/main/src/features/dubbo-iot/lightning.ts), [existing backlog](https://github.com/Parris-Tech-Services/JoshHub/blob/main/docs/DUBBO_IOT_WAREHOUSE_BACKLOG.md). Source comments describe Xweather recent-window polling with rolling three-hour cache; this is not evidence that full event history exists. Existing ERA5-Land daily and NOAA daily backfill scripts are not sufficient for subdaily cloud/strike replay. Verify actual database coverage/read access/retention/entitlements without exposing secrets. Coordinate with active warehouse agents; reuse canonical collectors and IDs.

## Data source register and recovery
| Data | Candidate / evidence | Time/space and limitation | Priority |
|---|---|---|---|
| Temp, humidity, pressure, wind, cloud layers, rain, radiation | [Open-Meteo historical](https://open-meteo.com/en/docs/historical-weather-api) | ERA5 ~25km hourly, ERA5-Land ~11km for supported variables, IFS ~9km where available; modelled/reanalysis, recent lag, not street-specific | P0 |
| Recent model archive | [Historical Forecast API](https://open-meteo.com/en/docs/historical-forecast-api) | Model forecasts archived by valid time; verify issue/run availability and region coverage; do not call observations | P0 |
| Station observations | [BOM past weather](https://www.bom.gov.au/weather-and-climate/past-weather-and-climate), [station directory](https://www.bom.gov.au/climate/data/stations/index.shtml), [Narromine/Dubbo observation page](https://www.bom.gov.au/places/nsw/narromine/observations/dubbo/) | Identify Narromine and Dubbo actual stations and variable availability, daily vs hourly, distance, elevation, data fees/rights | P0 |
| Cloud spatial fields / radar precipitation | [BOM data services](https://www.bom.gov.au/resources/data-services), [public FTP catalogue](https://www.bom.gov.au/catalogue/anon-ftp.shtml) | Investigate Himawari-9 archive (NCI/JMA/BOM), time/coverage/licence, radar history, cloud masking/advection and spatial error; no exact clouds promise | P1 |
| Lightning | existing Xweather collector; research network archive terms, Australian coverage, BOM and research archives | Unique detection time/location/type/error; historical access not established; preserve detections now only if permitted; no lightning inferred from storm potential | P0 archive; P1 visual |
| Alerts | BOM NSW warnings, RFS, SES, Live Traffic NSW and official publisher history | CAP/GeoJSON/polygons and issue/cancel chain where available; historical access/rights uncertain; link only when redistribution disallowed | P1 |
| River and flood | BOM/WaterNSW existing gauge/threshold feeds; existing Narromine river claim mentions gauge 421006 | Gauge point stage/flow, datum, times; cannot derive inundation alone | P1 |
| AQI/smoke/haze | existing NSW air observations, CAMS candidate model | station coverage/time, PM2.5/PM10, model vs observation, no causal attribution unless supported | P2 |
| Power/water/telco outage | existing warehouse backlog and provider public feeds | source access and area geometry often unavailable; no customer data, no invented circuit outage | P2 |
| Road/rail/public transport | existing DubboIOT sources | authoritative route segments and validity; no private movement tracks; distinguish scheduled vs observed | P2 |
| UV/solar/astronomy | existing weather source and existing game solar engine | UV measurements vs modeled UV; astronomical geometry already internal | P1 |
| Wildlife/other sensors | existing GBIF and public environmental source candidates | coarse time/place, sensitive species masking, no real-time animal tracking claim | P3 |

Backfill range: 2026-10-26 local midnight through latest available completed day, initially Narromine + surrounding bounded area; compare local date vs UTC boundaries, hourly coverage counts, spatial coverage and uncertainty. Warehouse-first queries, resumable idempotent jobs, budget-aware requests, checksum, per-source licence review, record gaps as unknown; no repeated upstream calls by game client. Freeze first dataset version after validation, then immutable monthly/daily incremental publication. Archive latest events before short retention expires only with permitted terms. Distinguish event occurrence, source issue, observation, collection and forecast valid times. No private data in public repo/endpoint.

## Roadmap
Stable proposed task namespace RT-DIOT-001…084, all unchecked. Check existing registries and PRs before claiming IDs; if collision found, qualify rather than renumber established work. P0 foundation, P1 core historical play, P2 extended town effects, P3 advanced. Each entry includes deliverable/acceptance; no task complete on source presence alone.

### A. Coordination and evidence (P0)
- [ ] RT-DIOT-001 Read current AGENTS, coordination, checkpoint, privacy/release and existing JoshHub backlog; claim scoped files and record baseline SHAs/active PRs.
- [ ] RT-DIOT-002 Audit game clock, calendar, speed, pause, stop, restart, sleep/time skip, actual rewind support and all Date.now/random usage; document call graph.
- [ ] RT-DIOT-003 Audit sky, rain, wind, fog, astronomy, shadows, indoor rendering, camera, vehicle/flight and current weather enums; list ownership.
- [ ] RT-DIOT-004 Audit saves, version migrations, settings keys, offline release and generated host boundaries; preserve old saves.
- [ ] RT-DIOT-005 Audit coordinate transform, origin, map bounds, elevation, minimap, inverse transform and nearby-area behavior using known control points.
- [ ] RT-DIOT-006 Audit JoshHub provider registry, schema, routes, collector budgets and retention with read-only evidence; do not assume PR features deployed.
- [ ] RT-DIOT-007 Produce actual field/day coverage matrix from 26 Oct; count missing, stale, duplicates, model vs measured, source rights.
- [ ] RT-DIOT-008 Compare simulator techniques and open-source licences; record tradeoffs and approved dependencies; no copied proprietary assets.
- [ ] RT-DIOT-009 Agree versioned cross-repo contract and ownership; link canonical tasks on both repos without duplicate implementation.
- [ ] RT-DIOT-010 Privacy/safety threat model including public export allowlist, licensing, private sensors, alert spoofing, XSS and accessibility.

### B. Warehouse, ingestion and backfill (P0)
- [ ] RT-DIOT-011 Verify Narromine anchor and regional bbox; distinguish Dubbo station vs Narromine observation.
- [ ] RT-DIOT-012 Inventory hourly historical models and field/units availability; sample response and licence.
- [ ] RT-DIOT-013 Identify BOM station IDs and historical hourly/daily access; record observation precision and station distance.
- [ ] RT-DIOT-014 Audit Xweather archive entitlement and redistribution rights; confirm historical lightning retrieval or document unavailability.
- [ ] RT-DIOT-015 Preserve permitted future lightning in existing warehouse; demonstrate restart-safe dedupe and retention.
- [ ] RT-DIOT-016 Archive permitted public warning revisions and cancellations; test stable source IDs and source expiry.
- [ ] RT-DIOT-017 Implement idempotent hourly historical backfill via existing collector; checkpoint and retry with quota limits.
- [ ] RT-DIOT-018 Backfill Day 1 onward, validate date boundaries/units/counts and report partial days.
- [ ] RT-DIOT-019 Archive source timestamps, provenance, model run, quality, CRS, spatial/temporal resolution and raw reference where lawful.
- [ ] RT-DIOT-020 Build gap/quality and licence matrix per region/day; do not fill absent detections with zero.
- [ ] RT-DIOT-021 Add immutable manifest/version and chunk publication using existing warehouse storage/read projection; old dataset pin remains resolvable.
- [ ] RT-DIOT-022 Add bounded replay gateway, cache/ETag and integrity digest; test invalid ranges/version/size, CORS and no secret leakage.
- [ ] RT-DIOT-023 Test offline/upstream failure, stale values, collector retries, null fields, duplicates and late correction revisions.
- [ ] RT-DIOT-024 Verify actual staging API response with authorised real data and explicit gap report before enabling game integration.

### C. Time and replay foundations (P0/P1)
- [ ] RT-DIOT-025 Define canonical timestamp conversion from game day/local minute to UTC; preserve epoch and astronomy.
- [ ] RT-DIOT-026 Resolve DST fold/gap and save migration policy; tests for October/April transitions, device timezone differences, leap day and midnight.
- [ ] RT-DIOT-027 Implement pure contract decoder and units/provenance validators; test malformed/out-of-order/unknown versions.
- [ ] RT-DIOT-028 Implement day-chunk cache with abort, dedupe, LRU, hash verification and bounded prefetch; offline fallback.
- [ ] RT-DIOT-029 Implement pure time sampler with gap thresholds and circular wind interpolation; accumulations conserve totals.
- [ ] RT-DIOT-030 Implement sorted point crossing scheduler and active interval state; deterministic same-time order and dedupe.
- [ ] RT-DIOT-031 Implement pause/resume and stop semantics; render and audio freeze/cancel appropriately, network cannot advance state.
- [ ] RT-DIOT-032 Implement speed/skip/fast-forward crossing tests; batch audiovisual effects safely.
- [ ] RT-DIOT-033 Implement environment-only seek/rewind and checkpoint restoration; no negative physics timestep or economy mutation.
- [ ] RT-DIOT-034 Persist dataset version, seed, game instant and cursor; test old save migration, load and restart Day 1 repeatability.
- [ ] RT-DIOT-035 Define deterministic random stream separation (cloud/strike/rain) and stable hashes independent of render FPS.
- [ ] RT-DIOT-036 Test replay at 30/60/120fps, irregular ticks, reload, seek/backward, offline and dataset correction.
- [ ] RT-DIOT-037 Specify full-town rollback architecture and cost; enumerate state/input coverage; do not promise it in MVP.
- [ ] RT-DIOT-038 Implement explicit live session mode and timestamp buffering without changing canonical historical save; record permitted session data.

### D. Game UI and core environment (P1)
- [ ] RT-DIOT-039 Add Settings > DubboIOT Mode toggle, default off; persist preference and restore existing weather on disable.
- [ ] RT-DIOT-040 Add Historical Replay / Live Now selection and clearly different badges and date labels.
- [ ] RT-DIOT-041 Add source/coverage/stale/offline panel with attribution and model/measurement labels.
- [ ] RT-DIOT-042 Add timeline/seek preview with accessible touch/keyboard and date/day display; no state mutation in preview.
- [ ] RT-DIOT-043 Add event log/filters and geolocation distance; no fictional events labelled real.
- [ ] RT-DIOT-044 Integrate sky adapter into existing renderer and solar clock; no duplicate sky or astronomical calculation.
- [ ] RT-DIOT-045 Implement deterministic low/mid/high cloud cover and opacity; compare rendered coverage at control times.
- [ ] RT-DIOT-046 Implement wind-advection phase anchored to absolute time and geographic cells; no teleport reset.
- [ ] RT-DIOT-047 Implement overcast light, shadow and indoor window continuity; desktop/mobile screenshot evidence.
- [ ] RT-DIOT-048 Add pooled precipitation and rate mapping; distinguish accumulation vs intensity.
- [ ] RT-DIOT-049 Add surface wetness/drying with conservation-inspired bounded state; test seek and reload.
- [ ] RT-DIOT-050 Add fog/visibility/haze adapter and stable distance limits; no unsupported smoke claims.
- [ ] RT-DIOT-051 Integrate wind direction/speed and bounded vegetation/audio response; share one state with flight consumers.
- [ ] RT-DIOT-052 Add temperature/humidity/UV HUD and quality labels; no private sources.
- [ ] RT-DIOT-053 Integrate exact point coordinates via existing geoToWorld, uncertainty radius and out-of-bounds handling.
- [ ] RT-DIOT-054 Add seeded lightning geometry, cloud/ground distinction and bounded flash effects; verify real authorised point or labelled fixture.
- [ ] RT-DIOT-055 Add distance-based thunder scheduling, captions, flash/audio accessibility, pause/seek cancellation.
- [ ] RT-DIOT-056 Add polygon/interval warnings with historical validity and source links; no current-warning confusion.
- [ ] RT-DIOT-057 Test player driving, walking, flying, interior views, map and camera during weather; no duplicates or regressions.
- [ ] RT-DIOT-058 Implement mobile graphics tiers and pooled effects; profile CPU/GPU/memory/network at repeatable poses.

### E. Advanced data and town effects (P2/P3)
- [ ] RT-DIOT-059 Research licensed Himawari/radar historic data, tiled cloud fields and uncertainty; produce comparison with reanalysis.
- [ ] RT-DIOT-060 Pilot spatial cloud/rain reconstruction with interpolation and explicit estimated labels; no individual-cloud guarantee.
- [ ] RT-DIOT-061 Add river gauge time-series adapter to existing river feature, datum and location validation.
- [ ] RT-DIOT-062 Research independently evidenced flood extent/depth and uncertainty; show warning without fabricated inundation.
- [ ] RT-DIOT-063 Add AQI/particulate/haze and source provenance, distinguish observed vs modelled.
- [ ] RT-DIOT-064 Add fire incident/perimeter/closure public overlays with valid/cancel state and no inferred fire spread.
- [ ] RT-DIOT-065 Add authoritative public road closure overlay, segment match and optional traffic reroute with safe fallback.
- [ ] RT-DIOT-066 Audit public utility outage access/geometry/rights; no individual customer or home addresses.
- [ ] RT-DIOT-067 Optional fictional grid/building lighting consequences via existing utility graph with explicit mapping/evidence.
- [ ] RT-DIOT-068 Optional NPC shelter/heat activity and household energy response, preserve base schedules and test deterministic behavior.
- [ ] RT-DIOT-069 Optional wet-road vehicle grip/visibility and headlight behavior, calibrate/test normal driving and user opt-out.
- [ ] RT-DIOT-070 Optional flight weather, gusts and visibility adapter; preserve existing flight controls and safety disclaimers.
- [ ] RT-DIOT-071 Optional historical radio/alert announcements with captions, rights and clear replay labeling.
- [ ] RT-DIOT-072 Optional public transport/rail delays and regional weather outside map; match evidence, do not infer actual passengers.
- [ ] RT-DIOT-073 Audit full rewind state serializers/input log, RNG streams and checkpoint memory; isolate from core weather feature.
- [ ] RT-DIOT-074 Implement full-town rollback only after determinism evidence; regression economy, NPC/traffic, utilities, quests, inventory and saves.
- [ ] RT-DIOT-075 Add optional scenario browser (observed historical vs fictional scenario explicitly differentiated), offline export and replay sharing without personal data.

### F. Verification and release (P1 onward)
- [ ] RT-DIOT-076 Contract fixtures for null/zero, coordinate swap, units, DST, invalid schema, missing interval and cancellation; separate real evidence and test fixtures.
- [ ] RT-DIOT-077 Unit/integration tests for same event sequence and state hashes across repeated restart, seek, load and speed.
- [ ] RT-DIOT-078 Browser tests using real pointer/touch settings, paused storm, interior/vehicle, no-flash mode and live/historical labels.
- [ ] RT-DIOT-079 Compare real licensed records with rendered placement/time; document accuracy and known gaps, screenshot evidence.
- [ ] RT-DIOT-080 Run existing game build/privacy and relevant life, people, town, driving and release suites; baseline/off parity; no skipped gate concealed.
- [ ] RT-DIOT-081 Benchmark desktop and Android emulation and physical handset if accessible; capture FPS/1% low/memory/bandwidth and regressions.
- [ ] RT-DIOT-082 Deploy JoshHub preview and game staging from exact commits; verify cross-origin gateway, offline, real data, release fingerprints and user-visible behavior.
- [ ] RT-DIOT-083 Review/merge scoped PRs in dependency order, promote canonical hosts, verify deployed source SHA/fingerprint; rollback plan preserving saved progress.
- [ ] RT-DIOT-084 Update both canonical docs, coverage report, per-ID acceptance evidence and maintenance runbook; monitor gap/lag/error/budget metrics; release claim.

## Gates and milestones
M0 (001–010): evidence and agreement. M1 (011–024): licensed historical contract and coverage. M2 (025–037): deterministic environment timeline, fixtures before production data. M3 (039–058, 076–083): historical MVP with real authorized records and replay UX. M4 (038,059–072): live/spatial/causal expansion by independent opt-in slices. M5 (073–075): full rewind/scenarios only after proof. 084 continuous closeout. Dependencies: archive ongoing permitted short-retention feeds early, UI can use explicit fixture in parallel, never publish fixture as real. No new permanent per-feature services, no edits to generated repository.

## Deep-research evidence update — 5 December 2026

Read the [deep research dossier](DUBBOIOT_NARROMINE_DEEP_RESEARCH_DOSSIER.md), [proposed v1 schema](DUBBOIOT_REPLAY_V1.schema.json), [synthetic fixture](DUBBOIOT_REPLAY_V1.fixture.json), and [JoshHub producer handoff](https://github.com/Parris-Tech-Services/JoshHub/blob/docs/narromine-replay-contract-20261205/docs/NARROMINE_REPLAY_PRODUCER_HANDOFF.md). The actual 40-day warehouse coverage was audited using read-only SQL; key source interfaces and historic provider restrictions verified. Dossier section 11 maps evidence to RT-DIOT IDs. All 84 runtime/acceptance boxes remain unchecked; evidence is partial research, not implementation. Preserve IDs and coordinate with existing JoshHub #104 and Town PR #666. First implementation gate: real Day1 hourly weather, rights-cleared data, deterministic historical clock and pure sampler before graphics. Lightning history blocked by current entitlement/archive rights; no fabricated detections. No runtime or database edits in this documentation extension.
