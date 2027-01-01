import { surface, elevation, compounds } from "./surfaces.js";
import R from "@dimforge/rapier3d-compat";
import { Vector3 as V, Quaternion } from "three";
export const cars = [
  ["Nissan GT-R R35", 1720, 430, 0xff5008, 4.71, 1.91, 1.36, true],
  ["BMW M4", 1710, 375, 0xbadc24, 4.79, 1.89, 1.39, false],
  ["Toyota Supra MK5", 1530, 285, 0xff1534, 4.38, 1.86, 1.29, false],
  ["Lamborghini Huracan", 1450, 470, 0xffac00, 4.52, 1.93, 1.16, true],
  ["Porsche 911 GT3", 1435, 375, 0x30a5ff, 4.57, 1.86, 1.27, false],
  ["Mercedes-AMG GT", 1630, 390, 0xe6ebef, 4.55, 1.94, 1.29, false],
];
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const dt = 1 / 120;
export async function simulation(kolkata = false) {
  await R.init();
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = dt;
  function block(x, z, w, l, h = 5, y = h / 2) {
    return world.createCollider(
      R.ColliderDesc.cuboid(w / 2, h / 2, l / 2).setTranslation(x, y, z),
    );
  }
  if (!kolkata) block(0, 0, 2200, 2200, 2, -1);
  const body = world.createRigidBody(
    R.RigidBodyDesc.dynamic().setCcdEnabled(true).setAngularDamping(1.2),
  );
  let chassis, mass, power, awd;
  const d = { world, body, block, reset, step };
  function reset(i = 0, x = 4, z = 60, yaw = 0, height) {
    d.tyre = [1, 0.98, 0.966, 1.07, 1.09, 1.014][i];
    d.stiffness = [15, 14, 13.7, 17, 16, 14.8][i];
    let w, l;
    [, mass, power, , l, w, , awd] = cars[i];
    if (chassis) world.removeCollider(chassis, true);
    // A kerb reaches the bumper before the contact patch. Bevel the
    // undertray outside the axles rather than reducing obstacle collision.
    let hull = R.ColliderDesc.roundCuboid(w * 0.46, 0.27, l * 0.46, 0.08);
    if (kolkata) {
      const vertices = [];
      for (const side of [-1, 1])
        for (const end of [-1, 1]) {
          for (const [width, base, length] of [
            [0.455, 0.29, 0.463],
            [0.455, -0.06, 0.463],
            [0.41, -0.2, 0.288],
          ]) {
            vertices.push(side * w * width, base, end * l * length);
          }
        }
      hull = R.ColliderDesc.roundConvexHull(Float32Array.from(vertices), 0.05);
    }
    chassis = world.createCollider(hull.setMass(mass).setFriction(0.24), body);
    body.setTranslation(
      new V(x, 0.56 + (height ?? (d.terrain ? elevation(x, z) : 0)), z),
      true,
    );
    body.setRotation(
      new Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw),
      true,
    );
    body.setLinvel(new V(), true);
    body.setAngvel(new V(), true);
    Object.assign(d, {
      speed: 0,
      side: 0,
      steer: 0,
      spin: 0,
      rpm: 850,
      submerged: 0,
      stalled: false,
      gear: 1,
      slip: 0,
      impact: 0,
      wheels: [-1, 1].flatMap((a) =>
        [-1, 1].map((b) => ({
          x: b * w * 0.431,
          z: a * l * 0.293,
          y: -0.21,
          spin: 0,
          slip: 0,
        })),
      ),
    });
  }
  const normalStep = dt;
  function step(keys = {}, grip = 1, dt = normalStep) {
    if (Math.abs(world.timestep - dt) > 1e-8) world.timestep = dt;
    const p = new V().copy(body.translation()),
      q = body.rotation(),
      v = new V().copy(body.linvel()),
      f = new V(0, 0, -1).applyQuaternion(q),
      r = new V(1, 0, 0).applyQuaternion(q);
    const s = (d.speed = v.dot(f)),
      u = Math.abs(s);
    d.side = v.dot(r);
    d.steer +=
      ((((keys.left ? 1 : 0) - (keys.right ? 1 : 0)) * 0.57) /
        (1 + 0.004 * u * u) -
        d.steer) *
      (1 - Math.pow(0.948, dt / normalStep));
    const water = d.waterAt?.(p.x, p.z);
    const immersion = water
      ? clamp((water.level - p.y + 0.56) / 0.75, 0, 1)
      : 0;
    d.stalled = water?.depth > 0.7 && immersion > 0.8;
    d.submerged = d.stalled ? d.submerged + dt : 0;
    if (immersion) {
      // Partial buoyancy and velocity-dependent drag act even without tyre contact.
      const drag = immersion * Math.min(8, 1.5 + 0.22 * Math.hypot(v.x, v.z));
      body.applyImpulse(
        new V(
          -drag * v.x,
          immersion * (6.5 - 3 * v.y),
          -drag * v.z,
        ).multiplyScalar(mass * dt),
        true,
      );
    }
    const reverse = keys.brake && s < 0.35;
    const brake = (keys.brake && !reverse) || (keys.gas && s < -0.35);
    const throttle =
      d.stalled || brake ? 0 : keys.gas ? 1 : reverse && u < 11 ? -0.48 : 0;
    d.gear =
      reverse || s < -0.5
        ? -1
        : 1 + [15, 25, 36, 48, 61, 75].filter((t) => u > t).length;
    d.rpm = clamp(
      850 +
        (u * 6500) / [0, 15, 25, 36, 48, 61, 75, 94][Math.abs(d.gear)] +
        (throttle ? 380 : 0),
      850,
      7800,
    );
    d.spin -= (s * dt) / 0.35;
    const omega = new V().copy(body.angvel());
    d.slip = 0;
    for (const wheel of d.wheels) {
      const front = wheel.z < 0,
        lock = !front && keys.hand;
      const point = new V(wheel.x, 0, wheel.z).applyQuaternion(q).add(p);
      const sample = d.sample?.(point.x, point.z, point.y - 0.56);
      const ground = sample?.y ?? (d.terrain ? elevation(point.x, point.z) : 0);
      // Rolling tyre envelope over small vertical steps. Ignore higher
      // stacked decks and use the measured surface, never a chassis snap.
      let support = ground;
      if (sample && u > 0.25) {
        const sign = Math.sign(s),
          offset = 0.24 * sign;
        const lip = d.floor(
          point.x + offset * f.x,
          point.z + offset * f.z,
          ground,
        );
        if (lip > ground + 0.1 && lip - ground < 0.37) support = lip - 0.095;
      }
      const gap = point.y - support;
      wheel.anchor = point.clone();
      wheel.contact = { x: point.x, y: ground, z: point.z };
      wheel.surface =
        d.surfaceOverride ||
        sample?.surface ||
        (d.terrain ? surface(point.x, point.z) : "asphalt");
      const [mu, drag] = compounds[wheel.surface];
      wheel.y = clamp(0.35 - gap, -0.35, -0.07);
      wheel.slip = 0;
      wheel.load = 0;
      if (gap > 0.72 || f.y * f.y + r.y * r.y > 0.85) continue;
      const vel = omega.clone().cross(point.clone().sub(p)).add(v);
      // Damp suspension relative to the moving contact patch on a grade.
      const rate = vel.y - (sample ? vel.x * sample.sx + vel.z * sample.sz : 0);
      const load =
        mass * clamp((0.7 - gap) * 17.52 - rate * (sample ? 2.85 : 2.55), 0, 7);

      const a = front ? d.steer : 0,
        c = Math.cos(a),
        b = Math.sin(a);
      const along = f.clone().multiplyScalar(c).addScaledVector(r, -b),
        across = r.clone().multiplyScalar(c).addScaledVector(f, b);
      const sx = vel.dot(along),
        sy = vel.dot(across);
      wheel.angle = Math.atan2(sy, Math.max(5, Math.abs(sx)));
      wheel.load = load;
      const slide = clamp((Math.abs(wheel.angle) - 0.16) / 0.48, 0, 1);
      const limit = load * grip * mu * 1.14 * d.tyre * (1 - 0.18 * slide);
      wheel.spin -= lock ? 0 : (sx * dt) / 0.35;
      let x =
        throttle *
        Math.min(mass * 7.8, (power * 850) / Math.max(u, 1)) *
        (awd ? 0.25 : front ? 0 : 0.5);
      if (lock || brake) x = -clamp(sx * mass * 6, -limit * 0.97, limit * 0.97);
      else x -= clamp(sx * mass, -mass * drag, mass * drag);
      x = clamp(x, -limit, limit);
      const lat = lock
        ? limit * 0.15
        : Math.sqrt(Math.max(0, limit ** 2 - 0.88 * x * x));
      const y = clamp(-wheel.angle * mass * d.stiffness, -lat, lat);
      wheel.slip = Math.max(Math.abs(sy), lock ? u * 0.5 : 0);
      d.slip = Math.max(d.slip, Math.abs(sy), lock ? u * 0.5 : 0);
      // Project suspension reaction onto the local slope at each tyre.
      const slopeX = sample
        ? sample.sx
        : ground > 0
          ? (elevation(point.x + 0.15, point.z) - ground) / 0.15
          : 0;
      const slopeZ = sample
        ? sample.sz
        : ground > 0
          ? (elevation(point.x, point.z + 0.15) - ground) / 0.15
          : 0;
      point.y -= sample ? 0.39 : 0.32;
      if (sample && !keys.gas && !keys.brake && u < 0.45) {
        // Static tyre friction holds a stopped car on an ordinary grade.
        x = clamp(
          x + load * (slopeX * along.x + slopeZ * along.z),
          -limit,
          limit,
        );
      }
      body.applyImpulseAtPoint(
        new V(
          along.x * x + across.x * y - load * slopeX,
          load,
          along.z * x + across.z * y - load * slopeZ,
        ).multiplyScalar(dt),
        point,
        true,
      );
    }
    body.applyImpulse(v.clone().multiplyScalar(-0.49 * v.length() * dt), true);
    if (d.stalled) d.rpm = 0;
    world.step();
    d.impact = Math.max(d.impact * 0.96, v.distanceTo(body.linvel()));
  }
  reset();
  return d;
}
