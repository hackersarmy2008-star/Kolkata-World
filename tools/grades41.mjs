import fs from "node:fs";
import { roads, point, elevation } from "../src/world/Roads.js";
import { grid } from "../src/terrain/Surface.js";
const read = (p) => JSON.parse(fs.readFileSync("public/" + p + ".json"));
const manifest = read("optimized/manifest"),
  tiles = new Map(manifest.chunks.map((t) => [t.id, t]));
const dem = grid(read("v41/terrain"));
const net = roads(read("map/chunks/roads_features"), dem, 250, tiles);
const grades = [];
for (const parts of net.bins.values())
  for (const s of parts) {
    const a = elevation(s, ...point(s, 0), dem.ground),
      b = elevation(s, ...point(s, 1), dem.ground);
    grades.push([
      (100 * Math.abs(a - b)) / s.len,
      s.id,
      a,
      b,
      s.bridge || s.profile != null,
    ]);
  }
for (const raised of [false, true]) {
  const arr = grades.filter((a) => a[4] === raised).sort((a, b) => b[0] - a[0]);
  console.log(raised, arr.length, arr[0], arr[Math.floor(0.05 * arr.length)]);
}
if(grades.some(([g])=>g>6.0001)) throw Error("Road grade limit exceeded");
const starts = read("v6/spawns");
for (const s of starts) {
  const nearby = [];
  net.nearest(s.x, s.z, 18, nearby);
  const r = nearby
    .filter((r) => r.id === s.id)
    .sort((a, b) => a.distance - b.distance)[0];
  s.y = r.profile ? r.y : dem.ground(s.x, s.z) + 0.22;
}
fs.writeFileSync("public/v41/spawns.json", JSON.stringify(starts, null, 2));
