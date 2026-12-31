import * as THREE from 'three';

export async function createTerrain(data, landuse = []) {
    if (!data) data = await fetch('/map/terrain.json').then((r) => r.json());
    const LAT0 = 22.57205;
    const LON0 = 88.33695;

    const M_LAT = 111132;
    const M_LON = 102792.61793995896;

    const { width, height, bounds, elevations } = data;

    const west = bounds.west;
    const east = bounds.east;
    const north = bounds.north;
    const south = bounds.south;

    const dx = (east - west) / width;
    const dz = (north - south) / height;

    const terrainWidth = (east - west - dx) * M_LON;
    const terrainDepth = (north - south - dz) * M_LAT;

    const geometry = new THREE.PlaneGeometry(
        terrainWidth,
        terrainDepth,
        width - 1,
        height - 1,
    );

    geometry.rotateX(-Math.PI / 2);

    const position = geometry.attributes.position;

    for (let i = 0; i < position.count; i++) {
        position.setY(i, Number(elevations[i]) || 0);
    }

    // Rasterize land-use polygons once onto DEM vertices, including holes.
    const colors = new THREE.BufferAttribute(
        new Float32Array(position.count * 3),
        3,
    );
    for (let i = 0; i < position.count; i++) colors.setXYZ(i, 0.76, 0.75, 0.68);
    const palette = {
        industrial: 0x9e9893,
        railway: 0x978c76,
        residential: 0xd7c4af,
        commercial: 0xb7b0a8,
        forest: 0x527b42,
        grass: 0x92b864,
        recreation_ground: 0x93aa60,
        village_green: 0x8daa61,
    };
    const x0 = (west - LON0 + dx / 2) * M_LON,
        z0 = -(north - LAT0 - dz / 2) * M_LAT;
    for (const f of landuse) {
        const color = palette[f.properties.landuse];
        if (!color) continue;
        const c = new THREE.Color(color);
        for (let poly of f.type === 'Polygon'
            ? [f.coordinates]
            : f.type === 'MultiPolygon'
              ? f.coordinates
              : []) {
            for (let j = 0; j < height; j++) {
                let hits = [],
                    z = z0 + dz * M_LAT * j;
                for (let ring of poly)
                    for (let i = 1; i < ring.length; i++) {
                        let [a, b] = ring[i - 1],
                            [u, v] = ring[i];
                        if (b > z !== v > z)
                            hits.push(a + ((z - b) * (u - a)) / (v - b));
                    }
                hits.sort((a, b) => a - b);
                for (let n = 1; n < hits.length; n += 2) {
                    for (
                        let i = Math.max(
                            0,
                            Math.ceil((hits[n - 1] - x0) / dx / M_LON),
                        );
                        i < width && x0 + i * dx * M_LON < hits[n];
                        i++
                    )
                        colors.setXYZ(i + j * width, c.r, c.g, c.b);
                }
            }
        }
    }
    geometry.setAttribute('color', colors);
    position.needsUpdate = true;
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
        color: 0x71845a,
        roughness: 0.95,
        metalness: 0,
    });

    const terrain = new THREE.Mesh(geometry, material);

    terrain.position.x = ((west + east) / 2 - LON0) * M_LON;

    terrain.position.z = -((north + south) / 2 - LAT0) * M_LAT;

    terrain.receiveShadow = true;
    terrain.name = 'Kolkata Real Terrain';

    console.log('Terrain generated:', {
        vertices: position.count,
        width: terrainWidth,
        depth: terrainDepth,
    });

    return terrain;
}
