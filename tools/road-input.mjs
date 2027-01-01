import fs from 'node:fs';
import { roads, point, howrah } from '../src/world/Roads.js';
import { grid } from '../src/terrain/Surface.js';
const read = (p) => JSON.parse(fs.readFileSync('public/' + p + '.json'));
const manifest = read('optimized/manifest'),
    tiles = new Map(manifest.chunks.map((t) => [t.id, t]));
const dem = grid(read('map/terrain'));
const net = roads(read('map/chunks/roads_features'), dem, 250, tiles);
const lines = [],
    candidates = [],
    edges = [];
for (const [tile, parts] of net.bins)
    for (const s of parts) {
        const [x, z, h] = point(s, 0.5);
        const flat = !s.bridge && !s.h0 && !s.h1;
        if (flat) lines.push([...s.a, ...s.b, s.w]);
        const motor =
            /^(motorway|trunk|primary|secondary|tertiary|residential|service|unclassified|living_street)(_link)?$/.test(
                s.tags.highway,
            );
        if (!motor) continue;
        edges.push([s.a, s.b]);
        if (
            s.w < 5 ||
            s.len < 4 ||
            (!flat && s.id !== howrah) ||
            s.junction ||
            s.endJunction ||
            s.tags.access === 'private' ||
            s.tags.motor_vehicle === 'no'
        )
            continue;
        const sign = s.tags.oneway === '-1' ? -1 : 1;
        const y = s.id === howrah ? 22.22 : dem.ground(x, z) + 0.22 + h;
        if (
            flat &&
            [-3, 3].some(
                (d) =>
                    Math.abs(
                        dem.ground(x + s.dx * d, z + s.dz * d) + 0.22 - y,
                    ) > 0.27,
            )
        )
            continue;
        candidates.push({
            x,
            y,
            z,
            id: s.id,
            name: s.tags.name,
            direction: [s.dx * sign, s.dz * sign],
            heading: Math.atan2(-sign * s.dx, -sign * s.dz),
            surface: s.tags.surface || 'asphalt',
            bridge: s.bridge,
            width: s.w,
            tile,
        });
    }
console.log(JSON.stringify({ lines, candidates, edges }));
