import './style.css';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { KolkataWorld, presets } from './world/KolkataWorld.js';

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
const mobile =
    matchMedia('(pointer:coarse)').matches || navigator.deviceMemory <= 4;
const world = new KolkataWorld({
    scene,
    renderer,
    camera,
    quality: mobile ? 'LOW' : 'BALANCED',
});
const { assets, state } = world;
state.cycle = false;
const debug = $('debug');
debug.hidden = !new URLSearchParams(location.search).has('debug');
$('inspect').onclick = () => (debug.hidden = !debug.hidden);
addEventListener('keydown', (e) => {
    if (e.code === 'Backquote') debug.hidden = !debug.hidden;
});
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
    world.setQuality(presets[state.level]);
    $('preset').selectedIndex = state.level;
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
    renderer.setAnimationLoop(null);
    // Release the old context's render targets before WebGL handles are replaced.
    const buffers = new Set([
        scene.environment,
        ...Object.values(world.materials),
    ]);
    scene.traverse((obj) => {
        if (obj.isInstancedMesh) buffers.add(obj);
        if (obj.isReflector) buffers.add(obj.getRenderTarget());
        if (obj.geometry) buffers.add(obj.geometry);
        if (obj.material) buffers.add(obj.material);
    });
    for (const item of buffers) {
        if (item?.isMaterial)
            for (const t of Object.values(item))
                if (t?.isTexture) buffers.add(t);
        item?.dispose();
    }
    world.sun.shadow.dispose();
    world.sun.shadow.map = null;
    world.setQuality('LOW');
    $('status').textContent = 'Restoring graphics…';
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
    state.level = 0;
    quality();
    slow = 0;
    last = performance.now() / 1000;
    renderer.setAnimationLoop(frame);
});
function diagnostics(fps, ms) {
    const info = renderer.info,
        geo = new Set(),
        tex = new Set();
    let bytes = 0,
        meshes = 0;
    scene.traverse((m) => {
        if (!m.isMesh) return;
        meshes++;
        if (m.instanceMatrix)
            bytes +=
                m.instanceMatrix.array.byteLength +
                (m.instanceColor?.array.byteLength || 0);
        for (const a of [
            ...Object.values(m.geometry.attributes),
            m.geometry.index,
        ])
            if (a) geo.add(a.array.buffer);
        for (const a of Object.values(m.material)) if (a?.isTexture) tex.add(a);
    });
    for (const b of geo) bytes += b.byteLength;
    for (const t of tex)
        bytes += ((t.image?.width || 0) * (t.image?.height || 0) * 4 * 4) / 3;
    debug.textContent = [
        presets[state.level] + '   ' + fps + ' FPS   ' + ms.toFixed(1) + ' ms',
        world.loaded.size +
            ' tiles   ' +
            meshes +
            ' meshes   ' +
            world.pending.size +
            ' pending',
        info.render.calls + ' draws   ' + info.render.triangles + ' tris',
        info.memory.textures +
            ' textures   ~' +
            (bytes / 1048576).toFixed(1) +
            ' MiB buffers + maps',
        world.failed.size +
            errors +
            (assets.error ? 1 : 0) +
            ' errors   DPR ' +
            renderer.getPixelRatio().toFixed(2),
        'Camera XYZ  ' +
            camera.position
                .toArray()
                .map((x) => x.toFixed(1))
                .join('  '),
    ].join('\n');
}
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
    world.update(dt, p);
    if (t - stream > 0.13) {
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
        if (!debug.hidden) diagnostics(fps, ((t - start) * 1000) / frames);
        if (fps < 23 && !world.pending.size) slow++;
        else slow = 0;
        if (slow >= 3 && scale > 0.66) {
            scale = Math.max(0.65, scale - 0.1);
            resolution();
            slow = 0;
        }
        if (slow >= 5 && state.level > 0) {
            state.level--;
            quality();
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
                THREE: T,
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
