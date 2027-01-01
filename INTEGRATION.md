# Integrate Kolkata World V6

The map runs inside your existing Three.js scene. Use the host renderer, camera, clock and render loop. The optional adapter accepts the host's initialized Rapier module and physics world. It only registers static colliders.

## Deploy assets

1. Install the locked dependencies or use compatible copies of Three.js 0.188 and earcut 3 in the host. Resolve Three.js to one package instance. Copy src/world, src/terrain and examples/load-kolkata.js together. The optional adapter was tested against @dimforge/rapier3d-compat 0.21.0.
2. Extract the core ZIP under /kolkata on your asset server. The expected first file is /kolkata/optimized/manifest.json. Keep the folder structure. For cross-origin hosting allow CORS on all resources, including nested glTF dependencies. Use a versioned path for deployments.
3. For LOW and BALANCED use coreOnly true. To enable HIGH and ULTRA, overlay the HD ZIP in the same directory and pass coreOnly false. The HD pack contains only extra textures and environments. The full standalone viewer can serve both packs at its site root.
4. Use a WebGL2 renderer. The viewer uses ACESFilmicToneMapping. The module temporarily manages fog, lighting, environment maps, shadow settings and exposure when given renderer and camera. Use the materials override if your host takes full control of the atmosphere. Do not run two sky managers on one scene.

## Host example

```js
import { loadKolkata } from './examples/load-kolkata.js'

const city = await loadKolkata({
  scene, renderer, camera,
  base: '/kolkata',
  coreOnly: true,
  onProgress: ({loaded, total}) => console.log(loaded, total)
  // Optionally supply rapier and physics here.
})
const start = city.start
city.map.setTimeOfDay(16.5)
city.map.setWeather('clear')

// Inside your existing frame callback, before rendering or advancing simulation
const ready = city.tick(deltaSeconds, playerPosition ?? start)
const decks = city.map.getRoadLevels(start.x, start.z)
const canSpawn = ready && city.spawnReady()

// On teardown, before freeing the physics world
city.close()
```

The statements illustrate separate lifecycle phases. See [the executable example](examples/load-kolkata.js). The host owns animation, rendering, simulation, camera movement and context recovery. The example does not add a loop. Pass an actual position every frame once you leave the spawn. No extra rendering is performed by tick.

## Surface and collision contract

X points east, Y up, Z south. All distances are metres and positions are absolute in the same local frame. Heading rotates the negative Z axis about positive Y. Use the selected surface elevation plus the host's own clearance. After a teleport, continue calling tick at the destination until collision readiness and the intended surface height agree. Do not advance into a missing tile. At speed, check the next position and braking corridor too. Separate deck levels by passing the prior road contact Y to getRoadHeight. Do not substitute DEM height on an elevated road.

The optional adapter creates persistent terrain and landmark shapes before the first tile, then creates and removes tile colliders on chunkload and chunkunload. It converts instance boxes to oriented cuboids, welds duplicate triangle vertices and discards degenerate faces. All buffers are in world space. The host owns broad-phase refresh and exceptions. Avoid duplicate registrations. Close the adapter before the map. For another engine use staticShapes from src/world/Collision.js directly. Synchronous conversion has a one-time CPU cost per tile.

The same asset revision yields the same coordinate origin and manifest. Synchronize the version and spawn ID plus tile or coordinates in future applications. Multiple spawns may share a road ID. Render LOD and cosmetic objects are local, and a deterministic physics simulation across devices has not been established.
