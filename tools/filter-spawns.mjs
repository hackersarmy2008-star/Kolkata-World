import { grid } from '../src/terrain/Surface.js';
import fs from 'node:fs';
const dem = grid(JSON.parse(fs.readFileSync('public/map/terrain.json')));
const file = 'public/v6/spawns.json';
const safe = JSON.parse(fs.readFileSync(file)).filter((p) => {
    if (p.bridge) return true;
    const [dx, dz] = p.direction;
    for (const a of [-3, 0, 3])
        for (const b of [-1.55, 0, 1.55]) {
            const y =
                dem.ground(p.x + a * dx - b * dz, p.z + a * dz + b * dx) + 0.22;
            if (Math.abs(y - p.y) > 0.4) return false;
        }
    return true;
});
fs.writeFileSync(file, JSON.stringify(safe, null, 2) + '\n');
console.log('Safe count', safe.length);
