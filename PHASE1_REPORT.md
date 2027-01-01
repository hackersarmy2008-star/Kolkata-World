# Kolkata World V4 | Phase 1

Map-only implementation bfa27ab on phase-1-map-completion, based on main at 3d26783. The viewer runs standalone. Citywide detail and device validation remain in progress. No changes to public assets, driving, traffic, NPCs or networking.

## Run locally

Use Node 24 (tested with 24.22.3) and Git LFS. From the repository root on this branch run

```sh
git lfs pull
npm ci
npm test
npm run build
npm run preview -- --host 0.0.0.0
```

Open the printed URL in a WebGL2 browser. For development use `npm run dev -- --host 0.0.0.0`. Serve dist at the site root over HTTP. Drag to orbit, zoom with wheel or pinch, pan with right drag or two fingers. Choose a landmark, switch street/aerial view, adjust the light, toggle Cycle or Rain and compare presets.

## Implemented

- Preserved 1,018 optimized GLBs and the geographic grid. Stream up to three loads concurrently with distance priorities, retries, old tile eviction and geometry disposal. The raw index has 1,020 cells. Cells 0_11 and 0_12 have no supplied optimized GLB.
- Replaced the visible baked asphalt at runtime using the existing road lines. Widening follows complete segments with midpoint ownership, joint pads and overlap across borders. Short spans are split against DEM cells and their triangle diagonals. Surface queries use the same triangles. Nominal clearance is 22 cm. Bridges use elevated profiles with ramps.
- Added procedural pavement, stripes, selected zebra crossings, poles, wires, signals, signs, shelters, vegetation, façade windows and night lighting. Selected footprints get balconies, doors, shops, parapets and rooftop tanks. Lightweight instances avoid loading both large tree files into the viewer.
- Added rail pairs and sleepers, elevated road supports and rails. The Howrah cantilever truss follows way/204283631 with deck width informed by way/325369042. Added bank steps near Babu and Prinsep ghats using the Hooghly polygon relation/18133767.
- Added land-use tinting, PBR ground textures with normal, roughness and texture occlusion, selective shallow displacement, animated Fresnel water, local Ultra reflection, four time-linked HDR environments, sun shadows, ACES, rain and shader wet patches.
- LOW, BALANCED, HIGH and ULTRA use tile radii 1–4. Instancing, lamp LOD, near-detail culling and adaptive resolution control rendering cost.

## Integration

```js
import { KolkataWorld } from './src/world/KolkataWorld.js'
import { materials } from './src/world/Atmosphere.js'

const assets = materials()
const world = await new KolkataWorld({ scene, materials: assets.m }).init()
const spawn = world.spawns[0]
world.stream(spawn.x, spawn.z, 1)
```

Supply a Three.js scene. Update stream with the moving focus in local metres. Use heightAt(x, z) for base terrain and roadAt(x, z, range) for nearby road data. Iterate collisionGeometry() for borrowed terrain and resident mesh geometry. Copy needed data before eviction and refresh on tile changes. This is an integration API, with no physics engine running. Call world.dispose() on teardown and manage caller-owned materials and environment separately. See src/main.js for viewer setup.

## Verification

- Git LFS fetch, checkout and fsck passed. Two materialized tree assets total 303,410,132 bytes.
- npm test decoded all 1,018 GLBs (57,560,368 bytes). Across 960 road tiles, 1,689,135 triangle centroid samples had zero clearance failures and minimum clearance 0.21999576 m. Of 128,933 matched joins, 4,361 crossed tiles. Zero lift mismatches. These checks cover sampled geometry and matching endpoints, not visual continuity at every junction.
- The existing test-glb.mjs smoke test produced 896 bytes in an isolated checkout. git diff --check passed. No lint script is configured.
- npm run build passed. All 1,018 output GLB sizes matched the manifest. Vite warned about the 718.37 kB JS bundle (186.07 kB gzip). The full output includes the large source assets.
- Chromium with SwiftShader and controlled animation frames loaded Howrah BALANCED 25/25, rainy street LOW 9/9, Burrabazar HIGH 49/49 and night Howrah ULTRA 81/81. No failed tiles or WebGL errors in these samples.
- Touch emulation at 780×390 loaded 9/9 LOW tiles in Burrabazar and 9/9 in rain at the ghat. A separate 780×425 production run with normal animation loaded 9/9, accepted Cycle and Rain taps and advanced to 16:05 with no captured errors. Software rendering reported 1 FPS at the sample. This verifies launch and interaction only. Browser checks used an external Playwright harness and are separate from npm test.

## Remaining work in order

1. Start in src/world/Roads.js and tools/verify-world.mjs. Add grade-aware junction polygon unions, curb trimming and transverse seam tests on steep ramps. Check the Howrah approaches at street height while streaming. Tunnels and non-line road features need separate treatment. Overlap, turning geometry, elevated crossings and temporary edge visibility during loading still need visual review.
2. In Streets.js refine the estimated truss supports, deck heights and rail viaducts against surveyed profiles. Extend bank and ghat coverage beyond the two selected sites. Water follows terrain and can slope. Shop fronts, signs and roof details are procedural approximations. Check orientation and overlaps block by block.
3. In Atmosphere.js and Terrain.js smooth discrete sky changes and the visible horizon transition, refine puddle reflections and add screen-space occlusion if affordable. Soil displacement up to 2.5 cm is visual only. Wet patches do not simulate drainage.
4. Profile actual Android devices and long pan sessions. Partition the initial feature JSON loads, measure GPU memory after eviction, split the JS bundle and test thermal stability. Verify collision coverage for decorative structures before future game integration.
