import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 780, height: 390 },
    hasTouch: !process.env.DESKTOP,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    console.log(e.stack);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") {
      errors.push(m.text());
      console.log(m.text().slice(0, 300), m.location());
    }
  });
  page.on("response", (r) => {
    if (r.status() >= 400) console.log(r.url(), r.status());
  });
  const prod = !!process.env.URL;
  if (!prod)
    await page.addInitScript(() => {
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = (fn) => (fn.name === "loop" ? 0 : raf(fn));
    });
  await page.goto(process.env.URL || "http://127.0.0.1:3000/");
  await page.waitForFunction(
    () =>
      window.game?.d.ready() &&
      document.querySelector("#load").style.display === "none",
    null,
    { polling: 250, timeout: 150000 },
  );
  const label = process.argv[2] || "after";
  for (const spawn of [0, 2]) {
    await page.evaluate((i) => {
      game.o.spawn = i;
      game.reset();
    }, spawn);
    await page.waitForFunction(
      () => {
        game.frame(0.05, false);
        return game.d.ready() && !game.map.pending.size;
      },
      null,
      { polling: 180, timeout: 90000 },
    );
    console.log(
      await page.evaluate(async () => {
        const g = game,
          r = g.renderer;
        for (let i = 0; i < 25; i++) g.frame(0.05, false);
        const gl = r.getContext(),
          start = performance.now();
        for (let i = 0; i < 3; i++) {
          g.frame(0.05, true);
          gl.readPixels(
            0,
            0,
            1,
            1,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            new Uint8Array(4),
          );
        }
        const ms = (performance.now() - start) / 3;
        return [
          g.o.spawn,
          ms,
          1000 / ms,
          r.domElement.width,
          r.domElement.height,
          r.info.render.calls,
          r.info.render.triangles,
          r.info.memory,
          performance.memory?.usedJSHeapSize,
          g.traffic.stats,
        ];
      }),
    );
    await page.screenshot({
      path: "/tmp/" + label + spawn + ".jpg",
      timeout: 120000,
    });
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
