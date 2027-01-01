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
  const t = await page.context().newCDPSession(page);
  for (const [width, height] of [
    [390, 780],
    [780, 390],
  ]) {
    await page.setViewportSize({ width, height });
    const touch = async (type, ...keys) =>
      t.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: await page.evaluate(
          (keys) =>
            keys.map((k) => {
              const r = document
                .querySelector("[data-key=" + k + "]")
                .getBoundingClientRect();
              return {
                x: r.x + r.width / 2,
                y: r.y + r.height / 2,
                id: k === "gas" ? 1 : 2,
              };
            }),
          keys,
        ),
      });
    await touch("touchStart", "gas", "left");
    assert.ok(await page.evaluate(() => game.keys.gas && game.keys.left));
    await touch("touchEnd");
    assert.ok(await page.evaluate(() => !game.keys.gas && !game.keys.left));
    console.log("touch", width);
  }
  console.log(
    "obstruction",
    await page.evaluate(() => {
      const { d, frame, o, camera } = game;
      o.traffic = 0;
      for (let j = 0; j < 24; j++) frame(0.05, false);
      const p = d.body.translation(),
        dir = camera.position.clone().sub(p);
      const wall = d.block(
        p.x + dir.x * 0.56,
        p.z + dir.z * 0.56,
        0.7,
        15,
        12,
        p.y + 3,
      );
      const distance = () => camera.position.distanceTo(d.body.translation());
      const initial = distance();
      frame(0.05, false);
      const close = distance();
      d.world.removeCollider(wall, true);
      frame(0.05, false);
      const recovering = distance();
      for (let i = 0; i < 30; i++) frame(0.05, false);
      const open = distance();
      if (!(
        close < initial - 1 &&
        recovering > close &&
        recovering < open &&
        open > initial - 0.4
      ))
        throw Error(JSON.stringify({ initial, close, recovering, open }));
      return { initial, close, recovering, open };
    }),
  );
  await page.setViewportSize({ width: 520, height: 300 });
  for (const preset of [0, 1, 2, 3]) {
    console.log(
      await page.evaluate(async (value) => {
        const { frame, o, map, renderer, traffic } = game;
        document.querySelector("#settings").click();
        const s = document.querySelector("#quality");
        s.selectedIndex = value;
        s.onchange();
        document.querySelector("dialog").close();
        o.time = 2;
        o.weather = 1;
        o.fxaa = 1;
        o.debug = value === 0 ? 2 : 1;
        for (let j = 0; j < 25; j++) frame(0.06, false);
        frame(0.05, true);
        const gl = renderer.getContext();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        const error = gl.getError();
        if (o.quality !== value || map.state.level !== value || error)
          throw Error("preset " + value + " error " + error);
        return [
          o.quality,
          map.state.level,
          traffic.stats,
          document.querySelector("#telemetry").textContent,
          error,
        ];
      }, preset),
    );
    if (!preset)
      await page.screenshot({ path: "/tmp/collisions4.jpg", timeout: 120000 });
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
