import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { grid } from '../terrain/Surface.js';
import { createTerrain } from '../terrain/Terrain.js';
import { roads, buildRoads } from './Roads.js';
import { buildLandmarks, detail } from './Streets.js';

export class KolkataWorld {
    constructor({
        scene,
        materials,
        base = '',
        loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
    }) {
        Object.assign(this, { scene, materials, base, loader });
        this.loaded = new Map();
        this.failed = new Map();
        this.pending = new Set();
        this.wanted = new Set();
        this.spawns = [];
    }
    async json(path) {
        const response = await fetch(this.base + path);
        if (!response.ok) throw Error(path + ' HTTP ' + response.status);
        return response.json();
    }
    async init() {
        const [manifest, data, ...layers] = await Promise.all(
            [
                '/optimized/manifest.json',
                '/map/terrain.json',
                ...[
                    'roads',
                    'bridges',
                    'water',
                    'street_objects',
                    'landuse',
                    'buildings',
                    'railway',
                    'vegetation',
                ].map((x) => '/map/chunks/' + x + '_features.json'),
            ].map((x) => this.json(x)),
        );
        const [
            road,
            bridge,
            water,
            objects,
            landuse,
            buildings,
            railway,
            vegetation,
        ] = layers;
        this.features = {
            road,
            bridge,
            water,
            objects,
            landuse,
            buildings,
            railway,
            vegetation,
        };
        try {
            const lamp = await this.loader.loadAsync(
                this.base +
                    '/assets/models/streetlights/street_lamp_01/street_lamp_01_1k.gltf',
            );
            this.lamps = lamp.scene;
            this.lamps.updateMatrixWorld(true);
        } catch (e) {
            console.warn('Optional streetlight unavailable', e);
        }
        this.size = manifest.chunkSize;
        this.tiles = new Map(manifest.chunks.map((c) => [c.id, c]));
        this.surface = grid(data);
        this.network = roads(road, this.surface, this.size, this.tiles);
        this.terrain = await createTerrain(data, landuse);
        this.terrain.material.dispose();
        this.terrain.material = this.materials.soil;
        this.scene.add(this.terrain);
        this.landmarks = buildLandmarks(this);
        this.scene.add(this.landmarks);
        for (let [name, x, z] of [
            ['Howrah Bridge', 1030, -1445],
            ['Babu Ghat', 289, 774],
            ['Burrabazar', 1660, -1300],
            ['Sealdah', 3620, 880],
            ['Prinsep Ghat', -570, 1718],
        ]) {
            let p = this.roadAt(x, z, 160);
            if (p) this.spawns.push({ ...p, label: name });
        }
        return this;
    }
    heightAt(x, z) {
        return this.surface.ground(x, z);
    }
    roadAt(x, z, range) {
        return this.network.nearest(x, z, range);
    }
    // Borrowed mesh data. Copy before retaining beyond chunk eviction.
    *collisionGeometry() {
        this.scene.updateMatrixWorld(true);
        yield this.terrain;
        for (const entry of this.loaded.values()) yield* entry.solids;
    }
    async load(id) {
        const info = this.tiles.get(id);
        const [{ scene: group }, index] = await Promise.all([
            this.loader.loadAsync(this.base + '/optimized/' + info.file),
            this.json('/map/chunks/chunk_' + id + '.json'),
        ]);
        if (this.closed || !this.wanted.has(id)) {
            group.traverse((m) => {
                if (m.isMesh) {
                    m.geometry.dispose();
                    m.material.dispose();
                }
            });
            return;
        }
        const entry = {
            group,
            solids: [],
            geometries: new Set(),
            instances: [],
            materials: new Set(),
        };
        try {
            group.position.set(info.x, 0, info.z);
            group.traverse((mesh) => {
                if (!mesh.isMesh) return;
                entry.geometries.add(mesh.geometry);
                let old = mesh.material,
                    name = old.name;
                if (name === 'asphalt') mesh.visible = false;
                if (this.materials[name]) {
                    mesh.material = this.materials[name];
                    old.dispose();
                } else entry.materials.add(old);
                if (['plaster', 'brick', 'concrete'].includes(name)) {
                    mesh.castShadow = true;
                    entry.solids.push(mesh);
                }
                if (['grass', 'water', 'railway'].includes(name)) {
                    // Retessellate long baked faces in world coordinates; never mutate source assets.
                    const g = mesh.geometry,
                        a = g.attributes.position,
                        p = [],
                        uv = [];
                    const lift = { grass: 0.045, water: 0.12, railway: 0.21 }[
                        name
                    ];
                    for (let i = 0; i < (g.index?.count ?? a.count); i += 3) {
                        const tri = [i + 2, i + 1, i].map((j) => {
                            const k = g.index ? g.index.getX(j) : j;
                            return [a.getX(k) + info.x, a.getZ(k) + info.z];
                        });
                        this.surface.conform(tri, (...points) => {
                            for (let [x, z] of points) {
                                p.push(
                                    x - info.x,
                                    this.heightAt(x, z) + lift,
                                    z - info.z,
                                );
                                uv.push(x / 12, z / 12);
                            }
                        });
                    }
                    const geo = new THREE.BufferGeometry();
                    geo.setAttribute(
                        'position',
                        new THREE.Float32BufferAttribute(p, 3),
                    );
                    geo.setAttribute(
                        'uv',
                        new THREE.Float32BufferAttribute(uv, 2),
                    );
                    geo.computeVertexNormals();
                    mesh.geometry = geo;
                    entry.geometries.add(geo);
                }
                mesh.receiveShadow = true;
            });
            const surface = buildRoads(
                info,
                this.network,
                this.surface,
                this.materials,
            );
            for (let m of surface.children) {
                entry.geometries.add(m.geometry);
                if (m.material !== this.materials.marking) entry.solids.push(m);
            }
            group.add(surface);
            entry.detail = detail(this, info, index);
            group.add(entry.detail);
            entry.detail.traverse((m) => {
                if (m.isInstancedMesh) entry.instances.push(m);
            });
            if (this.wanted.has(id) && !this.closed) {
                this.scene.add(group);
                this.loaded.set(id, entry);
                this.failed.delete(id);
            } else this.release(entry);
        } catch (e) {
            this.release(entry);
            throw e;
        }
    }
    release(entry) {
        entry.group.removeFromParent();
        for (const resource of [
            ...entry.geometries,
            ...entry.instances,
            ...entry.materials,
        ])
            resource.dispose();
    }
    stream(x, z, radius = 1) {
        if (this.closed || !this.tiles) return;
        this.focus = [x, z, radius];
        const cx = Math.floor(x / this.size),
            cz = Math.floor(z / this.size),
            next = new Set();
        for (let i = cx - radius; i <= cx + radius; i++)
            for (let j = cz - radius; j <= cz + radius; j++) {
                const id = i + '_' + j;
                if (this.tiles.has(id)) next.add(id);
            }
        this.wanted = next;
        const distance = (id) => {
            let t = this.tiles.get(id);
            return Math.hypot(t.x + this.size / 2 - x, t.z + this.size / 2 - z);
        };
        for (const [id, entry] of this.loaded) {
            const d = distance(id);
            // Keep the outgoing ring during handover, but bound memory on teleports.
            if (
                !next.has(id) &&
                (d > (radius + 2) * this.size ||
                    [...next].every((k) => this.loaded.has(k)))
            ) {
                this.release(entry);
                this.loaded.delete(id);
            } else entry.detail.visible = d < Math.min(610, 280 + radius * 80);
        }
        for (const id of [...next].sort((a, b) => distance(a) - distance(b))) {
            if (this.pending.size >= 3) break;
            if (
                this.loaded.has(id) ||
                this.pending.has(id) ||
                performance.now() < (this.failed.get(id) || 0)
            )
                continue;
            this.pending.add(id);
            this.load(id)
                .catch((error) => {
                    console.error('Chunk', id, error);
                    this.failed.set(id, performance.now() + 12000);
                })
                .finally(() => {
                    this.pending.delete(id);
                    if (!this.closed) this.stream(...this.focus);
                });
        }
    }
    dispose() {
        this.closed = true;
        for (let entry of this.loaded.values()) this.release(entry);
        this.loaded.clear();
        this.terrain?.geometry.dispose();
        this.terrain?.removeFromParent();
        this.landmarks?.traverse((m) => {
            if (m.isInstancedMesh) m.dispose();
        });
        this.landmarks?.removeFromParent();
        this.lamps?.traverse((obj) => {
            if (!obj.isMesh) return;
            obj.geometry.dispose();
            for (const value of Object.values(obj.material))
                if (value?.isTexture) value.dispose();
            obj.material.dispose();
        });
        this.network = null;
        this.features = null;
        this.lamps = null;
        this.terrain = null;
        this.landmarks = null;
        this.wanted.clear();
        this.tiles?.clear();
        this.failed.clear();
    }
}
