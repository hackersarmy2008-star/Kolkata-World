import assert from "node:assert/strict";
import WebSocket from "ws";
const port = process.env.PORT || 5173;
const open = () =>
  new WebSocket("ws://localhost:" + port + "/convoy?room=test" + process.pid, {
    origin: "http://localhost:" + port,
  });
let a = open(),
  b;
let state = Array(22).fill(0);
state[1] = 1026.77;
state[2] = 22.8;
state[3] = -1446;
state[7] = 1;
state[11] = 0.23;
state[13] = 1;
state[15] = 6;
function connect(ws, weather) {
  return new Promise((resolve, reject) => {
    ws.on("error", reject);
    ws.on("message", (raw) => {
      let p = JSON.parse(raw);
      if (p.id) {
        ws.id = p.id;
        ws.send(JSON.stringify({ state, weather, sky: 2 }));
        resolve();
      } else ws.last = p;
    });
  });
}
await connect(a, 5);
b = open();
await connect(b, 1);
await new Promise((r) => setTimeout(r, 350));
assert.equal(b.last.weather, 5);
assert.equal(b.last.peers.length, 2);
assert.deepEqual(b.last.peers[0][1], state);
assert.ok(b.last.traffic.some((c) => c[5] > 0));
a.close();
await new Promise((r) => setTimeout(r, 200));
assert.equal(b.last.host, b.id);
console.log(
  "two clients, host weather, car data, traffic and host transfer passed",
);
b.close();
