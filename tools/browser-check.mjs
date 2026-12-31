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
        if (
            m.type() === 'error' ||
            /GL_INVALID|INVALID_OPERATION|INVALID_VALUE/.test(m.text())
        ) {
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
    await p.goto('http://localhost:3000/map.html');
    await p.waitForFunction(() => window.kolkata, null, {
        polling: 100,
        timeout: 90000,
    });
    await p.evaluate(() => kolkata.assets.textures);
    for (let [place, quality, rain, hour, street, name] of [
        [0, 1, false, 15.5, false, 'day'],
        [0, 0, true, 14, true, 'road'],
        [2, 2, false, 17.5, false, 'city'],
        [0, 3, false, 22, false, 'ultra'],
    ]) {
        let result = await p.evaluate(
            async ([place, quality, rain, hour, street]) => {
                const {
                    world: w,
                    controls: c,
                    frame,
                    state,
                    renderer,
                } = kolkata;
                const choose = (id, index) => {
                    let el = document.getElementById(id);
                    el.selectedIndex = index;
                    el.dispatchEvent(new Event('change'));
                };
                choose('preset', quality);
                choose('place', place);
                if (
                    street !==
                    (document.querySelector('#view').textContent ===
                        'Aerial view')
                )
                    document.querySelector('#view').click();
                if (state.rain !== rain)
                    document.querySelector('#rain').click();
                w.setTimeOfDay(hour);
                w.setWeather(rain ? 'rain' : 'clear');
                await w.assets.textures;
                let start = performance.now();
                do {
                    w.stream(c.target.x, c.target.z, [1, 2, 3, 4][quality]);
                    if (w.failed.size)
                        throw Error('tile error ' + [...w.failed.keys()]);
                    await new Promise((r) => setTimeout(r, 65));
                } while (
                    (w.pending.size ||
                        [...w.wanted].some((id) => !w.loaded.has(id))) &&
                    performance.now() - start < 45000
                );
                frame(performance.now());
                await new Promise((r) => setTimeout(r, 2500));
                frame(performance.now());
                return [
                    w.loaded.size,
                    w.wanted.size,
                    w.failed.size,
                    [...w.collisionGeometry()].length,
                    renderer.info.render,
                    renderer.getContext().getError(),
                ];
            },
            [place, quality, rain, hour, street],
        );
        console.log(name, result);
        await p.screenshot({
            path: '/tmp/v6-' + name + '.jpg',
            timeout: 120000,
        });
        assert.equal(result[5], 0);
        assert.equal(result[0], result[1]);
    }
    await p.locator('#inspect').tap();
    const outcome = await p.evaluate(async () => {
        const { renderer, world: w, frame, assets, state, controls } = kolkata,
            gl = renderer.getContext();
        const ext = gl.getExtension('WEBGL_lose_context');
        if (!ext) throw Error('Missing WEBGL_lose_context');
        const event = (name) =>
            new Promise((resolve) =>
                renderer.domElement.addEventListener(name, () => resolve(), {
                    once: true,
                }),
            );
        const loss = event('webglcontextlost');
        ext.loseContext();
        await loss;
        await new Promise((r) => setTimeout(r, 350));
        const restored = event('webglcontextrestored');
        ext.restoreContext();
        await restored;
        await assets.textures;
        w.setTimeOfDay(30);
        w.setWeather('rain');
        w.update(0.25, controls.target);
        const first = assets.wet.value;
        w.update(0.25, controls.target);
        if (assets.wet.value <= first) throw Error('wetness');
        w.setWeather('clear');
        const peak = assets.wet.value;
        frame(performance.now() + 3000);
        const values = [
            gl.isContextLost(),
            gl.getError(),
            state.hour,
            state.level,
            assets.wet.value < peak,
            !document.getElementById('debug').hidden,
        ];
        const n = w.scene.children.length;
        w.dispose();
        w.dispose();
        return [...values, n, w.scene.children.length];
    });
    console.log('restoration, weather, diagnostics and teardown', outcome);
    assert.deepEqual(outcome.slice(0, 6), [false, 0, 6, 0, true, true]);
    assert.equal(outcome[7], 0);
    assert.deepEqual(errors, []);
} finally {
    await b.close();
}
