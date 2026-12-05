# Deep research dossier — DubboIOT historical Narromine replay

**5 December 2026 AEDT | Research and technical design only | no implementation or release claimed.**
Companions: [game brief](DUBBOIOT_NARROMINE_GAME_BRIEF.md), [84-task roadmap](DUBBOIOT_NARROMINE_RESEARCH_ROADMAP.md), [research prompt](DUBBOIOT_NARROMINE_DEEP_RESEARCH_PROMPT.md), [proposed replay contract](DUBBOIOT_REPLAY_V1.schema.json), [synthetic conformance fixture](DUBBOIOT_REPLAY_V1.fixture.json). Cross-repo producer handoff: JoshHub docs/NARROMINE_REPLAY_PRODUCER_HANDOFF.md (documentation branch docs/narromine-replay-contract-20261205). Game research branch extends PR #666. No runtime files modified. This report is evidence at a particular snapshot, not an assertion that every field of the roadmap is finished.

## Executive decision and critical path

Use a **hybrid pure environmental sampler + immutable point/interval log** on the existing game clock, served from the existing JoshHub warehouse. Start with deterministic historical weather and opt-in visual playback; introduce public alert overlays and fictional world consequences independently. A full-game rewind is a separate, much larger project. Do not replace Three.js, local saves, the existing geo transform or use a second data hub. Preserve the canonical civil epoch Monday 26 October 2026 and the existing start time 07:00; archive the entire day from local midnight. Most urgent work: preserve legally permitted short-lived data and obtain a Narromine-specific hourly model series. The current free lightning plan and latest-only archive policy are blockers to exact historical lightning, not reasons to fabricate it. Transport for NSW has a time-sensitive three-month archive window.

Proposed critical path: 001/002/003/004/005/006/007/009/010 -> 011/012/013/014/020 -> 017/018/019/021/022/024 -> 025/026/027/028/029/030/035 -> 039/040/041/044/045/048/053/054/055 -> 031/032/033/034/036/076–083. 015/016 are urgent parallel RIGHTS-GATED work, not prerequisite to cloud/temperature replay; 038 live later, 037/073/074 full rollback separate. Existing roadmap IDs retained, no new competing numbers.

## 1. Comparative research: observed capabilities vs transferable design

All links checked as documentation/search evidence 5 Dec 2026; no game binaries played in this research session. D=developer/publisher documentation, P=project documentation, U=unknown/unverified. No proprietary assets or external source code copied. Proprietary simulators are design references only. Exact reproducibility, frame costs, offline historical cache rights and weather source resolution are U unless the source explicitly says otherwise; never infer from marketing.

