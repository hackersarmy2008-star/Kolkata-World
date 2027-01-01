import * as T from 'three';
import earcut from 'earcut';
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
export const approaches = new Set([
    'way/239266480',
    'way/239266483',
    'way/875641793',
    'way/875641794',
]);
// Slight crest with a level centre at the measured spawn.
export const deckY = (t) =>
    22 - 0.65 * Math.max(0, Math.abs(2 * t - 1) - 0.04) ** 2;
export function elevation(s, x, z, h, ground) {
    if (!s.profile) return ground(x, z) + h;
    const f = clamp(((x - s.a[0]) * s.dx + (z - s.a[1]) * s.dz) / s.len, 0, 1);
    return Math.max(ground(x, z), mix(s.profile[0], s.profile[1], f));
}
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
function junction(node) {
    // Convex envelope of incident carriageway edges at a shared graph node.
    // An unconnected overpass has no shared point and keeps its own deck.
    const points = [];
    for (const s of node.ways) {
        const w = s.w * 0.5;
        for (const sign of [-1, 1])
            points.push([-s.dz * w * sign, s.dx * w * sign]);
    }
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    function chain(list) {
        const out = [];
        for (const p of list) {
            while (out.length >= 2) {
                const a = out.at(-2),
                    b = out.at(-1);
                if (
                    (b[0] - a[0]) * (p[1] - a[1]) -
                        (b[1] - a[1]) * (p[0] - a[0]) >
                    1e-7
                )
                    break;
                out.pop();
            }
            out.push(p);
        }
        return out.slice(0, -1);
    }
    return chain(points).concat(chain(points.reverse()));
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
    // Limit approach grade in absolute metres. Relative DEM lifts alone
    // inherit steep embankment steps. Propagate through connected branches.
    const ends = segments.find((s) => s.id === howrah);
    const frontier = [];
    if (ends)
        for (const p of [ends.a, ends.b]) {
            const n = nodes.get(key(p));
            n.absolute = deckY(0);
            frontier.push(n);
        }
    for (const n of frontier)
        for (const s of n.ways) {
            if (s.id === howrah) continue;
            const a = nodes.get(key(s.a)),
                p = a === n ? s.b : s.a,
                b = nodes.get(key(p));
            const y = n.absolute - s.len * 0.052;
            if (
                y >
                    grid.ground(...p) +
                        (b.ways.some((e) => e.bridge) ? 3 : 0) &&
                y > (b.absolute ?? -Infinity)
            ) {
                b.absolute = y;
                frontier.push(b);
            }
        }
    for (const n of frontier) {
        const s = n.ways[0],
            p = nodes.get(key(s.a)) === n ? s.a : s.b;
        n.height = n.absolute - grid.ground(...p);
    }
    // Carry approach heights through short ways instead of resetting at every node.
    const queue = [];
    for (const n of nodes.values()) {
        n.owner = n.ways.reduce((a, b) => (a.w >= b.w ? a : b));
        if (n.height) queue.push(n);
    }
    for (let i = 0; i < queue.length; i++) {
        const n = queue[i];
        for (const s of n.ways) {
            if (s.bridge) continue;
            const a = nodes.get(key(s.a)),
                other = a === n ? nodes.get(key(s.b)) : a;
            const lift = n.height - s.len * 0.085;
            if (
                other.absolute == null &&
                lift > other.height &&
                !other.ways.some((w) => w.bridge)
            ) {
                other.height = lift;
                queue.push(other);
            }
        }
    }
    for (const s of segments) {
        const { a, b, len } = s,
            na = nodes.get(key(a)),
            nb = nodes.get(key(b));
        // Anchor cantilever deck above river, ease connected ways down at approaches.
        const profiled = na.absolute != null || nb.absolute != null;
        const abs = (t) =>
            s.id === howrah
                ? deckY(t)
                : mix(
                      na.absolute ?? grid.ground(...a) + na.height,
                      nb.absolute ?? grid.ground(...b) + nb.height,
                      t,
                  );
        const lift = (t) =>
            profiled
                ? abs(t) - grid.ground(mix(a[0], b[0], t), mix(a[1], b[1], t))
                : s.id === howrah
                  ? 22 - grid.ground(mix(a[0], b[0], t), mix(a[1], b[1], t))
                  : s.bridge
                    ? mix(na.height, nb.height, t)
                    : Math.max(
                          0,
                          na.height - len * t * 0.085,
                          nb.height - len * (1 - t) * 0.085,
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
                profile: profiled ? [abs(j / n), abs((j + 1) / n)] : null,
                h0: lift(j / n),
                h1: lift((j + 1) / n),
                capA:
                    j === 0 &&
                    na.owner === s &&
                    (na.ways.length === 1 ? true : junction(na)),
                capB:
                    j === n - 1 &&
                    nb.owner === s &&
                    (nb.ways.length === 1 ? true : junction(nb)),
                trimA: na.ways.length >= 3 ? na.owner.w * 0.5 + 1 : 0,
                trimB: nb.ways.length >= 3 ? nb.owner.w * 0.5 + 1 : 0,
                remaining: (len * (n - j - 1)) / n,
                first: j === 0,
                last: j === n - 1,
                offset: (len * j) / n,
                junction: j === 0 && na.ways.length >= 3,
                endJunction: j === n - 1 && nb.ways.length >= 3,
            });
        }
    }
    // Query small cells around the player rather than scanning nine 250 m tiles.
    const cells = new Map(),
        cellSize = 32;
    for (const parts of bins.values())
        for (const s of parts) {
            const id =
                Math.floor((s.a[0] + s.b[0]) / (2 * cellSize)) +
                '_' +
                Math.floor((s.a[1] + s.b[1]) / (2 * cellSize));
            if (!cells.has(id)) cells.set(id, []);
            cells.get(id).push(s);
        }
    function nearest(x, z, range = 40, collect) {
        if (!Number.isFinite(range) || range < 0 || range > 12000)
            throw new RangeError('Invalid query radius');
        let best = null;
        const r = Math.ceil((range + 5) / cellSize);
        for (let i = -r; i <= r; i++)
            for (let j = -r; j <= r; j++) {
                const id =
                    Math.floor(x / cellSize) +
                    i +
                    '_' +
                    (Math.floor(z / cellSize) + j);
                for (let s of cells.get(id) || []) {
                    const t = clamp(
                        ((x - s.a[0]) * s.dx + (z - s.a[1]) * s.dz) / s.len,
                        0,
                        1,
                    );
                    const [px, pz, h] = point(s, t),
                        distance = Math.hypot(x - px, z - pz);
                    if (
                        distance <= range &&
                        (collect || !best || distance < best.distance)
                    ) {
                        best = {
                            x: px,
                            y: elevation(s, px, pz, h, grid.ground) + 0.22,
                            z: pz,
                            distance,
                            profile: !!s.profile,
                            width: s.w,
                            direction: [s.dx, s.dz],
                            id: s.id,
                            name: s.tags.name,
                            bridge: s.bridge,
                            layer: Number(s.tags.layer) || 0,
                            surface: s.tags.surface || 'asphalt',
                            highway: s.tags.highway,
                            lift: h,
                        };
                        if (collect) collect.push(best);
                    }
                }
            }
        return best;
    }
    return { bins, nearest, axis: segments.find((s) => s.id === howrah) };
}

