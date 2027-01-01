import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1196, height: 538 },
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
  await page.goto(process.env.URL || ("http://127.0.0.1:3000/"+(process.argv.includes("--passes")?"?passes":"")));
  await page.waitForFunction(
    () =>
      window.game?.d.ready() &&
      game.map.loaded.size >= 9 &&
      !game.map.pending.size &&
      document.querySelector("#load").style.display === "none",
    null,
    { polling: 250, timeout: 150000 },
  );
  console.log(
    await page.evaluate(() => {
      const { frame, renderer, d, map, o, keys } = game,
        gl = renderer.getContext();
      keys.gas = true;
      const profile=location.search.includes("passes");
      const pixels = new Uint8Array(4),
        rows = [];
      for (let i = 0; i < (profile?13:10); i++) {
        if(profile)map.materials.water.visible=i===0||i%2===1;
        const start = performance.now();
        frame(0.04, true);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        rows.push(
          [
            performance.now() - start,
            ...Object.values(d.cost),
            renderer.info.render.calls,
            renderer.info.render.triangles,
            d.speed,
          ].map((n) => +n.toFixed(2)),
        );
      }
      return {
        quality: o.baseQuality,
        width: gl.drawingBufferWidth,
        height: gl.drawingBufferHeight,
        tiles: map.loaded.size,
        heap: performance.memory?.usedJSHeapSize,
        textures: renderer.info.memory.textures,
        shadow: renderer.shadowMap.enabled,
        post: o.post,
        cols: Object.keys(d.cost),
        rows,
      };
    }),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
