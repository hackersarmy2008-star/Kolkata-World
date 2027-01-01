import * as T from "three";

// Opt-in only. Clip the Rapier wireframe to the immediate driving area.
export function diagnostics(d, map, scene, renderer) {
  const view = new DataView(new ArrayBuffer(8));
  function id(c) {
    view.setFloat64(0, c.handle);
    return view.getBigUint64(0).toString(16);
  }
  const panel = document.createElement("pre");
  panel.id = "telemetry";
  panel.hidden = true;
  document.body.append(panel);
  const lines = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  lines.frustumCulled = false;
  lines.renderOrder = 999;
  lines.visible = false;
  scene.add(lines);
  let last = 0,
    frames = 0,
    previous = performance.now();
  return (o, p) => {
    panel.hidden = !o.debug;
    lines.visible = o.debug === 2;
    if (!o.debug) {
      previous = performance.now();
      frames = 0;
      return;
    }
    const now = performance.now();
    frames++;
    if (now - last < 180) return;
    const ms = (now - previous) / frames;
    previous = last = now;
    frames = 0;
    const vertices = [],
      colors = [],
      contacts = new Set();
    const segment = (a, b, c) => {
      vertices.push(a.x, a.y, a.z, b.x, b.y, b.z);
      colors.push(...c, ...c);
    };
    if (lines.visible) {
      const data = d.world.debugRender();
      const v = data.vertices;
      for (let i = 0; i < v.length; i += 6) {
        if (
          Math.abs(v[i] - p.x) > 22 ||
          Math.abs(v[i + 2] - p.z) > 22 ||
          Math.abs(v[i + 1] - p.y) > 9
        )
          continue;
        vertices.push(...v.subarray(i, i + 6));
        colors.push(0.09, 0.85, 0.73, 0.09, 0.85, 0.73);
      }
      for (const w of d.wheels) {
        if (!w.anchor) continue;
        const b = new T.Vector3().copy(w.contact);
        segment(w.anchor, b, [1, 0.84, 0]);
        for (const axis of ["x", "z"]) {
          const a = b.clone(),
            c = b.clone();
          a[axis] -= 0.16;
          c[axis] += 0.16;
          segment(a, c, [1, 0.32, 0.06]);
        }
      }
    }
    const body = d.body.collider(0);
    d.world.contactPairsWith(body, (c) =>
      d.world.contactPair(body, c, (m, flipped) => {
        if (!m.numContacts()) return;
        const name = c.userData?.surface || "vehicle";
        contacts.add(name + " #" + id(c) + " " + (c.userData?.tile || ""));
        const n = m.normal();
        for (let i = 0; i < m.numSolverContacts(); i++) {
          const a = m.solverContactPoint(i);
          if (a)
            segment(
              a,
              new T.Vector3().copy(a).addScaledVector(n, flipped ? 1 : -1),
              [1, 0.02, 0.18],
            );
        }
      }),
    );
    if (lines.visible) {
      lines.geometry.dispose();
      lines.geometry = new T.BufferGeometry();
      lines.geometry.setAttribute(
        "position",
        new T.Float32BufferAttribute(vertices, 3),
      );
      lines.geometry.setAttribute(
        "color",
        new T.Float32BufferAttribute(colors, 3),
      );
    }
    const ground = map.heightAt(p.x, p.z),
      road = d.deck(p.x, p.z, p.y - 0.56);
    const r = renderer.info.render,
      canvas = renderer.domElement;
    panel.textContent = [
      canvas.width +
        " × " +
        canvas.height +
        "  DPR " +
        renderer.getPixelRatio().toFixed(2) +
        "  " +
        (1000 / ms).toFixed(1) +
        " FPS",
      ms.toFixed(1) + " ms · " + r.calls + " calls · " + r.triangles + " tris",
      Object.entries(d.cost ?? {})
        .map(([k, v]) => k + " " + (v ?? 0).toFixed(1))
        .join(" ") + " ms",
      (d.stalled ? "STALLED " : "") +
        (d.wheels[0]?.surface ?? "") +
        " depth " +
        map.getWaterDepth(p.x, p.z).toFixed(2) +
        " m",
      "XYZ " +
        p
          .toArray()
          .map((x) => x.toFixed(1))
          .join(" ") +
        "   " +
        map.loaded.size +
        " tiles",
      "Ground " +
        ground.toFixed(2) +
        "  deck " +
        (road?.toFixed(2) ?? "—") +
        "  Δ " +
        (road == null ? "—" : (road - ground).toFixed(2)),
      "Support " +
        d.floor(p.x, p.z, p.y - 0.56).toFixed(2) +
        "  chassis #" +
        id(body),
      !d.ready()
        ? "STREAM HOLD"
        : contacts.size
          ? "Contact " + [...contacts].join(", ")
          : "No chassis contact",
    ].join("\n");
  };
}