export function buildRoads(info, network, grid, materials, footprint) {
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
                    elevation(s, x, z, h, grid.ground) + offset,
                    z - info.z,
                );
                data.uv.push(x / 5, z / 5);
            }
        });
    }
    // The offline union contains ground surfaces only. Preserve every vertically
    // separated ramp and bridge as an independently interpolated ribbon.
    if (footprint)
        for (const [polys, material, lift] of [
            [footprint.road, materials.asphalt, 0.22],
            [footprint.walk, materials.paving, 0.275],
        ]) {
            for (const rings of polys) {
                const xy = [],
                    holes = [];
                for (const ring of rings) {
                    if (xy.length) holes.push(xy.length / 2);
                    for (const [x, z] of ring) xy.push(x, z);
                }
                const indices = earcut(xy, holes);
                for (let i = 0; i < indices.length; i += 3) {
                    const tri = [];
                    for (let k = i; k < i + 3; k++) {
                        const j = indices[k] * 2;
                        tri.push([xy[j], xy[j + 1], 0]);
                    }
                    paint({}, tri, material, lift);
                }
            }
        }
    for (const s of network.bins.get(info.id) || []) {
        const baked = footprint && !s.bridge && !s.h0 && !s.h1;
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
        if (!baked) strip(-w, w, materials.asphalt, 0.22);
        // Round joins belong to the original way nodes, not artificial tile cuts.
        if (!baked)
            for (const t of [0, 1])
                if (t ? s.capB : s.capA) {
                    const [x, z, h] = point(s, t);
                    const cap = t ? s.capB : s.capA;
                    if (cap !== true) {
                        if (cap.length >= 3)
                            paint(
                                s,
                                cap.map(([a, b]) => [x + a, z + b, h]),
                                materials.asphalt,
                                0.22,
                            );
                        continue;
                    }
                    paint(
                        s,
                        Array.from({ length: 8 }, (_, i) => [
                            x + w * Math.cos((i * Math.PI) / 4),
                            z + w * Math.sin((i * Math.PI) / 4),
                            h,
                        ]),
                        materials.asphalt,
                        0.22,
                    );
                }
        if (s.w < 5) continue;
        const start = clamp((s.trimA - s.offset) / s.len, 0, 1);
        const end = clamp(1 - (s.trimB - s.remaining) / s.len, 0, 1);
        if (start >= end) continue;
        const zebra =
            s.w >= 7 &&
            !s.bridge &&
            s.tags.junction !== 'roundabout' &&
            ((s.trimA && start > 0) || (s.trimB && end < 1)) &&
            (end - start) * s.len > 3;
        {
            for (const side of [-1, 1]) {
                if (!baked)
                    strip(
                        side * w,
                        side * (w + 1.35),
                        materials.paving,
                        0.275,
                        start,
                        end,
                    );
                strip(
                    side * (w - 0.26),
                    side * (w - 0.14),
                    materials.marking,
                    0.245,
                    start,
                    end,
                );
            }
            const lanes = Math.min(
                6,
                s.id === howrah
                    ? 6
                    : parseInt(s.tags.lanes) ||
                          (s.tags.junction === 'roundabout' ? 1 : 2),
            );
            const divided =
                s.w >= 11 &&
                !['yes', '1', '-1'].includes(s.tags.oneway) &&
                s.tags.junction !== 'roundabout';
            if (!zebra && lanes > 1 && s.w / lanes >= 2.4) {
                for (let lane = 1; lane < lanes; lane++) {
                    const offset = -w + (s.w * lane) / lanes;
                    if (divided && Math.abs(offset) < 0.3) continue;
                    for (let a = -(s.offset % 6); a < s.len; a += 6) {
                        const from = Math.max(start, a / s.len),
                            to = Math.min(end, (a + 2.7) / s.len);
                        if (to > from)
                            strip(
                                offset - 0.065,
                                offset + 0.065,
                                materials.marking,
                                0.247,
                                from,
                                to,
                            );
                    }
                }
            }
            if (divided && !zebra) {
                for (const side of [-1, 1])
                    strip(
                        side * 0.11,
                        side * 0.2,
                        materials.marking,
                        0.247,
                        start,
                        end,
                    );
            }
        }
        if (zebra) {
            for (let x = -w + 0.45; x < w - 0.5; x += 0.87)
                strip(
                    x,
                    x + 0.44,
                    materials.marking,
                    0.25,
                    start > 0 ? start : end - 2.6 / s.len,
                    start > 0 ? start + 2.6 / s.len : end,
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
