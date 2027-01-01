import * as T from 'three';

// Per-cell records contain a basin ID (-1 on land) and three world-space vertices.
export function hydrology({ width, height, land }, grid, { levels, cells }) {
    const { west, north, dx, dz } = grid,
        cols = width - 1,
        size = cols * (height - 1);
    const offsets = new Uint32Array(size + 1),
        tiles = new Map();
    for (const k in cells) cells[k] = new Float64Array(cells[k]);
    function query(x, z) {
        const u = (x - west) / dx,
            v = (z - north) / dz,
            i = Math.floor(u),
            j = Math.floor(v);
        if (i < 0 || j < 0 || i >= cols || j >= height - 1) return;
        const a = cells[j * cols + i];
        if (!a) return;
        for (let k = 0; k < a.length; k += 10) {
            const X = a[k + 1],
                Z = a[k + 3],
                b = a[k + 4] - X,
                c = a[k + 6] - Z,
                d = a[k + 7] - X,
                e = a[k + 9] - Z;
            const det = b * e - c * d;
            if (!det) continue;
            const f = ((x - X) * e - (z - Z) * d) / det,
                g = ((z - Z) * b - (x - X) * c) / det;
            if (f < -1e-5 || g < -1e-5 || f + g > 1.00001) continue;
            const ground = a[k + 2] * (1 - f - g) + a[k + 5] * f + a[k + 8] * g,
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
            vertices = new Map();
        for (let cell = 0; cell < size; cell++) {
            offsets[cell] = indices.length;
            const a = cells[cell];
            if (!a) {
                for (let j = 0; j < 6; j++)
                    indices.push(geo.index.array[cell * 6 + j]);
                continue;
            }
            for (let k = 0; k < a.length; k += 10) {
                const id = a[k],
                    tx = Math.floor((a[k + 1] + a[k + 4] + a[k + 7]) / 750),
                    tz = Math.floor((a[k + 3] + a[k + 6] + a[k + 9]) / 750),
                    key = tx + '_' + tz;
                if (id >= 0 && !tiles.has(key)) tiles.set(key, []);
                for (let j = k + 1; j < k + 10; j += 3) {
                    const x = a[j],
                        y = a[j + 1],
                        z = a[j + 2],
                        hash = x + ',' + z;
                    if (!vertices.has(hash)) {
                        vertices.set(hash, p.length / 3);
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
                    indices.push(vertices.get(hash));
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
