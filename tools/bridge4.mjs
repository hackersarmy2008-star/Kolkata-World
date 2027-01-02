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
const a = map.network.axis;
map.wanted = new Set();
for (let i = 2; i <= 5; i++)
  for (let j = -7; j <= -6; j++) {
    const id = i + "_" + j;
    map.wanted.add(id);
    await map.load(id);
  }
assert.equal(map.getSurfaceType(1026.766, -1446.046, 22.78), "bridge deck");
assert.equal(map.getSurfaceType(1026.766, -1446.046, 0.62), "deep water");
const graph = streetsGraph(map.network, map.surface);
for (const sign of [1, -1]) {
  const start = sign > 0 ? a.a : a.b;
  const x = start[0] - sign * a.dx * 6,
    z = start[1] - sign * a.dz * 6;
  const y = map.getRoadHeight(x, z, 21);
  d.reset(0, x, z, Math.atan2(-a.dx * sign, -a.dz * sign), y);
  let distance = 0,
    max = 0;
  for (let i = 0; i < 3600 && distance < a.len + 14; i++) {
    d.step({ gas: d.speed < 28 });
    const q = d.body.translation();
    distance = sign * ((q.x - x) * a.dx + (q.z - z) * a.dz);
    const road = d.deck(q.x, q.z, q.y - 0.56);
    assert.ok(road != null, "lost deck " + JSON.stringify(q));
    max = Math.max(max, Math.abs(q.y - 0.56 - road));
  }
  console.log({ sign, distance, max });
  assert.ok(distance > a.len + 13 && max < 0.3);
  const ai = trafficAI(graph);
  let i =
    graph.nearby({ x, z }, 22).find((i) => {
      const s = graph.edge(i);
      return s.id === a.id && (sign > 0 ? s.first : s.last);
    }) * sign;
  const car = { id: 0, i, d: 0, v: 10, pass: 0, n: 0, ...graph.pose(i, 0, 4) };
  ai.cars[0] = car;
  let steps = 0;
  while (graph.edge(car.i).id === a.id && steps < 2000 && ai.cars[0]) {
    ai.advance(
      [{ x: car.x + 30, y: 0, z: car.z + 30 }],
      0.05,
      steps++ * 0.05,
      1,
    );
  }
  console.log("traffic", steps, graph.edge(car.i).id);
  assert.notEqual(graph.edge(car.i).id, a.id);
}
// Traverse the full mapped straight span of Vidyapati plus both joints.
for (const id of ["13_0", "13_1"]) {
  map.wanted.add(id);
  await map.load(id);
}
const va = [3335.548, 223.631],
  vb = [3417.741, 375.337];
const len = Math.hypot(vb[0] - va[0], vb[1] - va[1]);
const viaduct = {
  a: va,
  b: vb,
  dx: (vb[0] - va[0]) / len,
  dz: (vb[1] - va[1]) / len,
  len,
};
console.log("Vidyapati");
for (const sign of [1, -1]) {
  const start = sign > 0 ? viaduct.a : viaduct.b;
  const x = start[0] - sign * viaduct.dx * 3.25,
    z = start[1] - sign * viaduct.dz * 3.25;
  const y = map.getRoadHeight(x, z, map.surface.ground(x, z) + 5);
  d.reset(0, x, z, Math.atan2(-viaduct.dx * sign, -viaduct.dz * sign), y);
  let distance = 0,
    max = 0;
  for (let i = 0; i < 3600 && distance < viaduct.len + 6.5; i++) {
    d.step({ gas: d.speed < 18 });
    const q = d.body.translation();
    distance = sign * ((q.x - x) * viaduct.dx + (q.z - z) * viaduct.dz);
    const road = d.deck(q.x, q.z, q.y - 0.56);
    assert.ok(road != null, "lost deck " + JSON.stringify(q));
    max = Math.max(max, Math.abs(q.y - 0.56 - road));
  }
  console.log({ sign, distance, max });
  assert.ok(distance > viaduct.len + 6.4 && max < 0.3);
}
// Follow the mapped 1126703030 → 1128136252 → 105833316 connection
// with steering inputs at the LOW solver rate. No pose correction after launch.
const route = [
  [3390.65, 325.36],
  [3412.592, 365.991],
  vb,
  [3412.55, 386.061],
  [3389.88, 436.06],
];
for (const sign of [1, -1]) {
  const path = sign > 0 ? route : route.slice().reverse();
  const [x, z] = path[0];
  d.reset(
    0,
    x,
    z,
    Math.atan2(x - path[1][0], z - path[1][1]),
    map.getRoadHeight(x, z, map.surface.ground(x, z) + 5),
  );
  let max = 0,
    finish = Infinity;
  for (let i = 0; i < 2250; i++) {
    const p = d.body.translation();
    finish = Math.hypot(p.x - path.at(-1)[0], p.z - path.at(-1)[1]);
    if (finish < 2) break;
    let best = Infinity,
      segment = 1,
      offset = 0;
    for (let j = 1; j < path.length; j++) {
      const [ax, az] = path[j - 1],
        dx = path[j][0] - ax,
        dz = path[j][1] - az;
      const t = Math.max(
        0,
        Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz)),
      );
      const err = Math.hypot(p.x - ax - t * dx, p.z - az - t * dz);
      if (err < best) {
        best = err;
        segment = j;
        offset = t * Math.hypot(dx, dz);
      }
    }
    max = Math.max(max, best);
    let ahead = offset + 8,
      tx,
      tz;
    for (let j = segment; j < path.length; j++) {
      const [ax, az] = path[j - 1],
        dx = path[j][0] - ax,
        dz = path[j][1] - az,
        len = Math.hypot(dx, dz);
      if (ahead < len || j === path.length - 1) {
        tx = ax + (dx * ahead) / len;
        tz = az + (dz * ahead) / len;
        break;
      }
      ahead -= len;
    }
    const forward = new T.Vector3(0, 0, -1).applyQuaternion(d.body.rotation());
    const turn = (tx - p.x) * forward.z - (tz - p.z) * forward.x;
    assert.ok(d.deck(p.x, p.z, p.y - 0.56) != null, "unsupported on turn");
    d.step(
      { gas: d.speed < 7, left: turn > 0.13, right: turn < -0.13 },
      1,
      1 / 90,
    );
  }
  console.log("Vidyapati bend", { sign, max, finish });
  assert.ok(finish < 2 && max < 4);
}
adapter.dispose();
map.dispose();
physics.free();
