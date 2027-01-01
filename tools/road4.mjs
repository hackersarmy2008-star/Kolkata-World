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

const spawns = map.getSpawnPoints();
assert.equal(spawns.length, 57);
import { deckIndex } from "../src/world/Decks.js";
const results = [];
// In addition to the original timed probes, replay the same distances as Phase 4.
// Smoother grades can carry a car across the verge onto a second lane in 220 ticks.
const replay = process.argv.includes("--replay");
const baseline = JSON.parse(await fs.readFile("tools/returns41.json"));
for (const [i, p] of spawns.entries()) {
  if (p.bridge || p.width > 13) continue;
  await visit(p);
  const sidewalks = [];
  for (const { solids, info } of map.loaded.values())
    for (const m of solids)
      if (m.material === map.materials.paving)
        sidewalks.push(deckIndex(m, info.x, info.z));
  for (const sign of [-1, 1]) {
    const target = baseline.find(([j, s]) => j === i && s === sign);
    if (replay && !target) continue;
    const yaw = p.heading + (sign * Math.PI) / 2;
    d.reset(0, p.x, p.z, yaw, p.y);
    const hits = new Set();
    let off = false,
      returned = false;
    function drive() {
      d.step({ gas: true });
      physics.contactPairsWith(d.body.collider(0), (c) =>
        physics.contactPair(d.body.collider(0), c, (m) => {
          if (m.numContacts()) hits.add(c.userData?.surface);
        }),
      );
    }
    for (let j = 0; j < (replay ? 360 : 220); j++) {
      drive();
      if (replay) {
        const at = d.body.translation();
        if (Math.hypot(at.x - p.x, at.z - p.z) >= target[2]) break;
      }
    }
    const q = d.body.translation(),
      len = Math.hypot(q.x - p.x, q.z - p.z);
    off = d.wheels.every((w) => {
      const { x, z } = w.contact,
        h = map.getRoadLevels(x, z);
      for (const lookup of sidewalks) lookup(x, z, h);
      return !h.length;
    });
    if (off) {
      // Restart facing the road at the same spot. Test real tyre impulses both ways.
      d.reset(0, q.x, q.z, yaw + Math.PI, map.heightAt(q.x, q.z));
      for (let j = 0; j < 360; j++) {
        drive();
        const v = d.body.translation();
        if (
          d.speed > 2 &&
          Math.hypot(v.x - p.x, v.z - p.z) < 3 &&
          map.getRoadLevels(v.x, v.z).length
        ) {
          returned = true;
          break;
        }
      }
    }
    results.push({
      i,
      sign,
      len: +len.toFixed(1),
      v: +d.speed.toFixed(1),
      off,
      returned,
      hits: [...hits],
    });
  }
}
const count = (f) => results.filter(f).length;
console.log({
  probes: results.length,
  allTyresOffRoad: count((t) => t.off),
  backOnRoad: count((t) => t.returned),
  pavingOnly: count((t) => t.hits.join() === "paving"),
});
if (process.argv[2] && !process.argv[2].startsWith("--"))
  await fs.writeFile(process.argv[2], JSON.stringify(results));
console.log(
  "return failures",
  results.filter((t) => t.off && !t.returned),
);
if (replay)
  assert.equal(
    count((t) => t.returned),
    77,
  );
else assert.ok(count((t) => t.returned) > 40);
assert.equal(
  count((t) => t.off && !t.returned && t.hits.join() === "paving"),
  0,
);
adapter.dispose();
map.dispose();
physics.free();
