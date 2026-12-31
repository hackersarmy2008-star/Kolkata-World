import assert from "node:assert/strict";
import { Climate } from "./climate.js";
import { fleet, advance, signal } from "./mobility.js";
import { simulation } from "./drive.js";
import { surface, elevation } from "./surfaces.js";
let climate = new Climate();
for (let code of [0, 4, 5, 1, 6, 2, 7, 8, 3]) {
  for (let i = 0; i < 150; i++) climate.tick(code, 0.1, i * 0.1);
  assert.ok(climate.grip > 0 && climate.grip <= 1);
  if (code === 6) assert.ok(climate.wet > 0.9);
  if (code === 7) assert.ok(climate.snow > 0.9);
  if (code === 8) assert.ok(climate.dust > 0.9);
}
assert.ok(climate.wet < 0.1);
let cars = fleet();
for (let i = 0; i < 3000; i++) advance(cars, [], 0.05, i * 0.05);
assert.ok(
  cars.every(
    (c) => Number.isFinite(c.v) && Math.abs(c.x) < 860 && Math.abs(c.z) < 860,
  ),
);
assert.equal(signal(14, 0), "red");
let c = fleet()[0];
c.v = 8;
for (let j = 0; j < 85; j++) advance([c], [], 0.05, 14);
assert.ok(c.z >= 15 && c.v < 1);
let d = await simulation();
d.terrain = true;
for (let [x, z, t] of [
  [-560, 80, "sand"],
  [80, -720, "snow"],
  [560, 240, "mud"],
  [400, 80, "grass"],
  [0, 10, "asphalt"],
]) {
  assert.equal(surface(x, z), t);
  d.reset(0, x, z);
  for (let j = 0; j < 100; j++) d.step();
  assert.ok(Math.abs(d.body.translation().y - elevation(x, z) - 0.56) < 0.065);
}
console.log(
  "All weather modes, drying, traffic bounds, red light and terrain ride heights passed",
);
