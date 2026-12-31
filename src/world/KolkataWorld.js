import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { grid } from '../terrain/Surface.js';
import { createTerrain } from '../terrain/Terrain.js';
import { roads, buildRoads } from './Roads.js';
import { buildLandmarks, detail } from './Streets.js';

import { materials as createMaterials, atmosphere } from './Atmosphere.js';
export const presets = ['LOW', 'BALANCED', 'HIGH', 'ULTRA'];
export class KolkataWorld extends THREE.EventDispatcher {
    constructor({
        scene,
        materials,
        renderer,
        camera,
        quality = 'LOW',
        base = '',
        loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
    }) {
        super();
        Object.assign(this, {
            scene,
            materials,
            base,
            loader,
            renderer,
            camera,
        });
        this.state = { hour: 15.5, rain: false, level: 0 };
        this.elapsed = 0;
        this.target = new THREE.Vector3();
        this.setQuality(quality);
        if (!materials) {
            this.assets = createMaterials(this.state.level, base);
            this.materials = this.assets.m;
            if (renderer && camera) {
                this.previous = {
                    background: scene.background,
                    environment: scene.environment,
                    fog: scene.fog,
                    backgroundIntensity: scene.backgroundIntensity,
                    environmentIntensity: scene.environmentIntensity,
                };
                this.oldRender = [
                    renderer.toneMappingExposure,
                    renderer.shadowMap.enabled,
                    renderer.shadowMap.type,
                ];
                scene.fog = new THREE.FogExp2(0xbed3db, 0.002);
                this.sun = new THREE.DirectionalLight();
                this.ambient = new THREE.HemisphereLight(0xe2efff, 0x756856, 1);
                scene.add(this.sun, this.ambient);
                this.sky = atmosphere(
                    scene,
                    renderer,
                    camera,
                    this.sun,
                    this.ambient,
                    this.assets,
                    base,
                );
                this.setQuality(quality);
            }
        }
        this.loaded = new Map();
        this.failed = new Map();
        this.pending = new Set();
        this.wanted = new Set();
        this.spawns = [];
    }
    progress() {
        let loaded = 0;
        for (const id of this.wanted) if (this.loaded.has(id)) loaded++;
        this.dispatchEvent({
            type: 'progress',
            loaded,
            total: this.wanted.size,
            errors: this.failed.size,
        });
    }
    setQuality(name) {
        const level = presets.indexOf(name);
        if (level < 0) throw new RangeError('Unknown preset');
        this.state.level = level;
        this.assets?.setTier(level);
        if (this.sky) {
            this.renderer.shadowMap.enabled = level > 0;
            const shadow = this.sun.shadow,
                size = [512, 1024, 1536, 2048][level];
            if (shadow.mapSize.x !== size) {
                shadow.dispose();
                shadow.map = null;
                shadow.mapSize.set(size, size);
            }
        }
    }
    setWeather(value) {
        if (!['rain', 'clear'].includes(value))
            throw new RangeError('Use rain or clear');
        this.state.rain = value === 'rain';
    }
    setTimeOfDay(hour) {
        if (!Number.isFinite(hour))
            throw new TypeError('Expected decimal hour');
        this.state.hour = ((hour % 24) + 24) % 24;
    }
    update(dt, p) {
        if (!this.tiles || this.closed) return;
        const vx = p.x - this.target.x,
            vz = p.z - this.target.z;
        if (dt > 0 && Math.hypot(vx, vz) < 25) {
            this.lookAhead = [
                THREE.MathUtils.clamp((vx / dt) * 1.5, -100, 100),
                THREE.MathUtils.clamp((vz / dt) * 1.5, -100, 100),
            ];
        } else this.lookAhead = null;
        this.target.set(p.x, p.y ?? this.heightAt(p.x, p.z), p.z);
        this.elapsed += dt;
        this.sky?.(this.state, this.target, this.elapsed, dt);
        const radius = 1 + this.state.level;
        if (
            !this.focus ||
            this.focus[2] !== radius ||
            this.elapsed >= this.nextStream ||
            Math.hypot(p.x - this.focus[0], p.z - this.focus[1]) > 25
        ) {
            this.nextStream = this.elapsed + 0.14;
            this.stream(p.x, p.z, radius);
        }
    }
    toGeographic(x, z) {
        return {
            lat: 22.57205 - z / 111132,
            lon: 88.33695 + x / 102792.61793995896,
        };
    }
    fromGeographic(lat, lon) {
        return {
            x: (lon - 88.33695) * 102792.61793995896,
            z: (22.57205 - lat) * 111132,
        };
    }
    getTerrainHeight(x, z) {
        return this.heightAt(x, z);
    }
    getNearbyRoads(x, z, range = 40) {
        const hits = [];
        this.network.nearest(x, z, range, hits);
        const roads = new Map();
        for (const hit of hits.sort((a, b) => a.distance - b.distance))
            if (!roads.has(hit.id)) roads.set(hit.id, hit);
        return [...roads.values()];
    }
    roadSurface(x, z, y) {
        const roads = this.getNearbyRoads(x, z, 16).filter(
            (h) => h.distance <= h.width / 2,
        );
        if (Number.isFinite(y))
            roads.sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y));
        return roads[0];
    }
    getRoadHeight(x, z, y) {
        const s = this.roadSurface(x, z, y);
        if (!s) return null;
        return s.id === 'way/204283631'
            ? 22.22
            : this.heightAt(x, z) + 0.22 + s.lift;
    }
    getSurfaceType(x, z, y) {
        const road = this.roadSurface(x, z, y);
        if (road) return road.surface;
        const ray = new THREE.Raycaster(
            new THREE.Vector3(x, 500, z),
            new THREE.Vector3(0, -1, 0),
        );
        const hit = ray.intersectObjects(
            [...this.loaded.values()].flatMap((e) =>
                e.group.children.filter(
                    (m) =>
                        m.isMesh &&
                        ['grass', 'water', 'railway'].includes(m.material.name),
                ),
            ),
            false,
        )[0];
        return hit?.object.material.name || 'soil';
    }
    getSpawnPoints() {
        return this.spawns.map((s) => ({ ...s, direction: [...s.direction] }));
    }
    getCollisionMeshes() {
        return [...this.collisionGeometry()];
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
                    'railway',
                    'vegetation',
                ].map((x) => '/map/chunks/' + x + '_features.json'),
            ].map((x) => this.json(x)),
        );
        const [road, bridge, water, objects, landuse, railway, vegetation] =
            layers;
        this.features = {
            road,
            bridge,
            water,
            objects,
            landuse,
            railway,
            vegetation,
        };
        if (this.state.level > 0)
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
        // Keep the full DEM for queries and collision. Draw only a fog-bounded window.
        this.displayTerrain = this.terrain.clone();
        const visible = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(this.terrain.geometry.attributes))
            visible.setAttribute(k, a);
        visible.setIndex(
            new THREE.BufferAttribute(
                new Uint32Array(this.terrain.geometry.index.count),
                1,
            ).setUsage(THREE.DynamicDrawUsage),
        );
        this.displayTerrain.geometry = visible;
        this.terrain.updateMatrixWorld();
        this.scene.add(this.displayTerrain);
        this.cols = data.width;
        this.rows = data.height;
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
        for (const mesh of this.landmarks.children)
            if (mesh.userData.collider) yield mesh;
        for (const entry of this.loaded.values()) yield* entry.solids;
    }
    async load(id) {
        const info = this.tiles.get(id);
        const [{ scene: group }, index] = await Promise.all([
            this.loader.loadAsync(this.base + '/optimized/' + info.file),
            this.json('/v5/chunk_' + id + '.json'),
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
            // Free replaced source buffers rather than holding them until eviction.
            const removed = [];
            group.traverse((m) => {
                if (m.isMesh && !m.visible) removed.push(m);
            });
            for (const m of removed) m.removeFromParent();
            const active = new Set();
            group.traverse((m) => {
                if (m.isMesh) active.add(m.geometry);
            });
            for (const g of entry.geometries)
                if (!active.has(g)) {
                    g.dispose();
                    entry.geometries.delete(g);
                }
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
            entry.index = index;
            entry.info = info;
            entry.level = this.state.level;
            entry.detail = detail(this, info, index);
            group.add(entry.detail);
            entry.detail.traverse((m) => {
                if (m.isInstancedMesh) entry.instances.push(m);
                if (m.userData.collider) entry.solids.push(m);
            });
            if (this.wanted.has(id) && !this.closed) {
                this.scene.add(group);
                group.updateMatrixWorld(true);
                this.loaded.set(id, entry);
                this.dispatchEvent({
                    type: 'chunkload',
                    id,
                    meshes: entry.solids,
                });
                this.progress();
                this.failed.delete(id);
            } else this.release(entry);
        } catch (e) {
            this.release(entry);
            throw e;
        }
    }
    release(entry) {
        if (entry.group.parent)
            this.dispatchEvent({
                type: 'chunkunload',
                id: entry.info.id,
                meshes: entry.solids,
            });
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
        // Prefetch at most one leading tile on a sustained approach to a boundary.
        let ahead;
        if (this.lookAhead) {
            const [dx, dz] = this.lookAhead;
            const ax = Math.floor((x + dx) / this.size) - cx,
                az = Math.floor((z + dz) / this.size) - cz;
            if (ax || az) {
                ahead = cx + ax * (radius + 1) + '_' + (cz + az * (radius + 1));
                if (this.tiles.has(ahead)) next.add(ahead);
            }
        }
        const region = cx + '_' + cz + '_' + radius;
        if (this.region !== region) {
            this.region = region;
            const { west, north, dx, dz } = this.surface;
            const margin = [1250, 1600, 2200, 2800][radius - 1] || 2800;
            const first = Math.max(
                0,
                Math.floor((cx * this.size - margin - west) / dx),
            );
            const last = Math.min(
                this.cols - 1,
                Math.ceil(((cx + 1) * this.size + margin - west) / dx),
            );
            const geom = this.displayTerrain.geometry,
                index = geom.index;
            let count = 0;
            for (
                let row = Math.max(
                    0,
                    Math.floor((cz * this.size - margin - north) / dz),
                );
                row <
                Math.min(
                    this.rows - 1,
                    Math.ceil(((cz + 1) * this.size + margin - north) / dz),
                );
                row++
            ) {
                if (last <= first) break;
                const start = (row * (this.cols - 1) + first) * 6;
                const span = (last - first) * 6;
                index.array.set(
                    this.terrain.geometry.index.array.subarray(
                        start,
                        start + span,
                    ),
                    count,
                );
                count += span;
            }
            index.needsUpdate = true;
            geom.setDrawRange(0, count);
        }
        const changed =
            this.wanted.size !== next.size ||
            [...next].some((id) => !this.wanted.has(id));
        this.wanted = next;
        if (changed) this.progress();
        const distance = (id) => {
            let t = this.tiles.get(id);
            return Math.hypot(t.x + this.size / 2 - x, t.z + this.size / 2 - z);
        };
        const residentLimit = next.size + radius * 2 + 1;
        const complete = [...next].every((id) => this.loaded.has(id));
        for (const [id, entry] of this.loaded) {
            const d = distance(id);
            // Keep the outgoing ring during handover, but bound memory on teleports.
            if (
                !next.has(id) &&
                (d > (radius + 2) * this.size ||
                    this.loaded.size > residentLimit ||
                    complete)
            ) {
                this.release(entry);
                this.loaded.delete(id);
            } else {
                const near = d < [235, 375, 520, 650][this.state.level];
                if (near && entry.level !== this.state.level) {
                    const updated = detail(this, entry.info, entry.index);
                    this.dispatchEvent({
                        type: 'chunkunload',
                        id,
                        meshes: entry.solids,
                    });
                    entry.solids = entry.solids.filter(
                        (m) => !m.userData.collider,
                    );
                    entry.instances.forEach((m) => m.dispose());
                    entry.instances = [];
                    entry.detail.removeFromParent();
                    entry.detail = updated;
                    entry.group.add(updated);
                    updated.updateMatrixWorld(true);
                    updated.traverse((m) => {
                        if (m.isInstancedMesh) entry.instances.push(m);
                        if (m.userData.collider) entry.solids.push(m);
                    });
                    entry.level = this.state.level;
                    this.dispatchEvent({
                        type: 'chunkload',
                        id,
                        meshes: entry.solids,
                    });
                }
                for (const m of entry.detail.children)
                    m.visible = near || !!m.userData.collider;
            }
        }
        for (const id of [...next].sort((a, b) => distance(a) - distance(b))) {
            if (this.pending.size >= (this.state.level ? 3 : 2)) break;
            if (
                this.loaded.has(id) ||
                this.pending.has(id) ||
                performance.now() < (this.failed.get(id) || 0)
            )
                continue;
            if (id === ahead && this.pending.size) continue;
            this.pending.add(id);
            this.load(id)
                .catch((error) => {
                    if (this.closed) return;
                    this.dispatchEvent({ type: 'asseterror', id, error });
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
        if (this.closed) return;
        this.closed = true;
        if (this.sky) {
            this.sky.dispose();
            this.sun.removeFromParent();
            this.ambient.removeFromParent();
            Object.assign(this.scene, this.previous);
            [
                this.renderer.toneMappingExposure,
                this.renderer.shadowMap.enabled,
                this.renderer.shadowMap.type,
            ] = this.oldRender;
        }
        this.assets?.dispose();
        this.surface = null;
        this.focus = null;
        for (let entry of this.loaded.values()) this.release(entry);
        this.loaded.clear();
        this.displayTerrain?.removeFromParent();
        this.displayTerrain?.geometry.dispose();
        this.displayTerrain = null;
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
