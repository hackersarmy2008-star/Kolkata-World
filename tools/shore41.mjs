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
  for (const [id, x, y, z] of [
    ["B", -315, 8.6, 1528.3],
    ["A", -361.5, 1.1, 1260.6],
  ]) {
    await page.evaluate(
      ([x, y, z]) => {
        const { map, d, o } = game;
        o.traffic = 0;
        o.people = 0;
        o.cam = 0;
        d.reset(0, x, z, -1.57, y - 0.56);
        map.update(0, { x, y, z });
      },
      [x, y, z],
    );
    await page.waitForFunction(
      () => {
        game.map.update(0, game.d.body.translation());
        return game.d.ready() && !game.map.pending.size;
      },
      null,
      { polling: 180, timeout: 120000 },
    );
    console.log(
      id,
      await page.evaluate(
        ([x, y, z]) => {
          const { map, d, frame, o, keys, camera, renderer } = game;
          const start = [
            map.heightAt(x, z),
            map.getSurfaceType(x, z, y),
            d.sample(x, z, y - 0.56),
            map.waterAt?.(x, z),
          ];
          o.photo = true;
          o.zoom = 13;
          o.azimuth = -1.57;
          o.tilt = 0.4;
          for (let i = 0; i < 35; i++) frame(0.05, false);
          frame(0.05, true);
          return [
            start,
            camera.position,
            renderer.info.render.calls,
            renderer.info.render.triangles,
          ];
        },
        [x, y, z],
      ),
    );
    await page.screenshot({
      path: "/tmp/" + label + id + ".jpg",
      timeout: 120000,
    });
    const run = await page.evaluate(() => {
      const { d, frame, o, keys } = game;
      o.photo = false;
      keys.gas = true;
      let log = [];
      for (let i = 0; i < 90; i++) {
        frame(0.05, false);
        if (i % 15 === 0)
          log.push([
            i,
            d.speed,
            d.wheels[0].surface,
            d.stalled,
            d.body.translation().y,
          ]);
      }
      keys.gas = false;
      return log;
    });
    console.log(run);
    if (id === "A" && label !== "before") {
      assert.ok(run.some((r) => r[2] === "deep water" && r[3]));
      assert.ok(run.every((r) => Math.abs(r[1]) < 0.1));
      assert.ok(run.at(-1)[4] > 20);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
