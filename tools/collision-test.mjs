import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as T from 'three';
import R from '@dimforge/rapier3d-compat';
import { KolkataWorld } from '../src/world/KolkataWorld.js';
import { attachStaticMap } from '../src/world/Collision.js';
await R.init();
const materials = {};
for (const name of [
    'asphalt',
    'marking',
    'lattice',
    'lantern',
    'paving',
    'plaster',
    'brick',
    'concrete',
    'water',
    'grass',
    'railway',
    'soil',
]) {
    materials[name] = new T.MeshBasicMaterial({ side: T.DoubleSide });
    materials[name].name = name;
}
const scene = new T.Scene(),
    map = new KolkataWorld({ scene, materials });
map.json = async (p) => JSON.parse(await fs.readFile('public' + p));
const parse = map.loader.parseAsync.bind(map.loader);
map.loader.loadAsync = async (p) =>
    parse(new Uint8Array(await fs.readFile('public' + p)).buffer, '');
await map.init();
const physics = new R.World({ x: 0, y: 0, z: 0 });
const adapter = attachStaticMap(map, R, physics);
let checked = 0,
    maxDelta = 0;
const bad = [];
const samples = {};
function testRay(point, surface, tag) {
    const hit = physics.castRay(
        new R.Ray(
            { x: point.x, y: point.y + 0.12, z: point.z },
            { x: 0, y: -1, z: 0 },
        ),
        0.24,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        (c) => c.userData?.surface === surface,
    );
    assert.ok(
        hit && Math.abs(hit.timeOfImpact - 0.12) < 0.005,
        tag + ' mismatch at ' + JSON.stringify(point),
    );
    samples[tag] = (samples[tag] || 0) + 1;
}
function verifyStructures(p) {
    testRay(
        { x: p.x, y: map.getTerrainHeight(p.x, p.z), z: p.z },
        'soil',
        'terrain',
    );
    for (const m of map.getCollisionMeshes()) {
        if (m.isInstancedMesh && m.geometry.type === 'BoxGeometry') {
            const matrix = new T.Matrix4();
            m.getMatrixAt(0, matrix);
            if (m.parent === map.landmarks && !samples.barrier) {
                const top = new T.Vector3(0, 0.5, 0)
                    .applyMatrix4(matrix)
                    .applyMatrix4(m.matrixWorld);
                testRay(top, m.material.name || 'structure', 'barrier');
            }
        }
        const name = m.material.name;
        if (!['plaster', 'brick', 'concrete'].includes(name)) continue;
        const g = m.geometry,
            attr = g.attributes.position;
        const vertex = (i) =>
            new T.Vector3()
                .fromBufferAttribute(attr, g.index ? g.index.getX(i) : i)
                .applyMatrix4(m.matrixWorld);
        for (let i = 0; i < (g.index?.count ?? attr.count); i += 3) {
            const a = vertex(i),
                b = vertex(i + 1),
                c = vertex(i + 2);
            if (
                Math.abs(a.y - b.y) + Math.abs(a.y - c.y) > 0.001 ||
                a.y < map.heightAt(a.x, a.z) + 2
            )
                continue;
            if (new T.Triangle(a, b, c).getArea() < 1) continue;
            testRay(
                a
                    .add(b)
                    .add(c)
                    .multiplyScalar(1 / 3),
                name,
                'building',
            );
            return;
        }
    }
}
async function visit(p) {
    // Use the same halo as isCollisionReady without loading a full view ring.
    const wanted = new Set();
    for (
        let i = Math.floor((p.x - 22) / 250);
        i <= Math.floor((p.x + 22) / 250);
        i++
    )
        for (
            let j = Math.floor((p.z - 22) / 250);
            j <= Math.floor((p.z + 22) / 250);
            j++
        )
            if (map.tiles.has(i + '_' + j)) wanted.add(i + '_' + j);
    for (const [id, entry] of map.loaded) {
        map.release(entry);
        map.loaded.delete(id);
    }
    assert.equal(adapter.groups.size, 1);
    map.wanted = wanted;
    for (const id of wanted) await map.load(id);
    assert.ok(map.isCollisionReady(p.x, p.z));
    physics.step();
}
for (const p of map.getSpawnPoints()) {
    await visit(p);
    verifyStructures(p);
    const {
        x,
        y,
        z,
        direction: [dx, dz],
    } = p;
    const problems = [];
    for (const a of [-2.8, 0, 2.8])
        for (const b of [-1.4, 0, 1.4]) {
            const X = x + a * dx - b * dz,
                Z = z + a * dz + b * dx;
            const h = map.getRoadHeight(X, Z, y);
            if (h === null || Math.abs(h - y) > 0.46) {
                problems.push('slope or boundary');
                continue;
            }
            const ray = new R.Ray(
                { x: X, y: h + 0.75, z: Z },
                { x: 0, y: -1, z: 0 },
            );
            const hit = physics.castRay(
                ray,
                1.5,
                true,
                undefined,
                undefined,
                undefined,
                undefined,
                (c) => c.userData?.surface === 'asphalt',
            );
            const gap = Math.abs((hit?.timeOfImpact ?? 99) - 0.75);
            if (gap > 0.01) problems.push('ray ' + gap);
            maxDelta = Math.max(maxDelta, gap);
            checked++;
        }
    const obstacle = physics.intersectionWithShape(
        { x, y: y + 1.35, z },
        { x: 0, y: Math.sin(p.heading / 2), z: 0, w: Math.cos(p.heading / 2) },
        new R.Cuboid(1.55, 1, 3),
        undefined,
        undefined,
        undefined,
        undefined,
        (c) => !['asphalt', 'soil', 'paving'].includes(c.userData?.surface),
    );
    if (obstacle) problems.push(obstacle.userData);
    if (problems.length) bad.push([p.label, p.tile, problems]);
}
console.log({ checked, maxDelta, bad: JSON.stringify(bad) });
let stacked;
for (const parts of map.network.bins.values()) {
    if (stacked) break;
    for (const s of parts) {
        if (!s.bridge || s.h0 < 3) continue;
        const x = (s.a[0] + s.b[0]) / 2,
            z = (s.a[1] + s.b[1]) / 2;
        if (
            !map
                .getNearbyRoads(x, z, 6)
                .some((r) => r.lift < 0.1 && r.distance < r.width * 0.4)
        )
            continue;
        await visit({ x, z });
        const levels = map.getRoadLevels(x, z);
        if (levels.length >= 2 && levels.at(-1) - levels[0] > 3) {
            stacked = { x, z, levels };
            for (const h of levels) {
                assert.ok(Math.abs(map.getRoadHeight(x, z, h) - h) < 0.001);
                testRay({ x, y: h, z }, 'asphalt', 'stacked');
            }
            break;
        }
    }
}
console.log({ stacked, samples });
assert.ok(
    samples.terrain === map.getSpawnPoints().length &&
        samples.building &&
        samples.barrier &&
        samples.stacked,
);
assert.ok(stacked);
adapter.dispose();
assert.equal(physics.colliders.len(), 0);
map.dispose();
assert.equal(scene.children.length, 0);
physics.free();
assert.equal(bad.length, 0);
