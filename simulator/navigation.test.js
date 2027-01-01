import assert from "node:assert/strict";
import { streetsGraph, trafficAI } from "./navigation.js";
const segments = Array.from({ length: 10 }, (_, i) => ({
  id: "test",
  a: [0, 100 - i * 8],
  b: [0, 92 - i * 8],
  w: 9,
  dx: 0,
  dz: -1,
  len: 8,
  h0: 0,
  h1: 0,
  tags: { highway: "primary" },
  endJunction: i === 3,
}));
const graph = streetsGraph(
  { bins: new Map([["0_0", segments]]) },
  { ground: () => 0 },
);
const ai = trafficAI(graph);
const player = { x: 21, z: 90, y: 0.22 };
const car = {
  id: 0,
  i: 1,
  d: 3,
  v: 8,
  pass: 0,
  n: 0,
  ...graph.pose(1, 3, 2.25),
};
assert.ok(car.x < 0);
ai.cars[0] = car;
for (let i = 0; i < 180; i++) ai.advance([player], 0.05, 12 + i * 0.05, 1);
console.log("Held on red", car.z, car.v);
assert.ok(car.z > 68 && car.z < 74 && car.v < 0.1);
for (let i = 0; i < 55; i++) ai.advance([player], 0.05, 24 + i * 0.05, 1);
assert.ok(car.z < 68 && car.v > 2);
const lead = { x: car.x, y: car.y, z: car.z - 11 };
for (let i = 0; i < 65; i++) ai.advance([lead], 0.05, 27 + i * 0.05, 1);
console.log("Player clearance", car.z - lead.z, car.v);
assert.ok(car.z - lead.z > 4 && car.v < 0.4);
