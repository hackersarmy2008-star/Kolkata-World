import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
let errors = [];
const name = "contact_run" + process.pid;
async function player() {
  const page = await browser.newPage({
    viewport: { width: 540, height: 310 },
    hasTouch: true,
  });
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.addInitScript(() => {
    let raf = window.requestAnimationFrame;
    window.requestAnimationFrame = (fn) => (fn.name === "loop" ? 0 : raf(fn));
  });
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5173) + "/?room=" + name,
  );
  await page.waitForFunction(
    () =>
      window.game?.net.packet &&
      document.querySelector("#load").style.display === "none",
    null,
    {
      polling: 150,
      timeout: 120000,
    },
  );
  return page;
}
try {
  const host = await player();
  const guest = await player();
  await host.evaluate(() => {
    game.o.weather = 6;
    game.o.time = 2;
    game.o.car = 2;
    game.reset();
    game.keys.gas = true;
    game.o.indicator = 2;
    for (let i = 0; i < 13; i++) game.frame(0.1, false);
  });
  await guest.waitForFunction(
    () => game.net.peers.size === 1 && game.o.weather === 6,
    null,
    { polling: 100 },
  );
  const result = await guest.evaluate(() => {
    game.frame(0.1, false);
    let m = [...game.net.peers.values()][0];
    if (!game.net.packet.contact) throw Error("Missing contact flag");
    return [
      m.index,
      m.root.position.z,
      m.state[17],
      game.o.time,
      game.net.packet.traffic.length,
    ];
  });
  console.log("remote profile, z, indicator, time preset, vehicles", result);
  assert.equal(result[0], 2);
  assert.ok(result[1] < -1400 && result[4] > 0);
  assert.deepEqual(result.slice(2, 4), [2, 2]);
  await host.waitForFunction(() => game.net.peers.size === 1, null, {
    polling: 100,
  });
  await host.close();
  await guest.waitForFunction(
    () => game.net.peers.size === 0 && game.net.id === game.net.packet.host,
    null,
    { polling: 100 },
  );
  assert.deepEqual(errors, []);
  console.log(
    "Two Chromium clients joined, exchanged updates and handled disconnect",
  );
} finally {
  await browser.close();
}
