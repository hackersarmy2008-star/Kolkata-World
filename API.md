# KolkataWorld API

Import KolkataWorld and presets from src/world/KolkataWorld.js. Browser only. The constructor takes an object with scene, renderer, camera, optional quality (default LOW), coreOnly (default false), base URL prefix (default empty), and optional loader. Pass all three host objects for lighting and weather. The advanced materials override transfers lighting and texture management to the caller.

| Method | Contract |
|---|---|
| await init() | Load index, DEM and feature layers and return the world. Call once per instance. Visible chunks load after update. |
| update(deltaTime, playerPosition) | Advance effects and schedule streaming. Seconds, local {x,y,z}, y optional. Host owns rendering. |
| setQuality(name) | LOW, BALANCED, HIGH or ULTRA. Texture changes are asynchronous. The viewer owns pixel ratio and automatic reductions. |
| setWeather(name) | clear or rain. Fog and wetness approach their targets over time. |
| setTimeOfDay(hour) | Finite decimal hours wrapped to 24. Advance this in host code for cycling. |
| getTerrainHeight(x,z) | DEM triangle height. Clamps outside the DEM. |
| getRoadHeight(x,z,y?) | Nearest resident surface to optional elevation y, or null off-road in a ready tile. Before readiness this can return an approximate centreline-based prediction. |
| getSurfaceType(x,z,y?) | OSM surface or asphalt for roads. Otherwise loaded grass, railway, water or fallback soil. |
| getNearbyRoads(x,z,range=40) | Nearest projected point per way within centreline radius, sorted by distance. Includes id, name, x/y/z, direction [dx,dz], width, distance, highway, layer, bridge, lift and surface. |
| getSpawnPoints() | Copies of labelled road projections. |
| getCollisionMeshes() | Snapshot of terrain, static landmark colliders and loaded solids. Includes instanced geometry. |
| toGeographic(x,z), fromGeographic(lat,lon) | Return {lat,lon} or {x,z}. Local approximation around 22.57205 N, 88.33695 E. X east, Y up, Z south. Units are metres. |
| dispose() | Release owned resources and restore host scene lighting settings. Do not reuse. |

Subscribe via addEventListener and removeEventListener. Both chunkload and chunkunload carry id and meshes. A quality rebuild can unload and reload the same ID. Progress events named progress carry loaded, total and errors for the current tile set. They do not count texture bytes. The asseterror event carries id and error for a failed tile. Initialization failures reject init. Await world.assets.textures to check the current material tier separately.

### V6 resident geometry

- isCollisionReady(x,z) requires the containing tile and available neighbours in the 22 m overlap region. A false result should gate host movement. It checks map data availability. It does not step the host physics engine.
- getRoadLevels(x,z) returns sorted heights from resident asphalt triangles with overlaps within 1 cm coalesced. It can return an empty array. Supply the current contact height to getRoadHeight when choosing an elevated deck. At an ambiguous crossing the default follows the nearest centreline.
- getGroundBoundaries(tileId) returns borrowed ground polygons or null. Each polygon starts with its exterior ring followed by holes, with implicit closure and local world [x,z] coordinates. A tile edge can be a streaming cut. Elevated decks are represented by their triangle meshes. The polygons include mapped paths and restricted ways. Filter nearby road metadata before routing.
- getSpawnPoints includes x, y, z, heading in radians for a local −Z forward axis, direction, way id, width, surface, label, tile, bridge flag and clearance length and width in metres. Elevation is at tyre contact. The first five names retain the viewer's original order.
- coreOnly clamps HIGH and ULTRA requests to BALANCED. The base option accepts a prefix with or without a final slash. All asset endpoints must permit browser access.
- attachStaticMap(map, rapier, physics) from Collision.js creates persistent and streamed static colliders and returns groups and dispose(). Attach immediately after init. Dispose the adapter before the map. The host owns simulation and time stepping.

Use resident geometry for exact contacts. See [integration](INTEGRATION.md).

### Collision.js

staticShapes(meshes) returns an iterator of independent records with a surface label. A cuboid has center, rotation in quaternion order x/y/z/w and halfExtents. A trimesh has world-space Float32Array vertices and Uint32Array indices. The cuboid fast path assumes the unskewed instance transforms used by this map. Supply collision meshes only. This helper is optional and excluded from the standalone viewer bundle.
