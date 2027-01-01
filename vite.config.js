import { WebSocketServer } from "ws";
import fs from "node:fs";
import {
  streetsGraph,
  trafficAI,
  populations,
} from "./simulator/navigation.js";
import { roads } from "./src/world/Roads.js";
import { grid } from "./src/terrain/Surface.js";
let graph;
function fleet() {
  if (!graph) {
    const read = (p) => JSON.parse(fs.readFileSync("public/" + p));
    const manifest = read("optimized/manifest.json"),
      surface = grid(read("v41/terrain.json"));
    graph = streetsGraph(
      roads(
        read("map/chunks/roads_features.json"),
        surface,
        manifest.chunkSize,
        new Map(manifest.chunks.map((c) => [c.id, c])),
      ),
      surface,
      new Set(read("v6/setbacks.json").blocked),
    );
  }
  return trafficAI(graph);
}
function attach(server) {
  const rooms = new Map(),
    wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  let id = 0;
  server.httpServer.on("upgrade", (req, socket, head) => {
    if (!req.url.startsWith("/convoy?")) return;
    const name = new URL(req.url, "http://localhost").searchParams.get("room");
    if (
      !/^[a-zA-Z0-9_-]{1,32}$/.test(name || "") ||
      req.headers.origin?.split("://")[1] !== req.headers.host
    )
      return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      if (!rooms.has(name))
        rooms.set(name, {
          users: new Map(),
          contact: name.startsWith("contact_"),
          weather: 0,
          sky: 0,
          clock: 0,
          traffic: fleet(),
          density: 16,
        });
      const room = rooms.get(name);
      if (room.users.size >= 8) return ws.close(1013);
      ws.uid = ++id;
      room.users.set(ws, null);
      ws.send(JSON.stringify({ id: ws.uid }));
      ws.on("message", (raw) => {
        try {
          const { state, weather, sky, density } = JSON.parse(raw);
          if (
            !Array.isArray(state) ||
            state.length !== 22 ||
            !state.every((n) => Number.isFinite(n) && Math.abs(n) < 1e7) ||
            !Number.isInteger(state[0]) ||
            state[0] < 0 ||
            state[0] > 5 ||
            Math.abs(state[1]) > 5000 ||
            Math.abs(state[3]) > 5000
          )
            return;
          room.users.set(ws, state);
          if (room.users.keys().next().value === ws) {
            if (Number.isInteger(density) && populations[density] != null)
              room.density = populations[density];
            if (Number.isInteger(weather) && weather >= 0 && weather <= 8)
              room.weather = weather;
            if (Number.isInteger(sky) && sky >= 0 && sky <= 3) room.sky = sky;
          }
        } catch {
          /* Ignore malformed packets. */
        }
      });
      ws.on("error", () => ws.terminate());
      ws.on("close", () => {
        room.users.delete(ws);
        if (!room.users.size) rooms.delete(name);
      });
    });
  });
  const timer = setInterval(() => {
    for (const r of rooms.values()) {
      const peers = Array.from(r.users, ([ws, s]) => [ws.uid, s]);
      r.clock += 0.05;
      const players = peers
        .filter(([, s]) => s)
        .map(([, s]) => ({ x: s[1], y: s[2], z: s[3], vx: s[8], vz: s[10] }));
      r.traffic.advance(players, 0.05, r.clock, r.density);
      for (const [ws, state] of r.users) {
        if (ws.readyState !== 1 || ws.bufferedAmount >= 64000) continue;
        const near = (x, z, radius) =>
          !state || Math.hypot(state[1] - x, state[3] - z) < radius;
        const traffic = r.traffic.cars
          .filter((c) => c && near(c.x, c.z, 360))
          .map((c) => [
            c.id,
            +c.x.toFixed(2),
            +c.y.toFixed(2),
            +c.z.toFixed(2),
            +c.yaw.toFixed(3),
            +c.v.toFixed(1),
            c.turn,
            +c.brake,
          ]);
        ws.send(
          JSON.stringify({
            contact: r.contact,
            host: peers[0][0],
            peers: peers.filter(([, s]) => s && near(s[1], s[3], 900)),
            clock: r.clock,
            weather: r.weather,
            sky: r.sky,
            traffic,
          }),
        );
      }
    }
  }, 50);
  timer.unref();
  server.httpServer.on("close", () => {
    clearInterval(timer);
    wss.close();
  });
}
export default {
  build: {
    copyPublicDir: false,
    rollupOptions: {
      input: process.env.VITE_CORE_ONLY
        ? "index.html"
        : { game: "index.html", map: "map.html" },
    },
  },
  plugins: [
    {
      name: "velocity-convoy",
      configureServer: attach,
      configurePreviewServer: attach,
    },
  ],
};
