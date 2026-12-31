import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import { cars } from "./drive.js";
import { build } from "./car.js";
export function convoy(scene, o, world) {
  const room = new URLSearchParams(location.search).get("room");
  const peers = new Map(),
    net = {
      peers,
      update,
      room,
      dispose() {
        ws?.close();
        for (const m of peers.values()) remove(m);
        peers.clear();
      },
    };
  let ws,
    last = -1;
  if (room) {
    ws = new WebSocket(
      (location.protocol === "https:" ? "wss://" : "ws://") +
        location.host +
        "/convoy?room=" +
        encodeURIComponent(room),
    );
    ws.onclose = () => {
      net.packet = null;
      document.querySelector("#online").textContent = "OFFLINE · SOLO";
      for (const m of peers.values()) remove(m);
      peers.clear();
    };
    ws.onmessage = (e) => {
      let data = JSON.parse(e.data);
      if (data.id) {
        net.id = data.id;
        return;
      }
      net.packet = data;
      net.received = performance.now();
      if (net.id !== data.host) {
        o.weather = data.weather;
        o.time = data.sky;
      }
      document.querySelector("#online").textContent =
        room +
        " · " +
        data.peers.length +
        "/8 " +
        (net.id === data.host ? "HOST" : "");
      for (let [id, m] of peers)
        if (!data.peers.some(([uid]) => uid === id)) {
          remove(m);
          peers.delete(id);
        }
      for (let [id, s] of data.peers) {
        if (!s || id === net.id) continue;
        let m = peers.get(id);
        if (m?.index !== s[0]) {
          if (m) remove(m);
          m = build(s[0]);
          scene.add(m.root);
          m.index = s[0];
          peers.set(id, m);
          m.root.position.fromArray(s, 1);
        }
        m.state = s;
      }
    };
  }
  function remove(m) {
    if (m.proxy) world.removeRigidBody(m.proxy);
    scene.remove(m.root);
    m.root.traverse((x) => {
      x.geometry?.dispose();
      x.material?.map?.dispose();
      x.material?.dispose();
    });
  }
  function update(t, d, k, lights, clock) {
    if (ws?.readyState !== 1) return;
    const p = d.body.translation(),
      q = d.body.rotation(),
      v = d.body.linvel();
    if (clock - last >= 0.05) {
      last = clock;
      const state = [
        o.car,
        p.x,
        p.y,
        p.z,
        q.x,
        q.y,
        q.z,
        q.w,
        v.x,
        v.y,
        v.z,
        d.steer,
        d.spin,
        +!!(k.brake || k.hand),
        +lights,
        d.slip,
        d.gear,
        o.indicator,
        +!!k.hand,
        +!!o.horn,
        d.wheels[0].y,
        d.wheels[2].y,
      ].map((n) => +n.toFixed(4));
      ws.send(
        JSON.stringify({
          state,
          weather: o.weather,
          sky: o.time,
          density: o.traffic,
        }),
      );
    }
    for (const m of peers.values()) {
      const s = m.state,
        goal = new T.Vector3()
          .fromArray(s, 1)
          .addScaledVector(
            new T.Vector3().fromArray(s, 8),
            Math.min(0.12, (performance.now() - net.received) / 1000),
          );
      const blend =
        m.root.position.distanceTo(goal) > 20 ? 1 : 1 - Math.exp(-16 * t);
      m.root.position.lerp(goal, blend);
      const distance = m.root.position.distanceTo(p);
      m.root.visible = distance > 2.3 && distance < o.range;
      m.detail(distance);
      m.steering.rotation.z = s[11] * 3.1;
      m.root.quaternion.slerp(
        new T.Quaternion().fromArray(s, 4).normalize(),
        blend,
      );
      // A shared spawn is ghosted until the two cars have separated.
      // Never sweep a kinematic body through the city during a respawn.
      if (blend === 1 || distance > 95 || !net.packet.contact) {
        if (m.proxy) world.removeRigidBody(m.proxy);
        m.proxy = null;
      } else if (!m.proxy && distance > 6) {
        const [, , , , l, w] = cars[m.index];
        m.proxy = world.createRigidBody(
          R.RigidBodyDesc.kinematicPositionBased(),
        );
        m.proxy.setTranslation(m.root.position, true);
        m.proxy.setRotation(m.root.quaternion, true);
        world.createCollider(
          R.ColliderDesc.roundCuboid(w * 0.46, 0.27, l * 0.46, 0.08),
          m.proxy,
        );
      } else if (m.proxy) {
        m.proxy.setNextKinematicTranslation(m.root.position);
        m.proxy.setNextKinematicRotation(m.root.quaternion);
      }
      m.wheels.forEach((w, i) => {
        w.rotation.y = i < 2 ? s[11] : 0;
        w.children[0].rotation.x = s[12];
        w.position.y = s[i < 2 ? 20 : 21];
      });
      m.red.emissiveIntensity = s[13] ? 8 : 1;
      m.lighting(s[14], s[16] < 0, s[17], clock);
    }
  }
  return net;
}
