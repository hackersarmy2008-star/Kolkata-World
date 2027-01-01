# Phase 2 optimization and integration readiness

The viewer and future host use the same KolkataWorld implementation. V5 preserves the existing Meshopt pipeline, geographical grid and source assets. The development branch is independent of main.

| Area | Status | What was checked or remains |
|---|---|---|
| Streaming and batching | Completed and tested | Per-tile footprint sidecars replace the global building download. Two LOW or three higher-tier loaders prioritize nearby tiles. Loaded GLBs, detail instances and material batches were exercised across two laps. |
| Geometry and spatial indexing | Completed and tested | 32 m road lookup bins, per-tile footprint bounds, render-only DEM window with full collision DEM, shared node joins and instanced details. See benchmark for reductions. |
| Adaptive rendering and memory budgets | Partially implemented | Pixel ratio and preset reduction, distance culling, one directional prefetch candidate, bounded tile handover. No strict byte-level heap limit or measured thermal stability. Prefetch while moving needs real route testing. |
| Texture and shader costs | Partially implemented | WebP derivatives, small JPEG skies, shared façade shader, smaller shadow tiers, reused materials. No dedicated GPU block compression or new texture atlas. HIGH and ULTRA still decode large images. |
| Presets and debug panel | Completed and tested | Four render configurations and Stats toggle exercised in Chromium. The panel estimates memory and displays FPS, frame time, tiles, meshes, draw calls, triangles, textures, preset, errors and camera XYZ. |
| WebGL context recovery | Completed and tested | A forced loss initially caused invalid old-context buffer deletion. The viewer now releases affected handles during loss. Chromium restored from ULTRA to LOW with no captured WebGL errors. |
| Long-session leaks | Partially implemented | Short loop geometry and texture counts stabilized and scene teardown reached zero children. No extended heap soak or mobile GPU profiling. |
| Host API and collision stream | Implemented but not fully tested | Host scene, renderer and camera are used by the viewer. Queries, events, settings, repeated disposal, five spawn projections, road raycasts and static export have automated coverage. No live simulator integration or complete structure alignment audit. |
| Production and asset validation | Completed and tested | JS syntax checks, Git LFS fsck, npm test, production build, 3503 inventory sizes in source and dist, archive integrity and two production browser launches. No lint script configured. |
| Physical Galaxy M05 validation | Blocked | No physical device was connected. Test at least 20 minutes of panning and switching locations. Log frame percentiles, memory after repeated loops, tab suspension and thermal behavior before choosing defaults for release. |
| Phase 3 | Outside scope | No vehicles, physics world, networking, pedestrians or gameplay added. |

Vite reported a 733.96 kB JavaScript chunk (191.62 kB gzip) and a size warning. The full static archive is about 863 MiB because the build copies the original public directory. Neither large tree file is in the viewer's startup path. See [measurements](BENCHMARK_REPORT.md), [settings](GRAPHICS_SETTINGS.md), [integration](INTEGRATION.md) and [open work](KNOWN_LIMITATIONS.md).
