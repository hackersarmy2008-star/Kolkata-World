# Phase 4 gameplay validation and benchmark

## Reproduce

From the repository root run the following with Node 24, Chromium and a full checkout. For the browser checks keep the dev server running on port 3000. Network checks use two clients on the same origin.

```sh
npm run lint
npm test
npm run test:game
npm run test:roads
node tools/congestion4.mjs
npm run test:browser
node tools/view4.mjs after
PORT=3000 node simulator/network.test.js
PORT=3000 node simulator/rooms.test.js
npm run build
npm run build:mobile
```

The source ZIP contains client and server code and runtime inputs for both builds. Use the GitHub checkout with LFS for complete original art, raw map inputs and offline inventory verification.

## Road tests

The baseline was the merged main commit bf513c0. Copy the same tools/road4.mjs into the baseline checkout to compare. Give the script a JSON output path to save per-direction results. Its regression assertions are expected to fail on the original build.

The script uses 56 non-bridge starts and drives left and right under throttle for 220 Rapier ticks each. It independently tests each wheel against rendered asphalt and pavement triangles. Only departures ending with all four wheel contacts off both materials qualify. The car is reoriented at that endpoint facing back toward the road and starts from rest. A successful return requires travelling under power within 3 m of the start, over asphalt, at more than 2 m/s within 360 ticks. This tests exit and re-entry, not a continuous U-turn.

| Metric | Merged main | Phase 4 |
| --- | ---: | ---: |
| Outbound attempts | 112 | 112 |
| All tyres off both materials | 79 | 77 |
| Returned from matched qualifying directions | 3 / 77 | 77 / 77 |
| Directions with only pavement contact across both legs | 51 | 34 |

Contact itself can be legitimate. None of the revised qualifying drives got stuck on the return. Thirty-five departures did not meet the strict off-road criterion. They include physical obstructions and adjacent lanes and are not claimed as successful off-road drives. There were no user screenshot files available to locate individual incidents.

- Map suite passed with 1,018 original chunks, 963 road tiles, 917,347 road faces checked at centroids, minimum clearance 0.220 m, 4,361 seams and zero invalid samples. Rapier checks covered 513 road points with maximum height discrepancy 0.000027 m plus 57 terrain, 51 building, one barrier and two stacked-road samples.
- The chassis settled at 57 spawns with maximum deviation 0.032 m. It drove on both vertically separated surfaces at X −515.1835 and Z 2013.77. A kinematic obstacle stopped the chassis. All six original vehicle tuning tests, braking, reverse, wall impact, steering and handbrake tests passed.
- Howrah Bridge runs used the actual chassis with throttle applied below 28 m/s. The two runs travelled 507.00 and 507.05 m with peak body-to-deck deviations from normal ride height of 0.095 and 0.131 m. A traffic agent in each direction followed the span to a connecting way in 1,237 ticks at 20 Hz.
- GPS produced routes from Howrah to all four other named starts. Left driving, stopping at red, moving on green and player clearance passed on the controlled junction. The four 120-second AI simulations centred on Burrabazar reached 16, 32, 64 and 120 agents. The busiest run recorded 13,460 vehicle-metres with 194,353 samples below 0.3 m/s over 2,400 ticks. Congestion remains substantial. These are simulation-only tests, not rendered frame rates.
- The browser obstruction test measured a camera distance of 7.89 m before inserting a wall, 3.76 m while blocked, 4.51 m just after removal and 7.90 m after recovery. Simultaneous throttle and steering with release passed at 390 × 780 and 780 × 390. All four presets submitted a rainy night frame with FXAA and zero WebGL errors in the test. This is a shader and settings check, not a complete visual inspection with every high-detail tile loaded.
- The automated rain drive crossed the X 1000 chunk boundary from X 1026.77 to 864.8 m, recorded handbrake slip and reached 0.887 wetness with 25 puddles. Camera cycling passed. Two consecutive streaming passes through Burrabazar, Sealdah, Babu Ghat and Howrah returned to nine tiles, ten collision groups and 17 textures each. Geometry counts were 186/183/181/171 and 187/183/181/171 respectively. One additional geometry in the second Burrabazar observation warrants monitoring in longer runs.
- Two Chromium convoy clients exchanged car profile, indicator, time, weather and 16 traffic records, then handled disconnection. The WebSocket test verified host transfer.

## Matched views and costs

The screenshots below use the same starts and a 780 × 390 touch viewport. The new chase settings show more road around the vehicle. The camera transforms therefore differ. Both runs used headless Chromium with software WebGL and the SwiftShader flag. Three manually advanced frames per sample included synchronous pixel readback, asset streaming and shader warm-up. Other cloud jobs ran concurrently, particularly during the final run. FPS here is 1,000 divided by mean frame time. This is a cost diagnostic. It cannot establish a speedup, regression magnitude or phone frame rate.

| View | Buffer | FPS | ms/frame | Calls | Triangles | JS heap estimate, MiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Howrah before | 507 × 253 | 0.36 | 2794 | 143 | 68,494 | 181 |
| Howrah after | 663 × 331 | 0.20 | 5123 | 160 | 80,642 | 174 |
| Burrabazar before | 507 × 253 | 1.44 | 697 | 182 | 97,238 | 192 |
| Burrabazar after | 663 × 331 | 0.48 | 2091 | 194 | 118,078 | 174 |

After the update, Burrabazar rendered 16 vehicles, 20 pedestrians and 12 signals in the LOW sample. Howrah rendered 16 vehicles and no eligible pedestrians. JS heap excludes native Rapier allocations and GPU memory. The static builds contain 97,445,952 mobile and 199,341,194 desktop file bytes before archive documentation. The desktop-only runtime pack is 101,860,915 bytes. Vite warned about large chunks.

| Before | After |
| --- | --- |
| ![Original Howrah](docs/phase4/before0.jpg) | ![Updated Howrah](docs/phase4/after0.jpg) |
| ![Original Burrabazar](docs/phase4/before2.jpg) | ![Updated Burrabazar](docs/phase4/after2.jpg) |

[Developer collision overlay on a rainy night](docs/phase4/collisions4.jpg)

## Remaining validation

Test on the Galaxy M05 for sustained performance, thermal effects, daylight visibility, memory and context recovery. A full-city drive, all narrow street clearances, every flyover approach, independent architectural survey, network lag, long-duration deadlock recovery, exact NPC foot placement and leak-free long sessions remain unverified. No phone test or 30 FPS claim is made. The first shader compilation and tile insertions are expensive on software rendering. The denser presets increase geometry and the new LOW buffer has approximately 71% more pixels. See PHASE4.md for trade-offs and technical limitations.
