import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const root = path.resolve(process.argv[2]);
const inventory = JSON.parse(fs.readFileSync(path.join(root, 'runtime.json')));
const browser = await chromium.launch({
    executablePath: '/usr/bin/chromium',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
try {
    const page = await browser.newPage({
        hasTouch: true,
        viewport: { width: 600, height: 330 },
    });
    const errors = [];
    let requests = 0;
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
    });
    await page.route('**/external-map/**', async (route) => {
        const file = new URL(route.request().url()).pathname.slice(
            '/external-map/'.length,
        );
        if (inventory.files[file]?.pack !== 'core') {
            errors.push(file);
            return route.abort();
        }
        requests++;
        await route.fulfill({ path: path.join(root, file) });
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
    const result = await page.evaluate(async () => {
        const { renderer, camera, world, THREE: T } = kolkata;
        const { loadKolkata } = await import('/examples/load-kolkata.js');
        await world.assets.textures;
        world.dispose();
        const scene = new T.Scene();
        const host = new T.Group();
        scene.add(host);
        const integration = await loadKolkata({
            scene,
            renderer,
            camera,
            base: '/external-map/',
            coreOnly: true,
        });
        const map = integration.map;
        const snapshots = [];
        for (const name of ['LOW', 'ULTRA', 'LOW']) {
            map.setQuality(name);
            integration.tick(0.1);
            await map.assets.textures;
            while (map.pending.size)
                await new Promise((r) => setTimeout(r, 50));
            renderer.render(scene, camera);
            snapshots.push([
                map.state.level,
                map.loaded.size,
                integration.spawnReady(),
                renderer.getContext().getError(),
            ]);
        }
        integration.close();
        return [
            snapshots,
            scene.children.length,
            document.querySelectorAll('canvas').length,
        ];
    });
    console.log({ requests, result: JSON.stringify(result), errors });
    assert.deepEqual(result, [
        [
            [0, 9, true, 0],
            [1, 25, true, 0],
            [0, 9, true, 0],
        ],
        1,
        1,
    ]);
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
