# Phase 3 validation, benchmark and known limitations

## Reproduction

Use Node 24 and Chromium with WebGL2. From a full checkout with dependencies installed run

```sh
git lfs fsck
npm run lint
npm test
npm run test:game
npm run build
npm run build:mobile
python3 tools/package3.py
```

With the development server on port 3000 run the following in another terminal

```sh
node tools/play3.mjs
PORT=3000 node simulator/network.test.js
PORT=3000 node simulator/rooms.test.js
```

For a production smoke test serve the appropriate output directory at the origin root. Set URL to the server URL when invoking tools/play3.mjs. Set DESKTOP=1 for a non-touch browser context. The source download contains the build inputs and game tests. The full repository is required for the offline source asset inventory test and regeneration.

## Results

- Git LFS integrity, simulator lint, both builds and the V6 suite passed. Vite warned about large JavaScript bundles. The map checks counted 1,018 chunks, 963 road tiles, 4,361 checked seams with zero failures, and 513 road collision samples with maximum discrepancy 0.000027 m. Terrain, building, barrier and stacked road ray tests passed. These are sampled checks, not proof of every drivable route.
- The six original cars reached 100 km/h in 3.69–4.56 simulated seconds. Dry stops took 32.3–36.4 m on the test fixture. The separate wet braking case measured 48.8 m. Steering, rear lock, slip, reverse, wall impact and weather regression checks passed. These figures characterize the simulated tuning only.
- The Rapier chassis settled at 57 of 57 map starts within 0.032 m of nominal resting height. Short throttle runs at X −515.1835, Z 2013.77 stayed on the selected 11.54 m and 16.54 m decks. A kinematic test obstacle on Howrah Bridge produced actual chassis contact and reduced speed to 0.063 m/s. Eight road agents remained after 30 simulated seconds. A controlled road test verified left placement, holding at a red signal, proceeding on green and braking for the player.
- The Chromium development test manually advanced the game loop. The GT-R crossed X 1000 from 1026.77 to 864.1 m on Howrah Bridge and stayed at Y 22.8 m. Handbrake slip reached 18.6 at the sampled frame, braking reduced speed from 37.2 to 21.6 m/s and the road wetness reached 0.887 with 25 puddles. Traffic was disabled during this drive for repeatability. Simultaneous accelerator and left touch input, release and cycling the five driving views passed. Manual stepping is not a real-time benchmark.
- Two WebSocket clients verified host weather, traffic, pose and host succession. Two separate Chromium clients joined a contact-enabled room, exchanged vehicle profile 2, position, indicator 2, time preset 2, weather and eight traffic records, and handled host departure. Physical peer impacts and consistency under packet loss were not tested.
- Both production builds loaded in Chromium without reported console errors. Static HTTP smoke tests used 780 × 390 viewports. Browser callback timing across eight startup frames was 1.43 callbacks/s for the touch mobile package and 0.67 for the non-touch full package. Chromium used the cloud software rendering path with SwiftShader enabled, concurrent jobs and active streaming. These are short startup samples, not sustained FPS or physical mobile results. The owner's approximately 38 FPS was for V6 alone on a Galaxy M05. Integrated Android performance remains unknown.

## LOW streaming observations

Two consecutive passes teleported to each location in this order and rendered after loading. Each observation had nine resident tiles, ten collision groups including global geometry, 17 textures and eight local vehicles. Draw calls and geometry counts come from Three renderer.info.

| Location | People | Signal posts | Draw calls, first / second | Geometries, first / second |
| --- | ---: | ---: | ---: | ---: |
| Burrabazar | 10 | 12 | 187 / 187 | 176 / 176 |
| Sealdah | 10 | 2 | 176 / 176 | 172 / 172 |
| Babu Ghat | 10 | 3 | 183 / 183 | 170 / 170 |
| Howrah Bridge | 0 | 0 | 148 / 149 | 159 / 160 |

The bridge has no eligible ground-level path nearby. Counts were repeatable within one geometry. This test cannot exclude a long-session leak. CPU cost includes graph creation, decoded tile data, collision insertion and pavement indexing. Draw calls remain substantial for a phone. Profile on the physical target before increasing budgets.

## Packaging and remaining validation

The full build contained 196,327,277 file bytes and mobile 94,431,981 before adding archive notices. Shared runtime assets total 88,944,083 bytes. The mobile archive omits 101,860,915 bytes of HD runtime assets. These are installation sizes. Streaming avoids downloading every tile at startup.

Remaining validation includes a sustained Android drive with memory and thermal tracing, all HIGH and ULTRA effects, context loss mid-drive, arbitrary intersections, long bridge approaches, close traffic encounters and peer collision divergence. Crowd animation, horn reactions and traffic overtaking need visual review across more neighbourhoods. GPS routes depend on available map connectivity. Vehicle meshes and sounds are procedural approximations. Read TRAFFIC.md for AI limits and PHASE3.md for deployment constraints. The previous V6 reports cover the standalone map only.
