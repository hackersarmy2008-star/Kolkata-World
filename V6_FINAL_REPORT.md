# Kolkata World V6

Implementation eec1886 continues V5 commit a963d95 on phase-1-map-completion. This release supplies a standalone WebGL2 viewer, a host integration example and streamed static geometry. No cars, dynamic vehicle simulation, networking, missions or NPCs were added. The main branch and the original 1018 map GLBs are unchanged.

## Action inventory

Each row refers to the tested scope or to a specific outstanding condition. For measured values and reproduction steps read [validation](FINAL_VALIDATION_REPORT.md), [benchmarks](FINAL_BENCHMARK_REPORT.md) and [remaining risks](KNOWN_LIMITATIONS.md).

| V5 item and V6 outcome | Classification |
|---|---|
| Ground junctions and roundabouts use tile-local polygon unions, preserve holes, clip pavement against road coverage and stitch neighbouring footprints. The grade-separated strips stay outside this union. | Completed and tested |
| Width-based curb and path trims, zebra crossing exclusions on roundabouts, lane-count-aware stripes and paired centre lines rendered with all four presets. | Completed and tested |
| Ground boundary API, graph component audit, seam and terrain clearance checks across the imported grid. | Completed and tested |
| Definitive connections between disconnected ways, legal turns, all median types, tunnel reconstruction and precise lane locations need further survey. | Blocked by unavailable geographical or architectural data |
| Universal gap-free ramp contacts and moving-vehicle certification cannot be inferred from static samples. The project deliberately stops before driving integration. | Blocked by technical limitations |
| Deterministic per-tile architecture, masonry base shading, entrance frames, patterned shop valances, shutters, railings, selected compound walls, roof equipment, AC units, vegetation and clearance filters. Representative urban renders passed. | Completed and tested |
| Street lighting arms, utility wires, seats and bus-stop panels, collision-aware support placement, existing rail, ghat and Howrah detail rendered with local geometry. | Completed and tested |
| Accurate individual building fronts, collision-free placement at every footprint, measured rail bridges, hydrological shoreline and bridge approach profiles need additional mapping and inspection. | Blocked by unavailable geographical or architectural data |
| Material-tier switching, texture AO, wet asphalt, rain ripples, Fresnel water, night lighting, HDR environments, haze-masked changes, ACES and local reflection rendered without WebGL errors. | Completed and tested |
| Full image cross-fades, screen-space passes, parallax and extra lens effects lack measured GPU headroom. | Blocked by technical limitations |
| Static terrain, indexed road and deck lookup, building meshes, barrier boxes and infrastructure stream through the optional Rapier adapter. Height selection was checked at a real stacked crossing. | Completed and tested |
| Fifty-seven deterministic spawn records, footprint checks and 513 contact comparisons. The five named locations remain first. | Completed and tested |
| External scene, camera, renderer, URL prefix, lifecycle events, geographic conversion, time and weather API, cancellation, failure retry and repeated teardown. The example uses the host's loop. | Completed and tested |
| Meshopt, runtime allowlist, core and HD split, mobile WebP, simplified vegetation, shared materials, staged texture loading and separate archive validation. | Completed and tested |
| Desktop and touch-emulated browser launches, controlled route, loss and restoration, and short repeated resource-count tests. | Completed and tested |
| Galaxy M05 performance, sustained automatic reductions, memory retention, touch gestures and thermal limits. | Implemented but awaiting physical device validation |
| Strict GPU byte budgets, worker offload and GPU-native texture compression require additional profiling and toolchain work. | Blocked by technical limitations |

## Deliverables

- npm run build produces dist/index.html and dist/runtime.json with 3145 allowlisted files. python tools/release.py produces the viewer and both asset ZIPs.
- [Ground and collision inputs](public/v6) accompany the original [optimized manifest](public/optimized/manifest.json). Collision buffers are generated on demand so no duplicated citywide physics mesh is downloaded.
- [Spawn manifest](public/v6/spawns.json), [road graph statistics](public/v6/network.json), [module](src/world/KolkataWorld.js), [static adapter](src/world/Collision.js), [example](examples/load-kolkata.js), [API](API.md) and [integration guide](INTEGRATION.md).

Use the standalone build for visual review. Begin host testing with the core pack and LOW. Confirm the remaining hardware and source-rights gates before public release.
