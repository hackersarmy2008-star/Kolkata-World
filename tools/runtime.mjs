// Explicit runtime allowlist. A missing file must fail the build.
import fs from "node:fs";
import path from "node:path";
const mobile = process.argv.includes("--mobile"),
  out = mobile ? "dist-mobile/" : "dist/";
const assets = new Map();
function include(file, pack = "core") {
  if (mobile && pack === "hd") return;
  const source = path.join("public", file);
  const bytes = fs.statSync(source).size;
  assets.set(file, { bytes, pack });
}
const read = (file) => JSON.parse(fs.readFileSync("public/" + file));
include("optimized/manifest.json");
include("v41/terrain.json");
include("v41/basins.json");
for (const layer of [
  "roads",
  "bridges",
  "water",
  "street_objects",
  "landuse",
  "railway",
  "vegetation",
])
  include("map/chunks/" + layer + "_features.json");
for (const { id, file } of read("optimized/manifest.json").chunks) {
  include("optimized/" + file);
  include("v5/chunk_" + id + ".json");
  include("v41/" + id + ".json");
}
include("v41/spawns.json");
include("v6/setbacks.json");
include("v6/network.json");
for (let i = 0; i < 4; i++) include("v5/sky" + i + ".jpg");
const lamp = "assets/models/streetlights/street_lamp_01/";
const model = lamp + "street_lamp_01_1k.gltf";
include(model);
const gltf = read(model);
for (const resource of [...gltf.images, ...gltf.buffers])
  include(lamp + resource.uri);
for (const sky of [
  "night/dikhololo_night",
  "morning/the_sky_is_on_fire",
  "cloudy/kloofendal_48d_partly_cloudy_puresky",
  "sunset/lilienstein",
])
  include("assets/hdri/" + sky + "_2k.hdr", "hd");
function texture(file) {
  include("assets/textures/" + file, "hd");
  for (const n of [256, 512]) {
    if (n === 256 && !file.includes("diff") && !file.includes("waternormals"))
      continue;
    if (file.includes("_disp_")) continue;
    include("v5/" + n + "-" + path.basename(file, ".jpg") + ".webp");
  }
}
texture("water/waternormals.jpg");
for (const dir of [
  "soil/forrest_ground_01",
  "grass/brown_mud_leaves_01",
  "paving/large_square_pattern_01",
  "plaster/painted_plaster_wall",
  "brick/red_brick",
  "concrete/beige_wall_001",
  "asphalt/asphalt_02",
]) {
  for (const suffix of [
    "diff",
    "nor_gl",
    "rough",
    "ao",
    ...(dir.startsWith("soil/") ? ["disp"] : []),
  ])
    texture(dir + "/" + path.basename(dir) + "_" + suffix + "_2k.jpg");
}
const totals = { core: 0, hd: 0 };
for (const [file, { bytes, pack }] of assets) {
  const dest = out + file;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync("public/" + file, dest);
  totals[pack] += bytes;
}
fs.writeFileSync(
  out + "runtime.json",
  JSON.stringify(
    { version: 6, totals, files: Object.fromEntries(assets) },
    null,
    2,
  ),
);
console.log("Runtime asset bytes", totals, assets.size);
