# V6 validation

Implementation eec1886 built on a963d95. All figures below come from local commands or browser logs. Physical Android and the downstream simulator were unavailable.

## Data and build checks

| Check | Result |
|---|---|
| JavaScript syntax, git diff --check and git lfs fsck | Passed. The project has no lint script. |
| npm test | Passed. The final expanded collision script also passed separately after adding building, terrain and barrier assertions. |
| Meshopt decode | All 1018 original GLBs, 57560368 bytes. Verified source sizes in the V5 inventory for 3503 entries. |
| Ground boundary coverage | 1969 neighbouring pairs compared by intersecting road polygons with their common edge. Initially five disagreements of 11–195 mm. After stitching, zero pairs exceeded 1 mm of coverage difference. |
| Road terrain alignment | 915629 asphalt triangle centroids over 963 tiles. Minimum clearance 0.21999656 m. Zero below 0.19 m. |
| Segment joins | 128933 matched joins including 4361 split across tiles. Five transverse points per cross-tile segment join. Zero mismatches. |
| npm run build | Passed. Vite warned about a 752.93 kB JS bundle, 199.08 kB gzip. Runtime inventory contains 3145 source assets. All sizes and the three ZIP integrity checks passed. |

## Static collisions

The Node test used Three.js mesh decoding and Rapier 0.21.0 with static shapes only. It loaded the local collision neighbourhood at each spawn and removed previous tile colliders. Tests covered transformed box instances, welded meshes and cleanup to zero colliders.

- Of 60 initial candidates, a nine-point DEM slope screen rejected three. The retained 57 include the five named locations and 52 additional map points. Building and water polygons were tested against a 6 × 3.1 m footprint. The Howrah deck is elevated above water. It is intentionally eligible.
- All 513 asphalt raycasts passed with a maximum hit-height deviation of 0.00002671 m. At all 57 positions a 6 × 3.1 × 2 m oriented box starting 0.35 m above contact had no intersection with the tested non-road collision shapes. This does not test decoration without colliders or a particular vehicle.
- 57 terrain rays, 51 building roof rays, one bridge barrier ray and two stacked road rays met the 5 mm tolerance. At X −515.1835, Z 2013.77 the resident surface index returned 11.541853 m and 16.541854 m. Both Y-selected lookups matched. These are renderer and collision coordinates, not surveyed elevations.
- All five original landmark targets remain accessible. The new manifest moves the camera target to a screened nearby centreline. Named points need not retain the exact V5 coordinates.

## Browser checks

Chromium with SwiftShader returned zero WebGL errors for BALANCED daylight Howrah (25 tiles), LOW rainy street (9), HIGH evening Burrabazar (49) and ULTRA night Howrah (81). The test tapped diagnostics, forced WebGL loss and recovery to LOW, checked wetting and drying, clock wrap and repeated disposal. These controlled renders preceded the five seam corrections. The subsequent stability and production tests used the corrected data.

The stability test ran three map instances plus initialization cancellation, 300 interpolated camera updates and 48 rendered checkpoints. An injected boundary-file exception triggered one asseterror and a successful retry. Counts and memory are in [the benchmark](FINAL_BENCHMARK_REPORT.md).

The integration example used the extracted core ZIP through an intercepted external-map URL. It made 123 core requests, reused one canvas, left the existing host child intact, and exercised LOW → requested ULTRA capped at BALANCED → LOW. Tile counts were 9, 25 and 9. Each checkpoint reported a ready spawn and WebGL error zero. This validates the prefix and asset paths. It does not test a remote CDN's headers.

In the normal animation loop, the static build loaded 9/9 tiles with touch emulation. Cycle and Rain taps worked and the clock reached 16:03. Startup displayed 2 FPS. Desktop BALANCED reached 25/25 with no captured errors. No sustained desktop FPS was measured.

## Reproduce

Run npm test, npm run build and python tools/release.py. For the geometric seam audit install Shapely 2.1.2 and run python tools/seams.py. Use Node 24 and a disposable Linux browser test environment with /usr/bin/chromium and playwright-core. The harnesses disable Chromium sandboxing for the isolated local test project. Set PLAYWRIGHT to the absolute index.mjs path if installed separately.

With the development server running on localhost port 3000, use the following commands.

```sh
node tools/browser-check.mjs
node tools/benchmark.mjs
node tools/stability.mjs
unzip -q Kolkata-V6-core.zip -d /tmp/kolkata-core
node tools/integration-check.mjs /tmp/kolkata-core
```

Serve dist at 127.0.0.1 port 4173 in another terminal, then run node tools/production-check.mjs and DESKTOP=1 node tools/production-check.mjs. The development harness stops the default animation callback for controlled frames. The production test does not.
