import fs from "node:fs";
import assert from "node:assert/strict";
import { hydrology } from "../src/terrain/Basins.js";
import { grid } from "../src/terrain/Surface.js";
const read = (name) =>
  JSON.parse(fs.readFileSync("public/v41/" + name + ".json"));
const data = read("terrain"),
  basins = read("basins"),
  dem = grid(data),
  hydro = hydrology(data, dem, read("hydro"));
let wet = 0,
  shallow = 0,
  maxBedError = -Infinity,
  maxAreaError = 0;
for (const a of Object.values(basins.cells)) {
  let area = 0;
  for (let i = 0; i < a.length; i += 10) {
    const det =
      (a[i + 4] - a[i + 1]) * (a[i + 9] - a[i + 3]) -
      (a[i + 6] - a[i + 3]) * (a[i + 7] - a[i + 1]);
    area += Math.abs(det) / 2;
    if (a[i] < 0 || Math.abs(det) < 0.001) continue;
    const x = (a[i + 1] + a[i + 4] + a[i + 7]) / 3,
      z = (a[i + 3] + a[i + 6] + a[i + 9]) / 3;
    const q = hydro.query(x, z);
    assert.equal(q?.id, a[i], [x, z].join());
    for (let j = i + 2; j < i + 10; j += 3)
      maxBedError = Math.max(maxBedError, a[j] - q.level);
    wet++;
    if (q.depth <= 0.7) shallow++;
  }
  maxAreaError = Math.max(maxAreaError, Math.abs(area - dem.dx * dem.dz));
}
console.log({ wet, shallow, maxAreaError, maxBedError });
assert.ok(maxAreaError < 0.01 && maxBedError < 0 && shallow > 0);
for (const [x, z] of [
  [-361.5, 1260.6],
  [1026.766, -1446.046],
])
  assert.equal(hydro.query(x, z).level, 0.62);
assert.equal(hydro.query(-315, 1528.3)?.level, undefined);
