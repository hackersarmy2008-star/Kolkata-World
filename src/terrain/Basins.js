import * as T from 'three';

// Per-cell records contain a basin ID (-1 on land) and three world-space vertices.
export function hydrology(
    { width, height, land },
    grid,
    { levels, cells, vertices },
) {
    const { west, north, dx, dz } = grid,
        cols = width - 1,
        size = cols * (height - 1);
    const offsets = new Uint32Array(size + 1),
        tiles = new Map();
    for (const k in cells) cells[k] = new Int32Array(cells[k]);
    const xyz = new Float64Array(vertices);
    function query(x, z) {
        const u = (x - west) / dx,
            v = (z - north) / dz,
            i = Math.floor(u),
            j = Math.floor(v);
        if (i < 0 || j < 0 || i >= cols || j >= height - 1) return;
        const a = cells[j * cols + i];
        if (!a) return;
        for (let k = 0; k < a.length; k += 4) {
            const i0 = a[k + 1],
                i1 = a[k + 2],
                i2 = a[k + 3];
            const X = xyz[i0],
                Z = xyz[i0 + 2],
                b = xyz[i1] - X,
                c = xyz[i1 + 2] - Z,
                d = xyz[i2] - X,
                e = xyz[i2 + 2] - Z;
            const det = b * e - c * d;
            if (!det) continue;
            const f = ((x - X) * e - (z - Z) * d) / det,
                g = ((z - Z) * b - (x - X) * c) / det;
            if (f < -1e-5 || g < -1e-5 || f + g > 1.00001) continue;
            const ground =
                    xyz[i0 + 1] * (1 - f - g) +
                    xyz[i1 + 1] * f +
                    xyz[i2 + 1] * g,
                id = a[k],
                level = levels[id];
            return id < 0
                ? { ground }
                : { ground, id, level, depth: Math.max(0, level - ground) };
        }
    }
    function buildGround(mesh) {
        const geo = mesh.geometry,
            { position, color, uv } = geo.attributes;
        const p = Array.from(position.array),
            colors = Array.from(color.array),
            tex = Array.from(uv.array),
            indices = [],
            remap = new Uint32Array(xyz.length / 3);
        for (let cell = 0; cell < size; cell++) {
            offsets[cell] = indices.length;
            const a = cells[cell];
            if (!a) {
                for (let j = 0; j < 6; j++)
                    indices.push(geo.index.array[cell * 6 + j]);
                continue;
            }
            for (let k = 0; k < a.length; k += 4) {
                const i0 = a[k + 1],
                    i1 = a[k + 2],
                    i2 = a[k + 3];
                const id = a[k],
                    tx = Math.floor((xyz[i0] + xyz[i1] + xyz[i2]) / 750),
                    tz = Math.floor(
                        (xyz[i0 + 2] + xyz[i1 + 2] + xyz[i2 + 2]) / 750,
                    ),
                    key = tx + '_' + tz;
                if (id >= 0 && !tiles.has(key)) tiles.set(key, []);
                for (let j = k + 1; j < k + 4; j++) {
                    const offset = a[j],
                        x = xyz[offset],
                        y = xyz[offset + 1],
                        z = xyz[offset + 2],
                        slot = offset / 3;
                    if (!remap[slot]) {
                        remap[slot] = p.length / 3;
                        p.push(x - mesh.position.x, y, z - mesh.position.z);
                        tex.push(
                            (x - west) / (cols * dx),
                            1 - (z - north) / ((height - 1) * dz),
                        );
                        const t = Math.min(
                            1,
                            Math.max(0, (grid.ground(x, z) - y) * 0.5),
                        );
                        colors.push(
                            0.76 - 0.28 * t,
                            0.75 - 0.34 * t,
                            0.68 - 0.39 * t,
                        );
                    }
                    indices.push(remap[slot]);
                    if (id >= 0)
                        tiles
                            .get(key)
                            .push(x - tx * 250, levels[id], z - tz * 250);
                }
            }
        }
        offsets[size] = indices.length;
        for (const [name, array, n] of [
            ['position', p, 3],
            ['color', colors, 3],
            ['uv', tex, 2],
        ])
            geo.setAttribute(name, new T.Float32BufferAttribute(array, n));
        geo.deleteAttribute('normal');
        geo.setIndex(indices);
        geo.computeVertexNormals();
        for (const [k, a] of tiles) tiles.set(k, new Float32Array(a));
    }
    function waterMesh(info, material) {
        const a = tiles.get(info.id);
        if (!a) return;
        const geo = new T.BufferGeometry(),
            uv = [];
        for (let i = 0; i < a.length; i += 3)
            uv.push((a[i] + info.x) / 12, (a[i + 2] + info.z) / 12);
        geo.setAttribute('position', new T.BufferAttribute(a, 3));
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        geo.computeVertexNormals();
        return new T.Mesh(geo, material);
    }
    return {
        query,
        buildGround,
        waterMesh,
        offsets,
        landType: (x, z) =>
            ['grass', 'dirt', 'sand'][
                land[
                    Math.round((z - north) / dz) * width +
                        Math.round((x - west) / dx)
                ]
            ] || 'grass',
    };
}
