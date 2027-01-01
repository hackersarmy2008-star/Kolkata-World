import * as T from 'three';
import { point, howrah, approaches, deckY, elevation } from './Roads.js';

const box = new T.BoxGeometry(),
    pole = new T.CylinderGeometry(0.5, 0.5, 1, 9),
    bush = new T.IcosahedronGeometry(0.5, 1);
const matte = new T.MeshStandardMaterial({ roughness: 0.83 }),
    iron = new T.MeshStandardMaterial({ metalness: 0.54, roughness: 0.42 });
const rand = (n) => Math.abs(Math.sin(n * 768.764) * 45821.32) % 1;
const v = (a) => new T.Vector3(...a);
const up = new T.Vector3(0, 1, 0);
function kit(x0 = 0, z0 = 0, steel = iron) {
    const batches = new Map(),
        obj = new T.Object3D();
    function put(
        x,
        y,
        z,
        w,
        h,
        d,
        color,
        angle = 0,
        shape = box,
        m = matte,
        collider = false,
    ) {
        let key = shape.id + '_' + m.id + '_' + collider;
        if (!batches.has(key))
            batches.set(key, { shape, m, collider, list: [] });
        obj.position.set(x - x0, y, z - z0);
        obj.scale.set(w, h, d);
        if (typeof angle === 'number') obj.rotation.set(0, angle, 0);
        else obj.quaternion.copy(angle);
        obj.updateMatrix();
        batches.get(key).list.push([obj.matrix.clone(), color]);
    }
    function beam(a, b, width, color = 0x778389, depth = width) {
        let A = v(a),
            B = v(b),
            dir = B.clone().sub(A),
            length = dir.length();
        if (length < 0.01) return;
        put(
            ...A.lerp(B, 0.5).toArray(),
            width,
            length,
            depth,
            color,
            new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
            box,
            steel,
        );
    }
    function finish() {
        let g = new T.Group();
        for (const { shape, m, list, collider } of batches.values()) {
            let mesh = new T.InstancedMesh(shape, m, list.length);
            list.forEach(([matrix, color], i) => {
                mesh.setMatrixAt(i, matrix);
                mesh.setColorAt(i, new T.Color(color));
            });
            mesh.userData.collider = collider;
            mesh.castShadow = mesh.receiveShadow = true;
            g.add(mesh);
        }
        return g;
    }
    return { put, beam, finish };
}
export function buildLandmarks(world) {
    const { put, beam, finish } = kit(0, 0, world.materials.lattice);
    const s = world.network.axis;
    if (s) {
        const width = world.features.bridge.find(
            (f) => f.id === 'way/325369042',
        )?.coordinates[0];
        const half = width
            ? Math.min(
                  13,
                  Math.hypot(
                      width[0][0] - width[4][0],
                      width[0][1] - width[4][1],
                  ) / 2,
              )
            : 12.3;
        const deck = (t, y, side) => {
            const [x, z] = point({ ...s, h0: 0, h1: 0 }, t, side);
            return [x, deckY(t) + y, z];
        };
        const upper = (i) =>
            10 +
            12 * Math.sin((i * Math.PI) / 28) +
            42 * Math.pow(Math.abs((i - 14) / 14), 2);
        const grey = 0x636f76;
        for (let side of [-half, half]) {
            const angle = Math.atan2(s.dx, s.dz);
            // Segment the raised footways and rail colliders with the crest.
            for (let i = 0; i < 28; i++) {
                const t = (i + 0.5) / 28;
                put(
                    ...deck(t, 0.91, side),
                    0.16,
                    1.22,
                    s.len / 28 + 0.015,
                    0x737d81,
                    angle,
                    box,
                    iron,
                    true,
                );
                put(
                    ...deck(t, 0.225, (Math.sign(side) * (10 + half)) / 2),
                    half - 10,
                    0.13,
                    s.len / 28 + 0.01,
                    0x968e80,
                    angle,
                    box,
                    matte,
                    true,
                );
            }
            for (let i = 0; i <= 28; i++) {
                let t = i / 28,
                    h = upper(i);
                beam(
                    deck(t, -1, side),
                    deck(t, h, side),
                    i === 0 || i === 28 ? 2.6 : 0.68,
                    grey,
                );
                if (side > 0)
                    beam(deck(t, -1, -half), deck(t, -1, half), 0.92, grey);
                if (i === 28) break;
                let u = (i + 1) / 28;
                beam(deck(t, h, side), deck(u, upper(i + 1), side), 1.65, grey);
                beam(deck(t, 0.1, side), deck(u, 0.1, side), 1.3, grey);
                beam(deck(t, -0.64, side), deck(u, -0.64, side), 1.4, grey);
                for (let j = 0; j < 6; j++) {
                    const k = t + j / 168;
                    beam(deck(k, 0, side), deck(k, 1.45, side), 0.1);
                }
                if (i % 2 === 0) {
                    const inner = side * 0.76;
                    beam(deck(t, 0, side), deck(t, 6.8, side), 0.14);
                    beam(deck(t, 6.8, side), deck(t, 6.8, inner), 0.17);
                    put(
                        ...deck(t, 6.7, inner),
                        0.74,
                        0.19,
                        0.53,
                        0xffdf9c,
                        0,
                        box,
                        world.materials.lantern,
                    );
                }
                if (side > 0) {
                    let midpoint = deck((t + u) / 2, -0.59, 0);
                    put(
                        ...midpoint,
                        half * 2,
                        1.46,
                        s.len / 28 + 0.03,
                        0x655f58,
                        Math.atan2(s.dx, s.dz),
                    );
                }
                beam(deck(t, 1.45, side), deck(u, 1.45, side), 0.16);
                beam(deck(t, 0, side), deck(u, upper(i + 1), side), 0.73, grey);
                beam(deck(t, h, side), deck(u, 0, side), 0.52, grey);
                if (side > 0) {
                    beam(deck(t, h, -half), deck(t, h, half), 0.68);
                    beam(deck(t, h, -half), deck(u, upper(i + 1), half), 0.46);
                    beam(deck(t, h, half), deck(u, upper(i + 1), -half), 0.46);
                }
            }
            for (let t of [0, 1]) {
                const end = t === 0 ? -0.087 : 1.087;
                beam(deck(t, 52, side), deck(end, 5, side), 1.43, grey);
                beam(deck(t, 0, side), deck(end, 5, side), 1, grey);
                beam(deck(t, -1, side), deck(t, 52, side), 1.65, grey);
                for (let i = 0; i < 5; i++) {
                    const a = t + ((end - t) * i) / 5,
                        b = t + ((end - t) * (i + 1)) / 5;
                    beam(
                        deck(a, i, side),
                        deck(b, 52 - (47 * (i + 1)) / 5, side),
                        0.72,
                    );
                }
            }
        }
    }
    // Snap mapped ghat POIs to the nearest segment of the supplied river bank.
    const bank =
        world.features.water.find((f) => f.id === 'relation/18133767')
            ?.coordinates[0] || [];
    for (let f of [...world.features.objects, ...world.features.railway]) {
        if (
            f.type !== 'Point' ||
            !/(Babu Ghat|Prinsep Ghat|Babughat ferry|College Ghat|Nimtala Ghat)/i.test(
                f.properties.name,
            )
        )
            continue;
        const [x, z] = f.coordinates;
        let best = 500,
            p;
        for (let i = 1; i < bank.length; i++) {
            let [a, b] = bank[i - 1],
                dx = bank[i][0] - a,
                dz = bank[i][1] - b;
            let u = T.MathUtils.clamp(
                ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz),
                0,
                1,
            );
            let X = a + u * dx,
                Z = b + u * dz,
                len = Math.hypot(X - x, Z - z);
            if (len < best) {
                best = len;
                p = [X, Z];
            }
        }
        if (!p || best < 0.01) continue;
        const angle = Math.atan2(x - p[0], z - p[1]),
            base = world.heightAt(...p);
        for (const side of [-18, 18]) {
            const x = p[0] + Math.cos(angle) * side,
                z = p[1] - Math.sin(angle) * side;
            const end = [
                x + Math.sin(angle) * 13,
                base + 5,
                z + Math.cos(angle) * 13,
            ];
            beam([x, base + 1, z], end, 0.12);
            for (let k = 0; k < 14; k += 2)
                put(
                    x + Math.sin(angle) * k,
                    base + 0.5 + k * 0.3,
                    z + Math.cos(angle) * k,
                    0.12,
                    1.2,
                    0.12,
                    0x655d52,
                );
        }
        for (let j = 0; j < 21; j++)
            put(
                p[0] + Math.sin(angle) * j * 0.67,
                base + 0.2 * j,
                p[1] + Math.cos(angle) * j * 0.67,
                37,
                0.55,
                0.72,
                0xbc9871,
                angle,
                box,
                matte,
                true,
            );
    }
    return finish();
}
export function detail(world, info, index) {
    const { put, beam, finish } = kit(info.x, info.z);
    const lamps = [],
        lightPoints = [];
    const ground = (x, z) => world.heightAt(x, z);
    const inside = (x, z) =>
        x >= info.x &&
        z >= info.z &&
        x < info.x + world.size &&
        z < info.z + world.size;
    const { railway, objects, vegetation, landuse } = world.features;
    const buildings = index.footprints,
        level = world.state.level;
    // Bound point-in-polygon tests to the tile's intersecting footprints.
    const exclusion = [];
    for (const f of [
        ...Object.values(buildings),
        ...(index.water || []).map((i) => world.features.water[i]),
    ]) {
        const rings =
            f.type === 'Polygon'
                ? [f.coordinates]
                : f.type === 'MultiPolygon'
                  ? f.coordinates
                  : [];
        for (const [ring] of rings) {
            let x0 = Infinity,
                x1 = -Infinity,
                z0 = Infinity,
                z1 = -Infinity;
            for (const [x, z] of ring) {
                x0 = Math.min(x0, x);
                x1 = Math.max(x1, x);
                z0 = Math.min(z0, z);
                z1 = Math.max(z1, z);
            }
            exclusion.push({ x0, x1, z0, z1, ring });
        }
    }
    function clear(x, z, r = 0.35) {
        if (world.waterAt(x, z)) return false;
        if (
            world
                .getNearbyRoads(x, z, 16 + r)
                .some((s) => s.distance < s.width / 2 + r && s.lift < 3)
        )
            return false;
        for (const b of exclusion) {
            if (x < b.x0 - r || x > b.x1 + r || z < b.z0 - r || z > b.z1 + r)
                continue;
            let odd = false;
            for (let j = 1; j < b.ring.length; j++) {
                let [a, c] = b.ring[j - 1],
                    [u, v] = b.ring[j];
                if (c > z !== v > z && x < a + ((u - a) * (z - c)) / (v - c))
                    odd = !odd;
                const t = T.MathUtils.clamp(
                    ((x - a) * (u - a) + (z - c) * (v - c)) /
                        ((u - a) ** 2 + (v - c) ** 2 || 1),
                    0,
                    1,
                );
                if (
                    (x - a - t * (u - a)) ** 2 + (z - c - t * (v - c)) ** 2 <
                    r * r
                )
                    return false;
            }
            if (odd) return false;
        }
        return true;
    }
    for (let id of index.buildings || []) {
        let f = buildings[id],
            tags = f.properties.tags || f.properties;
        for (const poly of f.type === 'Polygon'
            ? [f.coordinates]
            : f.type === 'MultiPolygon'
              ? f.coordinates
              : []) {
            const ring = poly[0];
            if (!ring?.length) continue;
            let x = 0,
                z = 0;
            for (const [a, b] of ring) {
                x += a / ring.length;
                z += b / ring.length;
            }
            if (!inside(x, z) || (!level && id % 3 && !tags.shop)) continue;
            const h = T.MathUtils.clamp(
                parseFloat(tags.height) ||
                    parseFloat(tags['building:levels']) * 3.2 ||
                    5 + (id % 5) * 3.1,
                2,
                150,
            );
            const y = ground(x, z) - 0.5,
                roof = y + h;
            if (
                rand(id) > 0.42 &&
                h > 6 &&
                T.ShapeUtils.area(ring.map(([u, v]) => new T.Vector2(u, v))) **
                    2 >
                    64
            ) {
                put(x, roof + 0.84, z, 1.45, 1.65, 1.45, 0x30373b, 0, pole);
                put(x, roof + 1.7, z, 1.55, 0.11, 1.55, 0x171d1f, 0, pole);
            }
            let longest = 0,
                edge;
            for (let j = 1; j < ring.length; j++) {
                const [a, b] = ring[j - 1],
                    [u, v] = ring[j],
                    len = Math.hypot(u - a, v - b);
                if (len < 1) continue;
                const heading = Math.atan2(u - a, v - b);
                put(
                    (a + u) / 2,
                    roof + 0.28,
                    (b + v) / 2,
                    0.175,
                    0.56,
                    len,
                    [0xb2a18d, 0xd1c4ac, 0x8d8075, 0xb6997a][id % 4],
                    heading,
                );
                if (len > longest) {
                    longest = len;
                    edge = [(a + u) / 2, (b + v) / 2, heading];
                }
            }
            if (!edge || longest < 3) continue;
            const [a, b, heading] = edge;
            const side =
                Math.sign(
                    (a - x) * Math.cos(heading) - (b - z) * Math.sin(heading),
                ) || 1;
            function facade(
                dist,
                alt,
                width,
                height,
                thick,
                color,
                lateral = 0,
            ) {
                put(
                    a +
                        Math.cos(heading) * dist * side +
                        Math.sin(heading) * lateral,
                    y + alt,
                    b -
                        Math.sin(heading) * dist * side +
                        Math.cos(heading) * lateral,
                    thick,
                    height,
                    width,
                    color,
                    heading,
                );
            }
            const shop =
                tags.shop || tags.building === 'commercial' || id % 5 === 0;
            const w = Math.min(longest * 0.74, 5);
            facade(
                0.06,
                1.54,
                shop ? w : 1.32,
                2.92,
                0.14,
                shop ? 0x243b47 : 0x503a31,
            );
            if (level >= 2 && h > 6 && longest > 4) {
                facade(0.26, 4.6, 1.12, 0.65, 0.5, 0xc5c1ae);
                for (let i = 0; i < 4; i++)
                    facade(0.52, 4.41 + i * 0.12, 0.88, 0.044, 0.04, 0x515653);
                if (level === 3 && h > 9)
                    facade(0.55, 7.4, w, 0.12, 1.15, 0x9c8371);
            }
            if (level && !shop && longest > 6 && h > 4) {
                // Recessed entrance jambs and a painted lintel.
                for (const k of [-0.76, 0.76])
                    facade(0.14, 1.6, 0.17, 2.9, 0.28, 0xada192, k);
                facade(0.29, 3.1, 1.96, 0.16, 0.63, 0xb7a692);
                if (level >= 2 && longest > 11 && id % 4 === 0) {
                    for (const wing of [-1, 1]) {
                        const d = wing * 2.15;
                        const tx =
                            a +
                            Math.cos(heading) * 1.8 * side +
                            Math.sin(heading) * d;
                        const tz =
                            b -
                            Math.sin(heading) * 1.8 * side +
                            Math.cos(heading) * d;
                        if (clear(tx, tz, 1.1)) {
                            put(
                                tx,
                                ground(tx, tz) + 0.57,
                                tz,
                                0.22,
                                1.14,
                                2.1,
                                0xb39a80,
                                heading,
                            );
                            put(
                                tx,
                                ground(tx, tz) + 1.16,
                                tz,
                                0.28,
                                0.1,
                                2.2,
                                0x736951,
                                heading,
                            );
                            facade(
                                1.8,
                                1.21,
                                0.28,
                                1.7,
                                0.28,
                                0x948676,
                                wing * 1.08,
                            );
                        }
                    }
                }
            }
            // Shop shades, pilasters, split shutters and shallow bands.
            if (level && h > 5 && longest > 5) {
                const border = [0xc7ad86, 0xb2a187, 0x73877a, 0xb48b72][id % 4];
                facade(0.08, 3.54, longest * 0.98, 0.17, 0.24, border);
                for (const end of [-1, 1])
                    facade(
                        0.06,
                        1.96,
                        0.22,
                        3.14,
                        0.19,
                        border,
                        end * (longest * 0.5 - 0.2),
                    );
            }
            if (shop) {
                if (id % 3 === 1 && w > 2.8) {
                    for (let j = 0; j < 5; j++)
                        facade(
                            0.148,
                            0.89 + j * 0.32,
                            w,
                            0.037,
                            0.045,
                            0x778483,
                        );
                }
                if (level) {
                    facade(0.17, 1.65, 0.09, 2.5, 0.12, 0xc3b49c);
                    facade(0.24, 0.66, w, 0.22, 0.42, 0x756658);
                    for (let i = 0; i < 5; i++)
                        facade(
                            0.24,
                            3.02 + 0.07 * i,
                            w * 0.54,
                            0.025,
                            0.17,
                            0xf1dfa1,
                        );
                }
                facade(
                    0.14,
                    3.16,
                    w + 0.25,
                    0.52,
                    0.32,
                    [0xae4225, 0x186961, 0x295484][id % 3],
                );
                facade(0.59, 2.84, w + 0.36, 0.12, 1.25, 0xe2b45d);
                if (level >= 2) {
                    for (let k = 0; k < 8; k++)
                        facade(
                            1.19,
                            2.72,
                            (w + 0.36) / 8,
                            0.22,
                            0.09,
                            k % 2
                                ? 0xe1cb99
                                : [0xa64230, 0x146d68, 0x3a536f][id % 3],
                            ((k - 3.5) * (w + 0.36)) / 8,
                        );
                    for (const end of [-1, 1])
                        facade(
                            0.15,
                            1.63,
                            0.16,
                            2.6,
                            0.2,
                            0x776f61,
                            end * w * 0.49,
                        );
                    if (id % 3 === 0)
                        for (let j = 0; j < 7; j++)
                            facade(
                                0.16,
                                2.6 - j * 0.19,
                                w - 0.17,
                                0.16,
                                0.13,
                                0x596363,
                            );
                }
            }
            if (level && longest > 5 && id % 3 === 0)
                for (let n = 3.62; n < h - 1 && n < 24; n += 3.2) {
                    facade(0.52, n, w, 0.19, 1.1, 0xd1c6b4);
                    facade(1, n + 0.61, w, 0.83, 0.105, 0x51636b);
                    if (level > 1) {
                        facade(1, n + 1.07, w + 0.08, 0.07, 0.17, 0x292c30);
                        for (const side of [-1, 1])
                            facade(
                                0.52,
                                n + 0.61,
                                0.09,
                                0.83,
                                1,
                                0x59636a,
                                side * w * 0.5,
                            );
                    }
                }
        }
    }
    function tree(x, z, seed) {
        if (
            rand(seed + 8) >
                Math.min(
                    [0.28, 0.62, 0.85, 1][level],
                    [0, 0.28, 0.62, 1][world.vegetation ?? 3],
                ) ||
            !clear(x, z, 1.1)
        )
            return;
        let y = ground(x, z),
            h = 4 + rand(seed) * 5;
        put(x, y + h * 0.31, z, 0.31, h * 0.65, 0.31, 0x584639, 0, pole);
        for (let j = 0; j < (level ? 3 : 1); j++)
            put(
                x + Math.cos(j * 2) * 1.12,
                y + h * 0.69 + j * 0.57,
                z + Math.sin(j * 2),
                h * 0.63,
                h * (seed % 3 === 1 ? 0.88 : 0.64),
                h * 0.63,
                [0x405c30, 0x58713b, 0x6d8548][j],
                j,
                bush,
            );
    }
    for (const s of world.network.bins.get(info.id) || []) {
        const [x, z, h] = point(s, 0.5),
            angle = Math.atan2(s.dx, s.dz),
            y = elevation(s, x, z, h, world.surface.ground);
        if (s.bridge) {
            if (s.id === howrah) continue;
            if (approaches.has(s.id)) {
                // The two carriageways fan out here. No centre piers or
                // divider across the merging lanes.
                const run = s.len,
                    dy = s.profile ? s.profile[1] - s.profile[0] : 0;
                const q = new T.Quaternion().setFromEuler(
                    new T.Euler(-Math.atan2(dy, run), angle, 0, 'YXZ'),
                );
                put(
                    x,
                    y - 0.42,
                    z,
                    s.w + 0.2,
                    0.94,
                    Math.hypot(run, dy) + 0.03,
                    0x8b8882,
                    q,
                );
                continue;
            }
            const dy = s.profile ? s.profile[1] - s.profile[0] : 0;
            const pitch = new T.Quaternion().setFromEuler(
                new T.Euler(-Math.atan2(dy, s.len), angle, 0, 'YXZ'),
            );
            put(
                x,
                y - 0.42,
                z,
                s.w + 2,
                0.94,
                Math.hypot(s.len, dy) + 0.08,
                0x8b8882,
                pitch,
            );

            if (Math.floor(s.offset / 8) % 3 === 0 && clear(x, z, 0.86))
                put(
                    x,
                    y - h / 2,
                    z,
                    1.58,
                    h,
                    1.58,
                    0x918e89,
                    0,
                    pole,
                    matte,
                    true,
                );
            for (let side of [-1, 1]) {
                const lateral = side * (s.w / 2 + 0.65);
                const [xp, zp] = point(s, 0.5, lateral);
                // A second carriageway may merge at a shallow angle. Never
                // extrude a rail through its driving surface, even at a tip.
                if (
                    [0, 0.5, 1].some((t) => {
                        const [X, Z] = point(s, t, lateral);
                        return world
                            .getNearbyRoads(X, Z, 14)
                            .some(
                                (r) =>
                                    r.id !== s.id &&
                                    Math.abs(r.y - y - 0.22) < 1.1 &&
                                    r.distance < r.width / 2 + 0.35,
                            );
                    })
                )
                    continue;
                put(
                    xp,
                    y + 0.68,
                    zp,
                    0.28,
                    0.92,
                    Math.hypot(s.len, dy) + 0.06,
                    0xd8cbb2,
                    pitch,
                    box,
                    matte,
                    true,
                );
            }
            continue;
        }
        if (s.w < 5 || s.len < 3) continue;
        const [px, pz] = point(s, 0.5, s.w / 2 + 1.08);
        const py = ground(px, pz);
        if (h > 0.5 || (!level && rand(x + z) > 0.32) || !clear(px, pz, 0.6))
            continue;
        if (level && world.lamps && s.w >= 7 && rand(x + z * 31) > 0.95)
            lamps.push([px - info.x, py, pz - info.z]);
        if (s.junction || s.endJunction) {
            put(px, py + 1.81, pz, 0.085, 3.6, 0.085, 0x505458);
            put(px, py + 3.19, pz, 1.31, 0.72, 0.13, 0x125445, angle);
            put(px, py + 3.19, pz, 1, 0.1, 0.15, 0xe1dfcf, angle);
            for (let sign of [-1, 1]) {
                const a = [
                    px + 0.44 * Math.cos(angle),
                    py + 3.19,
                    pz - 0.44 * Math.sin(angle),
                ];
                beam(
                    a,
                    [
                        px + 0.16 * Math.cos(angle),
                        py + 3.19 + sign * 0.2,
                        pz - 0.16 * Math.sin(angle),
                    ],
                    0.105,
                    0xf8f5df,
                    0.18,
                );
            }
        }
        const seed = x * 0.273 + z;
        if (rand(seed) > 0.79) tree(px - s.dz * 1.23, pz + s.dx * 1.23, seed);
        if (s.w >= 7) {
            const i = Math.floor(s.offset / Math.max(0.01, s.len));
            const side = -s.w / 2 - 1;
            const [ax, az] = point(s, 0, side),
                [bx, bz] = point(s, 1, side);
            if ((i % 4 === 0 || s.last) && clear(ax, az, 0.21))
                put(
                    ax,
                    ground(ax, az) + 4,
                    az,
                    0.18,
                    8,
                    0.18,
                    0x565454,
                    angle,
                    pole,
                );
            if (i % (level ? 4 : 8) === 0 && clear(ax, az, 0.21)) {
                lightPoints.push(
                    new T.Vector3(
                        ax - s.dz * 1.3,
                        ground(ax, az) + 7.2,
                        az + s.dx * 1.3,
                    ),
                );
                beam(
                    [ax, ground(ax, az) + 7.1, az],
                    [ax - s.dz * 1.3, ground(ax, az) + 7.45, az + s.dx * 1.3],
                    0.09,
                );
                put(
                    ax - s.dz * 1.3,
                    ground(ax, az) + 7.36,
                    az + s.dx * 1.3,
                    0.72,
                    0.16,
                    0.36,
                    0xf8d8a5,
                    angle,
                    box,
                    world.materials.lantern,
                );
            }
            for (let k of [0, 0.39])
                beam(
                    [ax, ground(ax, az) + 7.64 + k, az],
                    [bx, ground(bx, bz) + 7.64 + k, bz],
                    0.045,
                    0x262527,
                );
        }
    }
    for (const id of index.railway || []) {
        const f = railway[id],
            t = f.properties;
        if (t.tunnel && t.tunnel !== 'no') continue;
        for (const line of f.type === 'LineString'
            ? [f.coordinates]
            : f.type === 'MultiLineString'
              ? f.coordinates
              : []) {
            for (let j = 1; j < line.length; j++) {
                let [x, z] = line[j - 1],
                    dx = line[j][0] - x,
                    dz = line[j][1] - z,
                    len = Math.hypot(dx, dz),
                    a = Math.atan2(dx, dz);
                const raised = t.bridge && t.bridge !== 'no';
                const n = Math.ceil(len / [5, 2.2, 1.12, 0.82][level]);
                for (let k = 0; k < n; k++) {
                    const X = x + (dx * (k + 0.5)) / n,
                        Z = z + (dz * (k + 0.5)) / n;
                    if (!inside(X, Z)) continue;
                    let y = ground(X, Z) + (raised ? 5 : 0);
                    put(
                        X,
                        y + (raised ? -0.2 : 0.14),
                        Z,
                        3.18,
                        raised ? 0.84 : 0.17,
                        len / n + 0.05,
                        0x686159,
                        a,
                        box,
                        matte,
                        !!raised,
                    );
                    if (
                        raised &&
                        k % Math.max(1, Math.round((24 * n) / len)) === 0 &&
                        clear(X, Z, 1)
                    )
                        put(
                            X,
                            y - 2.7,
                            Z,
                            1.5,
                            5,
                            1.5,
                            0x998f84,
                            a,
                            pole,
                            matte,
                            true,
                        );
                    if (!level) continue;
                    put(X, y + 0.29, Z, 2.55, 0.12, 0.25, 0x624a39, a);
                    for (let side of [-0.838, 0.838])
                        put(
                            X + (dz / len) * side,
                            y + 0.43,
                            Z - (dx / len) * side,
                            0.095,
                            0.17,
                            len / n + 0.07,
                            0x838790,
                            a,
                        );
                }
            }
        }
    }
    for (const [source, ids] of [
        [objects, index.street_objects],
        [vegetation, index.vegetation],
    ]) {
        for (let id of ids || []) {
            const f = source[id];
            if (f.type !== 'Point') continue;
            const [x, z] = f.coordinates,
                t = f.properties,
                y = ground(x, z);
            if (
                !inside(x, z) ||
                !clear(x, z, t.highway === 'bus_stop' ? 2.5 : 0.4)
            )
                continue;
            if (t.natural === 'tree') tree(x, z, id);
            if (t.natural === 'shrub')
                put(x, y + 0.6, z, 1.7, 1.3, 1.7, 0x4c7036, 0, bush);
            if (t.highway === 'bus_stop') {
                put(x, y + 2.68, z, 4.8, 0.17, 1.6, 0x3e7379);
                for (let k of [-1.93, 1.93])
                    put(x + k, y + 1.34, z - 0.52, 0.12, 2.68, 0.12, 0x555e62);
                put(x, y + 0.53, z, 3.8, 0.19, 0.64, 0x91674a);
                put(
                    x,
                    y + 1.68,
                    z - 0.64,
                    3.8,
                    1.6,
                    0.11,
                    0x557886,
                    0,
                    box,
                    matte,
                    true,
                );
                put(x, y + 2.58, z + 0.72, 4.7, 0.28, 0.09, 0x286694);
                for (const k of [-1.5, 1.5])
                    put(x + k, y + 0.25, z, 0.15, 0.5, 0.45, 0x504d49);
            }
            if (t.amenity === 'bench') {
                put(x, y + 0.63, z, 1.8, 0.16, 0.55, 0x724431);
                put(x, y + 0.92, z - 0.25, 1.8, 0.55, 0.12, 0x865535);
            }
            if (t.amenity === 'waste_basket')
                put(x, y + 0.53, z, 0.58, 1, 0.58, 0x2f605e, 0, pole);
            if (
                t.highway === 'street_lamp' ||
                t.highway === 'traffic_signals' ||
                t.power === 'pole'
            ) {
                put(x, y + 3, z, 0.15, 6, 0.15, 0x444542, 0, pole);
                put(
                    x,
                    y + 6,
                    z,
                    0.6,
                    0.32,
                    0.45,
                    t.highway === 'traffic_signals' ? 0xdd4535 : 0xf6dda9,
                    0,
                    box,
                    t.highway === 'street_lamp'
                        ? world.materials.lantern
                        : matte,
                );
            }
        }
    }
    // Sparse riparian cover only on dry land close to a mapped shore.
    if (index.water?.length && world.vegetation !== 0)
        for (let i = 1; i <= 60 * (1 + level); i++) {
            const x = info.x + rand(i + info.z) * 250,
                z = info.z + rand(i + info.x + 53) * 250;
            if (
                !world.waterAt(x + 7, z) &&
                !world.waterAt(x - 7, z) &&
                !world.waterAt(x, z + 7) &&
                !world.waterAt(x, z - 7)
            )
                continue;
            if (!clear(x, z, 1)) continue;
            if (i % 7 === 0) tree(x, z, i);
            else
                put(
                    x,
                    ground(x, z) + 0.19,
                    z,
                    1.3,
                    0.65,
                    1.1,
                    i % 2 ? 0x687744 : 0x747948,
                    i,
                    bush,
                );
        }
    for (let id of index.landuse || []) {
        let f = landuse[id];
        if (
            !['forest', 'grass', 'recreation_ground'].includes(
                f.properties.landuse,
            ) ||
            f.type !== 'Polygon'
        )
            continue;
        let poly = f.coordinates[0].map(([x, z]) => new T.Vector2(x, z));
        for (let i = 0; i < [15, 48, 80, 130][level]; i++) {
            let x = info.x + rand(id + i) * world.size,
                z = info.z + rand(id + i + 749) * world.size;
            let odd = false;
            for (let j = 1; j < poly.length; j++) {
                let a = poly[j - 1],
                    b = poly[j];
                if (
                    a.y > z !== b.y > z &&
                    x < a.x + ((b.x - a.x) * (z - a.y)) / (b.y - a.y)
                )
                    odd = !odd;
            }
            if (odd && clear(x, z, 0.6)) {
                if (i % 6 === 0) tree(x, z, id + i);
                if (i % 7 === 0)
                    put(
                        x,
                        ground(x, z) + 0.1,
                        z,
                        1.2,
                        0.45,
                        0.95,
                        0x81776a,
                        i,
                        bush,
                    );
                else
                    put(
                        x,
                        ground(x, z) + 0.22,
                        z,
                        0.93,
                        0.62,
                        0.89,
                        0x73884d,
                        0,
                        bush,
                    );
            }
        }
    }
    const group = finish();
    group.userData.lightPoints = lightPoints;
    if (lamps.length) {
        const lod = new T.LOD(),
            near = new T.Group();
        world.lamps.traverse((obj) => {
            if (!obj.isMesh) return;
            const instances = new T.InstancedMesh(
                obj.geometry,
                obj.material,
                lamps.length,
            );
            lamps.forEach((point, i) =>
                instances.setMatrixAt(
                    i,
                    new T.Matrix4()
                        .makeTranslation(...point)
                        .multiply(obj.matrixWorld),
                ),
            );
            near.add(instances);
        });
        lod.addLevel(near, 0);
        lod.addLevel(new T.Group(), 265);
        group.add(lod);
    }
    return group;
}
