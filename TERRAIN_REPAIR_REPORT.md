# Phase 4.1 terrain repair

The reproducible source is public/map/terrain.json, a 297 × 242 height grid with approximately 29 × 31 m spacing. The repository has no original Copernicus GeoTIFF or independently surveyed local DTM for comparison. The conversion and runtime code previously treated the elevation grid as ground without removing above-ground returns. These symptoms are consistent with DSM contamination. Neither the source instrument nor the cause of individual spikes can be verified from the extracted grid.

The original grid and GLBs remain intact. The new bake marks footprint centres, vegetation and land use, masks mapped water and replaces suspect samples using nearest valid land. Treating 34 negative or invalid samples as suspect is a local assumption. Median absolute deviation clipping changed 10,345 samples by over 1 cm. A low percentile estimate weighted by contamination, bilateral smoothing, river distance envelope, grade constraints and Gaussian finishing produce a dry reference of 1.10–17.63 m. The Hooghly envelope limits adjacent land to 1.1 m plus 2.7 cm per metre from water before smoothing. Actual ground near water comes from the fitted banks and bottom triangles. All heights are in local game metres.

The same grid feeds the road bake, building reconstruction, navigation, ground queries and rebased starts. Terrain triangle indices replace the old cells for both rendering and static collision. Buildings use the corrected centre height and a half-metre plinth. Large or waterside footprints still need perimeter checks. Existing mapped open spaces are retained. Sparse shoreline shrubs and trees use the existing street exclusion checks.

## Rebuild

Use a full checkout with Node 24, npm ci and Python with NumPy, SciPy and Shapely 2.1.2. Run from the repository root.

```sh
python3 tools/terrain41.py
node tools/pack-water41.mjs
node tools/grades41.mjs
node tools/road-input.mjs | python3 tools/roads41.py
node tools/road-input.mjs | python3 tools/exclusions41.py
node tools/water41.mjs
npm test
npm run test:game
npm run test:roads
node tools/road4.mjs --replay
```

The versioned v41 directory contains the results. No Python installation is required to play. Run npm run dev -- --host 0.0.0.0 --port 3000 and open http://localhost:3000/. Use npm run build or npm run build:mobile to package. Use npm run preview -- --outDir dist-mobile for the mobile build with the room server.
