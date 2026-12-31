import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import { box, mat, mesh, batch } from "./car.js";
import { fleet, advance, signal } from "./mobility.js";
import { biome, sample } from "./surfaces.js";
import "@fontsource/noto-sans-devanagari/devanagari-700.css";
const black = mat(0x171925),
  steel = mat(0x898c94, 0.38, 0.68),
  yellow = mat(0xffaf0c),
  glass = mat(0x182d42, 0.17, 0.64);
export function terrain(scene, d) {
  let ground = new T.PlaneGeometry(1920, 1920, 240, 240).rotateX(-Math.PI / 2),
    a = ground.attributes.position,
    c = [];
  for (let j = 0; j < a.count; j++) {
    const x = a.getX(j),
      z = a.getZ(j),
      type = biome(x, z);
    a.setY(j, sample(x, z) - 0.025);
    c.push(
      ...new T.Color(
        { sand: 0xd8a867, mud: 0x724531, grass: 0x698249, snow: 0xe5edf2 }[
          type
        ],
      )
        .multiplyScalar(0.85 + 0.12 * Math.sin(x * 2 + z))
        .toArray(),
    );
  }
  ground.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  ground.computeVertexNormals();
  let obj = mesh(
    scene,
    ground,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }),
  );
  obj.castShadow = false;
  // Only elevated triangles need a second collision mesh above the base plane.
  const raised = [];
  for (let j = 0; j < ground.index.count; j += 3) {
    let tri = ground.index.array.subarray(j, j + 3);
    if (tri.some((i) => a.getY(i) > 0.05)) raised.push(...tri);
  }
  d.world.createCollider(
    R.ColliderDesc.trimesh(a.array, new Uint32Array(raised)),
  );
}
function board(text, sub, color = "#086953") {
  const cv = document.createElement("canvas");
  cv.width = 768;
  cv.height = 192;
  function render() {
    let c = cv.getContext("2d");
    c.fillStyle = color;
    c.fillRect(0, 0, 768, 192);
    c.strokeStyle = "white";
    c.lineWidth = 4;
    c.strokeRect(7, 7, 754, 178);
    c.fillStyle = "white";
    c.textAlign = "center";
    c.font = '700 60px "Noto Sans Devanagari",sans-serif';
    c.fillText(text, 384, 84, 725);
    c.font = "bold 64px sans-serif";
    c.fillText(sub, 384, 159, 729);
    map.needsUpdate = true;
  }
  const map = new T.CanvasTexture(cv);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  render();
  document.fonts.load('700 60px "Noto Sans Devanagari"', "भारत").then(render);
  return new T.MeshBasicMaterial({ map, side: T.DoubleSide });
}
function decorate(scene) {
  let set = new T.Group();
  scene.add(set);
  let signs = [
    board("समुद्र सेतु   ↑", "SEA LINK   ↑"),
    board("बाज़ार   →", "MARKET   →"),
    board("चाय घर", "CHAI HOUSE", "#922b19"),
    board("बस स्टॉप", "BUS STOP", "#163864"),
    board("मसाला बाज़ार", "SPICE MARKET", "#b14516"),
  ];
  for (let z of [23, -137, 183]) {
    for (let s of [-1, 1]) {
      box(set, steel, s * 12.1, 4.27, z, 0.24, 8.55, 0.24, 0);
      mesh(
        set,
        new T.PlaneGeometry(10, 2.5),
        signs[s < 0 ? 0 : 1],
        s * 5.49,
        7.24,
        z + 0.21,
      );
    }
    box(set, steel, 0, 8.37, z, 24.45, 0.26, 0.32, 0);
    box(set, steel, 0, 6.13, z, 24.45, 0.14, 0.32, 0);
  }
  for (let x of [-14, 14])
    for (let z of [43, -50, 130, -194]) {
      let stop = z === 43 && x > 0;
      mesh(
        set,
        new T.PlaneGeometry(5.6, 1.4),
        signs[stop ? 3 : x < 0 ? 2 : 4],
        x,
        3.28,
        z,
      ).rotation.y = x < 0 ? 1.26 : -1.26;
      box(set, stop ? steel : yellow, x, 2.52, z, 2.5, 0.15, 6, 0);
      for (let j of [-2.5, 2.5])
        box(set, black, x, 1.28, z + j, 0.115, 2.54, 0.115, 0);
      box(set, stop ? steel : black, x, stop ? 0.56 : 1, z, 0.75, 0.18, 4, 0);
      if (!stop)
        for (let j = 0; j < 18; j++)
          mesh(
            set,
            new T.SphereGeometry(0.164, 6, 4),
            j % 2 ? yellow : matRed,
            x,
            1.18,
            z - 1.9 + j * 0.22,
          );
    }
  for (let z of [0, 160, -160]) {
    for (let j = -66; j < 66; j++)
      for (let x of [-11.94, 11.94])
        box(
          set,
          j % 2 ? yellow : black,
          x,
          0.112,
          z + 80 + j,
          0.27,
          0.22,
          1,
          0,
        );
  }
  batch(set);
}
const matRed = mat(0xc33422),
  skin = mat(0x985635),
  white = mat(0xfff3ce);
