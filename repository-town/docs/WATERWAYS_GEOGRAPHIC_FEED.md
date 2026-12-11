# RT-GEO-FEED-001 — Repo Town ↔ NSW Water Atlas geographic data feed

This is a **data-only** handoff for Claude's PR #648. No new water renderer, player controller, road, boat, terrain mesh, or save logic. The geography is not independently surveyed.

## Reproduce
From repository-town, Node 20 or later:
```sh
node tests/waterways-feed.mjs
node tools/refresh-waterways.mjs
```
The second command requests four fixed, currently deployed public Atlas endpoints (two satellite tiles, dam catalogue, Burrendong monthly record). It requires network access, no API keys. The JSON is written atomically only after successful validation; an upstream error leaves the existing snapshot intact. It does not run automatically yet. No client-side requests are necessary for offline game play. Keep the dated fallback available.

## Captured files
- data/waterways/atlas-snapshot.json: 39 deduplicated DEA polygon features, 11/14 returned records in Minore and 29/35 in Narromine have overlapping bounding boxes; one duplicate between tiles. Upstream pagination/completeness and exact intersection are not verified. Coordinates are WGS84 lon/lat; geometry is preserved, not fabricated. Satellite wet fraction is surface coverage, not depth or storage capacity.
- data/waterways/nearest-pond-history.csv: official DEA historical CSV for r6382f5s4_v3, 1,850 observations including 786 missing/invalid wet fractions; 1,064 usable values. Latest 15 Nov 2026, 20% wet. A missing observation must not be interpreted as dry. Data source: https://knowledge.dea.ga.gov.au/data/product/dea-waterbodies-landsat/ ; attribution Geoscience Australia, verify product terms before public redistribution.
- data/waterways/source-register.json: river access descriptions, DEM discovery, dated Narromine gauge snapshot from Claude's existing generator, historical rainfall reanalysis (15–24 Nov). No independently retrieved live river readings or measured bathymetry. The live Atlas /api/gauges returns HTTP 502 reporting official source HTTP 403. The WaterNSW monthly API returns 39 catalogue entries; Burrendong record period 1 Nov 2026, 353,397 ML, 30.62% accessible capacity (not today's storage or post-storm result). Reanalysis at the nearest grid cell is 19.8 mm over 10 days, not local gauge rainfall; the 28 Nov storm is outside the available period.

## Coordinate and physics contract
Use real-world WGS84 longitude/latitude as exchange format. In the real Narromine region, use narromine-layout.js geoToWorld(latitude,longitude), which includes the existing compressed highway offset. Near the fictional Minore town, use the inverse of town-origin.js gameMetresToCoordinates. Do not use a single global offset between these two frames; reconcile the transitional corridor explicitly and detect overlaps before creating meshes. The data feed never changes town location. DEA polygons represent mapped extent and must not be automatically rendered full to the edge on a dry observation.

Water observations are data, not physics:
- Station stage is relative to gauge datum, not depth. Require survey datum and local hydraulic calibration before raising 3D surfaces.
- Discharge Q is m³/s; velocity Q/A is a model requiring a wetted cross-section A. Do not infer A from satellite wet fraction. Treat stale or missing values as unknown, and never fake a current.
- Rainfall needs upstream catchment, antecedent conditions, flow travel time and release information. No automatic flood prediction from local rain.
- Use observation time, not retrieval time, for freshness. Retain explicit stale/offline states. Keep data-driven visuals behind validation and bounded model parameters. No real-time flood-safety or navigation use.

## Real access and terrain
Rotary Park has a documented ramp; Macks Reserve provides small boat access off Old Warren Road. Reserve POI is not exact launch point. Obtain authoritative route/entrance geometry and verify real public access before adding roads, ramps and paths. ELVIS offers 1–2 m LiDAR-derived DEM where available and NSW 5 m elevation service; source metadata verified, point query inaccessible in this session. Acquire tiles and check datum, survey epoch, ground coverage, and whether water masks produce artificial flat elevations. No surveyed elevations or underwater bathymetry acquired. 
Sources: https://www.narromineregion.com.au/river-activities ; https://www.ga.gov.au/scientific-topics/national-location-information/elvis-elevation-information-system ; https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_5M_Elevation/ImageServer ; https://data.nsw.gov.au/data/dataset/1-85ca688f5e9c43e28363dda4bbf23d42 ; https://www.bom.gov.au/waterdata/ .

## Acceptance
Nine pure validation assertions executed in JS runtime; actual four upstream JSON responses and nearest history/rainfall responses returned HTTP 200. Full Node invocation/build and scheduled ingestion still unverified. This is not a release of Claude's game. Handoff to #648 for use after review; no runtime merge conflict expected. Additional independent desktop/mobile game QA should occur only once #648 has a built candidate. No changes to live Atlas or town hosting.
