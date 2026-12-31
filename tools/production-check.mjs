const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
import assert from 'node:assert/strict';
const b = await chromium.launch({
    executablePath: '/usr/bin/chromium',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});
try {
    let p = await b.newPage({
        viewport: { width: 780, height: 425 },
        hasTouch: !process.env.DESKTOP,
    });
    let errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
        if (m.type() === 'error' || m.text().includes('GL_INVALID'))
            errors.push(m.text());
    });
    p.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.url());
    });
    await p.goto('http://127.0.0.1:4173/map.html');
    await p.waitForFunction(
        () =>
            document
                .querySelector('#status')
                .textContent.match(/(9 . 9|25 . 25)/),
        null,
        { timeout: 180000, polling: 300 },
    );
    console.log('production', await p.locator('#status').innerText());
    await p.screenshot({ path: '/tmp/v6-production.jpg', timeout: 110000 });
    if (process.env.DESKTOP) {
        assert.deepEqual(errors, []);
        console.log('desktop', await p.locator('#preset').inputValue());
    } else {
        await p.locator('#cycle').tap({ timeout: 90000 });
        await p.locator('#rain').tap({ timeout: 90000 });
        await p.waitForFunction(
            () => document.querySelector('#hour').innerText !== '15:30',
            null,
            { timeout: 90000, polling: 300 },
        );
        assert.equal(
            await p.locator('#rain').getAttribute('aria-pressed'),
            'true',
        );
        console.log(
            'time and rain toggled',
            await p.locator('#hour').innerText(),
            errors,
        );
        assert.deepEqual(errors, []);
    }
} finally {
    await b.close();
}
