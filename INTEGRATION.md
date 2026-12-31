# Integration

Use the same Three.js instance as the host. Copy src/world and src/terrain, install the dependencies from package.json and serve the public directory at the same origin. The optional base prefix has no trailing slash. Use a dedicated scene if the host already manages lighting. Set ACESFilmicToneMapping on the renderer for the viewer look.

## Minimal host example

```js
import { KolkataWorld } from './src/world/KolkataWorld.js'

export async function loadMap(scene, renderer, camera) {
  const map = new KolkataWorld({scene, renderer, camera, quality: 'LOW'})
  const chunks = new Map()
  map.addEventListener('chunkload', ({id, meshes}) => chunks.set(id, meshes))
  map.addEventListener('chunkunload', ({id}) => chunks.delete(id))
  map.addEventListener('asseterror', ({id, error}) => console.warn(id, error))
  await map.init()
  const start = map.getSpawnPoints()[0]
  map.update(0, start)
  return {
    map, chunks, start,
    tick(seconds, position = start) {
      map.update(seconds, position)
      renderer.render(scene, camera)
    },
    close() { map.dispose() }
  }
}
```

Call tick once per host frame with elapsed seconds and the existing player position. The host positions its own camera. If it already renders the scene, omit the render call. Wait for the spawn chunk load and a valid collider before enabling movement. A tile ID is floor(x / 250) joined to floor(z / 250) by an underscore.

## Static geometry handoff

Use getCollisionMeshes immediately after init for persistent terrain and landmark meshes. Maintain tile colliders from the two chunk events. Remove old colliders synchronously on unload, including replacements after quality changes. The arrays contain borrowed Three.js meshes. Never dispose their resources in host code.

For a static triangle mesh, transform each position by matrixWorld. Read geometry.index when present, otherwise group sequential vertices by threes. For InstancedMesh, loop over count and multiply matrixWorld by each getMatrixAt matrix before transforming the shared vertices. Prefer oriented cuboids for box instances. Skip degenerate faces. Bake on tile load, avoid repeated whole-map conversion and do not register both snapshot and events for the same tile. Global terrain can be adapted to a heightfield after confirming axis conventions and the DEM diagonal. The visual soil shader can lower the surface by 25 mm.

This phase exports geometry and lifecycle events only. No physics bodies or driving code are installed.

## Optional engine-neutral exporter

Use this instead of manually copying vertices. It can also process the persistent snapshot before the first update.

```js
import { staticShapes } from './src/world/Collision.js'

const collisionTiles = new Map()
map.addEventListener('chunkload', ({ id, meshes }) => {
  collisionTiles.set(id, Array.from(staticShapes(meshes)))
})
map.addEventListener('chunkunload', ({ id }) => collisionTiles.delete(id))
```

The generator emits world-space triangle arrays or compact oriented boxes. It welds duplicate positions and skips degenerate faces. Apply no additional world transform. It is synchronous, so profile dense tile conversion before enabling it on a mobile render thread.
