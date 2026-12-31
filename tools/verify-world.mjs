import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { grid } from '../src/terrain/Surface.js';
import { roads, buildRoads, howrah } from '../src/world/Roads.js';
import { MeshBasicMaterial } from 'three';
const json = (p) => JSON.parse(fs.readFileSync('public/' + p + '.json'));
const manifest = json('optimized/manifest'),
    tiles = new Map(manifest.chunks.map((c) => [c.id, c]));
assert.equal(tiles.size, 1018);
const dem = grid(json('map/terrain'));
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
    const batch = buildRoads(tile, network, dem, { asphalt, paving, marking });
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
        if (id !== v[0]) seams++;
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
