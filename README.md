# Velocity • Kolkata simulator

Start with [Phase 3 launch and controls](PHASE3.md), [traffic](TRAFFIC.md) and [tests and limitations](PHASE3_TESTS.md). The game is at / on phase-3-simulator-integration. The original viewer is now at /map.html. The following instructions describe the V6 map baseline.

# Kolkata World V6

Standalone Three.js map viewer and streaming library. The existing simulator is outside this project phase. Use the location picker to visit Howrah Bridge, Babu Ghat, Burrabazar, Sealdah or Prinsep Ghat. Orbit with one finger or mouse drag. Pinch or scroll to zoom, and pan with two fingers or right drag. Select Street view for a lower camera. Cycle advances time, Rain changes weather and Stats opens diagnostics.

## Local launch

Use Git LFS, Node 24 and a WebGL2 browser. On branch phase-1-map-completion run

```sh
git lfs pull
npm ci
npm run dev -- --host 0.0.0.0 --port 3000 --strictPort
```

Open http://localhost:3000/map.html or the printed network address on a trusted LAN. Append ?debug to show frame statistics. Start with LOW on Android. Mobile performance needs physical validation.

## Build and verification

```sh
git lfs fsck
npm test
npm run build
npm run preview -- --host 0.0.0.0
```

Serve dist at the origin root. The runtime allowlist excludes unused source assets. Run `python tools/release.py` after building to package standalone, core and HD ZIPs. See [browser testing](FINAL_VALIDATION_REPORT.md) for optional Chromium checks.

## Data

- [Optimized manifest](public/optimized/manifest.json) lists the original 1,018 Meshopt GLBs. Keep this directory and the original map data.
- [Asset inventory](public/v5/assets.json) records the V5 source snapshot. Tile sidecars in public/v5 contain source indices and the footprints used locally. Small WebP textures and JPEG skies are derived from the repository assets.
- To regenerate sidecars and texture tiers in a clean checkout, install Python 3, Pillow with WebP and ImageMagick with the convert command. Run `python tools/pack.py` before rebuilding. Existing generated files are committed so these tools are optional.

## V6 data and tools

The current deployment inventory is dist/runtime.json. Use the core archive for LOW and BALANCED integrations. Overlay the HD archive for HIGH and ULTRA. The standalone archive already includes both packs and the viewer. None requires Git LFS after deployment.

[Spawn points](public/v6/spawns.json) and [network statistics](public/v6/network.json) accompany the V6 ground polygons. The source GLBs remain unchanged. The following optional offline rebuild requires Shapely 2.1.2 and NumPy. Run it only when the source geography changes. Run the verification suite before accepting regenerated output.

```sh
node tools/road-input.mjs | python tools/roads.py
python tools/simplify.py
python tools/stitch.py
node tools/filter-spawns.mjs
python tools/seams.py
npm test
npm run build
```

## Guides

[Integration](INTEGRATION.md) · [API](API.md) · [Graphics](GRAPHICS_SETTINGS.md) · [Map status](V6_FINAL_REPORT.md) · [Performance](FINAL_VALIDATION_REPORT.md) · [Benchmarks](FINAL_BENCHMARK_REPORT.md) · [Limitations](KNOWN_LIMITATIONS.md) · [Licenses](LICENSES.md)
