import fs from "node:fs";
import assert from "node:assert/strict";
const { levels, cells } = JSON.parse(fs.readFileSync("public/v41/basins.json"));
const vertices = [],
  ids = new Map();
for (const [cell, records] of Object.entries(cells)) {
  const indices = [];
  for (let i = 0; i < records.length; i += 10) {
    indices.push(records[i]);
    for (let j = i + 1; j < i + 10; j += 3) {
      const v = records.slice(j, j + 3),
        key = v.join(",");
      if (!ids.has(key)) {
        ids.set(key, vertices.length);
        vertices.push(...v);
      }
      const offset = ids.get(key);
      for (let n = 0; n < 3; n++) assert.equal(vertices[offset + n], v[n]);
      indices.push(offset);
    }
  }
  cells[cell] = indices;
}
fs.writeFileSync(
  "public/v41/hydro.json",
  JSON.stringify({ levels, vertices, cells }),
);
console.log(ids.size, "unique XYZ vertices");
