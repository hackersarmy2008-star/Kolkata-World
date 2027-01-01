import { Matrix4, Quaternion, Vector3 } from 'three';

// Copy each solid once on chunkload. All returned data is independent of the
// renderer and remains valid after mesh eviction. Positions are world metres.
export function* staticShapes(meshes) {
    const local = new Matrix4(),
        world = new Matrix4();
    const position = new Vector3(),
        scale = new Vector3(),
        rotation = new Quaternion();
    for (const mesh of meshes) {
        mesh.updateWorldMatrix(true, false);
        const geometry = mesh.geometry;
        const surface = mesh.material.name || mesh.name || 'structure';
        for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
            if (mesh.isInstancedMesh) {
                mesh.getMatrixAt(i, local);
                world.multiplyMatrices(mesh.matrixWorld, local);
            } else world.copy(mesh.matrixWorld);
            // The map kits use unit boxes with rotation and independent scaling.
            if (geometry.type === 'BoxGeometry' && mesh.isInstancedMesh) {
                world.decompose(position, rotation, scale);
                const { width, height, depth } = geometry.parameters;
                yield {
                    kind: 'cuboid',
                    surface,
                    center: position.toArray(),
                    rotation: rotation.toArray(),
                    halfExtents: [width, height, depth].map(
                        (v, j) => Math.abs(v * scale.getComponent(j)) * 0.5,
                    ),
                };
                continue;
            }
            const a = geometry.getAttribute('position'),
                index = geometry.index;
            if (mesh.name === 'Kolkata Real Terrain' && index) {
                // Basin vertices and the DEM are already indexed. Avoid a second
                // string-key weld and hundreds of thousands of temporary vectors.
                const vertices = a.clone().applyMatrix4(world).array;
                yield {
                    kind: 'trimesh',
                    surface,
                    vertices,
                    indices: new Uint32Array(index.array),
                };
                continue;
            }
            const vertices = [],
                indices = [],
                unique = new Map();
            function vertex(j) {
                position
                    .fromBufferAttribute(a, index ? index.getX(j) : j)
                    .applyMatrix4(world);
                // Weld UV and normal splits at the output buffer's precision.
                const x = Math.fround(position.x),
                    y = Math.fround(position.y),
                    z = Math.fround(position.z);
                if (!Number.isFinite(x + y + z))
                    throw new RangeError('Invalid collider vertex');
                const key = x + ',' + y + ',' + z;
                if (!unique.has(key)) {
                    unique.set(key, vertices.length / 3);
                    vertices.push(x, y, z);
                }
                return unique.get(key);
            }
            const ab = new Vector3(),
                ac = new Vector3(),
                origin = new Vector3();
            for (let j = 0; j + 2 < (index?.count ?? a.count); j += 3) {
                const u = vertex(j),
                    v = vertex(j + 1),
                    w = vertex(j + 2);
                if (u === v || v === w || u === w) continue;
                origin.fromArray(vertices, u * 3);
                ab.fromArray(vertices, v * 3).sub(origin);
                ac.fromArray(vertices, w * 3).sub(origin);
                if (ab.cross(ac).lengthSq() > 1e-16) indices.push(u, v, w);
            }
            if (indices.length)
                yield {
                    kind: 'trimesh',
                    surface,
                    vertices: new Float32Array(vertices),
                    indices: new Uint32Array(indices),
                };
        }
    }
}

// Optional adapter. The host owns the Rapier module and world. Call after
// map.init(), before streaming. No bodies, simulation steps or render loops.
export function attachStaticMap(map, R, physics) {
    const groups = new Map();
    function remove({ id }) {
        for (const collider of groups.get(id) || [])
            physics.removeCollider(collider, false);
        groups.delete(id);
    }
    function add({ id, meshes }) {
        remove({ id });
        const colliders = [];
        groups.set(id, colliders);
        try {
            for (const s of staticShapes(meshes)) {
                let desc;
                if (s.kind === 'cuboid') {
                    const [x, y, z, w] = s.rotation;
                    desc = R.ColliderDesc.cuboid(...s.halfExtents)
                        .setTranslation(...s.center)
                        .setRotation({ x, y, z, w });
                } else desc = R.ColliderDesc.trimesh(s.vertices, s.indices);
                const collider = physics.createCollider(desc);
                collider.userData = { tile: id, surface: s.surface };
                colliders.push(collider);
            }
        } catch (error) {
            remove({ id });
            throw error;
        }
    }
    if (map.loaded.size || map.pending.size)
        throw Error('Attach before the first stream');
    add({ id: 'global', meshes: map.getCollisionMeshes() });
    map.addEventListener('chunkload', add);
    map.addEventListener('chunkunload', remove);
    return {
        groups,
        dispose() {
            map.removeEventListener('chunkload', add);
            map.removeEventListener('chunkunload', remove);
            for (const id of groups.keys()) remove({ id });
        },
    };
}
