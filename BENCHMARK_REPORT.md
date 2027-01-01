# V5 browser measurements

Tested local Chromium with SwiftShader software WebGL, 780 × 390 CSS pixels and touch emulation. No Galaxy M05 or physical Android GPU was available. These samples cannot establish 30–60 FPS.

## Repeat

Start Vite on port 3000 as in README. On a Linux test machine with Chromium at /usr/bin/chromium, install Playwright Core separately or set PLAYWRIGHT to its absolute index.mjs path. Use a disposable test environment because the scripts run Chromium without its sandbox. Run only against the trusted local viewer.

```sh
node tools/browser-check.mjs
node tools/benchmark.mjs
```

The route uses two laps of fixed aerial waypoints. It waits for the local LOW tile queue, then advances four controlled render frames with synchronous one-pixel readback per stop. The first frame includes cold work. Frame times include browser and GPU synchronization and are not continuous animation FPS. The first three V4 samples used the same method. A Vite reload interrupted the V4 run before the waterfront, so there is no V4 waterfront comparison. The V5 route ran to completion.

| Stop | V4 triangles | V5 triangles | V5 draws | Lap 1 tile wait ms | Lap 1 frames ms | Lap 2 frames ms |
|---|---:|---:|---:|---:|---|---|
| Howrah Bridge | 217362 | 55794 | 61 | 228 | 1121, 165, 152, 129 | 170, 145, 181, 177 |
| Burrabazar | 392331 | 84001 | 83 | 216 | 5725, 409, 439, 486 | 220, 287, 315, 370 |
| Sealdah | 578890 | 55090 | 54 | 165 | 204, 291, 233, 268 | 194, 200, 195, 204 |
| Babu Ghat | — | 47113 | 44 | 227 | 222, 210, 202, 238 | 193, 139, 162, 126 |
| Return to Howrah | — | 55806 | 62 | 169 | 170, 145, 181, 177 | 143, 129, 119, 172 |

V4 first frames at Howrah, Burrabazar and Sealdah were 2586, 25769 and 1876 ms. Resource Timing decodedBodySize summed across resources at the first stop was 101551 KiB in V4 and 12963 KiB in V5. This includes development dependencies and varies with asynchronous requests. It measures neither GPU allocation nor network transfer size.

## Findings

The original terrain alone submitted 142672 triangles before culling. Spatially limiting the drawn DEM, dropping duplicate pads, reducing LOW rail and architectural detail, and avoiding full-size texture decode all reduce work. The first dense-city render still stalls for seconds on software rendering even after its tile queue drains. Uploads, shader compilation and overdraw warrant separate GPU traces. These tests do not isolate the contribution of each.

75 load and 66 unload events left nine resident tiles. Both returns to Howrah reported 50 geometries and 13 textures after warmup. This is a short resource-count regression check. It does not rule out heap or GPU leaks. The four route locations passed coordinate round trips and vertical asphalt ray checks within 5 cm.

## Additional preset checks

The controlled test loaded BALANCED Howrah 25/25, LOW rainy street 9/9, HIGH Burrabazar at sunset 49/49 and ULTRA night Howrah 81/81. WebGL error codes were zero. The test forced context loss after ULTRA, restored in LOW, verified wetting and drying, time wrap, tapped Stats, and called dispose twice. Scene children fell from 17 to zero. These test frames verify rendering and state changes, not photometric accuracy.

## Compiled viewer

A separate production smoke test used a static HTTP server, the ordinary animation loop and 780 × 425 CSS pixels. The touch-emulated LOW viewer reached 9/9 tiles, showed 2 FPS at the sample and accepted Cycle and Rain taps. The clock reached 16:01. The desktop BALANCED viewer reached 25/25 and displayed 1 FPS at the sample. There were no captured HTTP, page or console errors. These are individual startup readings under software rendering. The 30–60 FPS target remains unverified.
