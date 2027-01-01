// Original procedural figures. Each coloured part becomes one instanced draw.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
export function walker(i, detail = false) {
  const n = detail ? 11 : 7;
  let parts = [];
  function add(g, c, x, y, z, rot = 0) {
    g.rotateZ(rot);
    g.translate(x, y, z);
    const geo = g.toNonIndexed();
    geo.deleteAttribute("uv");
    const rgb = new T.Color(c),
      v = [];
    for (let k = 0; k < geo.attributes.position.count; k++)
      v.push(rgb.r, rgb.g, rgb.b);
    geo.setAttribute("color", new T.Float32BufferAttribute(v, 3));
    parts.push(geo);
  }
  const oval = (x, y, z, a, b, c, color) =>
    add(
      new T.SphereGeometry(1, n, detail ? 8 : 5).scale(a, b, c),
      color,
      x,
      y,
      z,
    );
  const taper = (x, y, z, top, bottom, height, c, d = 0.8, rot = 0) =>
    add(
      new T.CylinderGeometry(top, bottom, height, n).scale(1, 1, d),
      c,
      x,
      y,
      z,
      rot,
    );
  function finish() {
    const m = new T.Mesh(
      mergeGeometries(parts),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 }),
    );
    parts = [];
    return m;
  }
  const skin = [0x965537, 0xb87952, 0x804834, 0xc88a65, 0x925037][i],
    hair = 0x241d1b;
  const fabric = [0xc56b38, 0x963746, 0x22706e, 0xe4d6b9, 0x3d5474][i],
    trouser = [0x41372e, 0x672338, 0xdbc199, 0x273542, 0x766451][i];
  taper(0, 1.19, 0, 0.197, 0.145, 0.38, fabric, 0.68);
  taper(0, 0.92, 0, 0.15, 0.18, 0.2, fabric);
  if (i === 1 || i === 2) {
    taper(0, 0.745, 0, 0.17, 0.212, 0.29, fabric);
    taper(0, 0.613, 0, 0.21, 0.213, 0.027, 0xdab071);
    taper(0.025, 1.16, 0.117, 0.047, 0.057, 0.53, trouser, 0.27, 0.52);
  }
  taper(0, 1.41, 0, 0.067, 0.076, 0.14, skin);
  oval(0, 1.554, 0.012, 0.109, 0.146, 0.112, skin);
  oval(0, 1.625, -0.01, 0.119, 0.096, 0.123, hair);
  if (i === 1 || i === 2) oval(0, 1.52, -0.087, 0.107, 0.167, 0.066, hair);
  if (i === 1) oval(0, 1.59, -0.159, 0.072, 0.072, 0.075, hair);
  if (i === 4) oval(0, 1.47, 0.048, 0.091, 0.067, 0.082, hair);
  if (detail) {
    oval(0, 1.54, 0.119, 0.017, 0.029, 0.018, skin);
    for (const s of [-1, 1])
      oval(s * 0.045, 1.57, 0.114, 0.018, 0.008, 0.007, hair);
  }
  const body = finish();
  taper(0, -0.2, 0, 0.089, 0.064, 0.4, trouser, 0.98);
  taper(0, -0.575, -0.009, 0.067, 0.043, 0.38, trouser, 0.97);
  oval(0, -0.78, 0.04, 0.061, 0.05, 0.126, 0x221f1c);
  const leg = finish();
  taper(0, -0.12, 0, 0.073, 0.057, 0.25, fabric, 1);
  taper(0, -0.31, 0, 0.051, 0.043, 0.18, skin, 1);
  taper(0, -0.49, 0.034, 0.045, 0.032, 0.22, skin, 1);
  oval(0, -0.62, 0.05, 0.04, 0.074, 0.044, skin);
  return { body, leg, arm: finish() };
}
