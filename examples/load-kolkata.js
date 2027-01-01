import { KolkataWorld } from '../src/world/KolkataWorld.js';
import { attachStaticMap } from '../src/world/Collision.js';

// Use your existing scene and frame callback. No canvas or simulation is created.
export async function loadKolkata({
    scene,
    renderer,
    camera,
    base = '/kolkata',
    coreOnly = true,
    rapier,
    physics,
    onProgress = () => {},
    onError = console.warn,
}) {
    const map = new KolkataWorld({
        scene,
        renderer,
        camera,
        base,
        coreOnly,
        quality: 'LOW',
    });
    let colliders;
    function close() {
        colliders?.dispose();
        map.dispose();
    }
    try {
        map.addEventListener('progress', onProgress);
        map.addEventListener('asseterror', onError);
        await map.init();
        if (rapier && physics)
            colliders = attachStaticMap(map, rapier, physics);
        const start = map.getSpawnPoints()[0];
        map.update(0, start);
        return {
            map,
            start,
            close,
            tick(seconds, position = start) {
                map.update(seconds, position);
                // Keep the host paused until a resident deck exists at spawn.
                return map.isCollisionReady(position.x, position.z);
            },
            spawnReady() {
                return (
                    map.isCollisionReady(start.x, start.z) &&
                    map
                        .getRoadLevels(start.x, start.z)
                        .some((h) => Math.abs(h - start.y) < 0.05)
                );
            },
        };
    } catch (error) {
        close();
        throw error;
    }
}
