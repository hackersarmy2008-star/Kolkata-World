import * as THREE from 'three';

export async function createTerrain() {

    const response = await fetch('/map/terrain.json');
    if (!response.ok) {
        throw new Error('Terrain data not found');
    }

    const data = await response.json();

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
        height - 1
    );

    geometry.rotateX(-Math.PI / 2);

    const position = geometry.attributes.position;

    for (let i = 0; i < position.count; i++) {
        position.setY(i, Number(elevations[i]) || 0);
    }

    position.needsUpdate = true;
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
        color: 0x71845a,
        roughness: 0.95,
        metalness: 0
    });

    const terrain = new THREE.Mesh(geometry, material);

    terrain.position.x =
        ((west + east) / 2 - LON0) * M_LON;

    terrain.position.z =
        -((north + south) / 2 - LAT0) * M_LAT;

    terrain.receiveShadow = true;
    terrain.name = 'Kolkata Real Terrain';

    console.log('Terrain generated:', {
        vertices: position.count,
        width: terrainWidth,
        depth: terrainDepth
    });

    return terrain;
}
