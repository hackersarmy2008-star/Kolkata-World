import { elevation, point } from "../src/world/Roads.js";
import { signal } from "./mobility.js";

// Signed edges share the V6 segment array. Linked adjacency avoids two extra
// objects per direction on the mobile heap. Coordinates are keyed to 1 mm.
const key = ([x, z]) => Math.round(x * 1000) * 10000000 + Math.round(z * 1000);
export const motor = (s) =>
  !s.submerged &&
  /^(motorway|trunk|primary|secondary|tertiary|residential|service|unclassified|living_street)(_link)?$/.test(
    s.tags.highway,
  ) &&
  !["private", "no", "agricultural", "forestry"].includes(
    s.tags.motorcar ?? s.tags.motor_vehicle ?? s.tags.vehicle ?? s.tags.access,
  ) &&
  !(parseFloat(s.tags.maxwidth) < 1.95) &&
  !(s.w < 2);
const forward = (s) => s.tags.oneway !== "-1";
const backward = (s) =>
  !["yes", "true", "1"].includes(s.tags.oneway) &&
  s.tags.junction !== "roundabout";
export function streetsGraph(network, surface, closed = new Set()) {
  const edges = [null],
    head = new Map();
  for (const parts of network.bins.values())
    for (const s of parts)
      if (
        motor(s) &&
        !closed.has(s.id + "@" + s.a.map((n) => n.toFixed(3)).join(","))
      )
        edges.push(s);
  const links = new Int32Array(edges.length * 2);
  const slot = (i) => 2 * Math.abs(i) + (i < 0 ? 1 : 0);
  function add(p, i) {
    const k = key(p);
    links[slot(i)] = head.get(k) || 0;
    head.set(k, i);
  }
  const ids = new WeakMap();
  edges.forEach((s, i) => {
    if (s) {
      ids.set(s, i);
      if (forward(s)) add(s.a, i);
      if (backward(s)) add(s.b, -i);
    }
  });
  const edge = (i) => edges[Math.abs(i)];
  const end = (i) => (i > 0 ? edge(i).b : edge(i).a);
  const exits = (i) => {
    const out = [];
    for (let j = head.get(key(end(i))); j; j = links[slot(j)])
      if (j !== -i) out.push(j);
    return out;
  };
  function nearby(p, r) {
    const a = [];
    for (
      let x = Math.floor((p.x - r - 5) / 250);
      x <= Math.floor((p.x + r + 5) / 250);
      x++
    )
      for (
        let z = Math.floor((p.z - r - 5) / 250);
        z <= Math.floor((p.z + r + 5) / 250);
        z++
      )
        for (const s of network.bins.get(x + "_" + z) || []) {
          if (Math.abs(s.a[0] - p.x) > r + 8 || Math.abs(s.a[1] - p.z) > r + 8)
            continue;
          const i = ids.get(s);
          if (i) a.push(i);
        }
    return a;
  }
  function pose(i, d, lane = 0) {
    const s = edge(i),
      sign = Math.sign(i),
      t = d / s.len;
    const [x, z, h] = point(s, i > 0 ? t : 1 - t, -sign * lane);
    return {
      x,
      z,
      y: elevation(s, x, z, h, surface.ground) + 0.22,
      dx: s.dx * sign,
      dz: s.dz * sign,
      yaw: Math.atan2(-sign * s.dx, -sign * s.dz),
    };
  }
  function closest(p) {
    let best = Infinity,
      id;
    for (const i of nearby(p, 90)) {
      const s = edge(i),
        t = Math.max(
          0,
          Math.min(s.len, (p.x - s.a[0]) * s.dx + (p.z - s.a[1]) * s.dz),
        ),
        q = pose(i, t);
      const score = Math.hypot(q.x - p.x, q.z - p.z, (q.y - (p.y ?? q.y)) * 2);
      if (score < best) {
        best = score;
        id = i;
      }
    }
    return id;
  }
  function route(a, b) {
    const start = closest(a),
      goal = closest(b);
    if (!start || !goal) return [];
    const heap = [],
      dist = new Map(),
      prev = new Map();
    function push(i, g, parent) {
      const [x, z] = end(i),
        k = key(end(i));
      if (g >= (dist.get(k) ?? Infinity)) return;
      dist.set(k, g);
      prev.set(i, parent);
      const item = { i, g, f: g + Math.hypot(x - b.x, z - b.z) };
      let j = heap.length;
      heap.push(item);
      while (j > 0) {
        const n = (j - 1) >> 1;
        if (heap[n].f <= item.f) break;
        heap[j] = heap[n];
        j = n;
      }
      heap[j] = item;
    }
    if (forward(edge(start))) push(start, 0, 0);
    if (backward(edge(start))) push(-start, 0, 0);
    while (heap.length) {
      const { i, g } = heap[0],
        last = heap.pop();
      if (heap.length) {
        let j = 0;
        while (2 * j + 1 < heap.length) {
          let n = 2 * j + 1;
          if (heap[n + 1]?.f < heap[n].f) n++;
          if (heap[n].f >= last.f) break;
          heap[j] = heap[n];
          j = n;
        }
        heap[j] = last;
      }
      if (dist.get(key(end(i))) < g) continue;
      if (
        Math.abs(i) === goal ||
        (Math.hypot(end(i)[0] - b.x, end(i)[1] - b.z) < 2 &&
          Math.abs(pose(i, edge(i).len).y - b.y) < 1.4)
      ) {
        const result = [[b.x, b.z, b.y]];
        for (let n = i; n; n = prev.get(n))
          result.push([...end(n), pose(n, edge(n).len).y]);
        return result.reverse();
      }
      for (const j of exits(i)) push(j, g + edge(j).len, i);
    }
    return [];
  }
  return { edge, end, exits, nearby, pose, route };
}
export function light(s, clock) {
  return signal(clock, Math.abs(s.dx) > Math.abs(s.dz) ? 1 : 0);
}
export const populations = [0, 16, 32, 64, 120],
  crowds = [0, 20, 50, 100, 200];
