# RT-WATER-3D-001 — Macquarie River in the actual Three.js game

The 2D prototype is not the requested product. This branch replaces the existing Macquarie River strip in the real Narromine scene, uses the main player and input loop, and guards actual car movement. No separate game, no teleport, and no new invented road.

## Sources / geography
The existing OSM extract (2026-11-03, ODbL) has a named Macquarie River centreline with 28 points over approximately 2,743 m of game world. It uses the Narromine layout transform (not the fictional Minore town-origin transform; the highway journey is compressed). The fictional tinny is placed inside the modelled channel 39 m from an existing mapped unnamed road vertex, not a surveyed or real ramp. Existing map and roads remain unchanged.

NSW Spatial Services HydroArea polygon source: https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Hydrography/MapServer/10 . The directory was accessible but the requested polygon geometry was not accessible to this session. The 40 m width retains the prior renderer's approximation; 2.5 m maximum depth and 0.42 m/s maximum downstream current are explicit gameplay parameters, not measured conditions. Riverbed elevation, bank cross-sections, turbidity, reflections, ramps and recent gauge discharge are not verified. Terrain remains flat under the surface; no real bathymetry or bridge clearance survey. Satellite footprint data from the earlier branch is not blindly overlaid on the compressed Narromine geography.

## Changes
- Continuous Three.js ribbon, brown-green inland water, animated procedural normal map, bank edge, tinny geometry; old blue river strips removed.
- Real movement loop controls wading/swimming, downstream drift, boat steering/acceleration/braking/grounding and disembarkation; existing E/touch hand interaction and prompt.
- Existing driving controller blocks entry into modelled deep water.
- Geometry regression added to integration suite; 7 cases executed directly from committed JS using the tool runtime, actual 28 centreline samples and tinny position checked. This is NOT a browser or full repo build.

## Required next validation
Run Node regression, entire npm test:integration, build and privacy; browser drive from Repo Town through highway to Narromine river, walk from mapped approach, swim both directions, board tinny, steer, ground and exit; test touch and regression for car/foot/flight/rail controls. Review collision and bridge behavior, saves, shadows, mobile performance and asset visibility. Obtain authoritative HydroArea polygons, LiDAR/DEM and real ramp access; model the banks and submerged channel, then add the Minore ponds with a documented regional transform. No production deployment or merge claimed.