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
      document.querySelector("#load").style.display === "none" ||
      document.querySelector("#load").textContent.includes("Unable"),
    null,
    { polling: 250, timeout: 120000 },
  );
  assert.equal(
    await page.locator("#load").evaluate((el) => el.style.display),
    "none",
  );
  if (prod) {
    console.log(
      "frame callback timing",
      await page.evaluate(async () => {
        const start = performance.now();
        for (let i = 0; i < 8; i++)
          await new Promise((r) => requestAnimationFrame(r));
        return 8000 / (performance.now() - start);
      }),
    );
  }
  await page.screenshot({ path: "/tmp/play3.jpg", timeout: 120000 });
  if (!prod) {
    console.log(
      await page.evaluate(() => {
        let { map, route, d, traffic, navigation, o } = game;
        return [
          map.loaded.size,
          route.length,
          d.body.translation(),
          traffic.stats,
          navigation.valid,
          o.quality,
        ];
      }),
    );
    const t = await page.context().newCDPSession(page);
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
    for (let j = 1; j <= 5; j++) {
      await page.keyboard.press("c");
      assert.ok(
        await page.evaluate((j) => {
          for (let k = 0; k < 8; k++) game.frame(0.07, false);
          return (
            game.o.cam === j % 5 &&
            game.camera.position.toArray().every(Number.isFinite)
          );
        }, j),
      );
    }
    const log = await page.evaluate(async () => {
      const { d, keys, o, frame, traffic, map } = game;
      let log = [];
      for (let i = 0; i < 165; i++) {
        if (i === 15) {
          o.weather = 1;
          log.push(JSON.stringify(traffic.stats));
          o.traffic = 0;
          keys.gas = true;
        }
        if (i === 120) {
          keys.hand = true;
          keys.left = true;
          o.weather = 1;
        }
        if (i === 131) {
          keys.hand = false;
          keys.left = false;
          keys.gas = false;
          keys.brake = true;
        }
        frame(0.05, false);
        if (i % 10 === 0) {
          log.push([
            i,
            ...Object.values(d.body.translation()).map((n) => n.toFixed(1)),
            d.speed.toFixed(1),
            d.slip.toFixed(1),
            map.loaded.size,
            d.ready(),
          ]);
          await new Promise((r) => setTimeout(r, 50));
        }
      }
      keys.brake = false;
      log.push({ wet: game.fx.climate.wet, puddles: game.fx.puddles.count });
      return log;
    });
    console.log(log);
    assert.ok(log.at(-1).wet > 0.7 && log.at(-1).puddles > 0);
    assert.ok(
      +log.at(-2)[1] < 940 &&
        +log.at(-2)[2] > 22 &&
        log.some((r) => +r[5] > 10),
    );
    for (const spawn of [2, 3, 1, 0, 2, 3, 1, 0]) {
      await page.evaluate((i) => {
        game.o.traffic = 1;
        game.o.spawn = i;
        game.reset();
      }, spawn);
      await page.waitForFunction(
        () => {
          game.frame(0.05, false);
          return (
            game.d.ready() &&
            document.querySelector("#load").style.display === "none"
          );
        },
        null,
        { polling: 100, timeout: 90000 },
      );
      await page.waitForFunction(() => !game.map.pending.size, null, {
        polling: 100,
        timeout: 90000,
      });
      console.log(
        await page.evaluate(() => {
          for (let i = 0; i < 20; i++) game.frame(0.05, false);
          game.frame(0.05, true);
          return [
            game.o.spawn,
            game.traffic.stats,
            game.map.loaded.size,
            game.physics.groups.size,
            game.renderer.info.render.calls,
            game.renderer.info.memory,
            game.d.body.translation(),
          ];
        }),
      );
      if (spawn === 2)
        assert.ok(
          await page.evaluate(() => game.traffic.stats.pedestrians > 0),
        );
      if (spawn === 2)
        await page.screenshot({ path: "/tmp/city.jpg", timeout: 90000 });
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
