import json
import math
from pathlib import Path
from collections import defaultdict

ROOT = Path("public/map")
OUT = ROOT / "chunks"
OUT.mkdir(parents=True, exist_ok=True)

CHUNK_SIZE = 250

LAT0 = 22.57205
LON0 = 88.33695

METERS_LAT = 111132.0
METERS_LON = 111320.0 * math.cos(math.radians(LAT0))

chunks = defaultdict(lambda: defaultdict(list))
layers = {}

def project(lon, lat):
    x = (lon - LON0) * METERS_LON
    z = -(lat - LAT0) * METERS_LAT
    return [round(x, 3), round(z, 3)]

def convert(coords):
    if not coords:
        return []
    if isinstance(coords[0], (int, float)):
        return project(coords[0], coords[1])
    return [convert(c) for c in coords]

def points(coords):
    if not coords:
        return
    if isinstance(coords[0], (int, float)):
        yield coords
    else:
        for c in coords:
            yield from points(c)

total = 0

for file in sorted(ROOT.glob("*.geojson")):
    layer = file.stem
    data = json.loads(file.read_text())
    features = []

    print("\nProcessing:", layer)

    for feature in data["features"]:
        geom = feature.get("geometry")

        if not geom or "coordinates" not in geom:
            continue

        coords = convert(geom["coordinates"])
        pts = list(points(coords))

        if not pts:
            continue

        min_x = min(p[0] for p in pts)
        max_x = max(p[0] for p in pts)
        min_z = min(p[1] for p in pts)
        max_z = max(p[1] for p in pts)

        index = len(features)

        features.append({
            "id": feature.get("id", index),
            "type": geom["type"],
            "coordinates": coords,
            "properties": feature.get("properties") or {}
        })

        cx1 = math.floor(min_x / CHUNK_SIZE)
        cx2 = math.floor(max_x / CHUNK_SIZE)
        cz1 = math.floor(min_z / CHUNK_SIZE)
        cz2 = math.floor(max_z / CHUNK_SIZE)

        west, south = project(88.2959, 22.5385)
        east, north = project(88.3780, 22.6056)

        cx1 = max(cx1, math.floor(west / CHUNK_SIZE))
        cx2 = min(cx2, math.floor(east / CHUNK_SIZE))
        cz1 = max(cz1, math.floor(north / CHUNK_SIZE))
        cz2 = min(cz2, math.floor(south / CHUNK_SIZE))

        for cx in range(cx1, cx2 + 1):
            for cz in range(cz1, cz2 + 1):
                key = f"{cx}_{cz}"
                chunks[key][layer].append(index)

    target = OUT / f"{layer}_features.json"

    target.write_text(
        json.dumps(features, separators=(",", ":"))
    )

    layers[layer] = {
        "count": len(features),
        "file": target.name
    }

    total += len(features)
    print("Features:", len(features))

for key, content in chunks.items():
    target = OUT / f"chunk_{key}.json"
    target.write_text(
        json.dumps(content, separators=(",", ":"))
    )

manifest = {
    "chunkSize": CHUNK_SIZE,
    "origin": {
        "latitude": LAT0,
        "longitude": LON0
    },
    "metersPerLatitude": METERS_LAT,
    "metersPerLongitude": METERS_LON,
    "totalFeatures": total,
    "totalChunks": len(chunks),
    "layers": layers,
    "chunks": sorted(chunks.keys())
}

(OUT / "manifest.json").write_text(
    json.dumps(manifest, indent=2)
)

print("\n" + "=" * 40)
print("MAP CHUNK GENERATION COMPLETE")
print("Total features:", total)
print("Total chunks:", len(chunks))
print("Chunk size:", CHUNK_SIZE, "meters")
print("Output:", OUT)
print("=" * 40)
