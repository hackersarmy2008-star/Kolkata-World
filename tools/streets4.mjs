import fs from "node:fs";
import { roads } from "../src/world/Roads.js";
import { grid } from "../src/terrain/Surface.js";
const read = (p) => JSON.parse(fs.readFileSync("public/" + p + ".json"));
const manifest = read("optimized/manifest"),
  tiles = new Map(manifest.chunks.map((t) => [t.id, t]));
const dem = grid(read("v41/terrain"));
const net = roads(read("map/chunks/roads_features"), dem, 250, tiles);
import { motor, streetsGraph } from "../simulator/navigation.js";
const lines = [];
const parents = new Map();
function root(id) {
  if (!parents.has(id)) parents.set(id, id);
  while (parents.get(id) !== id) {
    parents.set(id, parents.get(parents.get(id)));
    id = parents.get(id);
  }
  return id;
}
const closed = new Set(read("v6/setbacks").blocked);
let narrow = 0,
  accepted = 0;
for (const parts of net.bins.values())
  for (const s of parts) {
    if (!motor(s)) continue;
    const k = s.id + "@" + s.a.map((n) => n.toFixed(3)).join(",");
    if (!s.h0 && !s.h1 && !s.bridge) lines.push([k, ...s.a, ...s.b]);
    if (closed.has(k)) continue;
    accepted++;
    if (s.w <= 4) narrow++;
    parents.set(
      root(s.a.map((n) => n.toFixed(3)).join()),
      root(s.b.map((n) => n.toFixed(3)).join()),
    );
  }
if (process.argv.includes("--axes")) console.log(JSON.stringify(lines));
else {
  const groups = new Map();
  for (const id of parents.keys()) {
    const parent = root(id);
    groups.set(parent, (groups.get(parent) || 0) + 1);
  }
  const g = streetsGraph(net, dem, closed);
  const starts = read("v41/spawns");
  console.log({
    accepted,
    narrow,
    components: groups.size,
    nodes: parents.size,
    largest: Math.max(...groups.values()),
    closed: closed.size,
  });
  console.log(
    "checkpoint count from Howrah",
    starts.slice(1, 5).map((s) => g.route(starts[0], s).length),
  );
}
