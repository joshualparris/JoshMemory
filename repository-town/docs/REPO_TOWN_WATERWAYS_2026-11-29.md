# Repo Town waterways — first implementation milestone

Status: isolated physics foundation; no game integration yet. Origin from src/world/town-origin.js: -32.2736, 148.4084, x east / z south; existing map metre transform must be used. The fictional town itself is not surveyed.

## Evidence and geographic priorities
- Macquarie River / Wambuul between Dubbo and Narromine, Baroona station 421127: https://www.environment.nsw.gov.au/sites/default/files/macquarie-castlereagh-long-term-water-plan-part-b-planning-units-200087.pdf (planning units); local gauge ID, NOT a measurement of depth at a swimming spot.
- Rotary Park Narromine: verified boat ramp; Macks Reserve, Old Warren Road: verified small boat access and swimming destination. https://www.narromineregion.com.au/river-activities . Exact access geometry, ramps and rights must be surveyed separately.
- Official NSW hydrography geometry: https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Hydrography/MapServer and https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Water_Theme/MapServer/6 . Download bounded polygons/lines, preserve source IDs and dates, convert using town-origin.js, include islands/holes; reconcile with road and terrain footprints. No invented real water geometry.
- Satellite water extent and observations: https://knowledge.dea.ga.gov.au/data/product/dea-waterbodies-landsat/ . Previous Atlas task reports an unnamed 0.45 ha feature ~1.9 km SW; exact geometry/ID must be retrieved before rendering. Wet fraction is NOT depth or capacity.

## Integration roadmap
1. Import and cache 10–15 km extent around fictional town with source attribution; clip large polygon and preserve holes. Reconcile with Narromine layout, shared terrain, highway/road graph. Survey route to river access; fictional roads only where explicitly labelled. LOD mesh chunks, no duplicate water/terrain, terrain banks and submerged bed. Sample source gauge and datum separately from local water surface. No live-source dependency for offline play.
2. Water shader with depth tint, turbidity, moving normal detail, wind ripples, current direction, bank vegetation where evidenced, reflections and underwater fog. Use waterAt as one collision predicate. Treat high water with labelled modelled inundation rather than expanding arbitrary polygons.
3. Add player modes walk/wade/swim/boat, buoyancy, drag, sprint fatigue, bank exit, camera/oxygen/recovery. Existing player input and collision world must stay authoritative; prevent cars from driving through deep water or boarding while moving. Bridge road decks remain traversable.
4. Boat ramp interaction; launch/board/steer/accelerate/brake/moor/exit kayak/tinnie. Boat collision draft and water polygon checks; current from discharge / locally estimated cross-section, never claim measured current without validated cross-sections. Downstream path must be ordered downstream. Add weather/stage updates, save/load and mobile controls. Unknown current gets an explicitly labelled unknown fallback. 
5. Desktop + mobile drive from town to water, disembark, wade/swim upstream/downstream, exit bank, launch boat, navigate bend and ground on shallows, reload game; test bridges, islands, obstacles, frame rate, day/night, regression build/privacy and public deployment fingerprint. Do not merge until tests/review are complete.

## New module
worldPoint, insideRing, waterAt, currentAt, advanceWatercraft: pure model only; caller supplies validated polygons, measured discharge, estimated cross-section and depth sampler. No fake data, no gameplay hook. Game physics constants are tunable estimates. Seven deterministic checks executed in tool runtime before writing; repository Node suite/build/browser not run. Tests file included.
