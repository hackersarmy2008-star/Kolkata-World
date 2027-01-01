import { roads } from "../src/world/Roads.js";
import { grid } from "../src/terrain/Surface.js";
import {
  streetsGraph,
  trafficAI,
  populations,
} from "../simulator/navigation.js";
import assert from "node:assert/strict";
import fs from "node:fs";
const read = (name) => JSON.parse(fs.readFileSync("public/" + name + ".json"));
const dem = grid(read("v41/terrain"));
const tiles = new Map(read("optimized/manifest").chunks.map((t) => [t.id, t]));
const graph = streetsGraph(
  roads(read("map/chunks/roads_features"), dem, 250, tiles),
  dem,
  new Set(read("v6/setbacks").blocked),
);
const players = [read("v41/spawns")[2]];
for (const count of populations.slice(1)) {
  const ai = trafficAI(graph);
  let max = 0,
    waiting = 0,
    progress = 0;
  const start = performance.now();
  for (let j = 0; j < 2400; j++) {
    ai.advance(players, 0.05, j * 0.05, count);
    let live = 0;
    for (const c of ai.cars) {
      if (!c) continue;
      live++;
      assert.ok([c.x, c.y, c.z, c.v, c.yaw].every(Number.isFinite));
      if (c.v < 0.3) waiting++;
      progress += c.v * 0.05;
    }
    max = Math.max(max, live);
  }
  assert.ok(max > 0 && progress > count * 30);
  console.log({
    count,
    max,
    waiting,
    vehicleMetres: Math.round(progress),
    msPerTick: (performance.now() - start) / 2400,
  });
}
