import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { cars } from "./drive";
export const mat = (color, roughness = 0.45, metalness = 0.2) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });
export function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  let o = new T.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
export function box(p, m, x, y, z, w, h, l, b = 0.015) {
  return mesh(
    p,
    b ? new RoundedBoxGeometry(w, h, l, 1, b) : new T.BoxGeometry(w, h, l),
    m,
    x,
    y,
    z,
  );
}
export function batch(group) {
  let map = new Map();
  for (let o of [...group.children])
    if (o.isMesh) {
      o.updateMatrix();
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      g.applyMatrix4(o.matrix);
      if (!o.material.map) g.deleteAttribute("uv");
      if (!map.has(o.material)) map.set(o.material, []);
      map.get(o.material).push(g);
      group.remove(o);
    }
  for (let [m, gs] of map) mesh(group, mergeGeometries(gs), m);
}
export function build(i) {
  let [, , , color, length, width, height] = cars[i];
  let root = new T.Group(),
    p = new T.Group();
  root.add(p);
  p.position.y = -0.56;
  p.scale.set(width / 1.91, height / 1.36, length / 4.71);
  let paint = new T.MeshPhysicalMaterial({
      color,
      roughness: 0.235,
      metalness: 0.55,
      clearcoat: 1,
      clearcoatRoughness: 0.098,
    }),
    dark = mat(0x10121a, 0.34, 0.5),
    glass = new T.MeshPhysicalMaterial({
      color: 0x11242b,
      roughness: 0.075,
      metalness: 0.17,
      ior: 1.52,
      clearcoat: 0.64,
      clearcoatRoughness: 0.1,
    }),
    rubber = mat(0x121215, 0.84, 0),
    silver = mat(0xb2bdc6, 0.21, 0.85),
    red = mat(0x500009),
    light = mat(0xffffff);
  glass.transparent = true;
  glass.opacity = 0.68;
  glass.depthWrite = false;
  glass.depthWrite = false;
  const reverse = mat(0x6b7881),
    turn = [mat(0x95401a), mat(0x95401a)];
  function lighting(on, back, indicator, time) {
    light.emissiveIntensity = on ? 5 : 0.17;
    reverse.emissive.set(back ? 0xe9ffff : 0x000000);
    turn.forEach((m, j) =>
      m.emissive.set(
        time % 0.85 < 0.425 && (indicator === j + 1 || indicator === 3)
          ? 0xff9500
          : 0x000000,
      ),
    );
  }
  red.emissive.set(0xff0011);
  red.emissiveIntensity = 2;
  light.emissive.set(0xe8ffff);
  light.emissiveIntensity = 3;
  function loft(rows, m, top) {
    let pts = [],
      idx = [];
    rows.forEach(([z, w, y, h], j) => {
      let half = top
        ? [
            [0, h],
            [w * 0.68, h - 0.015],
            [w * 0.8, h - 0.065],
            [w, y],
          ]
        : [
            [0, h],
            [w * 0.65, h + 0.008],
            [w * 0.85, h + 0.044],
            [w * 0.965, h - 0.015],
            [w, h - 0.126],
            [w * 0.99, y + 0.095],
            [w * 0.91, y],
            [0, y],
          ];
      let ring = [
        ...half,
        ...half
          .slice(1, top ? undefined : -1)
          .reverse()
          .map(([x, a]) => [-x, a]),
      ];
      let n = ring.length;
      ring.forEach(([x, a], k) => {
        pts.push(x, a, z);
        let b = j * n + k,
          c = j * n + ((k + 1) % n);
        if (j) idx.push(b - n, b, c, c, c - n, b - n);
        if (j === 0 || j === rows.length - 1)
          idx.push(j * n, j ? c : b, j ? b : c);
      });
    });
    let g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    m.side = T.DoubleSide;
    mesh(p, g, m);
  }
  let shift = [0, 0, 0.15, -0.29, -0.13, 0.31][i];
  loft(
    [
      [-2.34, 0.76, 0.19, 0.54],
      [-2.21, 0.92, 0.15, 0.67],
      [-1.55, 0.96, 0.15, 0.79],
      [-1.15, 0.945, 0.15, 0.81],
      [0, 0.902, 0.16, 0.795],
      [1.22, 0.975, 0.16, 0.86],
      [1.65, 0.976, 0.16, 0.882],
      [2.21, 0.925, 0.18, 0.86],
      [2.34, 0.84, 0.25, 0.79],
    ],
    paint,
  );
  loft(
    [
      [-1.07 + shift, 0.85, 0.76, 0.84],
      [-0.36 + shift, 0.82, 0.79, 1.302],
      [0.03 + shift, 0.81, 0.8, 1.36],
      [0.58 + shift, 0.82, 0.8, 1.331],
      [1.56 + shift, 0.84, 0.84, 0.9],
    ],
    glass,
    true,
  );
  loft(
    [
      [-0.37 + shift, 0.672, 1.27, 1.312],
      [0 + shift, 0.675, 1.31, 1.379],
      [0.59 + shift, 0.68, 1.28, 1.352],
    ],
    paint,
    true,
  );
  let B = (...args) => box(p, ...args);
  B(dark, 0, 0.29, 2.29, 1.69, 0.24, 0.149, 0.06);
  B(dark, 0, 0.18, 2.29, 1.78, 0.07, 0.2);
  B(dark, 0, 0.31, -2.28, 1.67, 0.29, 0.175, 0.06);
  B(dark, 0, 0.15, -2.28, 1.83, 0.06, 0.19);
  B(dark, 0, 0.58, 2.33, 0.57, 0.24, 0.041);
  B(silver, 0, 0.725, 2.36, 0.09, 0.065, 0.018);
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 64;
  let ctx = cv.getContext("2d");
  ctx.fillStyle = "#f2eee1";
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = "#112031";
  ctx.font = "bold italic 46px sans-serif";
  ctx.fillText("MH 01 V 200" + i, 17, 49, 226);
  mesh(
    p,
    new T.PlaneGeometry(0.44, 0.12),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv) }),
    0,
    0.565,
    2.371,
  );
  for (let s of [-1, 1]) {
    B(
      paint,
      s * 0.736,
      1.076,
      1.05 + shift,
      0.144,
      0.085,
      1.1,
      0.04,
    ).rotation.x = 0.45;
    B(paint, s * 0.735, 1.058, -0.71 + shift, 0.055, 0.065, 0.89).rotation.x =
      -0.59;
    B(dark, s * 0.755, 1.053, 0.31 + shift, 0.045, 0.51, 0.07).rotation.z =
      s * 0.32;
    B(dark, s * 0.934, 0.17, 0, 0.09, 0.104, 2.04);
    B(dark, s * 0.91, 0.942, -0.58 + shift, 0.27, 0.046, 0.05);
    B(paint, s * 1.035, 0.983, -0.6 + shift, 0.226, 0.118, 0.19, 0.055);
    B(dark, s * 0.672, 0.55, -2.27, 0.44, 0.156, 0.145, 0.064).rotation.y =
      -s * 0.39;
    B(light, s * 0.666, 0.569, -2.341, 0.381, 0.036, 0.047).rotation.y =
      -s * 0.39;
    B(dark, s * 0.717, 0.412, 2.326, 0.251, 0.046, 0.061);
    B(red, s * 0.717, 0.419, 2.36, 0.215, 0.018, 0.014);
    for (let k of [0, 1]) {
      let x = s * (0.535 + k * 0.186);
      mesh(
        p,
        new T.CylinderGeometry(0.08, 0.08, 0.115, 24),
        silver,
        x,
        0.294,
        2.36,
      ).rotation.x = Math.PI / 2;
      mesh(p, new T.CircleGeometry(0.066, 24), dark, x, 0.294, 2.419);
      if (!i) {
        let rad = k ? 0.12 : 0.093;
        mesh(
          p,
          new T.CylinderGeometry(rad, rad, 0.103, 36),
          dark,
          s * (0.482 + k * 0.239),
          0.672,
          2.311,
        ).rotation.x = Math.PI / 2;
        mesh(
          p,
          new T.TorusGeometry(rad * 0.77, 0.019, 10, 36),
          red,
          s * (0.482 + k * 0.239),
          0.672,
          2.367,
        );
        mesh(
          p,
          new T.TorusGeometry(rad * 0.41, 0.006, 6, 24),
          silver,
          s * (0.482 + k * 0.239),
          0.672,
          2.367,
        );
      }
    }
    if (i) {
      B(dark, s * 0.569, 0.67, 2.312, 0.589, 0.156, 0.1, 0.046);
      for (let k of [-1, 1])
        B(
          red,
          s * 0.569,
          0.667 + k * 0.033,
          2.366,
          0.545,
          0.021,
          0.023,
        ).rotation.z = s * (i - 3) * 0.049;
    }
    if ([0, 3, 4].includes(i)) {
      B(dark, s * 0.54, 0.976, 2.059, 0.049, 0.258, 0.163).rotation.x = 0.32;
      B(dark, s * 0.895, 1.105, 2.136, 0.036, 0.147, 0.324);
    }
    B(rubber, s * 0.39, 0.815, 0.37 + shift, 0.46, 0.64, 0.209, 0.1);
  }
  if ([0, 3, 4].includes(i))
    B(dark, 0, 1.094, 2.13, 1.805, 0.051, 0.249).rotation.x = -0.13;
  if (i === 4 || i === 5) B(red, 0, 0.695, 2.367, 1, 0.021, 0.021);
  for (let j = -3; j <= 3; j++)
    B(dark, j * 0.119, 0.222, 2.36, 0.028, 0.146, 0.202);
  B(dark, 0, 0.839, -0.72 + shift, 1.51, 0.155, 0.452, 0.06);
  B(silver, 0, 0.885, -0.489 + shift, 1.44, 0.007, 0.01, 0);
  for (let s of [-1, 1]) {
    B(rubber, s * 0.716, 0.859, -0.23 + shift, 0.13, 0.142, 0.927, 0.029);
    for (let j = 0; j < 6; j++)
      B(
        rubber,
        s * 0.207,
        0.91,
        -0.645 + shift + j * 0.018,
        0.143,
        0.022,
        0.008,
        0,
      );
  }
  let panel = document.createElement("canvas");
  panel.width = 512;
  panel.height = 160;
  let face = panel.getContext("2d");
  face.fillStyle = "#0a101b";
  face.fillRect(0, 0, 512, 160);
  for (let j = 0; j <= 40; j++) {
    face.fillStyle = j < 33 ? "#49efda" : "#ff4927";
    face.fillRect(12 + 12 * j, 18, 7, 10 + j * 0.38);
  }
  face.fillStyle = "#fff";
  face.font = "italic bold 50px sans-serif";
  face.fillText("V E L O C I T Y", 53, 112);
  mesh(
    p,
    new T.PlaneGeometry(0.318, 0.096),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(panel) }),
    -0.37,
    0.943,
    -0.582 + shift,
  );
  B(dark, -0.37, 0.941, -0.61 + shift, 0.355, 0.118, 0.05);
  for (let s of [-1, 1]) {
    B(silver, s * 0.94, 0.713, 0.356, 0.03, 0.037, 0.19);
    for (let axle of [-1, 1]) {
      const arch = new T.TorusGeometry(0.379, 0.026, 7, 30, Math.PI);
      mesh(p, arch, paint, s * 0.974, 0.352, axle * 1.38).rotation.y =
        s * 1.571;
    }
    for (let n of [-1, 1])
      B(dark, s * 0.939, 0.491, n * 0.72, 0.013, 0.45, 0.009, 0).rotation.x =
        n * 0.08;
    B(paint, s * 0.364, 0.73, -1.72, 0.036, 0.049, 0.99, 0.017).rotation.x =
      -0.13;
    B(reverse, s * 0.373, 0.35, 2.38, 0.14, 0.034, 0.04);
    B(turn[s > 0 ? 1 : 0], s * 0.797, 0.543, 2.344, 0.124, 0.034, 0.036);
    B(turn[s > 0 ? 1 : 0], s * 0.821, 0.487, -2.285, 0.12, 0.032, 0.021);
    B(dark, s * 0.355, 1.117, 0.41 + shift, 0.237, 0.208, 0.119, 0.052);
    B(silver, s * 1.034, 0.979, -0.536 + shift, 0.187, 0.078, 0.022);
  }
  for (let n = -9; n <= 9; n++)
    B(silver, n * 0.062, 0.306, -2.375, 0.009, 0.163, 0.017, 0);
  batch(p);
  let steering = new T.Group();
  p.add(steering);
  steering.position.set(-0.37, 0.9, -0.385 + shift);
  mesh(steering, new T.TorusGeometry(0.159, 0.021, 10, 40), rubber);
  mesh(
    steering,
    new T.CylinderGeometry(0.059, 0.061, 0.06, 24),
    dark,
  ).rotation.x = Math.PI / 2;
  box(steering, silver, 0, 0, 0.032, 0.047, 0.014, 0.004);
  box(steering, paint, 0, 0.159, 0, 0.017, 0.044, 0.045);
  for (let j of [-1, 1])
    box(steering, dark, j * 0.094, -0.012, 0, 0.122, 0.033, 0.03).rotation.z =
      j * 0.17;
  box(steering, silver, 0, -0.098, 0, 0.04, 0.12, 0.018);
  batch(steering);
  let wheels = [];
  const caliper = mat(0xff3b10),
    rotor = mat(0x86848a, 0.42, 0.77);
  for (let a of [-1, 1])
    for (let s of [-1, 1]) {
      let w = new T.Group();
      root.add(w);
      w.position.set(s * width * 0.431, -0.21, a * length * 0.293);
      let t = new T.Group();
      w.add(t);
      mesh(
        t,
        new T.CylinderGeometry(0.354, 0.354, 0.304, 48),
        rubber,
      ).rotation.z = Math.PI / 2;
      mesh(
        t,
        new T.CylinderGeometry(0.269, 0.269, 0.316, 40),
        dark,
      ).rotation.z = Math.PI / 2;
      mesh(
        t,
        new T.TorusGeometry(0.25, 0.012, 8, 40),
        silver,
        s * 0.164,
      ).rotation.y = Math.PI / 2;
      for (let j = 0; j < 10; j++) {
        let u = (j * Math.PI) / 5;
        box(
          t,
          silver,
          s * 0.166,
          0.124 * Math.cos(u),
          0.124 * Math.sin(u),
          0.019,
          0.24,
          0.023,
          0,
        ).rotation.x = u + 0.15;
      }
      mesh(
        t,
        new T.CylinderGeometry(0.197, 0.197, 0.01, 32),
        rotor,
        s * 0.16,
      ).rotation.z = Math.PI / 2;
      box(w, caliper, s * 0.174, 0.025, 0.149, 0.032, 0.14, 0.056);
      for (let j = 0; j < 12; j++) {
        let a = (j * Math.PI) / 6;
        mesh(
          t,
          new T.CircleGeometry(0.011, 6),
          dark,
          s * 0.166,
          Math.sin(a) * 0.15,
          Math.cos(a) * 0.15,
        ).rotation.y = (s * Math.PI) / 2;
      }
      batch(t);
      wheels.push(w);
    }
  const interior = [steering, ...wheels.flatMap((w) => w.children.slice(1))];
  function detail(distance) {
    for (let obj of interior) obj.visible = distance < 24;
    for (let w of wheels) w.visible = distance < 125;
  }
  return {
    detail,
    lighting,
    root,
    shell: p,
    wheels,
    red,
    shift,
    paint,
    glass,
    steering,
  };
}
