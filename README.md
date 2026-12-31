# Kolkata World V5

Standalone Three.js map viewer and streaming library. The existing simulator is outside this project phase. Use the location picker to visit Howrah Bridge, Babu Ghat, Burrabazar, Sealdah or Prinsep Ghat. Orbit with one finger or mouse drag. Pinch or scroll to zoom, and pan with two fingers or right drag. Select Street view for a lower camera. Cycle advances time, Rain changes weather and Stats opens diagnostics.

## Local launch

Use Git LFS, Node 24 and a WebGL2 browser. On branch phase-1-map-completion run

```sh
git lfs pull
npm ci
npm run dev -- --host 0.0.0.0 --port 3000 --strictPort
```

Open http://localhost:3000/ or the printed network address on a trusted LAN. Append ?debug to show frame statistics. Start with LOW on Android. Mobile performance needs physical validation.

## Build and verification

```sh
git lfs fsck
npm test
npm run build
npm run preview -- --host 0.0.0.0
```

Serve dist at the origin root. The full Vite output also copies the original large tree binaries. They are never requested by this viewer. See [browser testing](BENCHMARK_REPORT.md) for optional Chromium checks.

## Data

- [Optimized manifest](public/optimized/manifest.json) lists the original 1,018 Meshopt GLBs. Keep this directory and the original map data.
- [Asset inventory](public/v5/assets.json) records public file sizes except itself. Tile sidecars in public/v5 contain source indices and the footprints used locally. Small WebP textures and JPEG skies are derived from the repository assets.
- To regenerate sidecars and texture tiers in a clean checkout, install Python 3, Pillow with WebP and ImageMagick with the convert command. Run `python tools/pack.py` before rebuilding. Existing generated files are committed so these tools are optional.

## Guides

[Integration](INTEGRATION.md) · [API](API.md) · [Graphics](GRAPHICS_SETTINGS.md) · [Map status](PHASE1_FINAL_REPORT.md) · [Performance](PHASE2_OPTIMIZATION_REPORT.md) · [Benchmarks](BENCHMARK_REPORT.md) · [Limitations](KNOWN_LIMITATIONS.md) · [Licenses](LICENSES.md)
