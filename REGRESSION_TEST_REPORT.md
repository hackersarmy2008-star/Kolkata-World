# Phase 4.1 regression record

Results from Node 24, Rapier and Chromium software WebGL in the cloud. The supplied numerical observations were reproducible inputs. No original device image files were accessible. docs/phase41 contains new browser images from 267cca9 and this implementation, with the vehicle frozen at the exact input position and the same photo camera. The vehicle can appear airborne before physics settles. The throttle sequences were run separately immediately after capture.

| Check | Observed result |
|---|---|
| npm test | 1,018 optimized tiles, 962 road tiles, 2,115,693 road faces, minimum dry-grid separation 0.219999 m, zero invalid. 4,361 seams, zero bad. 513 collision probes, maximum delta 0.000008 m. Samples include 57 terrain, 51 building, one barrier and two stacked levels. |
| npm run test:game | Handling, braking, slide, weather, signal and obstacle tests passed. 57 spawns settled within 0.007 m. Both stacked decks at X −515.1835 Z 2013.77 supported throttle at heights 8.441 and 13.435 m. |
| node tools/bridge4.mjs | Howrah 507.14 and 507.07 m. Maximum suspension reference deviations 0.099 and 0.111 m. Traffic exited both ways. Bridge and river classification passed at the same XZ. Vidyapati 179.10 and 179.15 m including the ends. |
| Roadside probes | Original 220-tick test, 112 attempts, 76 completely off pavement and 76 returned. At start 30 with sign −1 the car went farther and met paving. Additional --replay mode uses all 77 baseline IDs, sides and rounded exit distances from the saved Phase 4 results. All 77 exited and returned. Same reverse-facing reset and return criteria as Phase 4. |
| node tools/water41.mjs | 73,774 wet triangle centroid checks above the area threshold, 27,444 shallow. Maximum absolute area difference per patched cell 0.000434 square metres. Highest bed vertex 9 cm below level. |
| node tools/shore41.mjs after | A deep, stalled under throttle and recovered. B dry and reached 14.81 m/s at sample 75. See WATER_SYSTEM_REPORT.md. |
| node tools/play3.mjs | Touch gas and steering, camera checks, braking, handbrake, rain, 25 puddles, wetness 0.887 and eight spawn visits passed. Texture count 17 at each visit. No long-session leak claim. |
| Multiplayer | PORT=3000 node simulator/network.test.js and simulator/rooms.test.js passed. Host transfer, vehicle data, weather and two Chromium clients with 16 traffic vehicles. |
| Build and lint | npm run lint, npm run build and npm run build:mobile passed. Vite warned about large JS chunks. Runtime files total 112,735,018 bytes mobile and 214,595,933 bytes desktop excluding app code. |

The full map scan tests intervals and boundaries. It is not a drive on every road. No Galaxy M05 benchmark, comprehensive building perimeter inspection, live river survey, exhaustive traffic route validation or extended thermal soak was performed.

### Indexed water follow-up

The packing script checked all 384,027 vertex references against the source coordinates. The wet-centroid tests now use the source for expected triangles and the packed runtime for spatial queries. The bridge suite also drives the southern Vidyapati turn in both directions using steering controls.
