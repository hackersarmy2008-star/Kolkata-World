# V6 release boundaries

See [the status inventory](V6_FINAL_REPORT.md) for completed work. The following conditions remain relevant before shipping a game.

## Blocked by unavailable geographical or architectural data

- The centreline graph has 18 connected components. Of 162147 nodes, 161541 are in the largest component. Verify the other 606 nodes against source mapping, including local access, boundary cuts and crossings. A connected geometric component does not establish legal route direction or vehicle access.
- The source does not supply complete surveyed vertical profiles, tunnel portals, turn restrictions, roundabout islands, median types, lane counts, pedestrian facilities, or authoritative crossings everywhere. The existing tunnel exclusion remains. An area feature alone is insufficient to infer a driveable centreline. Resolve missing links against new mapping before offering navigation.
- Building footprints do not give measured façades, shop names, roof equipment or validated frontage. Decorative gates, walls and balconies are procedural. Some slopes and concave footprints still require review. The rail viaduct, abutment and riverbank elevations need a better survey. No invented streets or new landmark locations were added.

## Blocked by technical limitations

- The ground bake merges flat mapped ribbons. Ramps and elevated joins retain interpolated strips and can overlap at changes in grade. Tiny edge variations remain possible after triangulation and simplification. Coverage tests do not prove contact under a moving vehicle. No continuous swept-body or suspension test was run. Use readiness gating and a forward collision corridor.
- Ground polygons include paths. They are surface geometry, not a legal driving graph. Unloaded areas may provide predicted heights. Await readiness before using them for contact. Decorative awnings, trees, lamp models, wires and most furniture have no solid proxy. Incidental decorative intersections and slope offsets are possible. Soil displacement of up to 25 mm is visual only.
- Sky changes use haze masking instead of simultaneous HDR blending. Water follows terrain, with a local planar reflection at Howrah. Wet patches approximate pooled moisture. No SSR, screen-space AO, parallax, depth of field, bloom or physical water drainage. Normal, roughness and texture AO depend on preset.
- Geometry generation, first shader use and optional Rapier conversion use the main thread. Detailed texture sources still require large decodes. The current budget bounds tile counts rather than total GPU bytes. No KTX2 transcodes, WebGPU path or validated worker pipeline. Global DEM and centreline metadata still load initially.
- The viewer handles context restoration. An embedding host manages its own context events and renderer state. Cancelled network requests for JSON are aborted. In-flight GLTF or texture work can finish before disposal. Keep assets on a versioned, CORS-enabled origin.
- The source-rights inventory in LICENSES.md still requires owner verification before public redistribution. The build excludes unused source files without changing the originals.

## Implemented but awaiting physical device validation

The mobile profile, touch UI, adaptive scale, prefetch, recovery and long-session memory behaviour require testing on a physical Galaxy M05. Run the benchmark locations under movement and rain for at least 20 minutes. Record frame-time percentiles, memory after idle, thermal throttling and suspension/resume. Follow up the observed 279640-byte post-GC heap increase with retained-object snapshots. No physical FPS target or leak-free certification is claimed.

## Phase 4.1

The new ground, riverbed and water levels are estimates. The filtered grid remains coarse. Check local bank grades, minor shorelines, culverts, large foundations, bridge clearances, merging rails and grade changes individually. Some roads may be excluded where mapped water overlaps a missing bridge tag. Recovery uses a fixed timer and selected spawn. The simplified immersion model has no current, tide or sealed-cabin dynamics. Real Android frame times, GPU memory and sustained stability remain unverified. See the five Phase 4.1 reports for the test scope and numerical results.
