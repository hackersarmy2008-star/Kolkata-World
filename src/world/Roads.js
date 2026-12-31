import * as T from 'three';
export const widths = {
    motorway: 16,
    trunk: 13,
    primary: 11,
    secondary: 9,
    tertiary: 7,
    residential: 5,
    service: 3,
    unclassified: 5,
    footway: 1.5,
    path: 1.2,
    cycleway: 2,
};
export const howrah = 'way/204283631';
const key = (p) => p[0] + ',' + p[1];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, u) => a + (b - a) * u;
export function point(s, t, side = 0) {
    return [
        mix(s.a[0], s.b[0], t) - s.dz * side,
        mix(s.a[1], s.b[1], t) + s.dx * side,
        mix(s.h0, s.h1, t),
    ];
}
export function roads(features, grid, size, tiles) {
    const bins = new Map(),
        nodes = new Map(),
        segments = [];
    for (const feature of features) {
        const tags = feature.properties.tags || feature.properties;
        if (tags.tunnel && tags.tunnel !== 'no') continue;
        const lines =
            feature.type === 'LineString'
                ? [feature.coordinates]
                : feature.type === 'MultiLineString'
                  ? feature.coordinates
                  : [];
        const bridge = !!tags.bridge && tags.bridge !== 'no';
        const w =
            feature.id === howrah
                ? 20
                : clamp(
                      parseFloat(tags.width) || widths[tags.highway] || 4,
                      1,
                      30,
                  );
        for (const line of lines)
            for (let j = 1; j < line.length; j++) {
                const a = line[j - 1],
                    b = line[j],
                    len = Math.hypot(b[0] - a[0], b[1] - a[1]);
                if (len < 0.01) continue;
                const s = {
                    a,
                    b,
                    len,
                    dx: (b[0] - a[0]) / len,
                    dz: (b[1] - a[1]) / len,
                    w,
                    bridge,
                    tags,
                    id: feature.id,
                };
                for (const p of [a, b]) {
                    const k = key(p);
                    if (!nodes.has(k)) nodes.set(k, { ways: [], height: 0 });
                    const n = nodes.get(k);
                    n.ways.push(s);
                    if (bridge)
                        n.height = Math.max(
                            n.height,
                            5 * Math.max(1, parseInt(tags.layer) || 1),
                        );
                    if (feature.id === howrah)
                        n.height = 22 - grid.ground(...p);
                }
                segments.push(s);
            }
    }
    for (const s of segments) {
        const { a, b, len } = s,
            na = nodes.get(key(a)),
            nb = nodes.get(key(b));
        // Anchor cantilever deck above river, ease connected ways down at approaches.
        const lift = (t) =>
            s.id === howrah
                ? 22 - grid.ground(mix(a[0], b[0], t), mix(a[1], b[1], t))
                : s.bridge
                  ? mix(na.height, nb.height, t)
                  : Math.max(
                        0,
                        na.height - len * t * 0.14,
                        nb.height - len * (1 - t) * 0.14,
                    );
        const n = Math.ceil(len / 8);
        for (let j = 0; j < n; j++) {
            let p = point({ ...s, h0: 0, h1: 0 }, j / n),
                q = point({ ...s, h0: 0, h1: 0 }, (j + 1) / n);
            const id =
                Math.floor((p[0] + q[0]) / (2 * size)) +
                '_' +
                Math.floor((p[1] + q[1]) / (2 * size));
            if (!tiles.has(id)) continue;
            if (!bins.has(id)) bins.set(id, []);
            bins.get(id).push({
                ...s,
                a: p.slice(0, 2),
                b: q.slice(0, 2),
                len: len / n,
                h0: lift(j / n),
                h1: lift((j + 1) / n),
                first: j === 0,
                last: j === n - 1,
                offset: (len * j) / n,
                junction: j === 0 && na.ways.length >= 3,
                endJunction: j === n - 1 && nb.ways.length >= 3,
            });
        }
    }
    function nearest(x, z, range = 40) {
        let best = null;
        const r = Math.ceil((range + 5) / size);
        for (let i = -r; i <= r; i++)
            for (let j = -r; j <= r; j++) {
                const id =
                    Math.floor(x / size) + i + '_' + (Math.floor(z / size) + j);
                for (let s of bins.get(id) || []) {
                    const t = clamp(
                        ((x - s.a[0]) * s.dx + (z - s.a[1]) * s.dz) / s.len,
                        0,
                        1,
                    );
                    const [px, pz, h] = point(s, t),
                        distance = Math.hypot(x - px, z - pz);
                    if (
                        distance <= range &&
                        (!best || distance < best.distance)
                    )
                        best = {
                            x: px,
                            y:
                                s.id === howrah
                                    ? 22.22
                                    : grid.ground(px, pz) + 0.22 + h,
                            z: pz,
                            distance,
                            width: s.w,
                            direction: [s.dx, s.dz],
                            id: s.id,
                            name: s.tags.name,
                            bridge: s.bridge,
                        };
                }
            }
        return best;
    }
    return { bins, nearest, axis: segments.find((s) => s.id === howrah) };
}

