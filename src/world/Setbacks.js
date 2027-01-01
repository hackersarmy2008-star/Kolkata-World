import * as T from 'three';
import earcut from 'earcut';

// Keep the source GLBs intact. Only replace a material batch when an owned
// footprint was cut. Both the renderer and Rapier consume the rebuilt batch.
export function setbacks(info, index, patch, ground) {
    const groups = new Map(),
        affected = new Set();
    for (const id of index.buildings || []) {
        const f = index.footprints[id];
        const polys =
            f.type === 'Polygon'
                ? [f.coordinates]
                : f.type === 'MultiPolygon'
                  ? f.coordinates
                  : [];
        const mat = ['plaster', 'brick', 'concrete'][id % 3];
        for (const poly of polys) {
            const ring = poly[0];
            const x = ring.reduce((sum, p) => sum + p[0], 0) / ring.length;
            const z = ring.reduce((sum, p) => sum + p[1], 0) / ring.length;
            if (
                x < info.x ||
                x >= info.x + 250 ||
                z < info.z ||
                z >= info.z + 250
            )
                continue;
            if (patch[id]) affected.add(mat);
            if (!groups.has(mat)) groups.set(mat, []);
            const tags = f.properties.tags || f.properties;
            const base = ground(x, z) - 0.5;
            const h = T.MathUtils.clamp(
                parseFloat(tags.height) ||
                    parseFloat(tags['building:levels']) * 3.2 ||
                    5 + (id % 5) * 3.1,
                2,
                150,
            );
            for (const part of patch[id] || [poly])
                groups.get(mat).push({ part, base, h });
        }
    }
    for (const [id, f] of Object.entries(index.footprints || {})) {
        if (patch[id])
            index.footprints[id] = {
                ...f,
                type: 'MultiPolygon',
                coordinates: patch[id],
            };
    }
    return (name) => {
        if (!affected.has(name)) return;
        const pos = [],
            uv = [];
        function vertex(p, y, u = p[0], v = p[1]) {
            pos.push(p[0] - info.x, y, p[1] - info.z);
            uv.push(u / 4, v / 4);
        }
        for (const { part, base, h } of groups.get(name)) {
            const flat = [],
                holes = [],
                top = base + h;
            for (const ring of part) {
                if (flat.length) holes.push(flat.length);
                const pts = ring.slice();
                if (pts.at(-1)[0] === pts[0][0] && pts.at(-1)[1] === pts[0][1])
                    pts.pop();
                if (
                    T.ShapeUtils.area(
                        pts.map(([x, z]) => new T.Vector2(x, z)),
                    ) >
                        0 !==
                    (ring === part[0])
                )
                    pts.reverse();
                flat.push(...pts);
                for (let i = 0; i < pts.length; i++) {
                    const a = pts[i],
                        b = pts[(i + 1) % pts.length],
                        l = Math.hypot(a[0] - b[0], a[1] - b[1]);
                    vertex(a, base, 0, 0);
                    vertex(b, base, l, 0);
                    vertex(b, top, l, h);
                    vertex(a, base, 0, 0);
                    vertex(b, top, l, h);
                    vertex(a, top, 0, h);
                }
            }
            for (const i of earcut(flat.flat(), holes).reverse())
                vertex(flat[i], top);
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        geo.computeVertexNormals();
        return geo;
    };
}