export function human(i) {
  let g = new T.Group(),
    shirt = mat([0xff9d32, 0xf84f6e, 0x25bbaf, 0xe9ecff, 0x354578][i % 5]);
  mesh(g, new T.CapsuleGeometry(0.191, 0.31, 3, 7), shirt, 0, 1.03).scale.z =
    0.7;
  mesh(g, new T.SphereGeometry(0.146, 8, 6), skin, 0, 1.51).scale.y = 1.21;
  mesh(g, new T.SphereGeometry(0.152, 8, 5), black, 0, 1.59).scale.y = 0.76;
  let legs = [];
  for (let s of [-1, 1]) {
    mesh(
      g,
      new T.CapsuleGeometry(0.054, 0.49, 3, 6),
      skin,
      s * 0.205,
      1,
    ).rotation.z = s * 0.12;
    let leg = new T.Group();
    leg.position.set(s * 0.096, 0.78, 0);
    g.add(leg);
    mesh(leg, new T.CapsuleGeometry(0.079, 0.59, 2, 5), black, 0, -0.373, 0);
    legs.push(leg);
  }
  batch(g);
  return { g, legs };
}
// Cross-sections taper around the cabin and belt line. Local front is -Z.
export function vehicle(i) {
  const scooter = i === 9;
  if (scooter) i = 3;
  let g = new T.Group(),
    auto = i === 0,
    bike = i === 3,
    commercial = [4, 5, 7].includes(i);
  let w = [1.47, 1.8, 1.94, 0.55, 2.35, 2.3, 1.75, 2, 1.72][i],
    h = [1.83, 1.43, 1.82, 1.23, 3, 2.85, 1.57, 2.36, 1.46][i],
    l = [2.64, 4.6, 4.7, 2, 8, 6.8, 4, 5, 3.9][i];
  if (scooter) {
    h = 1.03;
    l = 1.76;
    w = 0.62;
  }
  let paint = mat(
    [
      0x163c2b, 0x8b969f, 0xe8e3d7, 0xb51a13, 0xc62622, 0x21898a, 0xf6b410,
      0xd4dbe5, 0x136ac9,
    ][i],
    0.27,
    0.34,
  );
  function hull(rows, m) {
    let pts = [],
      indices = [];
    rows.forEach(([y, width, front, back], j) => {
      const x = (w * width) / 2;
      for (let [a, b] of [
        [-x * 0.81, front],
        [x * 0.81, front],
        [x, front + 0.08],
        [x, back - 0.08],
        [x * 0.81, back],
        [-x * 0.81, back],
        [-x, back - 0.08],
        [-x, front + 0.08],
      ])
        pts.push(a, y, b * l);
      for (let k = 0; k < 8; k++) {
        let a = j * 8 + k,
          b = j * 8 + ((k + 1) % 8);
        if (j) indices.push(a - 8, a, b, b, b - 8, a - 8);
        if (j === rows.length - 1 || !j) indices.push(j * 8, a, b);
      }
    });
    let geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    m.side = T.DoubleSide;
    mesh(g, geo, m);
  }
  let belt = h * 0.55,
    front = auto ? -0.35 : commercial ? -0.49 : -0.29;
  hull(
    [
      [0.21, 0.87, -0.45, 0.47],
      [belt * 0.7, 1, -0.5, 0.5],
      [belt, 0.98, commercial ? -0.49 : -0.42, 0.47],
    ],
    paint,
  );
  hull(
    [
      [belt, 0.97, front, 0.45],
      [
        h * 0.93,
        0.86,
        front + (commercial ? 0.02 : 0.14),
        i === 1 ? 0.23 : 0.42,
      ],
    ],
    glass,
  );
  hull(
    [
      [
        h * 0.93,
        0.88,
        front + (commercial ? 0.02 : 0.14),
        i === 1 ? 0.23 : 0.42,
      ],
      [h, 0.79, front + (commercial ? 0.06 : 0.18), i === 1 ? 0.2 : 0.39],
    ],
    auto || i === 6 ? yellow : paint,
  );
  for (let s of [-1, 1]) {
    box(
      g,
      white,
      s * w * 0.32,
      belt * 0.73,
      -l * 0.494,
      w * 0.19,
      0.108,
      0.092,
    );
    box(g, matRed, s * w * 0.32, belt * 0.76, l * 0.49, w * 0.159, 0.123, 0.09);
    for (let j = 0; j < (commercial ? 6 : 2); j++)
      box(
        g,
        black,
        s * w * 0.459,
        h * 0.74,
        (0.37 - j * (commercial ? 0.134 : 0.37)) * l,
        0.042,
        h * 0.39,
        0.075,
        0,
      );
  }
  if (auto || i === 6) box(g, yellow, 0, belt, 0, w * 0.99, 0.13, l * 0.85);
  if (i === 5 || i === 7)
    box(
      g,
      i === 5 ? mat(0xb66b37) : white,
      0,
      h * 0.61,
      l * 0.163,
      w,
      h * 0.8,
      l * 0.66,
      0.13,
    );
  if (i === 6) {
    box(g, black, 0, h + 0.077, -0.4, 0.55, 0.155, 0.23);
    box(g, yellow, 0, h + 0.08, -0.52, 0.47, 0.11, 0.02);
  }
  if (bike) {
    if (scooter) paint.color.setHex(0x56bdc9);
    let rider = human(1).g;
    rider.position.y = 0.42;
    g.add(rider);
  }
  box(g, yellow, 0, 0.41, l * 0.5, 0.38, 0.12, 0.04);
  let radius = commercial ? 0.42 : 0.287;
  for (let s of [-1, 1])
    for (let side of bike || (auto && s < 0) ? [0] : [-1, 1]) {
      let x = side * w * 0.451;
      mesh(
        g,
        new T.CylinderGeometry(radius, radius, 0.203, 14),
        black,
        x,
        radius,
        s * l * 0.32,
      ).rotation.z = 1.571;
      mesh(
        g,
        new T.CylinderGeometry(radius * 0.57, radius * 0.57, 0.213, 12),
        steel,
        x,
        radius,
        s * l * 0.32,
      ).rotation.z = 1.571;
    }
  batch(g);
  let shadow = mesh(
    g,
    new T.CircleGeometry(1, 16),
    new T.MeshBasicMaterial({
      color: 0x080812,
      transparent: true,
      opacity: 0.54,
    }),
    0,
    0.04,
    0,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(w * 0.69, l * 0.61, 1);
  return { g, w, l, h };
}
export function streets(scene, d) {
  decorate(scene);
  let cars = fleet(),
    models = Array.from({ length: 9 }, (_, i) => vehicle(i));
  let units = cars.map((c, i) => {
    let { g, w, h, l } = models[i % 9],
      root = g.clone();
    scene.add(root);
    let body = d.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(c.x, h / 2, c.z),
    );
    d.world.createCollider(
      R.ColliderDesc.cuboid(w * 0.47, h * 0.44, l * 0.47),
      body,
    );
    let brake = new T.MeshBasicMaterial({ color: 0xff240b }),
      blink = new T.MeshBasicMaterial({ color: 0xffad00 });
    const tail = box(
        root,
        brake,
        0,
        h * 0.46,
        l * 0.501,
        w * 0.51,
        0.058,
        0.023,
        0,
      ),
      turn = box(
        root,
        blink,
        -w * 0.391,
        h * 0.432,
        l * 0.493,
        0.157,
        0.075,
        0.051,
        0,
      );
    return { root, body, h, tail, turn };
  });
  let people = Array.from({ length: 48 }, (_, i) => {
    let person = human(i);
    scene.add(person.g);
    return person;
  });
  const lamps = [0, 1].map(() => new T.MeshBasicMaterial());
  let posts = new T.Group();
  scene.add(posts);
  for (let x = -320; x <= 320; x += 160)
    for (let z = -320; z <= 320; z += 160)
      for (let k = 0; k < 4; k++) {
        let X = x + [12, 12, -12, -12][k],
          Z = z + [12, -12, -12, 12][k];
        box(posts, black, X, 2.4, Z, 0.14, 4.8, 0.14, 0);
        box(posts, black, X, 4.7, Z, 0.52, 1.25, 0.52, 0);
        mesh(
          posts,
          new T.SphereGeometry(0.21, 8, 6),
          lamps[k % 2],
          X + [0, 0.26, 0, -0.26][k],
          4.71,
          Z + [0.26, 0, -0.26, 0][k],
        );
      }
  batch(posts);
  let elapsed = 0,
    local = 0;
  function step(dt, p, o, net, day) {
    local += dt;
    elapsed += dt;
    let clock = net.packet?.clock ?? local;
    if (elapsed >= 0.05) {
      if (net.packet)
        net.packet.traffic.forEach(([x, z, h, v, turn], i) =>
          Object.assign(cars[i], { x, z, h, v, turn }),
        );
      else advance(cars, [p], elapsed, clock);
      elapsed = 0;
    }
    for (let i = 0; i < units.length; i++) {
      let { body, h, root } = units[i],
        c = cars[i];
      let active = i < (net.packet ? 36 : o.traffic * (day < 0.35 ? 5 : 9));
      if (body.isEnabled() !== active) body.setEnabled(active);
      if (!active) {
        root.visible = false;
        continue;
      }
      let target = new T.Vector3(c.x, h / 2, c.z),
        v = new T.Vector3().copy(body.translation());
      if (v.distanceTo(target) > 15) body.setTranslation(target, true);
      else target.lerp(v, Math.exp(-dt * 24));
      body.setNextKinematicTranslation(target);
      body.setNextKinematicRotation(
        new T.Quaternion().setFromAxisAngle(
          new T.Vector3(0, 1, 0),
          (-c.h * Math.PI) / 2,
        ),
      );
    }
  }
  function render(p, clock, o, net) {
    clock = net.packet?.clock ?? local;
    lamps.forEach((m, i) =>
      m.color.set(
        { green: 0x18ff87, amber: 0xffac00, red: 0xff1611 }[signal(clock, i)],
      ),
    );
    let horn = 0;
    units.forEach(({ root, body, tail, turn }, i) => {
      let c = cars[i],
        dist = Math.hypot(c.x - p.x, c.z - p.z);
      root.visible = body.isEnabled() && dist < o.range * 0.33;
      if (!root.visible) return;
      root.position.set(c.x, 0, c.z);
      root.rotation.y = (-c.h * Math.PI) / 2;
      tail.visible = c.v < 2;
      turn.position.x = Math.abs(turn.position.x) * (c.turn === 1 ? 1 : -1);
      turn.visible = c.turn !== 0 && clock % 1 < 0.5;
      if (c.v < 1 && dist < 16 && clock % 6 < 0.3) horn = c.x - p.x || 1;
    });
    people.forEach(({ g, legs }, i) => {
      let j = i % 8,
        road = (Math.floor(i / 8) - 2) * 160;
      if (i < 8) road = 0;
      else if (i < 16) road = -320;
      let walk = j > 1,
        dir = i % 2 ? -1 : 1;
      let z = walk ? ((clock * 1.29 + i * 39) % 290) - 145 : 43 + j * 1.5;
      let x = road + dir * 13.22;
      if (j === 6) {
        z = 14;
        let cycle = clock % 48;
        x =
          road +
          Math.max(
            -13,
            Math.min(13, (cycle < 24 ? cycle : 48 - cycle) * 1.45 - 17),
          );
        walk = Math.abs(x) < 13;
      }
      if (i >= 32) {
        x = i < 40 ? 350 + j * 2 : -13.5;
        z = i < 40 ? -440 : -500 - j * 13;
        walk = i < 40;
        if (walk) z += Math.sin(clock * 0.18) * 5;
      }
      let dist = Math.hypot(x - p.x, z - p.z);
      g.visible = i < o.people * 12 && dist < 105;
      if (!g.visible) return;
      let react = dist < (o.horn ? 18 : 5);
      g.position.set(x + (react ? Math.sign(x - p.x) * 0.86 : 0), 0.15, z);
      g.rotation.y = react
        ? Math.atan2(p.x - x, p.z - z)
        : j === 6
          ? Math.PI / 2
          : walk
            ? 0
            : -dir * 1.57;
      legs[0].rotation.x =
        walk && dist < 55 ? Math.sin(clock * 6 + i) * 0.49 : 0;
      legs[1].rotation.x = -legs[0].rotation.x;
    });
    return horn;
  }
  return { step, render, cars };
}