export function buildRoads(info, network, grid, materials) {
    const group = new T.Group(),
        batches = new Map();
    group.name = 'Continuous street surfaces';
    function paint(s, points, material, offset) {
        let data = batches.get(material);
        if (!data) {
            data = { pos: [], uv: [] };
            batches.set(material, data);
        }
        grid.conform(points, (a, b, c) => {
            for (let [x, z, h] of [a, c, b]) {
                data.pos.push(
                    x - info.x,
                    (s.id === howrah ? 22 : grid.ground(x, z) + h) + offset,
                    z - info.z,
                );
                data.uv.push(x / 5, z / 5);
            }
        });
    }
    for (const s of network.bins.get(info.id) || []) {
        const w = s.w / 2;
        function strip(left, right, material, y, t0 = 0, t1 = 1) {
            paint(
                s,
                [
                    point(s, t0, left),
                    point(s, t1, left),
                    point(s, t1, right),
                    point(s, t0, right),
                ],
                material,
                y,
            );
        }
        strip(-w, w, materials.asphalt, 0.22);
        // Round joins belong to the original way nodes, not artificial tile cuts.
        for (const t of [0, 1])
            if (t ? s.last : s.first) {
                const [x, z, h] = point(s, t);
                paint(
                    s,
                    Array.from({ length: 12 }, (_, i) => [
                        x + w * Math.cos((i * Math.PI) / 6),
                        z + w * Math.sin((i * Math.PI) / 6),
                        h,
                    ]),
                    materials.asphalt,
                    0.22,
                );
            }
        if (s.w < 5) continue;
        if (!s.junction && !s.endJunction) {
            for (const side of [-1, 1]) {
                strip(side * w, side * (w + 1.35), materials.paving, 0.34);
                strip(
                    side * (w - 0.26),
                    side * (w - 0.14),
                    materials.marking,
                    0.245,
                );
            }
            for (let a = -(s.offset % 6); a < s.len; a += 6) {
                if (a + 2.7 > 0)
                    strip(
                        -0.068,
                        0.068,
                        materials.marking,
                        0.247,
                        Math.max(a, 0) / s.len,
                        Math.min(1, (a + 2.7) / s.len),
                    );
            }
        } else if (s.len >= 5 && s.w >= 7 && !s.bridge) {
            for (let x = -w + 0.45; x < w - 0.5; x += 0.87)
                strip(
                    x,
                    x + 0.44,
                    materials.marking,
                    0.25,
                    s.junction ? 0.55 : 0.07,
                    s.junction ? 0.92 : 0.44,
                );
        }
    }
    for (const [m, { pos, uv }] of batches) {
        let g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        g.computeVertexNormals();
        let mesh = new T.Mesh(g, m);
        mesh.receiveShadow = true;
        mesh.name = m.name;
        group.add(mesh);
    }
    return group;
}
