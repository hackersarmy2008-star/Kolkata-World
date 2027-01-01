const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
import assert from 'node:assert/strict';
let b = await chromium.launch({
    executablePath: '/usr/bin/chromium',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
try {
    let mobile = true;
    let p = await b.newPage({
        viewport: mobile
            ? { width: 780, height: 390 }
            : { width: 960, height: 540 },
        hasTouch: mobile,
    });
    let errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
        if (m.type() === 'error' || m.text().includes('GL_INVALID')) {
            errors.push(m.text());
            console.log(m.text().slice(0, 380));
        }
    });
    p.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.url());
    });
    await p.addInitScript(() => {
        let raf = window.requestAnimationFrame;
        window.requestAnimationFrame = (fn) =>
            fn.name === 'onAnimationFrame' ? 0 : raf(fn);
    });
    await p.goto(process.env.VIEWER || 'http://localhost:3000/map.html');
    await p.waitForFunction(() => window.kolkata, null, {
        polling: 100,
        timeout: 90000,
    });
    await p.evaluate(() => kolkata.assets.textures);
    await p.evaluate(() => {
        window.events = {};
        for (const name of [
            'chunkload',
            'chunkunload',
            'progress',
            'asseterror',
        ])
            kolkata.world.addEventListener(
                name,
                () => (events[name] = (events[name] || 0) + 1),
            );
    });
    for (let i of [0, 2, 3, 1, 0, 2, 3, 1, 0]) {
        console.log(
            await p.evaluate(async (i) => {
                let {
                    world: w,
                    controls: c,
                    frame,
                    renderer: r,
                    state,
                } = kolkata;
                let el = document.querySelector('#place');
                el.selectedIndex = i;
                el.dispatchEvent(new Event('change'));
                let start = performance.now(),
                    gl = r.getContext();
                do {
                    w.stream(c.target.x, c.target.z, 1);
                    await new Promise((r) => setTimeout(r, 50));
                } while (w.pending.size);
                let load = performance.now() - start;
                if (w.failed.size || w.loaded.size !== 9)
                    throw Error('stream failed');
                const spawn = w.getSpawnPoints()[i];
                const { x, y, z } = spawn;
                const { lat, lon } = w.toGeographic(x, z),
                    back = w.fromGeographic(lat, lon);
                if (
                    Math.hypot(back.x - x, back.z - z) > 1e-5 ||
                    Math.abs(w.getRoadHeight(x, z, y) - y) > 0.02 ||
                    !w.getSurfaceType(x, z, y)
                )
                    throw Error('spawn query ' + i);
                const { Raycaster, Vector3 } = kolkata.THREE;
                const ray = new Raycaster(
                    new Vector3(x, 500, z),
                    new Vector3(0, -1, 0),
                );
                const distances = ray
                    .intersectObjects(
                        w
                            .getCollisionMeshes()
                            .filter((m) => m.material.name === 'asphalt'),
                        false,
                    )
                    .map((h) => Math.abs(h.point.y - y));
                if (Math.min(...distances) > 0.05)
                    throw Error('road collider ' + i + ' ' + distances);

                let times = [];
                for (let j = 0; j < 4; j++) {
                    let t = performance.now();
                    frame(t);
                    gl.readPixels(
                        0,
                        0,
                        1,
                        1,
                        gl.RGBA,
                        gl.UNSIGNED_BYTE,
                        new Uint8Array(4),
                    );
                    times.push(Math.round(performance.now() - t));
                }
                return [
                    el.value,
                    Math.round(load),
                    times,
                    r.info.render.calls,
                    r.info.render.triangles,
                    r.info.memory,
                    w.loaded.size,
                    gl.getError(),
                    Math.round(
                        performance
                            .getEntriesByType('resource')
                            .reduce((a, b) => a + b.decodedBodySize, 0) / 1024,
                    ),
                ];
            }, i),
        );
    }
    const events = await p.evaluate(() => window.events);
    console.log(events);
    assert.equal(events.chunkload - events.chunkunload, 9);
    assert.ok(events.progress && !events.asseterror);
    assert.deepEqual(errors, []);
} finally {
    await b.close();
}