export function trafficAI(graph) {
  const { edge, pose, exits } = graph;
  // Brake on the approach, before entering the last short V6 segment.
  const signals = new Map();
  function stopLine(i) {
    if (signals.has(i)) return signals.get(i);
    let j = i,
      metres = 0;
    for (let hop = 0; hop < 12 && metres < 25; hop++) {
      const s = edge(j);
      metres += s.len;
      if (j > 0 ? s.endJunction : s.junction) {
        if (s.w >= 7 && s.tags.junction !== "roundabout") {
          const line = { metres, s };
          signals.set(i, line);
          return line;
        }
        break;
      }
      const next = exits(j);
      if (next.length !== 1) break;
      j = next[0];
    }
    signals.set(i, null);
    return null;
  }
  let tick = 0;
  const cars = [];
  const seed = (n) => Math.abs(Math.sin(n * 724.19) * 361.91) % 1;
  function position(c) {
    const s = edge(c.i);
    const lane = Math.max(
      0,
      Math.min(
        s.w * 0.5 - 1.2,
        backward(s) && forward(s) ? s.w * 0.25 : s.w * 0.5 - 1.7,
      ),
    );
    Object.assign(c, pose(c.i, c.d, lane - c.pass));
  }
  function advance(players, dt, clock, count) {
    if (!players.length) return;
    tick++;
    const zones = new Map(),
      live = cars.slice(0, count);
    cars.length = count;
    const claims = new Set();
    const cells = new Map();
    const cell = (x, z) => Math.floor(x / 36) * 10000 + Math.floor(z / 36);
    for (const v of [...players, ...live]) {
      if (!v) continue;
      const k = cell(v.x, v.z);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(v);
    }
    for (let id = 0; id < count; id++) {
      let c = cars[id],
        p = players[id % players.length];
      if (c && players.every((q) => Math.hypot(q.x - c.x, q.z - c.z) > 245))
        c = null;
      if (c) {
        c.stalled = c.v < 0.3 ? (c.stalled || 0) + dt : 0;
        if (
          c.stalled > 32 &&
          players.every((q) => Math.hypot(c.x - q.x, c.z - q.z) > 70)
        )
          c = null;
      }
      if (!c) {
        if (!zones.has(p))
          zones.set(
            p,
            graph
              .nearby(p, 175)
              .filter((i) => edge(i).w >= 5 && edge(i).len >= 3),
          );
        const list = zones.get(p);
        for (let k = 0; k < 45 && list.length; k++) {
          let i =
              list[Math.floor(seed(id * 103 + k + tick * 17) * list.length)],
            s = edge(i);
          if (!forward(s) || (backward(s) && seed(id + k) > 0.5)) i = -i;
          const obj = { id, i, d: s.len * 0.5, pass: 0, v: 0, turn: 0, n: 0 };
          position(obj);
          const distance = Math.hypot(obj.x - p.x, obj.z - p.z);
          const ahead =
            (obj.x - p.x) * (p.vx || 0) + (obj.z - p.z) * (p.vz || 0);
          if (k < 12 && (ahead < 0 || (edge(i).w < 7 && k < 5))) continue;
          if (
            distance < (tick < 4 ? 24 : ahead > 0 ? 115 : 72) ||
            distance > 190 ||
            [...players, ...live].some(
              (q) => q && Math.hypot(q.x - obj.x, q.z - obj.z) < 11,
            )
          )
            continue;
          c = obj;
          live.push(obj);
          break;
        }
        cars[id] = c || null;
        if (!c) continue;
      }
      let s = edge(c.i),
        gap = Infinity,
        canPass = s.w >= 13 && !(s.junction || s.endJunction),
        crossing = false;
      const range = s.len - c.d;
      const junction = c.i > 0 ? s.endJunction : s.junction;
      const node = key(graph.end(c.i));
      const nearby = [];
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const list = cells.get(cell(c.x, c.z) + 10000 * a + b);
          if (list) nearby.push(...list);
        }
      for (const q of nearby) {
        if (!q || q === c || Math.abs((q.y ?? c.y) - c.y) > 3) continue;
        const x = q.x - c.x,
          z = q.z - c.z,
          f = x * c.dx + z * c.dz,
          l = x * -c.dz + z * c.dx;
        if (f > 0 && Math.abs(l) < 2.1) gap = Math.min(gap, f);
        if (f > -12 && f < 30 && l > 1 && l < 6) canPass = false;
        if (
          junction &&
          f > 0 &&
          f < 11 &&
          Math.abs(l) < 6 &&
          Math.abs(c.dx * (q.dz || 0) - c.dz * (q.dx || 0)) > 0.65
        )
          crossing = true;
      }
      if (canPass && gap < 21 && gap > 8) c.passing = clock + 4;
      const pass = c.passing > clock && !junction ? 2.7 : 0;
      c.pass += Math.max(-dt * 1.6, Math.min(dt * 1.6, pass - c.pass));
      const line = stopLine(c.i);
      const red =
        line && light(line.s, clock) !== "green" && line.metres - c.d > 1;
      if (red) gap = Math.min(gap, line.metres - c.d + 3);
      const stop =
        (red && junction) || crossing || (junction && claims.has(node));
      if (junction && !stop) claims.add(node);
      const limit = Math.min(
        (parseFloat(s.tags.maxspeed) || (s.w > 9 ? 45 : 28)) / 3.6,
        8 + (id % 7),
      );
      const target = Math.min(
        limit,
        Math.max(0, (gap - 7) * 0.91),
        stop ? Math.max(0, range - 3) : junction ? 6 : 20,
      );
      c.v += Math.max(
        -(gap < 11 || stop ? 10 : 4) * dt,
        Math.min(2.4 * dt, target - c.v),
      );
      c.brake = target < c.v || c.v < 1;
      c.turn = pass ? 1 : c.pass > 0.2 ? -1 : 0;
      c.d += Math.min(Math.max(0, gap - 5), c.v * dt);
      if (stop) c.d = Math.min(c.d, Math.max(0, s.len - 0.02));
      if (c.d >= s.len) {
        const out = exits(c.i).filter((j) => edge(j).w >= 4);
        if (!out.length) {
          cars[id] = null;
          continue;
        }
        const next = out[Math.floor(seed(id * 17 + ++c.n) * out.length)];
        c.d = Math.min(edge(next).len * 0.98, c.d - s.len);
        c.i = next;
      }
      position(c);
    }
  }
  return { advance, cars };
}
