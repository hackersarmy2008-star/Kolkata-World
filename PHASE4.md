# Velocity Phase 4

Branch phase-4-realism-and-bugfixes starts at the merged Phase 3 main commit bf513c0. No original chunk, source building, road, terrain or car was removed. For the local server and convoy setup see [Phase 3](PHASE3.md). The following updates supersede its settings and test data.

## Driving and collision fixes

A road was 22 cm above the DEM and the old pavement was 34 cm above it. Wheel sampling ignored the pavement while the Rapier chassis still hit it. With the suspension settled on bare ground the square front of the rounded chassis reached down to approximately 21 cm. On the return trip the bumper could therefore catch the raised paving before the front wheels even reached it. Repeated contacts on otherwise open ground confirmed this problem. We cannot identify every stop experienced on the phone without the original coordinates.

The streamed mesh now supplies a second spatial index for actual paving. Wheels support the car on both pavement and asphalt, choose the nearby elevation on stacked roads, and sample 24 cm ahead for a rolling tyre's leading edge on small steps. The pavement surface sits 5.5 cm above asphalt. The chassis uses a convex undertray bevel beyond the axles. Buildings, decks, ground, pavement, traffic and barriers still have physical colliders. Static tyre friction reduces rollback. Collision streaming still holds simulation for missing tiles. The panel distinguishes this condition from chassis contact.

### Inspect a stop

Open Settings → debug → Collision overlay, append ?debug or press the backtick key twice. The first mode displays performance counters. The second adds nearby Rapier wireframes including the chassis, yellow suspension probes, orange contact crosses and red contact normals. The suspension is based on height samples and the drawn probes show those actual samples. Coordinates and support, road and terrain heights are metres. IDs are hexadecimal Rapier handle bits scoped to this session. A tile ID identifies a static batch. The panel reports active contacts, including harmless ones. Debug geometry is costly so leave it off for benchmarking. A screenshot with the panel and the travel direction is useful for reproducing a problem.

### Map geometry and navigation

- tools/setbacks.py checks ground floor polygons against the V6 road and sidewalk unions. The scan covered 55,636 indexed building records and found 15,138 road and 17,847 sidewalk conflicts in sequential passes. Counts overlap. It generated corrected rings for 20,896 records. Small cuts below 0.04 square metres are disregarded. We skipped 449 proposed cuts that would have removed excessive area. These conflicts still need review. MultiPolygon inputs are skipped by this clipping pass.
- src/world/Setbacks.js rebuilds affected material batches from the owned rings, including inner courtyards. Roof, exterior walls, facade detailing, collision geometry and NPC exclusion share the edited rings. This is a procedural reconciliation of data layers. It does not certify street or building dimensions. Old map geometry stays in the repository.
- tools/clearance4.py checks mapped building proximity to ground-level motor roads using a 0.96 m radius and excludes two centreline links from GPS and traffic. The routing filter also checks vehicle access and width tags. The network audit found 154,407 accepted segments including 38,449 at most 4 m wide. Its 23 weak components contain 150,343 endpoint nodes, of which 149,825 are in the largest. No roads are fabricated to join islands. One-way constraints can still make a destination unreachable. The check does not model the swept path of a bus, delivery restrictions or all junction turns.
- The 492.99 m Howrah axis comes from way/204283631 and the outer width from way/325369042. The truss, six marked lanes and shallow crest are procedural. The four connecting split ways use absolute deck profiles, without repeated stock piers and rails across the merges. The central deck has segmented side walks and railing colliders. The approach profile descends at up to 5.2% in its propagation region, with a local ground floor to avoid burial. This is not a surveyed longitudinal profile. The bridge test drives slightly beyond both ends, not every connecting street.
- Rebuild derived data only when changing map geometry. In a full checkout with Python Shapely 2 run python3 tools/setbacks.py then python3 tools/clearance4.py. Both stages write public/v6/setbacks.json. Use node tools/streets4.mjs to audit connectivity. These inputs are already packaged.

## Graphics and controls

LOW now starts at 85% of CSS viewport dimensions, BALANCED at 100%, HIGH at 125% and ULTRA at 150%. The 50%, 65% and 75% options are explicit fixed scales. Higher settings adapt down to 89% of the chosen value when enabled. Native caps device pixel ratio at two. Previously LOW could reach 46.8% of CSS dimensions. The panel shows the actual framebuffer dimensions and effective pixel ratio. CSS pixels can differ from panel pixels.

Texture tiers and streaming radius are independent. Mobile includes the 256 and 512 derivatives and small skies. Its HIGH and ULTRA simulation, shadow, range and effect options are available with the V6 map material and environment tiers capped at BALANCED. Desktop includes the HD pack. Shadow, reflection, draw distance, vegetation, pedestrians, traffic, blur, focus, AO and vignette can be adjusted independently. Post sets bloom strength. FXAA uses the Three.js shader in the HDR pass on compatible devices. MSAA requires a reload and affects direct rendering. FXAA is preferable with post-processing. The adaptive controller uses frame durations, main thread time and optional JS heap pressure. It cannot isolate GPU time on every device.

The camera offers chase distance, lift and field of view. Obstruction recovery shortens the boom immediately and extends it gradually, trying a higher position over low obstacles. Free and photo drag ignore control regions. Portrait controls are enlarged. The graphics changes include trilinear filtering, asphalt seam wear, masonry weathering, shop variations, clearer glass, load-linked wheel compression, lamp-position lighting, brighter moonlight, exposure adaptation, increased headlight reach and revised shift transients. Existing PBR, wet roads, procedural sky transitions, particle effects and optional reflection paths remain.

## Population

| Preset | Vehicle target | Person target |
| --- | ---: | ---: |
| LOW | 16 | 20 |
| BALANCED | 32 | 50 |
| HIGH | 64 | 100 |
| ULTRA | 120 | 200 |

Traffic uses 36 m spatial cells, speed-direction biased spawn sampling, a preference for larger roads and distant recycling after prolonged stalls. The server uses the same access and clearance filters. Actual counts vary with lane capacity, night, performance, player proximity and available pavement. A convoy uses host traffic settings for all peers. Not every stall is cleared when the player remains nearby.

New pedestrian geometry is original procedural work with tapered limbs, shoes, hair and clothing variants. Shared vertex-coloured instanced parts animate arms and legs, ease turns and accelerate toward a curb in danger. Close HIGH and ULTRA figures have more facial geometry. Existing market, station and stop grouping remains. This is not motion capture or a full skeletal animation or foot IK system. NPCs still have no hitboxes. Appearance can change when a path is re-ranked. See [traffic system](TRAFFIC.md).

## Known limitations and tests

See [measurements and remaining validation](PHASE4_TESTS.md). The simulator is a browser game with approximate surveyed inputs and procedural models. No claim of exact real-world structures or measured Phase 4 performance on Android is made.
