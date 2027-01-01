import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import { walker } from "./people.js";
import { vehicle } from "./india.js";
import { trafficAI, populations, crowds, light, motor } from "./navigation.js";
import { point } from "../src/world/Roads.js";
import { deckIndex } from "../src/world/Decks.js";

// One instanced batch per material. Templates retain the original Velocity
// traffic meshes, so repeated taxis and buses share geometry and shader state.
function instances(scene, model, capacity) {
  const parts = [],
    tmp = new T.Matrix4();
  model.updateMatrixWorld();
  model.traverse((m) => {
    if (!m.isMesh) return;
    const batch = new T.InstancedMesh(m.geometry, m.material, capacity);
    batch.frustumCulled = false;
    batch.count = 0;
    batch.castShadow = false;
    batch.receiveShadow = true;
    scene.add(batch);
    parts.push({ batch, local: m.matrixWorld.clone() });
  });
  let count = 0;
  return {
    add(matrix) {
      for (const { batch, local } of parts)
        batch.setMatrixAt(count, tmp.multiplyMatrices(matrix, local));
      count++;
    },
    flush() {
      for (const { batch } of parts) {
        batch.count = count;
        batch.visible = count > 0;
        if (count) batch.instanceMatrix.needsUpdate = true;
      }
      count = 0;
    },
    dispose() {
      for (const { batch } of parts) {
        batch.removeFromParent();
        batch.dispose();
        batch.geometry.dispose();
        batch.material.dispose();
      }
    },
  };
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const hash = (n) => Math.abs(Math.sin(n * 31.717) * 6408.3) % 1;
function inside(x, z, ring) {
  let odd = false;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1],
      [c, d] = ring[i];
    if (b > z !== d > z && x < a + ((z - b) * (c - a)) / (d - b)) odd = !odd;
  }
  return odd;
}
// Sidewalk routes must have sampled paving underfoot. Also reject a path
// intersecting mapped water or building polygons, including courtyard edges.
function footpaths(map, id) {
  const entry = map.loaded.get(id),
    { info, index } = entry;
  const mesh = entry.solids.find((m) => m.material === map.materials.paving);
  const paths = [],
    signals = [];
  if (!mesh) return { paths, signals };
  const paved = entry.walk ?? deckIndex(mesh, info.x, info.z);
  const obstacles = [];
  for (const f of [
    ...Object.values(index.footprints),
    ...(index.water || []).map((i) => map.features.water[i]),
  ]) {
    const polygons =
      f.type === "Polygon"
        ? [f.coordinates]
        : f.type === "MultiPolygon"
          ? f.coordinates
          : [];
    for (const [r] of polygons) {
      let x0 = Infinity,
        z0 = Infinity,
        x1 = -Infinity,
        z1 = -Infinity;
      for (const [x, z] of r) {
        x0 = Math.min(x0, x);
        z0 = Math.min(z0, z);
        x1 = Math.max(x1, x);
        z1 = Math.max(z1, z);
      }
      obstacles.push({ r, x0, z0, x1, z1 });
    }
  }
  const valid = (x, z, walk = true) => {
    if (map.waterAt?.(x, z)) return false;
    if (walk) {
      const h = [];
      paved(x, z, h);
      if (!h.length) return false;
    }
    return !obstacles.some(
      (b) =>
        x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && inside(x, z, b.r),
    );
  };
  const stops = map.features.objects.filter(
    (f) =>
      f.type === "Point" &&
      f.properties.highway === "bus_stop" &&
      Math.abs(f.coordinates[0] - info.x) < 300 &&
      Math.abs(f.coordinates[1] - info.z) < 300,
  );
  for (const s of map.network.bins.get(id) || []) {
    if (s.w < 5 || s.h0 || s.h1 || !motor(s)) continue;
    // A signal can stand on one safe corner even if the opposite
    // sidewalk is missing. Only pedestrians require both ends.
    if (s.w >= 7 && s.tags.junction !== "roundabout") {
      for (const d of [
        s.trimA ? s.trimA + 1.3 - s.offset : -1,
        s.trimB ? s.len - s.trimB + s.remaining - 1.3 : -1,
      ]) {
        if (d < 0 || d > s.len) continue;
        for (const sign of [-1, 1]) {
          const [x, z] = point(s, d / s.len, sign * (s.w * 0.5 + 0.68));
          if (
            !valid(x, z) ||
            signals.some((v) => Math.hypot(v.x - x, v.z - z) < 5)
          )
            continue;
          signals.push({ s, x, z });
          break;
        }
      }
    }
    if (s.len < 3.4) continue;
    const start = Math.max(0, (s.trimA - s.offset) / s.len),
      end = Math.min(1, 1 - (s.trimB - s.remaining) / s.len);
    if ((end - start) * s.len < 3) continue;
    const cross =
      s.w >= 7 && s.tags.junction !== "roundabout" && (start > 0 || end < 1);
    if (!cross && hash(s.a[0] + s.a[1]) > 0.66) continue;
    const side = s.w * 0.5 + 0.68,
      off = hash(s.a[0]) > 0.5 ? side : -side;
    const t = start > 0 ? start + 1.3 / s.len : end - 1.3 / s.len;
    const a = cross ? point(s, t, -side) : point(s, start + 0.04, off);
    const b = cross ? point(s, t, side) : point(s, end - 0.04, off);
    if (!valid(a[0], a[1]) || !valid(b[0], b[1])) continue;
    const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
    let clear = true;
    for (let k = 0.45; k < length; k += 0.45) {
      if (
        !valid(
          a[0] + ((b[0] - a[0]) * k) / length,
          a[1] + ((b[1] - a[1]) * k) / length,
          !cross,
        )
      ) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    const hub =
      stops.some(
        (f) =>
          Math.hypot(f.coordinates[0] - a[0], f.coordinates[1] - a[1]) < 35,
      ) ||
      [2, 3].some(
        (i) => Math.hypot(map.spawns[i].x - a[0], map.spawns[i].z - a[1]) < 220,
      );
    const path = {
      a,
      b,
      s,
      cross,
      hub,
      length,
      x: a[0],
      z: a[1],
      seed: hash(a[0] * 13 + a[1]),
    };
    paths.push(path);
  }
  return { paths, signals };
}
export function population(scene, d, map, graph) {
  const ai = trafficAI(graph);
  const cars = Array.from({ length: 10 }, (_, i) => {
    const model = vehicle(i);
    return { ...model, batch: instances(scene, model.g, 13) };
  });
  const units = [],
    cache = new Map();
  const people = Array.from({ length: 10 }, (_, i) => {
    const { body, leg, arm } = walker(i % 5, i >= 5);
    return {
      body: instances(scene, body, 45),
      leg: instances(scene, leg, 90),
      arm: instances(scene, arm, 90),
    };
  });
  const lamp = (color, w, h, l) =>
    instances(
      scene,
      new T.Mesh(
        new T.BoxGeometry(w, h, l),
        new T.MeshBasicMaterial({ color }),
      ),
      256,
    );
  const rear = lamp(0xff220b, 0.56, 0.09, 0.04),
    amber = lamp(0xffb819, 0.18, 0.1, 0.04),
    head = lamp(0xfff4d9, 0.21, 0.12, 0.04);
  const bulbs = {
      green: lamp(0x39ff86, 0.32, 0.32, 0.32),
      red: lamp(0xff2712, 0.32, 0.32, 0.32),
      amber: lamp(0xffc727, 0.32, 0.32, 0.32),
    },
    post = lamp(0x394149, 0.11, 3.2, 0.11);
  const matrix = new T.Object3D(),
    accent = new T.Matrix4(),
    offset = new T.Matrix4();
  const targets = new Map();
  let elapsed = 1,
    clock = 0,
    local = 0,
    refresh = 0,
    walks = [],
    lights = [],
    cap = 1;
  const stats = { vehicles: 0, pedestrians: 0, signals: 0 };
  function unload({ id }) {
    cache.delete(id);
    refresh = 0;
  }
  map.addEventListener("chunkunload", unload);
  function unit(i) {
    if (units[i]) return units[i];
    const model = cars[[0, 1, 9, 3, 4, 5, 6, 7, 8, 2][i % 10]];
    const body = d.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setEnabled(false),
    );
    d.world.createCollider(
      R.ColliderDesc.cuboid(
        model.w * 0.47,
        model.h * 0.41,
        model.l * 0.46,
      ).setFriction(0.35),
      body,
    );
    return (units[i] = {
      body,
      model,
      at: new T.Vector3(),
      q: new T.Quaternion(),
    });
  }
  const nextPos = new T.Vector3(),
    nextRotation = new T.Quaternion();
  function step(dt, p, o, net, day) {
    elapsed += dt;
    local += dt;
    clock = net.packet?.clock ?? local;
    const limit = Math.round(
      populations[o.traffic] * cap * (day < 0.25 ? 0.7 : 1),
    );
    if (elapsed >= (o.budget === 0 ? 0.08 : 0.05)) {
      if (!net.packet)
        ai.advance(
          [{ ...p, vx: d.body.linvel().x, vz: d.body.linvel().z }],
          Math.min(0.1, elapsed),
          clock,
          limit,
        );
      targets.clear();
      const list = net.packet?.traffic ?? ai.cars;
      for (const v of list) {
        if (!v) continue;
        const c = Array.isArray(v)
          ? {
              id: v[0],
              x: v[1],
              y: v[2],
              z: v[3],
              yaw: v[4],
              v: v[5],
              turn: v[6],
              brake: v[7],
            }
          : v;
        if (
          c.id >= 130 ||
          (!net.packet && c.id >= limit) ||
          distance(p, c) > 215 ||
          !map.isCollisionReady(c.x, c.z)
        )
          continue;
        const ground = d.deck(c.x, c.z, c.y);
        if (ground == null) continue;
        const u = unit(c.id);
        u.at.set(c.x, ground + u.model.h * 0.5, c.z);
        u.q.setFromAxisAngle(T.Object3D.DEFAULT_UP, c.yaw);
        if (!u.body.isEnabled() || u.at.distanceTo(u.body.translation()) > 10) {
          u.body.setTranslation(u.at, true);
          u.body.setRotation(u.q, true);
          u.body.setEnabled(true);
        }
        targets.set(c.id, c);
      }
      units.forEach((u, i) => {
        if (!targets.has(i) && u.body.isEnabled()) u.body.setEnabled(false);
      });
      elapsed = 0;
    }
    for (const id of targets.keys()) {
      const u = units[id],
        b = u.body;
      b.setNextKinematicTranslation(
        nextPos.copy(b.translation()).lerp(u.at, 1 - Math.exp(-21 * dt)),
      );
      b.setNextKinematicRotation(
        nextRotation.copy(b.rotation()).slerp(u.q, 1 - Math.exp(-12 * dt)),
      );
    }
  }
  function render(p, t, o, net) {
    let horn = 0;
    clock = net.packet?.clock ?? t;
    const night = map.state.hour < 6 || map.state.hour > 18;
    stats.vehicles = targets.size;
    for (const [id, c] of targets) {
      const { body, model } = units[id],
        pos = body.translation();
      matrix.position.copy(pos);
      matrix.position.y -= model.h * 0.5;
      matrix.quaternion.copy(body.rotation());
      matrix.scale.setScalar(1);
      matrix.updateMatrix();
      model.batch.add(matrix.matrix);
      const close = distance(p, c) < 85;
      if (close) {
        const add = (batch, x, z) =>
          batch.add(
            accent.multiplyMatrices(
              matrix.matrix,
              offset.makeTranslation(x, model.h * 0.43, z),
            ),
          );
        if (c.brake) add(rear, 0, model.l * 0.502);
        if (c.turn && clock % 1 < 0.5)
          add(amber, Math.sign(c.turn) * model.w * 0.37, model.l * 0.505);
        if (night || o.weather === 1)
          for (const side of [-1, 1])
            add(head, model.w * 0.32 * side, -model.l * 0.502);
      }
      if (c.v < 1 && distance(p, c) < 18 && clock % 6 < 0.3)
        horn = c.x - p.x || 1;
    }
    for (const model of cars) model.batch.flush();
    rear.flush();
    amber.flush();
    head.flush();
    const walkStart = performance.now();
    if (clock >= refresh || refresh - clock > 1) {
      refresh = clock + 0.7;
      walks = [];
      lights = [];
      const cx = Math.floor(p.x / 250),
        cz = Math.floor(p.z / 250);
      for (let x = cx - 1; x <= cx + 1; x++)
        for (let z = cz - 1; z <= cz + 1; z++) {
          const id = x + "_" + z;
          if (!map.loaded.has(id)) continue;
          if (!cache.has(id)) cache.set(id, footpaths(map, id));
          const paths = cache.get(id);
          walks.push(...paths.paths);
          lights.push(...paths.signals);
        }
      walks.sort((a, b) => distance(a, p) - distance(b, p));
      lights = lights.filter((a) => distance(a, p) < 120).slice(0, 32);
    }
    for (const a of lights) {
      const y = map.heightAt(a.x, a.z) + 0.275;
      post.add(offset.makeTranslation(a.x, y + 1.6, a.z));
      bulbs[light(a.s, clock)].add(offset.makeTranslation(a.x, y + 3.23, a.z));
    }
    stats.signals = lights.length;
    post.flush();
    Object.values(bulbs).forEach((b) => b.flush());
    const limit = Math.round(crowds[o.people] * cap * (night ? 0.55 : 1)),
      placed = [];
    for (const path of walks) {
      const dist = distance(p, path);
      if (placed.length >= limit || dist > (o.people > 2 ? 210 : 155)) break;
      const { a, b, length, seed, s, cross, hub } = path;
      const group = hub ? 3 : seed < 0.35 ? 2 : 1;
      for (let j = 0; j < group && placed.length < limit; j++) {
        const phase = (clock + seed * 35 + j * 0.95) % (length * 1.6 + 5);
        let f = Math.min(1, phase / (length * 0.8)),
          moving = f < 1;
        if (cross) {
          const axis = Math.abs(s.dx) > Math.abs(s.dz) ? 1 : 0;
          const green = (clock + axis * 12) % 24;
          f = Math.min(1, Math.max(0, (green - 11.4 - j * 0.35) / 10.6));
          moving = f > 0 && f < 1;
        } else if (phase > length * 0.8 + 2) {
          f = Math.max(0, 1 - (phase - length * 0.8 - 2) / (length * 0.8));
          moving = f > 0;
        }
        let x = a[0] + (b[0] - a[0]) * f,
          z = a[1] + (b[1] - a[1]) * f;
        const alert = Math.hypot(x - p.x, z - p.z) < (o.horn ? 19 : 6);
        const danger =
          cross &&
          moving &&
          (alert ||
            [...targets.values()].some(
              (c) => Math.hypot(c.x - x, c.z - z) < 5,
            ));
        const run = danger && f > 0.12 && f < 0.88;
        // Ease toward the nearer curb. Keep each actor on its validated path.
        const want = danger ? (f < 0.5 ? 0 : 1) : f;
        const motion = ((path.motion ??= [])[j] ??= { f, clock });
        const elapsed = Math.max(0, clock - motion.clock);
        motion.clock = clock;
        const step = ((run ? 3.5 : 1.6) * elapsed) / length;
        if (elapsed > 1) motion.f = want;
        const delta = Math.max(-step, Math.min(step, want - motion.f));
        motion.f += delta;
        moving = Math.abs(delta) > 0.00001;
        x = a[0] + (b[0] - a[0]) * motion.f;
        z = a[1] + (b[1] - a[1]) * motion.f;
        if (placed.some((q) => Math.hypot(q.x - x, q.z - z) < 0.66)) continue;
        const person =
          people[
            (placed.length % 5) + (o.baseQuality > 1 && dist < 32 ? 5 : 0)
          ];
        placed.push({ x, z });
        const stride =
          dist < 60 && moving
            ? Math.sin(clock * (run ? 10 : 6.3) + seed * 15) *
              (run ? 0.64 : 0.39)
            : 0;
        const facing =
          alert && !moving
            ? Math.atan2(p.x - x, p.z - z)
            : Math.atan2(b[0] - a[0], b[1] - a[1]) + (delta < 0 ? Math.PI : 0);
        motion.yaw ??= facing;
        const diff = facing - motion.yaw;
        motion.yaw +=
          Math.atan2(Math.sin(diff), Math.cos(diff)) *
          (1 - Math.exp(-10 * elapsed));
        const yaw = motion.yaw;
        const y = map.heightAt(x, z);
        matrix.position.set(
          x,
          d.floor(x, z, y + 0.24) - 0.76 * (1 - Math.cos(stride)),
          z,
        );
        matrix.rotation.set(0, yaw, 0);
        matrix.scale.setScalar(0.91 + seed * 0.18);
        matrix.updateMatrix();
        person.body.add(matrix.matrix);
        for (const side of [-1, 1]) {
          offset.makeRotationX(side * stride);
          offset.setPosition(side * 0.091, 0.83, 0);
          person.leg.add(accent.multiplyMatrices(matrix.matrix, offset));
          offset.makeRotationX(
            -side * stride * 0.88 + 0.045 * Math.sin(clock * 2 + seed * 5),
          );
          offset.setPosition(side * 0.212, 1.35, 0);
          person.arm.add(accent.multiplyMatrices(matrix.matrix, offset));
        }
      }
    }
    stats.pedestrians = placed.length;
    for (const m of people) {
      m.body.flush();
      m.leg.flush();
      m.arm.flush();
    }
    stats.walkMs = performance.now() - walkStart;
    return horn;
  }
  return {
    step,
    render,
    stats,
    ai,
    units,
    targets,
    setScale(n) {
      cap = n;
    },
    dispose() {
      map.removeEventListener("chunkunload", unload);
      for (const model of cars) model.batch.dispose();
      for (const p of people) {
        p.body.dispose();
        p.leg.dispose();
        p.arm.dispose();
      }
      for (const m of [head, rear, amber, post, ...Object.values(bulbs)])
        m.dispose();
      units.forEach((u) => d.world.removeRigidBody(u.body));
      cache.clear();
    },
  };
}
