# Road and bridge elevation

The new cut and fill raster limits slopes around ground roads using road-class masks and a one-cell halo. Junctions share node heights. For raised ways the solver propagates absolute elevation bounds through the graph, using 4.8% for primary, trunk and motorway ramps and 6% elsewhere. These are simulation choices. Bridges interpolate elevated nodes separately. Howrah retains its crowned deck. Both road triangles and collision use the same output. The 1,018 footprint files were regenerated against the new graph and clipped at shorelines.

Measured absolute endpoint grade, percent, over 173,723 subdivided centreline intervals of at most 8 m. Group membership changes with ramp lengths. The raised group includes all explicit profiles. The prior unprofiled group includes relative-lift ramps.

| Group | Previous count | Previous p95 / max | Current count | Current p95 / max |
|---|---:|---:|---:|---:|
| Unprofiled, nonbridge | 167570 | 13.561 / 54.374 | 162547 | 2.173 / 3.295 |
| Bridge or profiled | 6153 | 15.049 / 43.248 | 11176 | 6.000 / 6.000 |

At the first five source nodes of way/177706426, dry reference metres before the 22 cm asphalt offset changed from 13.86, 11.48, 11.29, 10.00, 8.68 to 9.14, 8.71, 8.70, 8.74, 8.98. These centreline metrics do not bound every kerb, camber or intersection triangle. Grade changes are piecewise linear.

Rapier stopped at 158.29 m on Vidyapati before the railing correction. An adjacent merging deck had rail colliders crossing the lane. Rail ends and midpoints now check other road widths and elevations, and structural beams follow deck pitch. The straight span of way/1126703030 passed both directions including 3.25 m beyond each end. The original straight-line test continued outside the alignment after the sharp turn at the south end and struck the outer rail at 184.20 m. The follow-up steering test below covers this bend. The wider connecting network still needs field checks. Reverse testing is an engineering check on a one-way carriageway.

## Steering through the south junction

The LOW-rate Rapier test follows the approach on 1126703030, turns onto 1128136252 and continues onto 105833316. It uses an 8 m look-ahead with accelerator and steering controls at 90 Hz, targeting 7 m/s. Both directions reached within 2 m of their targets with continuous deck support. Maximum centreline deviation was 2.31 m forward and 2.27 m reverse. This tests the junction at low speed. It does not validate high-speed cornering or permit wrong-way GPS routing.
