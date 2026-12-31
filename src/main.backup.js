import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createTerrain } from './terrain/Terrain.js';

document.body.style.margin = '0';
document.body.style.overflow = 'hidden';

const scene = new THREE.Scene();

scene.background = new THREE.Color(0x9ec5e8);
scene.fog = new THREE.FogExp2(0x9ec5e8, 0.00006);

const camera = new THREE.PerspectiveCamera(
    65,
    window.innerWidth / window.innerHeight,
    1,
    30000
);

camera.position.set(4500, 3200, 4500);

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));

renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(
    camera,
    renderer.domElement
);

controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 30;
controls.maxDistance = 18000;
controls.maxPolarAngle = Math.PI / 2 - 0.02;

controls.target.set(0, 0, 0);
controls.update();

const ambient = new THREE.HemisphereLight(
    0xddeeff,
    0x777755,
    2.0
);

scene.add(ambient);

const sun = new THREE.DirectionalLight(0xfff2dc, 2.5);

sun.position.set(-3000, 5000, 2000);
scene.add(sun);

const hud = document.createElement('div');

hud.style.cssText = `
    position:fixed;
    top:15px;
    left:15px;
    padding:14px;
    color:white;
    background:rgba(0,0,0,0.65);
    font-family:Arial,sans-serif;
    border-radius:8px;
    pointer-events:none;
`;

hud.innerHTML = `
    <b>KOLKATA 3D WORLD</b><br>
    Loading real terrain...
`;

document.body.appendChild(hud);

async function init() {

    try {

        const terrain = await createTerrain();
        scene.add(terrain);

        hud.innerHTML = `
            <b>KOLKATA 3D WORLD</b><br>
            Real elevation terrain<br>
            Area: approximately 63 km²<br>
            Terrain vertices: 71,874<br>
            Phase 2: Terrain preview
        `;

        new RGBELoader().load(
            '/assets/hdri/cloudy/kloofendal_48d_partly_cloudy_puresky_2k.hdr',
            texture => {
                texture.mapping =
                    THREE.EquirectangularReflectionMapping;

                scene.environment = texture;
                scene.background = texture;
                scene.environmentIntensity = 0.8;
            },
            undefined,
            error => console.warn('HDRI unavailable', error)
        );

    } catch (error) {

        console.error(error);
        hud.textContent = error.message;

    }
}

window.addEventListener('resize', () => {

    camera.aspect =
        window.innerWidth / window.innerHeight;

    camera.updateProjectionMatrix();

    renderer.setSize(
        window.innerWidth,
        window.innerHeight
    );

});

renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
});

init();
