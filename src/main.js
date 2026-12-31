import './style.css';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { KolkataWorld } from './world/KolkataWorld.js';
import { materials, atmosphere } from './world/Atmosphere.js';

const $ = (id) => document.getElementById(id);
const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, innerWidth / innerHeight, 0.32, 5200);
const renderer = new T.WebGLRenderer({
    antialias: !matchMedia('(pointer:coarse)').matches,
    powerPreference: 'high-performance',
});
renderer.toneMapping = T.ACESFilmicToneMapping;
scene.background = new T.Color(0xb0ccdf);
scene.fog = new T.FogExp2(0xbed3db, 0.0017);
document.body.append(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 3;
controls.maxDistance = 630;
controls.maxPolarAngle = Math.PI * 0.493;
const ambient = new T.HemisphereLight(0xe2efff, 0x756856, 1),
    sun = new T.DirectionalLight();
scene.add(sun, ambient);
const assets = materials(),
    world = new KolkataWorld({ scene, materials: assets.m });
const sky = atmosphere(scene, renderer, camera, sun, ambient, assets);
const state = {
    hour: 15.5,
    cycle: false,
    rain: false,
    level: matchMedia('(pointer:coarse)').matches ? 0 : 1,
};
let aerial = true,
    scale = 1,
    errors = 0;
assets.textures.catch((error) => {
    errors++;
    console.error(error);
});
function resolution() {
    renderer.setPixelRatio(
        Math.min(devicePixelRatio, [0.85, 1, 1.25, 1.6][state.level]) * scale,
    );
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
}
function quality() {
    renderer.shadowMap.enabled = state.level > 0;
    let size = state.level > 1 ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== size) {
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        sun.shadow.mapSize.set(size, size);
    }
    scale = 1;
    resolution();
}
$('preset').selectedIndex = state.level;
$('preset').onchange = (e) => {
    state.level = e.target.selectedIndex;
    quality();
};
quality();
function jump() {
    const p = world.spawns[$('place').selectedIndex];
    if (!p) return;
    const [x, z] = p.direction;
    controls.target.set(p.x, p.y + 1, p.z);
    const bridge = $('place').selectedIndex === 0;
    if (aerial)
        camera.position
            .copy(controls.target)
            .add(
                bridge
                    ? new T.Vector3(-232, 102, 318)
                    : new T.Vector3(82, 105, 111),
            );
    else camera.position.set(p.x - x * 13, p.y + 3.1, p.z - z * 13);
    controls.update();
}
$('place').onchange = jump;
$('view').onclick = () => {
    aerial = !aerial;
    $('view').textContent = aerial ? 'Street view' : 'Aerial view';
    jump();
};
for (const id of ['rain', 'cycle'])
    $(id).onclick = () => {
        $(id).setAttribute('aria-pressed', String((state[id] = !state[id])));
    };
$('time').oninput = (e) => (state.hour = +e.target.value);
addEventListener('resize', resolution);
renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    $('status').textContent = 'GPU context lost. Reload in Low.';
});
let last = 0,
    stream = -1,
    start = 0,
    frames = 0,
    slow = 0;
function frame(ms) {
    const t = ms / 1000,
        dt = Math.min(0.25, t - last);
    last = t;
    controls.update();
    const p = controls.target;
    p.x = T.MathUtils.clamp(p.x, -4150, 4150);
    p.z = T.MathUtils.clamp(p.z, -3650, 3650);
    camera.position.y = Math.max(
        world.heightAt(camera.position.x, camera.position.z) + 1,
        camera.position.y,
    );
    if (state.cycle) {
        state.hour = (state.hour + dt * 0.13) % 24;
        $('time').value = state.hour;
    }
    $('hour').textContent = new Date(Math.floor(state.hour * 60) * 60000)
        .toISOString()
        .slice(11, 16);
    sky(state, p, t, dt);
    if (t - stream > 0.13) {
        world.stream(p.x, p.z, [1, 2, 3, 4][state.level]);
        stream = t;
        $('coords').textContent =
            (22.57205 - p.z / 111132).toFixed(5) +
            '° N   ' +
            (88.33695 + p.x / 102792.61794).toFixed(5) +
            '° E';
    }
    frames++;
    if (t - start >= 1) {
        const fps = Math.round(frames / (t - start));
        let active = 0;
        for (let k of world.wanted) if (world.loaded.has(k)) active++;
        $('status').textContent =
            active +
            ' / ' +
            world.wanted.size +
            ' tiles' +
            (fps > 0 ? '　·　' + fps + ' FPS' : '') +
            (world.failed.size + errors
                ? '　·　' + (world.failed.size + errors) + ' errors'
                : '');
        if (fps < 23 && !world.pending.size) slow++;
        else slow = 0;
        if (slow >= 3 && scale > 0.66) {
            scale = Math.max(0.65, scale - 0.1);
            resolution();
            slow = 0;
        }
        frames = 0;
        start = t;
    }
    renderer.render(scene, camera);
}
world
    .init()
    .then(() => {
        world.spawns.forEach((p) => $('place').add(new Option(p.label)));
        jump();
        if (import.meta.env.DEV)
            window.kolkata = {
                world,
                state,
                renderer,
                camera,
                controls,
                assets,
                frame,
            };
        renderer.setAnimationLoop(frame);
    })
    .catch((error) => {
        $('status').textContent = error.message;
        console.error(error);
    });
