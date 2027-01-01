import { terrain, streets } from "./india.js";
import { sample, biome, scenic } from "./surfaces.js";
import * as T from "three";
import { mat, mesh, batch } from "./car";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
export { scenic };
export const roads = [-800, -640, -480, -320, -160, 0, 160, 320, 480, 640, 800];
export const route = [
  [-8, -89],
  [-8, -324],
  [154, -324],
  [484, -324],
  [484, -181],
  [484, 164],
  [336, 164],
  [-8, 164],
  [-8, 60],
];
export function city(scene, d) {
  let seed = 125,
    rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const basic = (c) => new T.MeshBasicMaterial({ color: c });
  function texture(w, h, draw) {
    let cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    draw(cv.getContext("2d"));
    let t = new T.CanvasTexture(cv);
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  let asphalt = mat(0xffffff, 0.75, 0);
  asphalt.map = texture(512, 512, (c) => {
    c.fillStyle = "#3c3c42";
    c.fillRect(0, 0, 512, 512);
    for (let j = 0; j < 115000; j++) {
      c.fillStyle = rand() < 0.5 ? "#09071c22" : "#e9dbd716";
      c.fillRect(rand() * 512, rand() * 512, 1, 1);
    }
    for (let j = 0; j < 650; j++) {
      c.fillStyle = "#09081709";
      c.fillRect(rand() * 512, rand() * 512, 2, rand() * 170);
    }
    c.strokeStyle = "#130e1490";
    c.lineWidth = 1.1;
    for (let j = 0; j < 5; j++) {
      let x = 24 + j * 107,
        y = (j * 132) % 490;
      c.beginPath();
      c.moveTo(x, y);
      for (let i = 0; i < 13; i++) {
        x += Math.sin(j * 77 + i * 8) * 8 + 1;
        y += Math.cos(j + i * 2) * 3 + 3;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
  asphalt.map.repeat.set(2, 14);
  let channel = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < channel.length; i += 4) {
    let n = Math.random();
    channel.set(
      [128 + Math.random() * 28 - 14, 128 + n * 24 - 12, 250, 255],
      i,
    );
  }
  const normals = new T.DataTexture(channel, 256, 256);
  normals.wrapS = normals.wrapT = T.RepeatWrapping;
  normals.repeat.set(6, 36);
  normals.needsUpdate = true;
  asphalt.normalMap = normals;
  asphalt.roughnessMap = normals;
  asphalt.roughness = 1.8;

  const stripe = new T.PlaneGeometry().rotateX(-Math.PI / 2);
  let cube = new T.BoxGeometry(),
    groups = new Map();
  function add(m, x, y, z, w, h, l, g = cube, rot = 0) {
    if ((m === white || m === yellow) && h < 0.03) {
      g = stripe;
      y = 0.021;
    }
    let cell =
      g === cube || g === stripe || g.parameters?.radialSegments === 12
        ? 4000
        : 180;
    let id =
      m.id +
      "_" +
      g.id +
      "_" +
      Math.round(x / cell) +
      "_" +
      Math.round(z / cell);
    if (!groups.has(id)) groups.set(id, { m, g, ms: [] });
    groups.get(id).ms.push(
      new T.Matrix4()
        .makeRotationY(rot)
        .scale(new T.Vector3(w, h, l))
        .setPosition(x, y, z),
    );
  }
  let white = mat(0xe4e1cd),
    yellow = mat(0xffae21),
    stone = mat(0xaeaaa1),
    pole = mat(0x282e39),
    lit = basic(0xffedba),
    water = mat(0x3285a3, 0.14);
  terrain(scene, d);
  d.terrain = true;
  for (let s of [-1, 1]) {
    d.block(891 * s, 0, 2, 1800);
    d.block(0, 891 * s, 1800, 2);
    add(stone, s * 891, 0.4, 0, 1, 1, 1782);
    add(stone, 0, 0.4, s * 891, 1782, 1, 1);
  }
  for (let road of roads)
    for (let axis of [0, 1]) {
      let place = (m, x, y, z, w, h, l) =>
        axis
          ? add(m, z, y, road + x, l, h, w)
          : add(m, road + x, y, z, w, h, l);
      for (let tile = -800; tile <= 800; tile += 160) {
        add(
          asphalt,
          axis ? tile : road,
          -0.05 + axis * 0.001,
          axis ? road : tile,
          24,
          0.1,
          160,
          cube,
          (axis * Math.PI) / 2,
        );
      }
      for (let s of [-1, 1]) {
        for (let j = -880; j < 890; j += 160) {
          place(yellow, s * 0.145, 0.009, j, 0.096, 0.009, 136);
          place(white, s * 10.99, 0.012, j, 0.155, 0.009, 136);
          for (let k = -60; k <= 60; k += 10)
            place(white, s * 5.55, 0.012, j + k, 0.14, 0.009, 4);
          if (Math.abs(j) < 400 && Math.abs(road) < 400) {
            place(stone, s * 13.43, 0.074, j, 2.86, 0.15, 136);
            for (let k of [-60, 0, 60]) {
              place(pole, s * 12.48, 4.8, j + k, 0.137, 9.6, 0.137);
              place(pole, s * 11.06, 9.6, j + k, 3, 0.116, 0.164);
              place(lit, s * 9.91, 9.51, j + k, 1.09, 0.106, 0.36);
            }
            for (let k = -4; k <= 4; k++)
              place(
                white,
                s * (5.8 + k * 1.17),
                0.014,
                j - 66,
                0.63,
                0.01,
                3.1,
              );
          }
        }
      }
    }
  // Sweep the south highway along a smooth curve, with independent shoulder and lane strips.
  function strip(offset, width, y, m) {
    let pts = [],
      idx = [],
      uv = [];
    for (let i = 0; i <= 400; i++) {
      let x = i * 4 - 800;
      for (let s of [-1, 1]) {
        pts.push(x, y, scenic(x) + offset + (s * width) / 2);
        uv.push(i / 3, (s + 1) / 2);
      }
      let n = i * 2;
      if (i) idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
    let g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    mesh(scene, g, m).castShadow = false;
  }
  let paving = asphalt.clone();
  paving.map = asphalt.map.clone();
  paving.map.repeat.set(1, 2);
  strip(0, 29, 0.024, paving);
  for (let s of [-1, 1]) {
    strip(s * 0.19, 0.18, 0.03, yellow);
    strip(s * 13, 0.22, 0.03, white);
    strip(s * 6.4, 0.106, 0.03, white);
  }
  let panels = [0x526778, 0x808b93, 0x454e62, 0x6989a1].map((col) => {
    let m = mat(col, 0.31, 0.37);
    m.map = texture(256, 512, (c) => {
      c.fillStyle = "#363a4b";
      c.fillRect(0, 0, 256, 512);
      for (let y = 0; y < 512; y += 32)
        for (let x = 0; x < 256; x += 16) {
          c.fillStyle = ["#95b5ca", "#bfd4e7", "#91adc1", "#ffdeac", "#d1e0ec"][
            Math.floor(rand() * 5)
          ];
          c.fillRect(x, y, 15, 26);
        }
    });
    return m;
  });
  let pine = new T.ConeGeometry(1, 1, 8),
    leaf = mat(0x284b32),
    olive = mat(0x49632e),
    bark = mat(0x5b4030),
    trunk = new T.CylinderGeometry(0.61, 1, 1, 7);
  let fronds = [];
  for (let j = 0; j < 13; j++) {
    let g = new T.PlaneGeometry(1, 1, 2, 7),
      a = g.attributes.position;
    for (let k = 0; k < a.count; k++) {
      let t = a.getY(k) + 0.5,
        x = a.getX(k) * Math.sin(Math.PI * t);
      a.setXYZ(
        k,
        x,
        Math.sin(t * 2.7) * 1.19 - t * t * (j % 3) + Math.abs(x) * 0.46,
        t * (3.3 + (j % 4) * 0.56),
      );
    }
    g.rotateY(j * 2.4);
    g.computeVertexNormals();
    fronds.push(g);
  }
  let crown = mergeGeometries(fronds);
  olive.side = T.DoubleSide;
  const shops = ["MASALA", "SAGAR", "MITHAI", "BAY  01"].map((name, i) => {
    let m = mat(0xffffff, 0.26, 0.45);
    m.map = texture(512, 64, (c) => {
      c.fillStyle = ["#152739", "#302638", "#17212c", "#2a3342"][i];
      c.fillRect(0, 0, 512, 64);
      for (let j = 0; j < 512; j += 32) {
        c.fillStyle = j % 96 ? "#405061" : "#536371";
        c.fillRect(j, 22, 29, 40);
      }
      c.fillStyle = ["#ff7350", "#60fce0", "#f1de9e", "#c3edff"][i];
      c.fillRect(0, 18, 512, 2);
      c.font = "bold italic 16px sans-serif";
      for (let x = 9; x < 512; x += 128) c.fillText(name, x, 15);
    });
    return m;
  });
  for (let x = -880; x < 900; x += 160)
    for (let z = -880; z < 900; z += 160) {
      if (z === -560) {
        add(water, x, -0.023, z, 136, 0.014, 160);
        d.block(x, z, 135, 159, 1);
        for (let s of [-1, 1]) {
          add(stone, x + 67.9 * s, 0.39, z, 0.42, 0.83, 160);
          add(stone, x + 67.9 * s, 4, z, 1, 8, 1);
        }
        continue;
      }
      if (Math.abs(x) < 400 && Math.abs(z) < 400) {
        add(stone, x, 0, z, 131, 0.07, 131);
        for (let ax of [-43, 0, 43])
          for (let az of [-43, 0, 43]) {
            let X = x + ax,
              Z = z + az,
              h = 9 + rand() ** 2 * 97,
              w = 26 + rand() * 13,
              l = 26 + rand() * 13;
            if (x < 0 && x > -160 && z > 0) h *= 0.32;
            let m = panels[Math.floor(rand() * 4)];
            add(m, X, h / 2, Z, w, h, l);
            d.block(X, Z, w, l, h);
            add(stone, X, h, Z, w + 1, 1, l + 1);
            add(pole, X, h + 1, Z, w * 0.6, 3, l * 0.55);
            for (let y = 4; y < h; y += 12)
              add(stone, X, y, Z, w + 0.56, 0.52, l + 0.56);
            for (let s of [-1, 1])
              add(stone, X + s * w * 0.48, h / 2, Z, 1, h, l + 0.45);
            add(
              shops[Math.abs(ax + az + x + z) % 4],
              X,
              2,
              Z,
              w + 0.8,
              4,
              l + 0.8,
            );
          }
        for (let s of [-1, 1])
          for (let j = -55; j < 60; j += 22) {
            let X = x + s * 65.77,
              Z = z + j,
              h = 7 + rand() * 7;
            add(bark, X, h / 2, Z, 0.218, h, 0.218, trunk);
            add(olive, X, h, Z, 1, 1, 1, crown, h);
          }
      } else {
        for (let j = 0; j < 39; j++) {
          let X = x + rand() * 123 - 61,
            Z = z + rand() * 123 - 61,
            h = 4 + 10 * rand();
          if (
            (x === 400 && z === -400) ||
            Math.abs(Z - scenic(X)) < 20 ||
            biome(X, Z) === "sand"
          )
            continue;
          let base = sample(X, Z);
          add(bark, X, base + h * 0.24, Z, 0.28, h * 0.48, 0.28, trunk);
          add(leaf, X, base + h * 0.59, Z, h * 0.22, h * 0.86, h * 0.22, pine);
          add(
            olive,
            X,
            base + h * 0.79,
            Z,
            h * 0.164,
            h * 0.65,
            h * 0.164,
            pine,
          );
        }
      }
    }
  // Container depot between the eastern distributor and the waterfront.
  const containers = [
    mat(0x9d3c2d),
    mat(0x286566),
    mat(0x32538a),
    mat(0xb37f31),
  ];
  for (let x = 355; x < 460; x += 21)
    for (let z = -427; z < -365; z += 12) {
      const stack = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < stack; i++) {
        add(
          containers[Math.floor(rand() * 4)],
          x,
          i * 2.6 + 1.3,
          z,
          12,
          2.56,
          3,
        );
        for (let k of [-5.9, 5.9])
          add(pole, x + k, i * 2.6 + 1.3, z, 0.16, 2.6, 3.1);
      }
      d.block(x, z, 12, 3, stack * 2.6);
    }
  for (let x of [372, 441]) {
    add(yellow, x, 14, -448, 1.7, 28, 1.7);
    add(yellow, x, 27, -470, 2, 1.5, 62);
    add(pole, x, 20, -496, 0.12, 14, 0.12);
    d.block(x, -448, 1.7, 1.7, 28);
  }
  let mountain = new T.ConeGeometry(1, 1, 12, 6),
    pos = mountain.attributes.position;
  for (let i = 0; i < pos.count; i++)
    if (pos.getY(i) < 0.49) {
      pos.setY(i, pos.getY(i) + rand() * 0.19);
    }
  mountain.computeVertexNormals();
  let rock = mat(0x696879),
    ice = mat(0xdde6ec);
  rock.flatShading = true;
  for (let j = 0; j < 70; j++) {
    let a = j * 0.09;
    add(
      Math.cos(a) < -0.5 ? ice : rock,
      Math.sin(a) * 1330,
      0,
      Math.cos(a) * 1330,
      361,
      260 + rand() * 630,
      345,
      mountain,
      a,
    );
  }
  let flag = basic(0xffffff);
  flag.map = texture(128, 256, (c) => {
    c.fillStyle = "#08213a";
    c.fillRect(0, 0, 128, 256);
    c.fillStyle = "#30edc9";
    c.font = "italic bold 80px sans-serif";
    c.fillText("///", 22, 84);
    c.rotate(-Math.PI / 2);
    c.fillStyle = "white";
    c.font = "italic bold 30px sans-serif";
    c.fillText("VELOCITY", -246, 77, 150);
  });
  for (let z of [27, -32, -127, 194]) {
    for (let s of [-1, 1]) {
      add(pole, s * 12.3, 3.75, z, 0.21, 7.5, 0.21);
      add(pole, s * 9.9, 7.47, z, 5, 0.14, 0.18);
      add(flag, s * 10.95, 5.56, z, 2.22, 3.8, 0.14);
    }
  }
  // Cable stayed bridge over the northern bay.
  const stays = new T.Group();
  for (let x of [-160, 0, 160]) {
    for (let s of [-1, 1]) {
      add(stone, x + s * 12.3, 19, -560, 1.4, 38, 2.6);
      for (let j = -6; j <= 6; j++)
        if (j) {
          const l = Math.hypot(35, j * 12);
          let cable = mesh(
            stays,
            new T.CylinderGeometry(0.067, 0.067, l, 5),
            white,
            x + s * 12.3,
            18,
            -560 + j * 6,
          );
          cable.rotation.x = -Math.atan2(j * 12, 35);
        }
    }
    add(stone, x, 34, -560, 26, 2, 2.6);
  }
  batch(stays);
  scene.add(stays);
  let lods = [];
  let distantCrown = mergeGeometries(fronds.slice(0, 5));
  for (let { m, g, ms } of groups.values()) {
    let o = new T.InstancedMesh(g, m, ms.length);
    ms.forEach((a, j) => o.setMatrixAt(j, a));
    o.castShadow = [bark, olive, leaf, ...panels].includes(m);
    o.receiveShadow = true;
    scene.add(o);
    if (
      (g !== cube && g !== stripe && g !== mountain) ||
      m === pole ||
      m === lit
    ) {
      o.computeBoundingSphere();
      lods.push(o);
    }
  }
  const traffic = streets(scene, d);
  function lod(p, q, density) {
    for (let o of lods) {
      let range =
        o.boundingSphere.center.distanceTo(p) - o.boundingSphere.radius;
      o.visible = range < 165 + q * 100;
      if (o.geometry !== cube)
        o.count = Math.ceil((o.instanceMatrix.count * density) / 3);
      if (o.geometry === crown || o.geometry === distantCrown)
        o.geometry = range < 35 + q * 65 ? crown : distantCrown;
    }
  }
  return { traffic, asphalt, paving, panels, lod, lit };
}
