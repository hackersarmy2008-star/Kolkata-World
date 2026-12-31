import assert from "node:assert/strict";
import fs from "node:fs/promises";
import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import { KolkataWorld } from "../src/world/KolkataWorld.js";
import { attachStaticMap } from "../src/world/Collision.js";
await R.init();
const materials = {};
for (const name of [
  "asphalt",
  "marking",
  "lattice",
  "lantern",
  "paving",
  "plaster",
  "brick",
  "concrete",
  "water",
  "grass",
  "railway",
  "soil",
]) {
  materials[name] = new T.MeshBasicMaterial({ side: T.DoubleSide });
  materials[name].name = name;
}
const scene = new T.Scene(),
  map = new KolkataWorld({ scene, materials });
map.json = async (p) => JSON.parse(await fs.readFile("public" + p));
const parse = map.loader.parseAsync.bind(map.loader);
map.loader.loadAsync = async (p) =>
  parse(new Uint8Array(await fs.readFile("public" + p)).buffer, "");
await map.init();
import { simulation } from "../simulator/drive.js";
import { bindRoad } from "../simulator/contact.js";
import { streetsGraph, trafficAI } from "../simulator/navigation.js";
const d = await simulation(true),
  physics = d.world;
const adapter = attachStaticMap(map, R, physics);
bindRoad(d, map);
async function visit(p) {
  // Use the same halo as isCollisionReady without loading a full view ring.
  const wanted = new Set();
  for (
    let i = Math.floor((p.x - 22) / 250);
    i <= Math.floor((p.x + 22) / 250);
    i++
  )
    for (
      let j = Math.floor((p.z - 22) / 250);
      j <= Math.floor((p.z + 22) / 250);
      j++
    )
      if (map.tiles.has(i + "_" + j)) wanted.add(i + "_" + j);
  for (const [id, entry] of map.loaded) {
    map.release(entry);
    map.loaded.delete(id);
  }
  assert.equal(adapter.groups.size, 1);
  map.wanted = wanted;
  for (const id of wanted) await map.load(id);
  assert.ok(map.isCollisionReady(p.x, p.z));
  physics.step();
}
const graph = streetsGraph(map.network, map.surface);
const spawns = map.getSpawnPoints();
assert.equal(spawns.length, 57);
let max = 0;
for (const [i, p] of spawns.entries()) {
  await visit(p);
  d.reset(i % 6, p.x, p.z, p.heading, p.y);
  for (let j = 0; j < 60; j++) d.step();
  const delta = Math.abs(d.body.translation().y - p.y - 0.56);
  max = Math.max(delta, max);
  assert.ok(delta < 0.22, p.label + " delta " + delta);
}
console.log("Suspension at 57 spawns, max resting deviation", max);
const x = -515.1835,
  z = 2013.77;
await visit({ x, z });
const levels = map.getRoadLevels(x, z);
assert.equal(levels.length, 2);
for (const h of levels) {
  const best = graph
    .nearby({ x, z }, 24)
    .map((i) => graph.pose(i, graph.edge(i).len / 2))
    .sort(
      (a, b) =>
        Math.hypot(a.x - x, a.z - z, 4 * (a.y - h)) -
        Math.hypot(b.x - x, b.z - z, 4 * (b.y - h)),
    )[0];
  d.reset(2, x, z, best.yaw, h);
  for (let j = 0; j < 135; j++) d.step({ gas: true });
  const p = d.body.translation();
  console.log("Stacked carriageway", h, p, d.speed);
  assert.ok(Math.abs(p.y - h - 0.56) < 0.4 && d.speed > 3);
}
const p = spawns[0];
await visit(p);
const ai = trafficAI(graph);
for (let i = 0; i < 600; i++) ai.advance([p], 0.05, i * 0.05, 8);
console.log("Active after 30s", ai.cars.filter(Boolean).length);
assert.ok(ai.cars.some((c) => c && c.v > 2));
const [dx, dz] = p.direction;
const target = physics.createRigidBody(
  R.RigidBodyDesc.kinematicPositionBased().setTranslation(
    p.x + dx * 14,
    p.y + 0.85,
    p.z + dz * 14,
  ),
);
const collider = physics.createCollider(
  R.ColliderDesc.cuboid(1.15, 0.8, 2),
  target,
);
d.reset(0, p.x, p.z, p.heading, p.y);
let contact = false;
for (let j = 0; j < 300; j++) {
  d.step({ gas: true });
  physics.contactPairsWith(collider, (c) => {
    if (c.parent() === d.body) contact = true;
  });
}
console.log("Kinematic obstacle hit", contact, d.speed);
assert.ok(contact && Math.abs(d.speed) < 1);
adapter.dispose();
map.dispose();
physics.free();
