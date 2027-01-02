# LOW measurements and limits

The owner measured 16.6 FPS at A and 8.5 FPS at B on Galaxy M05 running 267cca9. No physical phone was available for the new revision.

LOW now advances Rapier at fixed 90 Hz with at most nine substeps, down from 120 Hz and twelve. Steering response and force integration scale with timestep. At the lowest adaptive budget the traffic controller runs about every 80 ms. Kinematic interpolation reuses vectors and quaternions. The indexed terrain bypasses the expensive string-key collider weld. The LOW terrain window margin drops from 1,250 to 680 metres, water vertex waves are disabled at texture tier zero and dry asphalt skips pooling math. Pixel ratio limits are unchanged. Existing instancing, adaptive population, texture tiers, tile eviction, pooling and streaming remain. Rebuilding all building batches, decoding basin data and holding global collision geometry increase startup and memory pressure.

## Repeatable cloud probe

Run node tools/profile41.mjs against the dev server on port 3000 with Chromium and SwiftShader. The test applies throttle at Howrah, advances simulation by 40 ms per frame and synchronizes via readPixels. This deliberately includes GPU wait and readback. Nine tiles, LOW, 1016 × 457, shadows off, post setting zero. The first frame took 9,628 ms including warm-up. Across the next nine, mean 799.61 ms (1.25 synchronized frames/s), median 773.9 ms. This is a software rasterizer measurement, unsuitable for extrapolating Android speed.

| Median CPU time | ms |
|---|---:|
| Map update incl. streaming scheduling | 0.4 |
| Traffic and kinematic targets | 1.5 |
| Physics incl. tyre queries | 2.0 |
| Population render preparation | 0.3 |
| Pedestrian and signals subset | below timer resolution |
| Render submission | 5.4 |

Median 162 calls, 71,053 triangles. Reported JS heap at end 204,094,861 bytes, 14 textures. The bridge view has little pedestrian work. A separate city visit in tools/play3.mjs reached 16 vehicles and 20 pedestrians. Raw frame logs are in docs/phase41. With --passes a separate run alternated six frames each with water drawn or hidden. Mean synchronized times were 791.83 and 731.60 ms respectively. This noisy difference includes geometry, submission and raster work. It cannot isolate shader time. The debug panel shows CPU stage times, including the walk subset within crowd.

The gap between render submission and synchronized frames indicates expensive software rendering. It does not identify the phone bottleneck. Fragment shading, overdraw, texture bandwidth, driver submission, collider insertion, tile parsing and thermal throttling can all matter at similar triangle counts. The 250.7 ms initial physics and 380.2 ms initial render submission spikes include cold initialization. GC pauses, true shader compilation time, asynchronous load cost, individual GPU passes and resident texture bytes were not isolated. Verify on hardware with a performance trace, paired water and shadow runs, and a sustained city route before judging the 30 FPS goal.

## Indexed shoreline data

After the frame measurements above, the water bake was compacted into 66,724 shared XYZ vertices and per-cell triangle indices. The runtime ships hydro.json (4,882,572 bytes) in place of basins.json (11,553,823 bytes). This cuts the uncompressed water payload by 57.7%. The original bake stays in source for validation. A typed vertex remap replaces the runtime string-key lookup. This changes asset size and startup work. It does not establish any FPS gain.
