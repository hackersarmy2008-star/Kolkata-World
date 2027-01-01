import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { grid } from '../src/terrain/Surface.js';
import { roads, buildRoads, howrah, point } from '../src/world/Roads.js';
import { MeshBasicMaterial, Raycaster, Vector3 } from 'three';
const json = (p) => JSON.parse(fs.readFileSync('public/' + p + '.json'));
const manifest = json('optimized/manifest'),
    tiles = new Map(manifest.chunks.map((c) => [c.id, c]));
assert.equal(tiles.size, 1018);
const dem = grid(json('v41/terrain'));
const network = roads(
    json('map/chunks/roads_features'),
    dem,
    manifest.chunkSize,
    tiles,
);
assert.equal(network.nearest(1030, -1445).id, howrah);
assert.equal(network.nearest(1030, -1445).y, 22.22);
assert.ok(network.axis.len > 490 && network.axis.len < 495);
const sample = grid({
    width: 2,
    height: 2,
    bounds: {
        west: 88.33695,
        east: 88.33795,
        north: 22.57205,
        south: 22.57105,
    },
    elevations: [0, 5, 10, 35],
});
assert.ok(
    Math.abs(
        sample.ground(
            sample.west + 0.5 * sample.dx,
            sample.north + 0.5 * sample.dz,
        ) - 7.5,
    ) < 1e-6,
);
const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
await MeshoptDecoder.ready;
const asphalt = new MeshBasicMaterial(),
    paving = new MeshBasicMaterial(),
    marking = new MeshBasicMaterial();
let count = 0,
    bytes = 0,
    faces = 0,
    min = Infinity,
    low,
    invalid = 0,
    roadTiles = 0;
for (const tile of tiles.values()) {
    const file = 'public/optimized/' + tile.file;
    assert.equal(fs.statSync(file).size, tile.bytes);
    const doc = await io.read(file);
    assert.ok(doc.getRoot().listMeshes().length);
    assert.ok(fs.existsSync('public/map/chunks/chunk_' + tile.id + '.json'));
    count++;
    bytes += tile.bytes;
    const batch = buildRoads(
        tile,
        network,
        dem,
        { asphalt, paving, marking },
        json('v41/' + tile.id),
    );
    for (let m of batch.children) {
        if (m.material === asphalt) {
            roadTiles++;
            const a = m.geometry.attributes.position;
            for (let i = 0; i < a.count; i += 3) {
                const x =
                        tile.x +
                        (a.getX(i) + a.getX(i + 1) + a.getX(i + 2)) / 3,
                    z =
                        tile.z +
                        (a.getZ(i) + a.getZ(i + 1) + a.getZ(i + 2)) / 3;
                const clearance =
                    (a.getY(i) + a.getY(i + 1) + a.getY(i + 2)) / 3 -
                    dem.ground(x, z);
                if (!Number.isFinite(clearance) || clearance < 0.19) invalid++;
                if (clearance < min) {
                    min = clearance;
                    low = [tile.id, x, z];
                }
                faces++;
            }
        }
        m.geometry.dispose();
    }
}
assert.equal(bytes, manifest.totalBytes);
console.log({ count, bytes, roadTiles, faces, min, low, invalid });
assert.equal(invalid, 0);

// Match independently owned segment endpoints across neighbouring tiles.
let ends = new Map(),
    seams = 0,
    bad = 0,
    valid = 0;
for (let [id, parts] of network.bins)
    for (let s of parts) {
        if (s.last) continue;
        ends.set(s.id + ':' + s.b.map((v) => v.toFixed(5)).join(','), [
            id,
            s.h1,
            s,
        ]);
    }
for (let [id, parts] of network.bins)
    for (let s of parts) {
        if (s.first) continue;
        let v = ends.get(s.id + ':' + s.a.map((v) => v.toFixed(5)).join(','));
        if (!v) {
            // Outside the imported map there may be no preceding owner.
            const key =
                Math.floor((s.a[0] - (s.dx * s.len) / 2) / 250) +
                '_' +
                Math.floor((s.a[1] - (s.dz * s.len) / 2) / 250);
            assert.ok(!tiles.has(key), 'Missing seam ' + s.id + ' at ' + id);
            continue;
        }
        if (id !== v[0]) {
            seams++;
            for (const side of [-0.5, -0.25, 0, 0.25, 0.5]) {
                const a = point(v[2], 1, v[2].w * side),
                    b = point(s, 0, s.w * side);
                assert.ok(
                    Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-5,
                    'seam ' + id + ' ' + s.id,
                );
            }
        }
        valid++;
        if (Math.abs(v[1] - s.h0) > 1e-6) bad++;
    }
console.log({ seams, bad, valid });
assert.ok(seams > 4000);
assert.equal(bad, 0);

const files = json('v5/assets').files;
for (const [file, size] of Object.entries(files))
    assert.equal(fs.statSync('public/' + file).size, size, file);
for (const { id } of tiles.values()) {
    const tile = json('v5/chunk_' + id);
    for (const i of tile.buildings || [])
        assert.ok(tile.footprints[i]?.coordinates);
}
console.log('Asset sizes verified', Object.keys(files).length);

// Raycast the actual local batches, including the Prinsep Ghat spawn outside the timed loop.
for (const [x, z] of [
    [1030, -1445],
    [289, 774],
    [1660, -1300],
    [3620, 880],
    [-570, 1718],
]) {
    const p = network.nearest(x, z, 160);
    assert.ok(p && Number.isFinite(p.y));
    const ray = new Raycaster(
        new Vector3(p.x, 500, p.z),
        new Vector3(0, -1, 0),
    );
    let gap = Infinity;
    for (const tile of tiles.values()) {
        if (
            Math.abs(tile.x + 125 - p.x) > 145 ||
            Math.abs(tile.z + 125 - p.z) > 145
        )
            continue;
        const batch = buildRoads(
            tile,
            network,
            dem,
            {
                asphalt,
                paving,
                marking,
            },
            json('v41/' + tile.id),
        );
        batch.position.set(tile.x, 0, tile.z);
        batch.updateMatrixWorld();
        for (const shape of staticShapes(
            batch.children.filter((m) => m.material === asphalt),
        )) {
            assert.ok(shape.indices.length > 0);
            assert.ok(shape.vertices.every(Number.isFinite));
        }
        for (const mesh of batch.children) {
            if (mesh.material === asphalt)
                for (const hit of ray.intersectObject(mesh, false))
                    gap = Math.min(gap, Math.abs(hit.point.y - p.y));
            mesh.geometry.dispose();
        }
    }
    console.log('Spawn', p.id, 'gap (m)', gap);
    assert.ok(gap < 0.05);
}

import { staticShapes } from '../src/world/Collision.js';
import { BoxGeometry, InstancedMesh, Matrix4, Mesh } from 'three';
const box = new BoxGeometry(),
    instances = new InstancedMesh(box, asphalt, 2);
instances.position.set(5, 1, 6);
instances.setMatrixAt(0, new Matrix4().makeScale(2, 4, 8).setPosition(1, 2, 3));
instances.setMatrixAt(1, new Matrix4().makeRotationY(Math.PI / 2));
const [one, two, welded] = staticShapes([instances, new Mesh(box, asphalt)]);
assert.deepEqual(one.center, [6, 3, 9]);
assert.deepEqual(one.halfExtents, [1, 2, 4]);
assert.ok(Math.abs(two.rotation[1] - Math.SQRT1_2) < 1e-5);
assert.equal(welded.vertices.length, 24);
assert.equal(welded.indices.length, 36);
console.log('Collision transforms and welding passed');
