# Graphics settings

The standalone viewer picks LOW if a coarse pointer is detected or the browser reports at most 4 GiB of memory. Otherwise it starts at BALANCED. This heuristic cannot identify GPU speed. On a Galaxy M05 start with LOW and open Stats.

| Setting | LOW | BALANCED | HIGH | ULTRA |
|---|---:|---:|---:|---:|
| Tile radius | 1 | 2 | 3 | 4 |
| Full square tiles | 9 | 25 | 49 | 81 |
| Pixel ratio cap | 0.85 | 1 | 1.25 | 1.6 |
| Material map edge cap | 256 | 512 | 1024 | 2048 colour, 1024 others |
| Sky | 512 JPEG | 512 JPEG | 2K HDR | 2K HDR |
| Sun shadow edge | off | 1024 | 1536 | 2048 |
| Local planar reflection distance in metres | off | off | 225 | 445 |
| Rain streaks | 800 | 1600 | 2700 | 4500 |
| Architectural detail radius in metres | 235 | 375 | 520 | 650 |
| Tree acceptance fraction before clearance checks | .28 | .62 | .85 | 1 |
| Rail sample spacing in metres | 5 | 2.2 | 1.12 | .82 |

The viewer reduces pixel scale toward 65% after repeated sub-23 FPS samples when the queue is idle, then drops one preset after sustained slow frames. Choose a preset to reset scale. It does not automatically raise quality. Tile counts vary at map edges, during handover and during directional prefetch.

LOW skips most detail maps, samples one in four building IDs for extra geometry and keeps water normals. BALANCED adds normal, AO and roughness textures. HIGH and ULTRA enable small soil displacement, exterior AC details and a local water mirror at Howrah. ULTRA raises density and distance. All use ACES and exponential fog. No bloom, screen-space AO, parallax or depth-of-field pass is shipped. The heavy tree models stay out of the render path. The optional detailed lamp model is loaded only at initialization above LOW.

Stats shows last render counters and sampled frame time. Buffer and texture MiB count unique visible-scene attribute buffers, including hidden meshes, instance attributes and mapped image dimensions with a mip allowance. This omits driver overhead, internal HDR conversions, offscreen targets, some shared resources and JS heap allocations. A reflection adds a separate render, so counters are approximate.
