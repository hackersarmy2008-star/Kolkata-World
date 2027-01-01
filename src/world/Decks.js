// Small per-tile triangle index. Read the same Float32 positions as collision and
// rendering so a query near a kerb cannot snap onto an adjacent centreline.
const key = (x, z) => x * 65536 + z;
export function deckIndex(mesh, ox, oz) {
    const p = mesh.geometry.attributes.position,
        cells = new Map();
    for (let i = 0; i < p.count; i += 3) {
        const x0 = p.getX(i),
            x1 = p.getX(i + 1),
            x2 = p.getX(i + 2);
        const z0 = p.getZ(i),
            z1 = p.getZ(i + 1),
            z2 = p.getZ(i + 2);
        for (
            let x = Math.floor(Math.min(x0, x1, x2) / 16);
            x <= Math.floor(Math.max(x0, x1, x2) / 16);
            x++
        )
            for (
                let z = Math.floor(Math.min(z0, z1, z2) / 16);
                z <= Math.floor(Math.max(z0, z1, z2) / 16);
                z++
            ) {
                const k = key(x, z);
                if (!cells.has(k)) cells.set(k, []);
                cells.get(k).push(i);
            }
    }
    return (X, Z, levels) => {
        const x = X - ox,
            z = Z - oz;
        for (const i of cells.get(
            key(Math.floor(x / 16), Math.floor(z / 16)),
        ) || []) {
            const ax = p.getX(i),
                az = p.getZ(i),
                dx = x - ax,
                dz = z - az;
            const bx = p.getX(i + 1) - ax,
                bz = p.getZ(i + 1) - az,
                cx = p.getX(i + 2) - ax,
                cz = p.getZ(i + 2) - az;
            const det = bx * cz - bz * cx;
            if (Math.abs(det) < 1e-10) continue;
            const b = (dx * cz - dz * cx) / det,
                c = (bx * dz - bz * dx) / det;
            if (b < -1e-6 || c < -1e-6 || b + c > 1.000001) continue;
            const y =
                p.getY(i) * (1 - b - c) + b * p.getY(i + 1) + c * p.getY(i + 2);
            if (!levels.some((v) => Math.abs(v - y) < 0.01)) levels.push(y);
        }
    };
}
