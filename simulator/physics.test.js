import { simulation, cars } from "./drive.js";
import assert from "node:assert/strict";
let d = await simulation();
function run(n, k, g) {
  for (let i = 0; i < n; i++) d.step(k, g);
}
for (let i in cars) {
  d.reset(i);
  let ticks = 0;
  while (d.speed < 100 / 3.6 && ticks++ < 1200) d.step({ gas: true });
  assert.ok(ticks < 1200);
  assert.ok(Math.abs(d.body.translation().x - 4) < 0.1);
  let acceleration = ticks / 120;
  let z = d.body.translation().z;
  while (d.speed > 0.4 && ticks++ < 2000) d.step({ brake: true });
  let dist = z - d.body.translation().z;
  assert.ok(dist > 28 && dist < 48);
  console.log(
    cars[i][0],
    acceleration.toFixed(2),
    "s to 100",
    dist.toFixed(1),
    "m braking",
  );
  run(120, { brake: true });
  assert.ok(d.speed < -1);
}
for (let key of ["left", "right"]) {
  d.reset();
  run(300, { gas: true });
  run(90, { gas: true, [key]: true });
  console.log(key, d.body.translation(), d.side);
  assert.ok((d.body.translation().x - 4) * (key === "left" ? -1 : 1) > 1);
  run(80, { hand: true, [key]: true });
  console.log("slide", d.side);
  assert.ok(Math.abs(d.side) > 1);
}
d.reset();
d.block(0, 0, 50, 2);
run(600, { gas: true });
console.log("wall", d.body.translation(), d.speed);
assert.ok(d.body.translation().z > 3 && Math.abs(d.speed) < 1);
d.reset(0, 100, 200);
while (d.speed < 100 / 3.6) d.step({ gas: true }, 0.72);
const entry = d.body.translation().z;
run(415, { brake: true }, 0.72);
let wet = entry - d.body.translation().z;
console.log("wet braking", wet.toFixed(1));
assert.ok(wet > 44 && wet < 56);
for (const name of ["asphalt", "sand", "grass", "mud", "snow", "wet"]) {
  d.surfaceOverride = name === "wet" ? "asphalt" : name;
  const grip = name === "wet" ? 0.72 : 1;
  d.reset(1, 200, 200);
  d.body.setLinvel({ x: 0, y: 0, z: -19 }, true);
  run(10, {}, grip);
  let v = d.speed;
  run(55, { left: true }, grip);
  let spin = d.wheels[2].spin;
  run(55, { left: true, hand: true }, grip);
  assert.equal(d.wheels[2].spin, spin);
  assert.ok(d.slip > 1 && Math.abs(d.side) > 0.5);
  console.log(name, v.toFixed(2), d.side.toFixed(2));
  run(70, { right: true }, grip);
  assert.ok(d.steer < 0 && Number.isFinite(d.speed));
}
