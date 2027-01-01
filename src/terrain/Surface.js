// Projected metres, +X east, +Z south. The DEM stores pixel centres.
export function grid({ width, height, bounds, elevations, submerged }) {
    const dx = ((bounds.east - bounds.west) * 102792.61793995896) / width;
    const dz = ((bounds.north - bounds.south) * 111132) / height;
    const west = (bounds.west - 88.33695) * 102792.61793995896 + dx / 2;
    const north = (22.57205 - bounds.north) * 111132 + dz / 2;
    function ground(x, z) {
        const u = Math.max(0, Math.min(width - 1, (x - west) / dx)),
            v = Math.max(0, Math.min(height - 1, (z - north) / dz));
        const i = Math.min(width - 2, Math.floor(u)),
            j = Math.min(height - 2, Math.floor(v)),
            a = j * width + i;
        const p = u - i,
            q = v - j,
            e = elevations;
        return p + q <= 1
            ? e[a] * (1 - p - q) + e[a + 1] * p + e[a + width] * q
            : e[a + width + 1] * (p + q - 1) +
                  e[a + width] * (1 - p) +
                  e[a + 1] * (1 - q);
    }
    // Split at every DEM grid line and triangle diagonal. Interpolate the deck
    // offset as a third coordinate so ramp seams use the same edge samples.
    function conform(points, emit) {
        let parts = [points];
        for (const axis of [0, 1, 2]) {
            const coord = (p) =>
                axis === 0
                    ? (p[0] - west) / dx
                    : axis === 1
                      ? (p[1] - north) / dz
                      : (p[0] - west) / dx + (p[1] - north) / dz;
            const values = points.map(coord),
                max = Math.max(...values);
            for (
                let t = Math.floor(Math.min(...values)) + 1;
                t < max - 1e-9;
                t++
            ) {
                let next = [];
                for (const poly of parts) {
                    let lo = [],
                        hi = [],
                        prev = poly.at(-1),
                        p = coord(prev) - t;
                    for (const vertex of poly) {
                        const q = coord(vertex) - t;
                        if ((p < 0 && q > 0) || (p > 0 && q < 0)) {
                            let v = prev.map(
                                (a, i) => a + ((vertex[i] - a) * p) / (p - q),
                            );
                            lo.push(v);
                            hi.push(v);
                        }
                        if (q <= 0) lo.push(vertex);
                        if (q >= 0) hi.push(vertex);
                        prev = vertex;
                        p = q;
                    }
                    if (lo.length >= 3) next.push(lo);
                    if (hi.length >= 3) next.push(hi);
                }
                parts = next;
            }
        }
        for (let poly of parts)
            for (let j = 2; j < poly.length; j++)
                emit(poly[0], poly[j - 1], poly[j]);
    }
    return {
        submerged: new Set(submerged),
        ground,
        conform,
        dx,
        dz,
        west,
        north,
    };
}
