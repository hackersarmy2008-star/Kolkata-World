# KolkataWorld API

Import KolkataWorld and presets from src/world/KolkataWorld.js. Browser only. The constructor takes an object with scene, renderer, camera, optional quality (default LOW), base URL prefix (default empty), and optional loader. Pass all three host objects for lighting and weather. The advanced materials override transfers lighting and texture management to the caller.

| Method | Contract |
|---|---|
| await init() | Load index, DEM and feature layers and return the world. Call once per instance. Visible chunks load after update. |
| update(deltaTime, playerPosition) | Advance effects and schedule streaming. Seconds, local {x,y,z}, y optional. Host owns rendering. |
| setQuality(name) | LOW, BALANCED, HIGH or ULTRA. Texture changes are asynchronous. The viewer owns pixel ratio and automatic reductions. |
| setWeather(name) | clear or rain. Fog and wetness approach their targets over time. |
| setTimeOfDay(hour) | Finite decimal hours wrapped to 24. Advance this in host code for cycling. |
| getTerrainHeight(x,z) | DEM triangle height. Clamps outside the DEM. |
| getRoadHeight(x,z,y?) | Modelled roadway height or null outside estimated width. Optional elevation disambiguates stacked roads. |
| getSurfaceType(x,z,y?) | OSM surface or asphalt for roads. Otherwise loaded grass, railway, water or fallback soil. |
| getNearbyRoads(x,z,range=40) | Nearest projected point per way within centreline radius, sorted by distance. Includes id, name, x/y/z, direction [dx,dz], width, distance, highway, layer, bridge, lift and surface. |
| getSpawnPoints() | Copies of labelled road projections. |
| getCollisionMeshes() | Snapshot of terrain, static landmark colliders and loaded solids. Includes instanced geometry. |
| toGeographic(x,z), fromGeographic(lat,lon) | Return {lat,lon} or {x,z}. Local approximation around 22.57205 N, 88.33695 E. X east, Y up, Z south. Units are metres. |
| dispose() | Release owned resources and restore host scene lighting settings. Do not reuse. |

Subscribe via addEventListener and removeEventListener. Both chunkload and chunkunload carry id and meshes. A quality rebuild can unload and reload the same ID. Progress events named progress carry loaded, total and errors for the current tile set. They do not count texture bytes. The asseterror event carries id and error for a failed tile. Initialization failures reject init. Await world.assets.textures to check the current material tier separately.

Road queries approximate the envelope at corners. Use resident geometry raycasts for exact visual contacts. See [integration](INTEGRATION.md).

### Collision.js

staticShapes(meshes) returns an iterator of independent records with a surface label. A cuboid has center, rotation in quaternion order x/y/z/w and halfExtents. A trimesh has world-space Float32Array vertices and Uint32Array indices. The cuboid fast path assumes the unskewed instance transforms used by this map. Supply collision meshes only. This helper is optional and excluded from the standalone viewer bundle.