| Reference/version | Documented behavior, temporal control, effects | Design transfer; limitations |
|---|---|---|
| MSFS 2020, [meteoblue partnership](https://www.meteoblue.com/en/blog/article/show/40088) (D) | Live model-derived weather worldwide, atmospheric depiction | Separate model field and engine. Do not claim full historic archive or deterministic seek in base 2020. Proprietary. |
| MSFS 2024 SU2 1.4.20.0 [release notes](https://www.flightsimulator.com/msfs2024-sim-update-2/) (D) | Explicit 24-hour historical weather and correction of live/historical interpolation/cache interaction | Important correction to blanket claim that base MSFS lacks history: 2024 includes limited historical support; isolate live and archive caches. Exact arbitrary-date replay and full rollback U. |
| Active Sky FS [product](https://hifisimtech.com/asfs/) / [announcement](https://hifisimtech.com/active-sky-fs-announced/) (D) | Live/historical playback, optional historical lock to simulator time, custom/scenarios, effects and conditions report | Closest time synchronization precedent; separate provider from renderer, choose historical mode and show source/status. Commercial add-on, no copied code; deterministic rewind/coverage entitlements U. |
| REX Weather Force [product](https://www.rexsimulations.com/weatherforce.html) (D) | MSFS2020 METAR/GFS synthesis, live/historic and dynamic presets | Smooth transitions, explicit preset fallback; no guarantee exact historical cloud geometry or full replay. Proprietary. |
| X-Plane 12 [weather sources 27 May 2024](https://developer.x-plane.com/article/sources-of-weather-information-in-x-plane-12/) / [METAR discussion](https://developer.x-plane.com/article/a-metar-does-not-tell-you-the-sims-weather/) (D) | Broad model background blended with station reports by age/location and internal random variation; output differs from METAR | Use provenance, bounded interpolation, time/location-aware confidence, distinguish measurement and rendered state. Seed artistic effects ourselves; X-Plane determinism U. |
| FlightGear Advanced Weather since 2.4 [project wiki](https://wiki.flightgear.org/Advanced_weather), [weather](https://wiki.flightgear.org/Weather) (P) | Basic explicit conditions, advanced local weather/scenarios, live METAR | Grounded weather scenario fallback, clouds separated from observations. GPL-family project, check component/data licences before reuse; no source import proposed. |
| BeamNG.drive [replay support](https://support.beamng.com/drive/shared/mods-gameplay/game-features/replay/) (D) | Record, replay, timeline and camera integration | Separate recording/playback UX from physics; not evidence of external historical weather replay. |
| BeamNG.Earth [project](https://github.com/TecnaGamer/BeamNG.Earth), [server README](https://github.com/TecnaGamer/BeamNG.Earth/blob/main/server/README.md), [architecture](https://github.com/TecnaGamer/BeamNG.Earth/blob/main/docs/ARCHITECTURE.md), [MIT licence](https://github.com/TecnaGamer/BeamNG.Earth/blob/main/LICENSE), [credits](https://github.com/TecnaGamer/BeamNG.Earth/blob/main/CREDITS.md) (P) | Player-position Open-Meteo weather; total/layer cover, visibility, temperature, precipitation, ground/aloft wind; documented weather message v1, grid/time cache, retry and no update on failure; rate calculation from accumulation interval, model-derived cloud base, companion server to Lua adapter | Closest driving/geospatial analogue. Adopt concepts: unit-safe typed message, cell cache, nil/unknown, cloud advection, no client fanout. Do NOT copy its drizzle floor as observed rain; code/assets not imported, actual weather.py/weather.lua source execution and current tag verification still open. MIT code != rights to all map/weather data or BeamNG proprietary assets. |
| iRacing Tempest 2024 S2 [weather](https://www.iracing.com/weather/) (D) | Weather parameters/manual or automatically generated with area historical data; moisture/fog dynamic | Gradual wetness and tyre effects, optional realism; statistical historical weather != exact event replay. |
| DCS Real Weather [project](https://github.com/evogelsa/dcs-real-weather), [README](https://github.com/evogelsa/dcs-real-weather/blob/main/README.md) (P) | Fetch recent airport METAR and modify mission for restart cycle | Small immutable scenario export, easy offline test fixture; not continuous replay. Code licence must be confirmed before reuse. |
| Cities: Skylines II [Climate & Seasons](https://www.paradoxinteractive.com/games/cities-skylines-ii/features/climate-seasons) (D) | Map-specific simulation weather, seasonal daylight, citizen/infrastructure response, emergency shelters | Model causal consequences separately, do not import real-world city claims. Historical real-weather input U. |
| Farming Simulator 22 [seasonal growth](https://www.farming-simulator.com/newsArticle.php?country=se&lang=en&news_id=245) (D) | Crop calendar and optional seasonal growth | Feature switch and crop/soil response after the visual MVP. Actual dated meteorological replay U. |
| CesiumJS [CzmlDataSource](https://cesium.com/learn/cesiumjs/ref-doc/CzmlDataSource.html) (D) | Time-dependent properties, intervals, update at supplied time, data-source clock | Model interval geometry and time-varying properties, but keep Three.js; no second globe engine. |
| [Microsoft event sourcing](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing), [Gaffer fixed timestep](https://gafferongames.com/post/fix_your_timestep/), [snapshot interpolation](https://gafferongames.com/post/snapshot_interpolation/) | Event history, snapshots, fixed time and interpolation techniques | Research baseline for future rollback; snapshots are accelerators, not replacement for the input/event log. |

The most valuable lessons are MSFS2024's cache separation, Active Sky's simulator-time lock, X-Plane's measured-versus-rendered distinction, BeamNG.Earth's typed weather message/cache, Cesium's explicit validity intervals, and iRacing's surface effects. None establish that a full 1:1 town can already rewind all systems; we must prove our own.

## 2. Current code audit and ownership

Immutable search baseline game 6d438b2d6c3a32755c590fd608bab13f8b2e8f48; JoshHub fc1f54043a2e0ae1346f750d6a7c157e1a882f5c. File readbacks from main in this session carry the following blob SHAs; line anchors reflect those reads. Recheck latest heads before editing. AGENTS.md, COORDINATION.md, WORK_CHECKPOINT.md and parallel policy previously consulted; this is an isolated documentation extension to #666, not a claim on main.js. JoshHub open #104 coverage/warehouse and #100 UX potentially overlap future integration; don't modify those branches or duplicate work. Existing river work NR-RIVER-001 was recorded on coordination board, current PR/merge must be checked before connecting it.

| Source and lines | Finding and implication |
|---|---|
| [town-calendar.js L1–21](https://github.com/joshualparris/JoshMemory/blob/6d438b2d6c3a32755c590fd608bab13f8b2e8f48/repository-town/src/world/town-calendar.js#L1-L21) blob 07788e9f637de09d860c6ef0c1cca56c34eb3a0b | Ordinal day -> immutable civil calendar using UTC arithmetic; epoch 2026-10-26. Do not use UTC midnight as the historical local instant. |
| [life.js L473–480, 691–719, 812, 877, 1092, 2169–2254](https://github.com/joshualparris/JoshMemory/blob/6d438b2d6c3a32755c590fd608bab13f8b2e8f48/repository-town/src/world/life.js#L691-L719) blob 2c97809422dd4be55672d31e07f305092ce9efad | Day 1 07:00, seed/RNG. tick increments minute, wraps at 1440 and runs newDay/hour work, jobs, needs, electrical, pub, trade, emergency, villagers, population and collisions. NewDay consumes RNG for procedural weather; weather affects solar yield and crop growth. Keep this RNG consumption unchanged in visual-only MVP; separate external visual state. Save snapshot includes seed and RNG state, civic, shops, population, villagers, trucks, parcels, events/stats, bookings; restore validates versions but not full engine state. |
| [townlife.js L625–632, 1062–1067, 1101–1153, 1190–1303](https://github.com/joshualparris/JoshMemory/blob/6d438b2d6c3a32755c590fd608bab13f8b2e8f48/repository-town/src/world/townlife.js#L1101-L1153) blob 406bd0f056bf6d6385d4dd820bd49f4b24070574 | Existing renderer advances life in <=0.5-minute steps from dt*speed/SEC_PER_MIN; auto-save every 10 real seconds, bell/horn scheduling. Existing solar, sky/lights, overcast enum, 1,500 random rain particles. rain visible indoors through window view too; visual randomness and dt-based motion not fully deterministic. Keep one sky/rain instance, add external state to this adapter rather than another renderer. |
| [main.js L1986–2020,2070–2115,2393–2400,2447–2453,2624–2630](https://github.com/joshualparris/JoshMemory/blob/6d438b2d6c3a32755c590fd608bab13f8b2e8f48/repository-town/src/main.js#L1986-L2020) blob e796364293e7d6ef61125551bf2a54fe228505c7 | requestAnimationFrame; real clock capped dt=.15, arcade/sleep early return; settings panel clears input but is not necessarily a world pause. townLife.update drives life, solar shadow and ambience consume weather after it. Test hooks advance life directly, set weather/speed. Time button jumps next part of day (index L76). Need all skip paths to notify scheduler, including sleep/special test methods. No proof of full rewind; never set negative dt. |
| [solar-position.js L6–27,31–65](https://github.com/joshualparris/JoshMemory/blob/6d438b2d6c3a32755c590fd608bab13f8b2e8f48/repository-town/src/world/solar-position.js#L6-L27) | Narromine solar site -32.232,148.239; +X east, -Z north. Approximate astronomy and NSW offset; offset function cannot distinguish repeated 02:xx. Keep astronomy, add explicit fold-aware adapter for replay (do not silently change current schedule). |
| [narromine-layout.js L25–31](https://github.com/joshualparris/JoshMemory/blob/6d438b2d6c3a32755c590fd608bab13f8b2e8f48/repository-town/src/world/narromine-layout.js#L25-L31) blob ec7fcf58cd05a8562b32a2e19164dd9c02376b31 | Authoritative equirectangular geoToWorld(lat,lon), offset, region. OSM data bbox [-32.25,-32.218] lat, [148.22,148.262] lon. Use transform, never duplicate anchor. |
| [index.html L113–128](https://github.com/joshualparris/JoshMemory/blob/6d438b2d6c3a32755c590fd608bab13f8b2e8f48/repository-town/src/index.html#L113-L128), [new-game.js L1–19](https://github.com/joshualparris/JoshMemory/blob/6d438b2d6c3a32755c590fd608bab13f8b2e8f48/repository-town/src/ui/new-game.js#L1-L19) | Settings dialog, explicit new game confirmation; clears progress keys, keeps prefs. Pinned dataset belongs to progress + explicit retained default for restart, settings toggle persists. Save wrappers and release transfer allowlist must be audited before migration. |
| household.js, sun-shadows.js, electrical-pilot.js, ui/ambience.js, traffic/pedestrians, flight, river, windows | Confirmed source modules/consumers or ownership candidates; not exhaustively traced. Phase 0 visual state does not modify household/electricity/farming/NPC/physics. Each additional causal consumer requires source trace and own acceptance; do not assume main source names for river while branch active. |

Dependency graph: main.frameStep -> townLife.update -> life.tick (civic logic/RNG) -> external timeline transition at authoritative before/after tick -> townLife sky/rain/solar + main shadow/ambience -> existing scene, windows/camera. Independent visual rendering uses pure state at simulation instant; network only updates validated chunk cache. Later optional life.environmentProvider reads already-loaded pure state at each tick; never async await inside simulation tick. Calendar adapter converts day/minute to UTC; game transform converts event coordinates; renderer never calls warehouse directly. Need full call-graph audit of time skip and save wrappers before modifying game; current source probe found key integration points, not every timer.

## 3. Live warehouse audit (read-only)

Existing database confirmed in the project identified in JoshHub PROJECT_STATE.md L632–635. Queried only schema metadata and aggregate public-environment rows, no secrets, customer data, personal GPS or raw private payloads. No DB changes. Tables observed: providers, collection_state, latest, stations, observations, obs_hourly/daily/monthly/weekly/yearly, raw_responses, climate_daily/monthly, request_log, usage_daily, settings. No dedicated event history or immutable replay manifest tables found in warehouse schema. Active cron warehouse-tick every minute, warehouse-rollup at :07 hourly, warehouse-retention 03:23 UTC daily. Active cron != successful every run; last payloads below prove collection occurred but not full continuous coverage.

| Provider | Enabled/paused | archive_allowed/store_raw | retention | interval | latest status, fetched UTC 5 Dec |
|---|---|---|---|---|---|
| bom | yes/no | true/false | 60d | 600s | OK 04:54 |
| waternsw | yes/no | true/false | 30d | 900s | OK 04:48 |
| livetraffic | yes/no | false/false | n/a | 300s | OK 04:58 |
| rfs | yes/no | false/false | n/a | 300s | OK 04:55 |
| nsw-air | yes/no | false/false | n/a | 3600s | STALE 04:54 |
| nsw-air-history | yes/no | false/false | n/a | 3600s | OK 04:43 |
| xweather-conditions | yes/no | false/false | n/a | 1800s | OK 04:39 |
| xweather-lightning | yes/no | false/false | n/a | 3600s nominal/adaptive | EMPTY 04:00; 0 strikes, 35 poll records |

Other observed provider statuses: era5-land-dubbo enabled/archive true latest null (climate_daily has rows), noaa-ghcnd-dubbo OK archive true, public-data:forecast OK latest only, public-data:air-model OK latest only, public-data:climate OK latest only, physical-data:airport OK latest only, public-data:solar PARTIAL, physical-data:solar PARTIAL, openuv OK latest only, openelectricity OK archive true (not proof of outage history), trains OK latest only, buses OK archive true (aggregate only per project), openaq EMPTY, waqi/weatherlink disabled. Existing live RFS/traffic status does not establish historical event archive.

Source evidence (JoshHub pinned commit): [schema](https://github.com/Parris-Tech-Services/JoshHub/blob/fc1f54043a2e0ae1346f750d6a7c157e1a882f5c/supabase/warehouse/001_schema.sql#L14-L85) blob b81c47d38332f7697a26c430b7cd625ce20f07d7; [collector L21–94](https://github.com/Parris-Tech-Services/JoshHub/blob/fc1f54043a2e0ae1346f750d6a7c157e1a882f5c/src/features/warehouse/collector.ts#L21-L94) blob ea81ccfc40e1506faa62025d3a393ff435df9867 uses claim_due, reserve, record_success and watermarks; [serve L8–49](https://github.com/Parris-Tech-Services/JoshHub/blob/fc1f54043a2e0ae1346f750d6a7c157e1a882f5c/src/features/warehouse/serve.ts#L8-L49) blob 701119a0f9fafc27ac4ab46aeb2bebde5bf51c91; [runners L216–241](https://github.com/Parris-Tech-Services/JoshHub/blob/fc1f54043a2e0ae1346f750d6a7c157e1a882f5c/src/features/warehouse/runners.ts#L216-L241) blob 1e0d65a6cdeea78208547ca59d6a80b92023fc89 returns rolling lightning payload only, no observation list; [lightning.ts L44–149](https://github.com/Parris-Tech-Services/JoshHub/blob/fc1f54043a2e0ae1346f750d6a7c157e1a882f5c/src/features/dubbo-iot/lightning.ts#L44-L149) blob 8df54d774e87bf92b88a05e6a3a8edd0fe518660 dedupes/caps rolling 3h; fallback key rounds coordinates to .001°, potentially merges strikes. Keep original source IDs, exact time/precision, event type, not rounded fallback as guaranteed unique.

Important route distinctions: [Dubbo history](https://github.com/Parris-Tech-Services/JoshHub/blob/fc1f54043a2e0ae1346f750d6a7c157e1a882f5c/src/app/api/monitoring/dubbo-iot/history/route.ts#L9-L38) blob f70468e2bc0953ed520dcc2f10735c50c3b29eda is specifically NSW air history, station 9830 and selected PM fields, 1h/24h/7d/30d only. [generic warehouse history](https://github.com/Parris-Tech-Services/JoshHub/blob/fc1f54043a2e0ae1346f750d6a7c157e1a882f5c/src/app/api/warehouse/history/route.ts#L36-L86) blob 4146bb0a47bd2f4a83a5042724f5440ff4400506 accepts provider/station/parameter/range, archive_allowed, raw/hourly/daily depending on range; 5000-point cap and inclusive between boundaries. It is useful for coverage but not immutable reproducible exact-time events. [latest](https://github.com/Parris-Tech-Services/JoshHub/blob/fc1f54043a2e0ae1346f750d6a7c157e1a882f5c/src/app/api/warehouse/latest/route.ts#L23-L49) blob 142261cc959b652b7d9ad15e5642d1b2d5e655e1 screens licence text; replay must have strict field/source allowlist and explicit export rights, not regex alone. [lightning route](https://github.com/Parris-Tech-Services/JoshHub/blob/fc1f54043a2e0ae1346f750d6a7c157e1a882f5c/src/app/api/monitoring/dubbo-iot/lightning/route.ts#L9-L32) blob 47990b81d50e153c0ca9c36c1a1b6362754c2fb0 returns latest/cached strikes, status/stale/summary; no history. Earlier project evidence 4 Dec records 315 regional genuine detections in one response, not an archive. This session direct public URL checks could not retrieve JSON (web fetch unavailable; container DNS also unavailable for external model request); DB audit is independent of production CORS/HTTP verification. No claim current deployed SHA/API cross-origin works.

## 4. Real coverage audit: Day 1–40 (local 26 Oct–4 Dec inclusive)

UTC half-open window [2026-10-25T13:00:00Z,2026-12-04T13:00:00Z), 40 dates, all AEDT. Counts are row counts, not unique events, measured vs model separated. Heatmap one character per civil date; F=24 distinct UTC hour buckets with readings (regional F can combine stations, NOT proof of full station completeness), H=12–23, p=1–11, .=no rows, N=null-only, ?=no archive/access/coverage proof. Daily series use D instead of F/p. Climate date column is dataset daily date, not asserted local timestamp. No source payload copied, no private sensor IDs.

| Series | Rows | Days | Heatmap (40 chars) |
|---|---:|---:|---|
| Regional BOM temp |776|4|....................................pFFF|
| Regional BOM humidity |776|4|....................................pFFF|
| Regional BOM MSLP |767|4|....................................pFFF|
| Regional BOM wind speed |775|4|....................................pFFF|
| Regional BOM rain since 9am |751|4|....................................pFFF|
| Regional WaterNSW stage |4038|8|................................pFFFFFFF|
| Dubbo AWS bom-95719 temp |192|4|....................................pFFF|
| Dubbo AWS humidity |192|4|....................................pFFF|
| Dubbo AWS MSLP |192|4|....................................pFFF|
| Dubbo AWS wind speed |192|4|....................................pFFF|
| Dubbo AWS rain since 9am |192|4|....................................pFFF|
| Narromine candidate waternsw-421006 stage |173|8|................................pFFFFFFH|
| NOAA GHCND ASN00065070 daily max |25|25|DDDDDDDDDDDDDDDDDDDDDDDDD...............|
| NOAA GHCND daily min |25|25|DDDDDDDDDDDDDDDDDDDDDDDDD...............|
| NOAA GHCND daily rain |25|25|DDDDDDDDDDDDDDDDDDDDDDDDD...............|
| ERA5-Land dubbo-0.1deg daily mean/rain |33 each|33|DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD.......|
| Narromine-specific hourly clouds |not established|unknown|????????????????????????????????????????|
| Point lightning archive |not established|unknown|????????????????????????????????????????|
| Historical warnings/closure geometries |not established|unknown|????????????????????????????????????????|

Dubbo AWS first raw 1 Dec 03:00Z = 14:00 AEDT, last 4 Dec 12:30Z = 23:30 AEDT; gauge first 27 Nov 02:00Z = 13:00 AEDT, last 4 Dec 12:00Z = 23:00 AEDT, latter H because missing hourly buckets. 960 AWS records total across five fields. ERA5-Land dates 26 Oct–27 Nov, 33 nonnull t_mean and rain_mm; NOAA 25 daily rows/field local-day aggregation (verify source-defined daily observation window before using). No metadata rows returned for regional station bbox in warehouse.stations query, yet station IDs exist in observations; fix catalogue mapping separately, do not infer coordinates from ID alone. BOM official Narromine observations page points to Dubbo; official metadata identifies Dubbo Airport AWS 065070/WMO 95719, -32.2206,148.5753. Game solar site ~31.7km west; not on-site Narromine observation. Station identity for gauge 421006 cited by existing river work; confirm via official WaterNSW gauge registry before linking. Coverage sample reproducible by provider, station_id, parameter, timestamp, kind primary key (no invented sample values). Retention risk: 30d river and 60d BOM raw may roll away; immutable permitted daily chunks must be materialized before expiry.

Reproduce aggregate SQL (run on existing environmental schema, read-only; no account/project IDs in public docs):
```sql
WITH d AS (
 SELECT generate_series(date '2026-10-26',date '2026-12-04',interval '1 day')::date AS dt
), x AS (
 SELECT provider_id,station_id,parameter,kind::text,
 (observed_at AT TIME ZONE 'Australia/Sydney')::date AS dt,
 count(*) n, count(value) nv,
 count(DISTINCT date_trunc('hour',observed_at)) FILTER(WHERE value IS NOT NULL) h
 FROM warehouse.observations
 WHERE observed_at >= '2026-10-25 13:00Z'
 AND observed_at < '2026-12-04 13:00Z'
 AND (station_id IN ('bom-95719','waternsw-421006')
      OR provider_id='noaa-ghcnd-dubbo')
 GROUP BY 1,2,3,4,5
), k AS (SELECT DISTINCT provider_id,station_id,parameter,kind FROM x)
SELECT k.*,sum(coalesce(x.n,0)) rows,count(x.dt) days,
 string_agg(CASE WHEN x.dt IS NULL THEN '.' WHEN x.h=0 THEN 'N'
 WHEN x.h>=24 THEN 'F' WHEN x.h>=12 THEN 'H' ELSE 'p' END,'' ORDER BY d.dt) heat
FROM k CROSS JOIN d LEFT JOIN x ON x.provider_id=k.provider_id
 AND x.station_id=k.station_id AND x.parameter=k.parameter AND x.kind=k.kind AND x.dt=d.dt
GROUP BY 1,2,3,4 ORDER BY 1,2,3;
SELECT dataset,location,count(*) n,min(day),max(day),count(t_mean),count(rain_mm)
FROM warehouse.climate_daily WHERE day BETWEEN '2026-10-26' AND '2026-12-04' GROUP BY 1,2;
SELECT fetched_at,status,jsonb_array_length(payload->'strikes') cached_strikes,
 jsonb_array_length(payload->'polls') cached_polls FROM warehouse.latest
 WHERE provider_id='xweather-lightning';
```

## 5. Source/rights and acquisition strategy

| Source & public evidence | Resolution/access and rights | Action / remaining proof |
|---|---|---|
| [Open-Meteo Historical Weather](https://open-meteo.com/en/docs/historical-weather-api) | ERA5 0.25°/~25km hourly, ERA5-Land 0.1°/~11km subset, IFS 9km model; lag/variables differ, cloud layer not available for every model. [CC BY 4.0 data and noncommercial free API](https://open-meteo.com/), free 10k/day per provider documentation, commercial API access separate. | P0 choose explicit model, no best-match switch hidden, sample Narromine -32.232/148.239; hourly fields temp/humidity/dewpoint/pressure/cover layers/wind direction/gusts/precip/radiation; check actual units/time support/lag. Weather code calculated/modelled, not observed lightning. |
| [Historical Forecast](https://open-meteo.com/en/docs/historical-forecast-api), [Previous Runs](https://open-meteo.com/en/docs/previous-runs-api), [Single Runs](https://open-meteo.com/en/docs/single-runs-api) | Stitched early forecast hours vs fixed lead time vs individual run. Forecast as issued not reanalysis. | recent lag fallback: pinned model/run, issueTime and validTime; no future knowledge in as-known-then alerts. |
| [BOM observations Narromine](https://www.bom.gov.au/places/nsw/narromine/observations/dubbo/), [Climate Data Online](https://www.bom.gov.au/climate/data/), [station directory](https://www.bom.gov.au/climate/data/stations/index.shtml), [data services](https://www.bom.gov.au/resources/data-services) | daily/monthly publicly accessible; hourly/other products may require request/terms; warehouse currently CC BY label. | compare Dubbo AWS data and Narromine historic rainfall station(s) by official directory; confirm exact product-specific reuse conditions; no interpolation from daily rain as observed hourly. |
| [Himawari daytime cloud mask TERN](https://portal.tern.org.au/metadata/TERN/43e8e458-ea91-478d-9539-ef4d4645af76) | catalogued daytime mask, Himawari 10-min scan, CC BY 4.0 derivative collection, NCI access via authors. Actual Oct–Dec 2026 product coverage and raw redistribution not proven. | P2 investigate access, grid, calibration/scan times, parallax and cloud-top height; cloud mask not exact 3D clouds. [BOM data services](https://www.bom.gov.au/resources/data-services) radar/satellite archive products may require licence/fees. Do not republish radar tiles without rights. |
| [Xweather lightning docs](https://www.xweather.com/docs/weather-api/endpoints/lightning), [endpoint entitlement](https://www.xweather.com/docs/weather-api/endpoints), [terms](https://www.xweather.com/terms-of-use) | archive 2016 onward documented; >5min requires Enterprise add-on. Existing free 15k shared pool, 10/call; 11k lightning monthly, 400 daily, latest only, store_raw false, archive_allowed false. 250 result cap. | P0 request entitlement/rights confirmation only, do not spend or enable archive without permission. 5min continuous = 288 calls/day=2,880 tokens/day, 89,280 per 31d; free allocation 1,100 calls before reserve -> ~5,500 minutes (~3.82d) nominal windows/month at best, or hourly 744 calls and ~8.33% temporal sampling if evenly spaced. Adaptive storms can improve sampled windows but not guarantee. 400 daily cap =40 polls before reserve. Handle saturated 250 results, dedupe ID collision, no-strike vs unknown gaps. |
| Blitzortung public map [compendium](https://www.blitzortung.org/en/compendium.php) | research/participant data access restrictions; no authorised historical feed established | Do not scrape maps, reverse engineer restricted feeds or store unauthorised data. Investigate permitted project access or official public research summaries; no location/time substitute from forecast. |
| [TfNSW historical traffic API](https://opendata.transport.nsw.gov.au/dataset/historical-traffic-api) / [Data NSW](https://www.data.nsw.gov.au/data/en/dataset/2-historical-traffic-api) | Last three months, catalogue CC BY; access/auth and specific response history/geometry to verify. | Urgent backfill from Day1 before rolling window expires; official historical search as fallback. Match actual affected segment and revision; current livetraffic archive=false, do not silently flip flag. |
| [NSW RFS RSS/CAP](https://www.rfs.nsw.gov.au/news-and-media/stay-up-to-date/feeds), [current incidents](https://data.nsw.gov.au/data/en/dataset/nsw-rural-fire-service-current-incidents-feed) | CC BY 4.0 except noted material; CAP warnings and polygons when issued; incident geometry update time may differ. | Preserve exact original warning text/reference/issue/effective/expires/cancel, historic badge. Historical archive access not proven; forward collect only after terms review and approved provider config. |
| BOM severe warnings/SES | official links and CAP/geometry access to verify; no current entitlement proof | link-only until authorised. No estimated warning polygons. |
| [WaterInsights](https://www.waternsw.com.au/water-services/water-data/water-insights) | river levels/flow, gauge rainfall; source registry currently archive true 30d and attribution required; product terms may restrict automated redistribution | Use source-specific rights review; stage observation not water depth, no inundation from gauge alone; datum/rating curve needed. |
| [NSW Air API](https://www.airquality.nsw.gov.au/air-quality-data-services/air-quality-api), [data download](https://www.airquality.nsw.gov.au/air-quality-data-services/data-download-facility) | current hourly + historical downloads, station data; existing nsw-air-history latest payload separate from generic observations | sample station 9830 and date window, verify identity, units and gaps; existing status STALE/OK not full coverage. |
| [CAMS reanalysis](https://atmosphere.copernicus.eu/configuration-global-reanalysis) | assimilated atmospheric model, not street-level measured smoke; live CAMS addition pending #104 | P2 use optical properties with provenance, no invented smoke cause. |
| Outages: Essential Energy, utility/council and telco sources; solar and aviation | existing warehouse sources/official links, specific historical rights/location unknown | advisory/link-out until confirmed; no account/customer/household data; existing source status not actual outage footprints. |

Attempted external HTTP sample via web (inaccessible) and container requests (DNS failure). No live Open-Meteo sample acquired; endpoint request below is reproducible proposal, not measured result. Request UTC data to avoid ambiguous local hours, include preceding/following UTC day then trim using local day bounds:
```sh
curl --fail --get 'https://archive-api.open-meteo.com/v1/archive' \
 --data-urlencode 'latitude=-32.232' --data-urlencode 'longitude=148.239' \
 --data-urlencode 'start_date=2026-10-25' --data-urlencode 'end_date=2026-12-05' \
 --data-urlencode 'timezone=GMT' --data-urlencode 'models=era5' \
 --data-urlencode 'hourly=temperature_2m,relative_humidity_2m,dew_point_2m,pressure_msl,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,shortwave_radiation' \
 --data-urlencode 'wind_speed_unit=ms'
```
First try Day1 two UTC days, validate variables, model support, returned grid lat/lon/elevation and units; only then bounded range, using existing warehouse provider reservation and idempotent backfill. Do not use same daily row as hourly model. Persist request fingerprint, upstream dataset/model revision/issue time, lat/lon, resolution, value/unit, missing flags and retrieval time. If ERA5 lag, choose separately labelled historical-forecast model; pin version, publish corrections as new manifest. No permanent duplicate collector.

## 6. ADR-001: time-sampler + point/interval log, not full rollback

| Alternative | Strength | Failure/cost | Decision |
|---|---|---|---|
| Periodic whole-world snapshots | quick seek | expensive storage, misses point events, snapshot may omit engine side effects | not first release |
| Event sourcing all game/player inputs | precise history and branches if deterministic | requires every input/async effect, fixed tick, RNG and serialization | later |
| Fixed tick lockstep for whole game | reproducibility | existing dt render/physics/NPC variation; rewrite risk | only new pure layer initially |
| Snapshot interpolation | smooth visuals | not event correctness; cannot interpolate warnings or rain accumulation blindly | visual continuous fields only |
| Pure time sample + immutable point/interval log + derived checkpoints | random-access weather, small storage, deterministic triggers, independent renderer | cannot undo arbitrary civic outcomes | ACCEPT, env-only rewind first |

State stores simulation UTC instant + dataset ID/hash + mode, cursor/active intervals derivable; gameplay side effects disabled in MVP. Rendering uses seed/hash from datasetId, eventId, region cell and stable algorithm version, never shared life.rand. For full rewind: fixed simulation tick independent of FPS, record player inputs/actions, async outcome IDs, player transform/collision/vehicle/aircraft/rail holds, NPC path/poses, economy/quest/utility/player inventories, all save wrappers, RNG streams, external event versions. Existing snapshot includes many civic fields but not complete browser physics/render/transient state; rail fault explicitly runtime-only in constructor. Replay commands from checkpoint to target without network/audio/payment or external side effects, compare hashes, then branch timeline on new input; preserve original branch until user chooses. Full-town rewind blocked until independent deterministic audit.

### Clock proof and DST
NSW [official daylight saving](https://www.nsw.gov.au/about-nsw/daylight-saving): 4 Oct 2026 forward 02:00 -> 03:00; 4 Apr 2027 back 03:00 -> 02:00. Legacy game uses 1,440 minutes every day, so naive conversion around transition can go backwards/skip. Choose phased adapter:
- For dates without DST transition, derive civil date from townDate(day), compute UTC from explicit zone/offset (no device timezone, no Date.now).
- On DST transition when legacy clock unchanged, environment-only preview can represent both fold instants explicitly; gameplay calendar remains 1440-minute, choose earlier fold for legacy save and disclose inaccessible second hour, never run scheduler backwards on spring gap. Better for full fidelity before crossing: add monotonic UTC elapsed simulation clock and derive civil labels with explicit fold, preserve schedules by hour transitions (run daily/hourly job policy exactly once per intended local occurrence, test both folds). This is a real game change requiring save migration, not silently patched. For first historical MVP current 40 dates do not cross DST.
- Reject nonexistent civil 02:xx spring; explicit skip to 03:00. Fall requires fold=0 or 1, legacy defaults earlier with visible migration note. Persist offset/UTC instant. Future local policy changes require versioned timezone rules/manifest. Day boundaries are 23/25 actual hours on transition; chunk start/end from IANA zone, not +24h.
- Day1 start 07:00 -> 25 Oct 20:00Z; midnight -> 25 Oct 13:00Z. Events 00:00–07:00 are in archive and available to preview but not replayed as player saw them on spawn. On restart derive active intervals/wetness from earlier data, never emit catch-up flashes for pre-spawn events.

Computed timestamp vectors (arithmetic with explicit offsets; these are test expectations, not runtime integration tests):
```json
[
  {
    "localDate": "2026-10-26",
    "day": 1,
    "minute": 0,
    "offsetHours": 11,
    "utc": "2026-10-25T13:00:00.000Z"
  },
  {
    "localDate": "2026-10-26",
    "day": 1,
    "minute": 420,
    "offsetHours": 11,
    "utc": "2026-10-25T20:00:00.000Z"
  },
  {
    "localDate": "2026-12-04",
    "day": 40,
    "minute": 960,
    "offsetHours": 11,
    "utc": "2026-12-04T05:00:00.000Z"
  },
  {
    "localDate": "2026-12-05",
    "day": 41,
    "minute": 0,
    "offsetHours": 11,
    "utc": "2026-12-04T13:00:00.000Z"
  },
  {
    "localDate": "2027-04-04",
    "day": 161,
    "minute": 150,
    "offsetHours": 11,
    "utc": "2027-04-03T15:30:00.000Z"
  },
  {
    "localDate": "2027-04-04",
    "day": 161,
    "minute": 150,
    "offsetHours": 10,
    "utc": "2027-04-03T16:30:00.000Z"
  },
  {
    "localDate": "2027-10-03",
    "day": 343,
    "minute": 119,
    "offsetHours": 10,
    "utc": "2027-10-02T15:59:00.000Z"
  },
  {
    "localDate": "2027-10-03",
    "day": 343,
    "minute": 180,
    "offsetHours": 11,
    "utc": "2027-10-02T16:00:00.000Z"
  },
  {
    "localDate": "2028-02-29",
    "day": 492,
    "minute": 720,
    "offsetHours": 11,
    "utc": "2028-02-29T01:00:00.000Z"
  }
]
```

Scheduler reference pseudocode:
```text
onTick(oldUtc, newUtc, manifest, generation):
  assert newUtc >= oldUtc
  if newUtc == oldUtc: return previous frame (no emissions)
  require validated chunks covering [oldUtc,newUtc] or explicit missing
  points = sorted events where oldUtc < occurredAt <= newUtc
  for each event sorted (occurredAt, sourceId, eventId, revision):
      if !seen_in_this_forward_pass(event) and allowed and within coverage:
          if normal speed and near region: enqueue visual/audio effect
          else record crossing in log; aggregate skipped audiovisual events
  active = intervals with validFrom <= newUtc < validTo,
           revision chosen by issuedAt <= knowledgeCutoff if as-known-then
  continuous = sample(newUtc, regionCell, pinnedVersion)
  return immutable derived state
onSeek(target): increment generation; abort in-flight requests; cancel pending audio;
  rebuild active intervals and continuous state at target;
  cursor = upperBound(pointTimes, target);
  clear forward-pass dedupe; do not emit old transient events;
  use same dataset and seeded phase.
```
Events at day boundary belong to next chunk; interval context carried into later chunks; endpoint idempotent. Pause = identical clock, no effects; weather shader uses simulation absolute time, not frame wall time. Advance after seek crosses again intentionally. If chunk unavailable while progressing, no fictitious events and no belated blast; log missing window. Strict replay option pauses at unavailable boundary, default labelled fallback. A late response must match generation/dataset/date before applying.

## 7. Geo, weather and surface engineering

Source map OSM bbox is not full regional extent; suggested initial region bbox EPSG:4326 [148.22,-32.25,148.262,-32.218] with an explicitly separate regional context buffer (e.g. 30km, proposed not measured). Use geoToWorld(lat,lon), GeoJSON [lon,lat], validate region and finite values. Reference checks: offset difference for +0.001° lon near -32.24° ≈ +94m X; +0.001° lat ≈ -111.2m Z; actual absolute x/z from existing transform (do not create parallel offsets). Test existing Post Office control -32.231961,148.239304 from narromine-post-office.js and solar site; assert inverse within 1m against existing local affine transform, orientation checks, out-of-region alert uses distance/bearing only. Use existing ground elevation/collider query; strike location uncertainty render optional radius, do not assume on a building or person. GeoJSON Polygon/MultiPolygon and LineString validate rings, lengths, bounded vertices, clipping in regional coordinates; no fake polygons from warning names.

Continuous mapping proposed calibration, not measured accuracy:
- cloud fraction normalize percent/100, clamp physical range only on valid input (invalid value reject, null unknown). Total cover and layered cover overlap, do NOT sum layers. Use low/mid/high layered billboard/impostor or shader noise initially; procedural 3D fields seeded by geographic cells, absolute phase offset with wind integration over piecewise model intervals. Local station cover is hemispheric fraction not exact cloud position. Optional high tier ray-marched volumetrics only after GPU profiling; shader uniform rather than per-frame rebuild. Model cloud base via LCL proxy from temp-dewpoint only if needed, marked estimated, never observed height.
- preserve sun/shadow existing solar direction. Map overcast to diffuse/direct lighting conservatively, respect night and solar elevation, no extra sky renderer. Existing weather enum controls household/economy; visual adapter translates to weather state without changing it until approved causal slice. Indoor windows use same sky and environment.
- wind meteorological FROM bearing θ: world velocity x=-s sinθ, z=+s cosθ; north wind flows +Z, east flows -X. Interpolate unit vectors or shortest angle with calm undefined; no 350→10 via 180. Winds aloft differ from ground. Wind-driven rain tilt optional.
- precipitation interval ending at validAt: rate=amountMm/(durationHours); treat as interval-constant or distribute using documented model; conserve integral; cumulative rain since 9am resets according to source observation convention, subtract only within same verified accumulation period; no negative rain at reset. Road wetness recurrence w'=clamp(w + k_r*rate*dt - k_d*evap*dt,0,1); derive by replay from checkpoint/lookback. Coefficients artistic calibration not meteorological claims. For MVP rain effect density monotonic with rate, cap 1500 pooled particles initially (existing count), seeded positions and time; no unsupported drizzle floor. Fog from visibility, e.g. exp extinction -ln(.05)/visibility (model approximation); cap rendered fog range, null stays unknown; AQI is not visibility or smoke attribution. Thunder sound delay distance/343m/s approximately, 1km ~2.9s real-equivalent simulated time; 1x town clock compressed (~3 real sec/town minute), design separate cinematic playback to preserve comfortable audible delay and captions, cancel on seek/pause; do not promise acoustic fidelity at fast forward. Lightning CG vs IC/unknown, seeded bolt path NOT measured channel, no ground bolt for unknown/IC, distant illumination only, no collision/damage.
- Performance: no dynamic geometry per frame beyond pooled particles and uniform updates; dispose on toggle/off/world exit; mobile low tier cloud layers, low draw calls, no shadows for clouds initially, optional high tier; use existing adaptation. Need actual fps/memory/net benchmarking on existing QA poses, not extrapolation from desktop games.

## 8. UX and causal behavior

Desktop wireframe (existing settings panel, no new menu):
```
Settings > World / Environment
 [ ] DubboIOT Mode             [Historical replay ▼]
 Dataset: Narromine 2026-10-26 … [Details] [Download days]
 [ ] Gameplay weather effects (off until separately released)
 [x] Disable lightning flashes  Thunder [0 ... 100]  [x] captions
 ---- Coverage ---- temperature modelled | strikes unavailable | last sync
 [Close]
 HUD: Day 40 · Fri 4 Dec 15:55 AEDT · HISTORICAL
     🌧 reconstructed sky | 2 alerts [source details]
 Timeline [pause] [seek preview] [resume] [speed] [reset preview]
```
Mobile: keep compact HUD one badge + date; touch settings bottom sheet/single column, scrollable; source detail opens accessible panel; no accidental drag of driving controls. Button focus visible, keyboard/touch, 44px targets, screen-reader status with throttled announcements, captions, no flashes by default proposed; respect prefers-reduced-motion. Historical warning labels: 'Historical replay — not current safety information'; separate official links. Live Now separate session, time shown in live clock vs game date; no mutation of historical save. Offline cached date available or explicit missing, no stealth weather switch.

Causal expansion (all off by default and separately gated):
| input | first output | later fictional effects / gate |
|---|---|---|
| measured/model rain | particles, wet roads | calibrated grip and headlights; driving regression; no sudden loss of control |
| temperature/wind | HUD, vegetation | bounded HVAC/heat shelter/farm growth; preserve schedules and no penalty surprise |
| gauge stage/flow | graph/dated water level | existing river only after datum, cross-section/elevation and owner merge; no flood outline without actual extent |
| RFS warning/incident | sourced interval/polygon | optional ambient haze only with evidence; not a spread simulator |
| road closure | sourced point/segment and timeline | graph reroute after validated segment mapping, no fabricated barriers |
| public outages | advisory | map only known public areas; optional fictional utility graph; no actual household/customer identity |
| AQI/haze | source/quality + atmospheric effect | compare station/model; no health advice or causal smoke claim |
| transit/rail/aviation | scheduled vs observed markers/conditions | preserve base schedules; no real passenger identity or real aviation use |
| radio | captioned historic source announcement | no fabricated public announcer/official dispatch; use existing audio stack |

## 9. Cross-repo contract and implementation sequence

Schema and fixture alongside this dossier are proposed v1 research artifacts; not API code. Producer authoritative contract to be linked in JoshHub handoff; consumer must validate. Paths proposed under existing gateway: GET /api/monitoring/dubbo-iot/replay/v1/manifest?region=narromine (latest manifest pointer, short cache); GET /api/monitoring/dubbo-iot/replay/v1/datasets/{datasetId}/manifest and /days/{YYYY-MM-DD} (immutable bytes). Manifest carries schemaVersion, datasetId, algorithmVersion, createdAt, regionId/bbox, local zone, day bounds, source rights/attribution, per-field/source coverage, chunks sha256 byte lengths; SHA-256 computed over exact served UTF-8 representation (not parsed/reserialized object); pointer/manifest digest pinned in save. Day chunk uses half-open UTC start/end; observation validAt for continuous, accumulation interval optional; points occurredAt; revision/issue/effective/expiry/cancel for interval alerts, source id and uncertainty. Source rights entry must be explicit archive + redistribution for public, fixture class never published as observed. Reject unknown schemas, NaN/Inf, reversed coordinates, invalid bounds and timestamps without offset, unknown source/unit, >configured bytes/counts/vertex limit, inconsistent null/quality, untrusted markup. Semantic validation beyond JSON Schema needed (cross-field date/order/geometry/hash/rights constraints).
- Warehouse existing observations for continuous measured data; add explicit model provider and metadata/issue time only if audit confirms not represented. Existing latest and rollups inadequate for stable point/interval log. Proposed additive private tables: replay_event_version(source_id,event_id,revision,occurred_at,valid_from,valid_to,issued_at,ingested_at,kind,geometry,quality,attribution_ref,payload_hash) PK(source_id,event_id,revision), indexes by occurred_at/valid_from; replay_coverage(source_id,region_id,variable,start_utc,end_utc,status,count,notes), replay_manifest(dataset_id,manifest_sha,created_at,body,status), replay_chunk(dataset_id,local_date,sha256,bytes,object_ref) PK(dataset_id,local_date). These are DDL design only, not migration. Reuse existing schema/metadata where possible; use least privilege, private role, no public table grant, no raw restricted data. Publish safe generated chunks via existing JoshHub endpoint/storage, not new project. Transactionally mark complete only after chunk validation and digest check. Corrected data writes new revision/manifest, never overwrites.
- Collector uses reserve() before upstream, bounded requests, watermark and resumable backfill, no polling from browser. Archive forward after explicit rights gates, preserve coverage windows incl zero vs unknown, handle caps and failures. Use read-only allowlist for export. Source registry archive flag alone does not grant redistribution. Status/coverage endpoint returns metadata even if a source can't be exposed. CORS exact existing canonical game origins verified by actual hosting manifest; handle OPTIONS and Vary: Origin; CORS not authentication. No keys/private GPS, no arbitrary provider URLs, no direct database. Rate limit and bounded public requests. file:// offline release uses bundled/explicit user import, not permissive null-origin access.
- HTTP 200 verified day including explicit missing fields, 304 ETag, 400 invalid date/id, 404 unknown dataset/day (not zero), 410 retired dataset with migration guidance, 429 retry-after, 503 unavailable; immutable only when rights allow. Cache manifest pointer 60s proposed, versioned chunks immutable long TTL; retain old pinned datasets within rights, otherwise explicit unavailability. LRU default 7 days/8 MiB compressed/uncompressed policy, proposed hard 1 MiB uncompressed chunk, 25k events and bounded polygons; tune after real data samples. Split busy chunks by hour with explicit manifest index, don't silently truncate. Cancel fetch by generation/AbortController and avoid stale response apply.
- Sequence: game settings -> manifest -> verify digest and source rights -> fetch target + neighbors -> validate/hash -> sampler -> world adapter; collector -> warehouse -> exporter -> immutable chunks -> manifest pointer. Offline uses same bytes and hash.
- Deployment: producer staging on existing JoshHub -> verify authorized real data, CORS, data quality and cache -> consumer staging on existing town host -> browser save/offline/replay -> merge dependency order through gates -> production exact source and release fingerprint verify. Rollback consumer toggle off/new release first, leave compatible data read route; rollback pointer to known-good manifest, never mutate pinned bytes. No forced DB rollback/delete data. Preserve privacy gate and existing generated host rules.

## 10. File-level work plan, tests and operations

Producer (JoshHub): RT-DIOT-006/007 evidence read queries; 011–020 new source adapter in existing src/features/warehouse/runners.ts only when approved, small dedicated module replay-normalise.ts and backfill script following existing ERA5/NOAA scripts, no duplicate weather collector. 021–024 proposed src/features/warehouse/replay/{types,export,serve,coverage}.ts + migration under existing supabase/warehouse after latest migration inventory; new route in src/app/api/monitoring/dubbo-iot/replay/v1; tests using existing Vitest conventions. Cross-check open #104 and current backlog items 13,18,29,32,33,35,36,38,62,63,65,66 and history tasks. Owner: JoshHub data agent; no edit in this research. Consumer: 025–038 src/world/dubboiot-clock.js, timeline.js, contract.js, cache.js as pure modules; 039–043 src/ui/dubboiot-settings.js and minimal index/main hooks; 044–058 existing townlife.js and sun-shadows/ambience adapters; separate environmental effect module, no new render engine; 059–075 optional source-specific integrations under existing owners. Owner: Town simulation agent; coordinate main.js shared. Stable task acceptance still unchecked until specific evidence.

Test matrix (explicit fixtures vs real):
| Gate | Tests and pass criteria |
|---|---|
| schema | required keys, type/value/null, unsupported source/units/revision, longitude-latitude swap, invalid range, unknown enum, invalid time/interval, oversized geometry, fixture exclusion; verify schema plus semantic checks |
| clocks | epoch 07:00, midnight, 2027 fold/gap, leap day, different device TZ, timezone offset saved, 23/25h chunk, pre-spawn state, no negative tick |
| timeline | same timestamp stable order, boundary event once, fast-forward across 100 events logs all but bounded flash, pause/resume zero duplicates, seek backwards rebuild, interval cancellation/revision and as-known-at, no late response after mode change |
| values | interpolation gap max, wind 350→10, calm, rainfall accumulation conservation and 9am reset, no null=zero; outside region no fake bolt |
| determinism | canonical sorted state hash, repeated restart, seek and reload, 30/60/120fps and irregular frame updates; compare state, event log and seeded effect phase, not pixel-perfect GPU |
| storage/network | 304/404/410/429/503, corrupted chunk, offline cache, eviction, request generation, no data export without allowlist, CORS, browser storage migration/blocked storage, old saves and export |
| browser | actual desktop/touch toggle, historical/live badge, no flashes, caption, pause/seek preview, drive/walk/fly/interior/window, settings and game restart; test actual rendered scene, not merely hook |
| regression | mode off existing save and clock, deterministic town economy/NPC/vehicles/farm/rail, no duplicate sky, utility graph unchanged in MVP, existing tests, build/privacy |
| release | exact producer+consumer commits, staging HTTP/CORS/license and real record placement/time, production alias and release.json, accessibility and physical handset separately if available |

Baseline performance budget **proposed**, not measured: new effects <2ms CPU/frame desktop and <4ms mobile on agreed reference device, no more than 10% regression in 1% low FPS, bounded draw calls and cache. Current rain pool 1500. Synthetic fixture byte measurement separate from actual real chunks; actual network/chunk/event/geometry size benchmark blocked by unavailable upstream real sample and absent archive. Measure p50/p95 compressed/uncompressed day bytes from representative 7 calm/7 storm days, max event count/polygon vertices, memory before/after 100 seeks, 30 min soak, draw calls/triangles and FPS p95/1% lows at fixed street/driver/air/indoor poses. Use existing performance QA route and target Android 390x844, desktop 1280x800, physical device if accessible. No benchmark results invented.

Commands for next implementer, after latest repo checks/claims: from repository-town run npm run check; node tools/build.mjs; node tools/check_privacy.mjs; node tests/town-simulation.mjs; node tests/life.mjs; npm run test:browser (confirm scripts/current browser installs); add focused unit/browser replay suites and actual release build npm run build:release. From JoshHub inspect package.json and run its lint/typecheck/test/build scripts + new replay tests; do not trigger expensive CI unnecessarily, use authorised self-hosted runner if available. Review actual latest source/permissions before applying migrations or deployment. No game or producer runtime tests run for this research-only change.

Ops: track latest successful observation, data age, coverage percent per source/day, poll success/limit/cap, event count, missing windows, archive lag, manifest digest, cache hit/miss/corruption, response sizes, quota burn and licence status; fail closed on rights expiry. Never equate provider OK with region completeness. Review source terms at activation and periodic expiry. Redact credentials, no personal identifiers in logs, restrict private schema. Warn on high burn and 30/60-day raw retention; export permitted chunks before expiry, alert if pinned dataset becoming unavailable. No paid plan or direct browser credentials. Risk register: R1 historical lightning rights/coverage high -> omit exact events, archive permission; R2 DST high -> fold/gap contract and separate full clock migration; R3 source correction/version drift high -> immutable pin; R4 privacy/licensing high -> allowlist review; R5 world rollback high -> env-only preview; R6 mobile perf medium -> pooled low tier; R7 concurrent agents high -> small PRs/claim; R8 region source mismatch high -> grid/station provenance; R9 late data/duplicate flashes -> cursor/generation; R10 missing alerts -> explicit unknown/link; R11 retention -> materialize permitted records; R12 live/historic contamination -> separate session/cache.

## 11. Roadmap evidence and handoff
- 002/003/004/005 partial source audit, exact key lines and save constraints; exhaustive timers/weather/flight/river/source call graph still needed.
- 006/007 partial verified DB schema/active schedule, source-specific aggregate coverage and latest lightning count; not every provider or region-day coverage known.
- 008 comparative documentation reviewed; no independent game playtest, no full open-source implementation/licence audit or code reuse.
- 009/010/021/025/026/027/029/030/035/037/039–043/076–084 proposed contract, ADR, vectors, test plan, wireframes, release and risk plan only. No runtime task marked done.
- 012/013/014/016/017/018: candidate sources, real station and data rights gap, reproducible request; external sample retrieval blocked by current tool/network, no hourly backfill or licence activation. Exact historic lightning unavailable under current entitlement. Official TfNSW 3-month history is viable candidate, access not yet tested.
- 001 coordination read; no runtime claim. Previous documentation PR #666 open at start, extend same branch to keep review consolidated. Cross-repo handoff uses separate docs-only branch. No shared coordination file edits or production changes; research scope released. Before implementation, make precise claims on canonical boards as required.
- Next implementer: verify current branches and source, run public data samples from authorized network, inventory station catalogue and coverage, rights gate, implement one real Day1 weather chunk and pure replay test first. Explicit fixture strikes permitted in development only; do not label them real. Compare exact source records and game clock before deployment.
- Research is PARTIALLY COMPLETE against the exhaustive prompt: direct coverage and key interfaces verified, ADR/spec/wireframe/test design delivered; production endpoints, independent upstream sample, real archive licensing, exhaustive code/third-party audit, full performance and browser tests are not completed. No source implementation, data mutation or deployed feature claimed.

### Research artifact verification and linked producer PR

- [Synthetic manifest fixture](DUBBOIOT_REPLAY_V1.manifest.fixture.json) describes the exact 2,769 UTF-8-byte synthetic day fixture, SHA-256 `6dbafd6aae3492dbb64ccf2842c9c1cb7cbe041f17cc796dc8a466396755f3ab`. Hash calculation passed the standard SHA-256 `abc` vector before hashing readback bytes. The day is synthetic, never a real historical claim.
- Seven pure reference assertions passed in this research session: deterministic order of two same-time synthetic events, zero events on equal-time pause, zero duplicate on subsequent advance, active interval at interior time, inactive at exact exclusive end, missing cloud stays null, fixture classification. These are research-model checks, not game code tests or complete JSON Schema conformance.
- JSON schema/day fixture parsed on GitHub readback; 84 roadmap IDs remain sequential. Measured fixture size is not a real weather-day benchmark.
- [JoshHub producer handoff](https://github.com/Parris-Tech-Services/JoshHub/blob/docs/narromine-replay-contract-20261205/docs/NARROMINE_REPLAY_PRODUCER_HANDOFF.md) and [producer PR #105](https://github.com/Parris-Tech-Services/JoshHub/pull/105). Source search snapshot was fc1f540; JoshHub PR base moved to 3345d0b585711dc115dbd042899188b29222a879 while the research was underway. Re-audit the current main before implementation. Both branches contain documentation only, no production deployment.
