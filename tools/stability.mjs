import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const browser = await chromium.launch({
    executablePath: '/usr/bin/chromium',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
try {
    const page = await browser.newPage({
        hasTouch: true,
        viewport: { width: 640, height: 360 },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (e) => {
        if (
            (e.type() === 'error' || /INVALID_|GL_INVALID/.test(e.text())) &&
            !e.text().includes('deliberate fault')
        )
            errors.push(e.text());
    });
    await page.addInitScript(() => {
        const raf = requestAnimationFrame;
        window.requestAnimationFrame = (fn) =>
            fn.name === 'onAnimationFrame' ? 0 : raf(fn);
    });
    await page.goto('http://localhost:3000/map.html');
    await page.waitForFunction(() => window.kolkata, null, {
        polling: 100,
        timeout: 90000,
    });
    await page.evaluate(async () => {
        const { world, renderer } = kolkata;
        await kolkata.assets.textures;
        window.MapModule = world.constructor;
        window.hostScene = world.scene;
        world.dispose();
        renderer.setPixelRatio(0.55);
        renderer.setSize(640, 360);
    });
    const cdp = await page.context().newCDPSession(page);
    for (let lap = 0; lap < 3; lap++) {
        const stats = await page.evaluate(async (lap) => {
            const { renderer: r, camera, THREE: T } = kolkata;
            const w = new MapModule({
                scene: hostScene,
                renderer: r,
                camera,
                base: location.origin + '/',
                coreOnly: true,
            });
            const wait = (ms) =>
                new Promise((resolve) => setTimeout(resolve, ms));
            await w.init();
            await w.assets.textures;
            const counts = {
                chunkload: 0,
                chunkunload: 0,
                asseterror: 0,
                progress: 0,
            };
            for (const name of Object.keys(counts))
                w.addEventListener(name, () => counts[name]++);
            const pts = w.getSpawnPoints();
            let max = 0,
                samples = 0,
                rendered = 0,
                loading = 0;
            const orig = w.json.bind(w);
            if (!lap) {
                let once = true;
                w.json = async (path) => {
                    if (once && path.includes('/v6/')) {
                        once = false;
                        throw Error('deliberate fault');
                    }
                    return orig(path);
                };
                w.update(0.1, pts[0]);
                while (!w.failed.size) await wait(20);
                if (w.isCollisionReady(pts[0].x, pts[0].z))
                    throw Error('premature ready');
                await wait(12100);
            }
            const order = [0, 2, 3, 1, 0];
            for (let i = 1; i < order.length; i++) {
                const a = pts[order[i - 1]],
                    b = pts[order[i]];
                w.setWeather(i % 2 ? 'rain' : 'clear');
                w.setTimeOfDay(5 + i * 4);
                for (let j = 0; j <= 24; j++) {
                    const p = new T.Vector3(a.x, a.y, a.z).lerp(b, j / 24);
                    camera.position.copy(p).add(new T.Vector3(38, 70, 77));
                    camera.lookAt(p);
                    w.update(0.16, p);
                    samples++;
                    max = Math.max(max, w.loaded.size);
                    if (j % 8 === 0) {
                        const start = performance.now();
                        while (w.pending.size) {
                            if (performance.now() - start > 60000)
                                throw Error('queue timeout');
                            await wait(50);
                        }
                        loading += performance.now() - start;
                        if (!w.isCollisionReady(p.x, p.z) || w.failed.size)
                            throw Error('collision not ready');
                        r.render(hostScene, camera);
                        rendered++;
                        if (r.getContext().getError())
                            throw Error('render error');
                    } else await wait(10);
                }
            }
            const retained = w.loaded.size;
            const info = { ...r.info.memory };
            w.dispose();
            r.render(hostScene, camera);
            if (
                hostScene.children.length ||
                counts.chunkload !== counts.chunkunload ||
                counts.asseterror !== (lap ? 0 : 1)
            )
                throw Error('lifecycle');
            return {
                lap,
                samples,
                rendered,
                loading,
                max,
                retained,
                counts,
                info,
                released: { ...r.info.memory },
            };
        }, lap);
        await cdp.send('HeapProfiler.collectGarbage');
        const heap = await cdp.send('Runtime.getHeapUsage');
        console.log(
            JSON.stringify({
                ...stats,
                heap: heap.usedSize,
                backing: heap.backingStorageSize,
            }),
        );
    }
    await page.evaluate(async () => {
        const w = new MapModule({
            scene: hostScene,
            renderer: kolkata.renderer,
            camera: kolkata.camera,
        });
        const init = w.init();
        w.dispose();
        try {
            await init;
            throw Error('late init');
        } catch (e) {
            if (e.name !== 'AbortError') throw e;
        }
        if (hostScene.children.length) throw Error('cancel leak');
    });
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
