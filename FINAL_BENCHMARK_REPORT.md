# V6 benchmark

Local Chromium used SwiftShader software WebGL, a touch-emulated 780 × 390 viewport and LOW. No physical Android device was connected. Results below include CPU, software GPU, paging and synchronization costs. They are not predictions of Galaxy M05 performance.

## Two-lap route

The benchmark waits for resident tiles then reads one WebGL pixel after each controlled frame. The first stop includes cold work. All nine stops reached nine tiles and returned WebGL error code zero. Measured before the final five sub-20 cm boundary repairs. V5 measurements are from BENCHMARK_REPORT.md on the same cloud environment, at a different time.

| First visit | V5 triangles | V6 triangles | V6 draws | Tile wait ms | Four frame times ms |
|---|---:|---:|---:|---:|---|
| Howrah Bridge | 55794 | 55277 | 65 | 586 | 1092, 86, 105, 184 |
| Burrabazar | 84001 | 77840 | 75 | 191 | 5678, 432, 472, 467 |
| Sealdah | 55090 | 55610 | 54 | 298 | 227, 285, 303, 223 |
| Babu Ghat | 47113 | 47174 | 45 | 227 | 200, 205, 247, 202 |

Both returns to Howrah reported 50 geometries and 13 textures. The second return used 66 draws, 55289 triangles and 293, 205, 193, 191 ms frame samples. The route reported 75 loads, 66 unloads and 84 progress events. Initial cumulative decoded resource size was 13228 KiB versus 12963 KiB in V5. Surface sidecars incur extra network requests. This is a storage reduction with a small first-stop resource increase.

The cold dense-city frame took 5678 ms compared with 5725 ms in V5. Subsequent frames were considerably shorter. Loading the queue alone does not warm the renderer. Shader preparation, resource upload and overdraw remain candidates for a GPU trace. The synchronized samples cannot separate them. HIGH and ULTRA cost more and should stay off on the target phone until measured.

## Repeated streaming and teardown

The stability harness used an external renderer, a 640 × 360 viewport at 0.55 pixel ratio and core assets. Each run created a map, moved the camera through 100 interpolated positions over the four route legs, rendered at 16 checkpoints, changed time and weather and disposed the map. It collected browser garbage before measuring heap. The first run deliberately failed a ground tile request and exercised the retry delay.

| Run | Loads / unloads | Peak resident tiles sampled | Resident at finish | Heap after cleanup, bytes | Backing storage, bytes |
|---|---:|---:|---:|---:|---:|
| 1 | 117 / 117 | 11 | 9 | 11847140 | 8298751 |
| 2 | 116 / 116 | 11 | 9 | 12012332 | 8298751 |
| 3 | 116 / 116 | 11 | 9 | 12126780 | 8298751 |

The integrated scene returned to zero children. Renderer counters went from 23 geometries and 13 textures to 5 and 2 on every lap. Shared geometry and renderer caches can outlive a map. Backing storage stayed flat. JS heap increased by 279640 bytes over the two intervals. This needs a longer retained-object trace to distinguish warm caches from a slow leak. A complete leak-free or thermal stability claim is unwarranted.

## Storage

| Output | Unpacked bytes | ZIP bytes |
|---|---:|---:|
| V5 standalone | 904023033 | 904707513 |
| V6 standalone | 191818361 | 140265848 |
| V6 core assets with inventory | 89200042 | 43733330 |
| V6 optional HD assets | 101860915 | 96333524 |

The like-for-like unpacked standalone reduction is 78.8%. V5 used a stored archive, V6 uses Deflate. The asset packs contain no standalone viewer. The full standalone includes both. Assets are requested on demand. ZIP size is not the first-page transfer amount.
