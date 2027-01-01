# Velocity on Kolkata World V6

This branch integrates the existing Velocity simulator (008cbab) with Kolkata World (e03d535). The standalone map remains at /map.html in development and the desktop build. The game runs at /.

## Run

Use Node 24, npm and a WebGL2 browser. For the full repository use Git LFS and run `git lfs pull`. The two large source tree models are not required at runtime.

```sh
npm ci
npm run dev -- --host 0.0.0.0 --port 3000 --strictPort
```

Open http://localhost:3000/ or use the host computer's LAN address on a trusted network. On Android use landscape orientation. Tap a control to activate audio. Choose a different car in Garage. Settings includes start, GPS destination, time, weather, lights, traffic, people and quality. Selecting a spawn or car resets the drive. Resume to finish streaming. Follow turquoise gates for a timed run or explore freely. Re-select a destination to calculate another route from the current position.

WASD or arrows drive. Hold brake at rest for reverse. Space applies the rear handbrake. C cycles chase, close, hood, cockpit and cinematic views. F toggles free camera. P toggles photo mode. Q and E signal, H sounds the horn, G opens Garage, R restarts, Escape pauses. Touch controls track individual pointer IDs.

## Build and serve

```sh
npm run build
npm run build:mobile
npm run preview -- --host 0.0.0.0 --port 4173
```

The full client is in dist. Use `npm run preview -- --outDir dist-mobile` for the core client. For either extracted static ZIP run `python3 -m http.server 8080` in the folder containing index.html and open http://localhost:8080/. Serve at the origin root. Static hosting supports solo play. A convoy needs the Node server in the source checkout. Use Vite dev or preview on a trusted network for testing. A public deployment should serve static assets separately and mount the same WebSocket handler behind a same-origin TLS proxy with access controls. Keep the public map data accessible to the Node process.

The full client supports LOW, BALANCED, HIGH and ULTRA. The mobile archive limits map textures to LOW and BALANCED, defaults to LOW, omits HDR sources and uses V6's small sky and WebP textures. Use the full client to test HIGH and ULTRA on a phone. Both clients retain all 1,018 optimized chunks and load the local view progressively.

## Integration

- simulator/main.js owns one Three scene, renderer, camera and animation loop. KolkataWorld receives these objects and updates from the Rapier body, including while the camera is detached. A context restoration reloads the application. A reload loses the current drive.
- simulator/contact.js selects the closest resident asphalt triangle level within 1.55 m of the tyre's expected height. It samples the local gradient for suspension damping and tyre impulses. Elsewhere it uses the DEM. Collision.js installs global and tile colliders before streaming begins. The simulator waits for both current and projected collision neighbourhoods, avoiding forward movement through unavailable tiles. A persistent failed asset can stall progress. Restart or reload after connectivity returns.
- All positions use V6 metres with Y up and local forward along negative Z. Use map.toGeographic and map.fromGeographic per API.md. Spawn metadata comes from public/v6/spawns.json. The vehicle origin starts 0.56 m above the road. The old synthetic grid is excluded from active map selection. Legacy fixtures are kept for regression tests.
- navigation.js indexes directed V6 roads by endpoints with 1 mm keys. A* uses the same graph as traffic and observes access, basic one-way and roundabout tags. gps.js draws nearby edges, path and checkpoints. It does not implement live detours, turn restrictions or voice guidance. A disconnected pair displays NO ROUTE.
- The V6 sky, sun, fog, wet materials and stream remain active. Velocity adds weather transitions, audio, tyre effects, cameras, headlights and optional post-processing. These are procedural approximations. See [traffic and pedestrians](TRAFFIC.md) and [validation](PHASE3_TESTS.md).

## Convoys

Open the same URL ending in `/?room=kolkata` in two clients or join in Settings. Up to eight clients can join. The first participant controls time, weather and traffic density. A room name starting with `contact_` enables local kinematic player collision proxies when cars separate by over six metres. Ordinary rooms retain ghost peers. At shared spawns, on teleports and beyond 95 m the proxies are disabled. These impacts are local approximations and can disagree between clients. Vehicle poses are client reported. No anti-cheat or authoritative impact reconciliation is provided.

The server runs traffic at 20 Hz and filters broadcasts to 900 m for peers and 360 m for traffic. Clients predict peer positions briefly and interpolate transforms. Time, weather mode, signals, traffic and deterministic pedestrian phases share the room clock. Traffic reacts to players but does not simulate collision damage. Crowd density, visibility and pedestrian reactions are local. Particles are never replicated.
