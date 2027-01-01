# Traffic and pedestrians

## Road vehicles

The local simulator and convoy server both call trafficAI from simulator/navigation.js. Only one authority advances a given fleet. Each actor stores a signed segment ID, distance along it, lane offset, speed, braking and turn state. Negative direction reverses the lateral offset so two-way traffic keeps left. Agents choose outgoing drivable links, slow for nearby players and queues, and can move right to pass on wide roads. A shared node claim and cross-traffic check arbitrate junctions. Traffic checks the approaching signal up to 25 m ahead. Signal phases use perpendicular 12-second intervals, with nine seconds green and two amber. Signals are procedural, not a survey of Kolkata traffic lights.

The simulator/population.js pool renders procedural auto-rickshaws, cars, scooters, motorcycles, buses, trucks, yellow taxis and delivery vans. Low-detail traffic uses shared instanced mesh parts. Kinematic Rapier colliders interpolate toward nearest deck heights at physics ticks. A missing resident road or an actor leaving the local range disables its collider. Recycled actors are repositioned before re-enabling. Agents can still stop abruptly, overlap at tight turns or disappear at disconnected ways. Lane widths are inferred. There is no global traffic planner or guarantee of deadlock recovery at every junction.

## People

Each resident neighbourhood caches footpaths derived from road trims and V6 pavement triangles. Routes test endpoints and intermediate samples at 45 cm intervals against mapped buildings and water. A crossing needs both sidewalks. A signal needs only one valid corner. Deleting the tile evicts the cache. Deterministic groups favour bus stops and the Burrabazar and Sealdah areas. Characters vary in colour and height, pause, walk back and forth and cross in the red phase for vehicles. They turn towards horns or nearby cars and yield to approaching vehicles. During a close encounter, a crossing pedestrian can hurry toward a curb. Skipped overlaps and sampling reduce conflicts but do not provide continuous collision avoidance. They have no physical hitboxes.

## Budgets

| Preset | Traffic target | People target |
| --- | ---: | ---: |
| LOW | 16 | 20 |
| BALANCED | 32 | 50 |
| HIGH | 64 | 100 |
| ULTRA | 120 | 200 |

Traffic and People settings override these defaults. Night, available streets, visibility range, performance and safe path availability affect the actual counts. Solo AI updates at approximately 20 Hz. Actor transforms interpolate between updates. Pedestrian candidates refresh approximately every 0.7 seconds. Leg animation stops beyond 60 m. People are culled at 155 m on the two lower presets or 210 m at higher crowd settings, and vehicles at 215 m. In a convoy, vehicle count follows the host so clients do not silently remove nearby collision partners. Cosmetic crowd placement can differ between clients.
