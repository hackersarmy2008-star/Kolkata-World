import { diagnostics } from "./diagnostics.js";
import { convoy } from "./convoy.js";
import { effects } from "./climate.js";
import { KolkataWorld, presets } from "../src/world/KolkataWorld.js";
import { attachStaticMap } from "../src/world/Collision.js";
import { bindRoad } from "./contact.js";
import { streetsGraph } from "./navigation.js";
import { population } from "./population.js";
import { optics } from "./optics";
import * as T from "three";
import R from "@dimforge/rapier3d-compat";

import { simulation, dt, clamp } from "./drive";
import { route, navigation } from "./gps.js";
import { mesh, build } from "./car";
import { $, keys, options as o, paused, controls, hud } from "./ui";
import { sound } from "./audio";
const V = T.Vector3;
function fail(e) {
  $("#load").style.display = "grid";
  $("#load").textContent = "Unable to run • " + e.message;
  console.error(e);
}
window.addEventListener("error", (e) => fail(e.error || e));
async function boot() {
  let d = await simulation(true),
    renderer = new T.WebGLRenderer({
      antialias: !!o.aa,
      powerPreference: "high-performance",
    });
  renderer.info.autoReset = false;
  document.body.append(renderer.domElement);
  renderer.domElement.onwebglcontextlost = (e) => {
    e.preventDefault();
    fail(Error("Graphics context lost. Reload to restart."));
  };
  renderer.domElement.onwebglcontextrestored = () => location.reload();
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(60, 1, 0.041, 2100);
  const map = new KolkataWorld({
    scene,
    renderer,
    camera,
    quality: presets[o.quality],
    coreOnly: import.meta.env.VITE_CORE_ONLY === "1",
  });
  $("#load").textContent = "KOLKATA  /  MAPPING STREETS";
  await map.init();
  const physics = attachStaticMap(map, R, d.world);
  bindRoad(d, map);
  const debug = diagnostics(d, map, scene, renderer);
  const graph = streetsGraph(
    map.network,
    map.surface,
    new Set(map.corrections.blocked),
  );
  const traffic = population(scene, d, map, graph);
  const post = optics(renderer, camera);
  navigation.connect(map, graph);
  const sun = map.sun;
  const net = convoy(scene, o, d.world),
    fx = effects(scene, glowTexture()),
    climate = fx.climate;
  const probeTarget = new T.WebGLCubeRenderTarget(64, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const probe = new T.CubeCamera(0.4, 240, probeTarget);
  let refresh = -1;
  let stopped = false;
  window.addEventListener("pagehide", (e) => {
    if (e.persisted || stopped) return;
    stopped = true;
    net.dispose();
    traffic.dispose();
    physics.dispose();
    map.dispose();
    d.world.free();
    renderer.dispose();
  });
  let car,
    index,
    elapsed,
    finished,
    time = 0,
    accum = 0,
    modeAge = 0,
    prevSpeed = 0;
  const follow = new V(),
    velocity = new V(),
    aim = new V(),
    direction = new V();
  let blob = mesh(
    scene,
    new T.PlaneGeometry(3.5, 6),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 v;void main(){gl_FragColor=vec4(0.,0.,.015,.82*(1.-smoothstep(.44,1.,length((v-.5)*2.))));}",
    }),
  );
  blob.rotation.order = "YXZ";
  blob.rotation.x = -Math.PI / 2;
  blob.castShadow = false;
  function glowTexture() {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const context = cv.getContext("2d"),
      gradient = context.createRadialGradient(64, 64, 1, 64, 64, 64);
    gradient.addColorStop(0, "white");
    gradient.addColorStop(0.28, "#ffffff65");
    gradient.addColorStop(1, "#ffffff00");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(cv);
  }
  const glow = glowTexture();
  const lamps = [-1, 1].map((s) => {
    let sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        color: 0xff1806,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    sprite.position.set(s * 0.61, 0.67, 2.428);
    sprite.scale.set(0.94, 0.57, 1);
    return sprite;
  });
  let headlights = [-1, 1].map((s) => {
    let l = new T.SpotLight(0xfff4de, 780, 92, 0.46, 0.6, 1.25);
    l.position.set(s * 0.69, 0, -2.42);
    l.target.position.set(s * 2, -1.9, -24);
    return l;
  });
  let ring = new T.Group();
  scene.add(ring);
  for (let x of [-8, 8])
    mesh(
      ring,
      new T.CylinderGeometry(0.13, 0.13, 6, 8),
      new T.MeshBasicMaterial({ color: 0x2affcb }),
      x,
      3,
      0,
    );
  let spawning = true;
  function reset() {
    if (car) {
      lamps.forEach((l) => l.removeFromParent());
      scene.remove(car.root);
      car.root.traverse((m) => {
        m.geometry?.dispose();
        m.material?.map?.dispose();
        m.material?.dispose();
      });
    }
    const spawn = map.spawns[o.spawn] ?? map.spawns[0];
    d.reset(o.car, spawn.x, spawn.z, spawn.heading, spawn.y);
    map.update(0, spawn);
    spawning = true;
    navigation.guide(spawn, o.destination);
    $("#load").style.display = "grid";
    $("#load").textContent = "LOADING  /  " + spawn.label.toUpperCase();
    accum = 0;
    if (o.cam === 5) free.copy(d.body.translation());
    refresh = -1;
    car = build(o.car);
    scene.add(car.root);
    car.shell.add(...lamps);
    headlights.forEach((l) => car.root.add(l, l.target));
    index = elapsed = accum = prevSpeed = 0;
    finished = false;
    velocity.setScalar(0);
    modeAge = 0;
    direction.set(spawn.direction[0], 0, spawn.direction[1]);
    follow
      .set(spawn.x, spawn.y + 2.45, spawn.z)
      .addScaledVector(direction, -6.35);
    aim.set(spawn.x, spawn.y + 1, spawn.z).addScaledVector(direction, 5);
  }
  let scale = 1,
    windowTime = 0,
    frames = 0;
  let budget = 3,
    boom = Infinity,
    cpu = 0;
  function quality() {
    const level = Math.min(budget, o.baseQuality);
    map.textureTier = Math.min(o.textures, map.coreOnly ? 1 : 3, budget);
    map.radius = Math.min(
      budget + 1,
      [1, 2, o.baseQuality === 3 ? 4 : 3][o.distance],
    );
    map.setQuality(presets[level]);
    map.vegetation = o.vegetation;
    traffic.setScale([0.42, 0.65, 0.82, 1][budget]);
    renderer.setPixelRatio(
      [0.5, 0.65, 0.75, 0.85, 1, 1.25, 1.5, Math.min(2, devicePixelRatio)][
        o.resolution
      ] * (o.resolution <= 2 ? 1 : scale),
    );
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = o.shadows > 0 && budget > 0;
    for (let material of [map.materials.asphalt, map.materials.paving]) {
      const texture = material.map;
      texture.anisotropy = Math.min(
        renderer.capabilities.getMaxAnisotropy(),
        [2, 4, 8, 8][o.textures],
      );
      texture.minFilter = T.LinearMipmapLinearFilter;
      texture.needsUpdate = true;
    }
    const size = o.shadows === 2 && budget > 1 ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(size, size);
    }
    camera.far = o.range + 100;

    scene.fog.density = 0.002;

    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  const free = new V();
  reset();
  quality();
  window.onresize = quality;
  controls(
    reset,
    () => {
      budget = 3;
      scale = 1;
      quality();
    },
    () => {
      modeAge = 0;
      free.copy(d.body.translation());
    },
  );
  navigation.onRoute = () => {
    index = elapsed = 0;
    finished = false;
  };
  function particles(n, lines) {
    let g = new T.BufferGeometry(),
      a = new T.BufferAttribute(new Float32Array(n * (lines ? 6 : 3)), 3);
    g.setAttribute("position", a);
    let m = lines
      ? new T.LineSegments(
          g,
          new T.LineBasicMaterial({
            color: 0xd9eeff,
            transparent: true,
            opacity: 0.44,
          }),
        )
      : new T.Points(
          g,
          new T.PointsMaterial({
            color: 0xd5c8b7,
            map: glow,
            size: 0.62,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
          }),
        );
    m.frustumCulled = false;
    scene.add(m);
    return { a, m };
  }
  const rain = particles(850, true),
    snow = particles(480, false);
  snow.m.material.size = 0.123;
  snow.m.material.color.set(0xffffff);
  snow.m.material.opacity = 0.92;
  function precipitation(p) {
    for (const { a, m } of [rain, snow]) {
      let drops = m === rain.m,
        step = drops ? 2 : 1,
        count =
          Math.floor(
            (a.count * (drops ? climate.rain : climate.snow) * o.particles) /
              3 /
              step,
          ) * step;
      m.visible = count > 0;
      if (!count) continue;
      m.geometry.setDrawRange(0, count);
      m.position.copy(p);
      for (let j = 0; j < count; j += step) {
        const x = Math.sin(j * 513) * 15 + (drops ? 0 : Math.sin(time + j)),
          z = Math.sin(j * 33.91) * 16;
        let y = (j * 13.752 - time * (drops ? 24 : 2)) % 14;
        if (y < 0) y += 14;
        a.setXYZ(j, x, y, z);
        if (drops) a.setXYZ(j + 1, x + 0.036, y - 0.49, z);
      }
      a.needsUpdate = true;
    }
  }
  const street = new T.PointLight(0xffb450, 0, 32);
  scene.add(street);
  let lampClock = 0;
  function frame(t, draw = true) {
    const sim = o.photo ? 0 : t;
    time += sim;
    modeAge += t;
    const clock = net.packet?.clock ?? time;
    let phase = [0.31 + clock * 0.007, 0.28, -1.6, 1.56][o.time],
      day = clamp(Math.sin(phase) * 3 + 0.28, 0, 1);
    climate.tick(o.weather, sim, clock);
    const w = climate.cloud;
    const here = d.body.translation();
    map.setTimeOfDay(6 + (phase * 12) / Math.PI);
    map.setWeather(climate.rain > 0.12 ? "rain" : "clear");
    const cost = (d.cost ??= {});
    const start = performance.now();
    map.update(sim, here);
    cost.stream = performance.now() - start;
    map.assets.wet.value = climate.wet;
    map.materials.asphalt.normalScale.setScalar(
      o.relief * (0.32 + climate.wet * 0.24),
    );
    sun.intensity += climate.flash;
    scene.fog.density = Math.max(
      scene.fog.density,
      climate.fog,
      1.08 / o.range,
    );
    if (climate.dust > 0.02)
      scene.fog.color.lerp(new T.Color(0xb59774), climate.dust);
    // Reuse one point light at the closest actual fixture. Fixed world
    // positions avoid a floating pool of street light chasing the car.
    if (day > 0.98) street.intensity = 0;
    else if (time >= lampClock) {
      lampClock = time + 0.18;
      let nearest = null,
        dist = 34;
      for (const entry of map.loaded.values())
        for (const lamp of entry.detail.userData.lightPoints || []) {
          const r = lamp.distanceTo(here);
          if (r < dist) {
            nearest = lamp;
            dist = r;
          }
        }
      if (nearest) street.position.copy(nearest);
      street.intensity = nearest
        ? (1 - day) * 260 * Math.min(1, (34 - dist) / 12)
        : 0;
    }
    renderer.toneMappingExposure +=
      (1.08 + 0.34 * (1 - day) - renderer.toneMappingExposure) *
      (1 - Math.exp(-t * 2.3));
    const ready = d.ready();
    if (spawning) {
      if (!ready || d.deck(here.x, here.z, here.y - 0.56) == null) {
        if (map.failed.size) $("#load").textContent = "RETRYING  /  MAP DATA";
        return;
      }
      spawning = false;
      $("#load").style.display = "none";
    }
    if (!ready) accum = 0;
    if (ready) accum += sim;

    // Give LOW a fixed 90 Hz solver with bounded catch-up. Keep the same
    // steering time constant and integrate forces with the solver timestep.
    const step = o.baseQuality === 0 ? 1 / 90 : dt;
    const begin = performance.now();
    cost.traffic = 0;
    accum = Math.min(accum, step * (step === dt ? 12 : 9));
    while (accum >= step) {
      const aiStart = performance.now();
      traffic.step(step, d.body.translation(), o, net, day);
      cost.traffic += performance.now() - aiStart;
      d.step(o.cam === 5 ? { hand: true } : keys, climate.grip, step);
      accum -= step;
      if (index && !finished) elapsed += step;
    }
    cost.physics = performance.now() - begin - cost.traffic;
    let p = new V().copy(d.body.translation()),
      q = d.body.rotation(),
      f = new V(0, 0, -1).applyQuaternion(q);
    f.y = 0;
    f.normalize();
    let yaw = Math.atan2(-f.x, -f.z),
      speed = Math.abs(d.speed);
    if (
      d.submerged > 2.5 ||
      p.y < map.heightAt(p.x, p.z) - 1 ||
      !map.tiles.has(Math.floor(p.x / 250) + "_" + Math.floor(p.z / 250))
    ) {
      reset();
      return;
    }
    car.root.position.copy(p);
    car.root.quaternion.copy(q);
    car.wheels.forEach((m, j) => {
      m.position.y = d.wheels[j].y;
      m.scale.y = 1 - 0.025 * clamp(d.wheels[j].load / 6000, 0, 1);
      m.position.y -= 0.35 * (1 - m.scale.y);
      m.rotation.y = j < 2 ? d.steer : 0;
      m.children[0].rotation.x = d.wheels[j].spin;
    });
    lamps.forEach(
      (l) =>
        (l.material.opacity =
          keys.brake || keys.hand ? 1 : 0.14 + 0.48 * (1 - day)),
    );
    car.red.emissiveIntensity = keys.brake || keys.hand ? 9 : 1.5;
    const lights = o.lights === 1 || (o.lights === 0 && (day < 0.7 || w > 0.5));
    headlights.forEach((l) => (l.visible = lights));

    car.lighting(lights, d.gear < 0, o.indicator, clock);
    net.update(t, d, keys, lights, time);
    blob.position.set(p.x, 0.044 + d.floor(p.x, p.z, p.y - 0.56), p.z);
    blob.rotation.y = yaw;

    direction.lerp(f, 1 - Math.exp(-t * 7)).normalize();
    let pos = p.clone(),
      look = p.clone(),
      side = new V(-f.z, 0, f.x);
    let mode = o.photo ? 5 : o.cam;
    car.glass.visible = mode !== 3;
    car.detail(camera.position.distanceTo(p));
    car.steering.rotation.z = d.steer * 3.1;
    car.steering.visible = mode === 3;

    if (mode === 0 || mode === 1) {
      pos
        .addScaledVector(
          direction,
          mode
            ? -4.25
            : -[6, 7.6, 9, 11][o.chase] -
                speed * 0.017 -
                (camera.aspect < 1 ? 1.6 : 0),
        )
        .addScaledVector(side, clamp(-d.side * 0.08, -0.84, 0.84));
      pos.y += mode ? 1.22 : [1.6, 2.2, 2.8, 3.4][o.lift] + speed * 0.008;
      look.addScaledVector(f, mode ? 4 : 5.5);
      look.y += mode ? 0.35 : 0.46;
    } else if (mode === 5) {
      if (!o.photo) {
        const fw = (keys.gas ? 1 : 0) - (keys.brake ? 1 : 0),
          lr = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        free.x +=
          t * 12 * (Math.cos(o.azimuth) * lr - Math.sin(o.azimuth) * fw);
        free.z -=
          t * 12 * (Math.sin(o.azimuth) * lr + Math.cos(o.azimuth) * fw);
        free.y = Math.max(
          free.y,
          d.floor(free.x, free.z, free.y - 0.56) + 0.55,
        );
        pos.copy(free);
        look.copy(free);
      }
      pos.add(
        new V(
          Math.sin(o.azimuth) * Math.cos(o.tilt),
          Math.sin(o.tilt),
          Math.cos(o.azimuth) * Math.cos(o.tilt),
        ).multiplyScalar(o.zoom),
      );
      look.y += 0.26;
    } else if (mode === 4) {
      pos
        .addScaledVector(f, -5 * Math.cos(time * 0.38))
        .addScaledVector(side, 5.4 * Math.sin(time * 0.38));
      pos.y += 1.3 + 0.56 * Math.sin(time);
      look.y += 0.24;
    } else {
      pos
        .addScaledVector(f, mode === 2 ? 0.92 : 0.1 + car.shift)
        .addScaledVector(side, mode === 2 ? 0 : -0.37);
      pos.y += mode === 2 ? 0.56 : 1.098 * car.shell.scale.y - 0.56;
      look.copy(pos).addScaledVector(f, 7);
      look.y -= 0.4;
    }
    let k = mode === 2 || mode === 3 ? 37 : 17;
    if (modeAge < 0.4) k = 12;
    // Carry most of the vehicle displacement into the spring to limit high-speed lag.
    if (mode === 0 || mode === 1 || mode === 4)
      follow.addScaledVector(d.body.linvel(), t * (mode === 1 ? 0.96 : 0.81));
    let h = t / 8;
    for (let j = 0; j < 8; j++) {
      velocity
        .addScaledVector(pos.clone().sub(follow), h * k * k)
        .multiplyScalar(Math.exp(-2 * k * h));
      follow.addScaledVector(velocity, h);
    }
    if ((mode === 2 || mode === 3) && modeAge > 0.5) follow.copy(pos);
    aim.lerp(look, 1 - Math.exp(-t * (modeAge < 0.4 ? 9 : 26)));
    const origin = mode === 5 && !o.photo ? free : p;
    let ray = follow.clone().sub(origin),
      len = ray.length();
    let clear = len;
    if (len > 0.01 && mode !== 2 && mode !== 3) {
      ray.normalize();
      const hit = d.world.castRay(
        new R.Ray(origin, ray),
        len,
        true,
        undefined,
        undefined,
        undefined,
        d.body,
      );
      if (hit) clear = Math.max(0.14, hit.timeOfImpact - 0.28);
      // Raise the camera over a low obstruction instead of zooming into the rear window.
      if (clear < 3.8 && mode < 2) {
        const high = follow
          .clone()
          .addScaledVector(new V(0, 1, 0), 3.2)
          .sub(origin);
        const l = high.length();
        high.normalize();
        if (
          !d.world.castRay(
            new R.Ray(origin, high),
            l,
            true,
            undefined,
            undefined,
            undefined,
            d.body,
          )
        ) {
          clear = l;
          ray.copy(high);
        }
      }
      if (mode > 1 || modeAge < 0.04 || clear < boom) boom = clear;
      else boom += (clear - boom) * (1 - Math.exp(-t * 4));
      camera.position.copy(origin).addScaledVector(ray, boom);
    } else camera.position.copy(follow);
    camera.position.y +=
      Math.sin(time * 104) *
      Math.min(0.106, d.impact * 0.019 + Math.abs(prevSpeed - d.speed) * 0.012);
    prevSpeed = d.speed;
    camera.lookAt(aim);
    camera.fov +=
      ((mode === 3
        ? 78
        : mode === 4
          ? 49
          : 52 + 8 * o.fov + (camera.aspect < 1 ? 9 : 0)) +
        Math.min(14, speed * 0.28) -
        camera.fov) *
      (1 - Math.exp(-5 * t));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    navigation.update(p, index, clock);
    let [x, z] = route[index];
    if (
      navigation.valid &&
      !finished &&
      Math.abs(p.y - route[index][2]) < 3 &&
      Math.hypot(p.x - x, p.z - z) < 13
    ) {
      if (index === route.length - 1) finished = true;
      else index++;
      [x, z] = route[index];
    }
    ring.visible = !finished && navigation.valid;
    ring.position.set(x, route[index][2] ?? map.heightAt(x, z), z);
    ring.rotation.y = Math.atan2(x - p.x, z - p.z);
    const crowdStart = performance.now();
    let horn = traffic.render(p, clock, o, net);
    cost.crowd = performance.now() - crowdStart;
    cost.walk = traffic.stats.walkMs;
    for (const m of net.peers.values())
      if (m.state?.[19] && m.root.position.distanceTo(p) < 35)
        horn = m.root.position.x - p.x || 1;
    o.budget = budget;
    o.city = traffic.stats.vehicles;
    if (sim > 0) fx.tick(sim, p, d, o, clock, net.peers);
    precipitation(p);
    ring.visible = ring.visible && !o.photo;

    hud(
      d,
      p,
      yaw,
      index,
      elapsed,
      finished,
      new V(x, ring.position.y + 4, z).project(camera),
    );
    sound(d, keys.gas, o.mute || o.photo, climate, o, keys, horn);
    if (!ready) $("#road").textContent = "STREAMING  ·  HOLD";
    if (draw) {
      debug(o, p);
      const submit = performance.now();
      renderer.info.reset();
      if (budget > 1 && o.reflections === 2 && clock > refresh) {
        refresh = clock + 3;
        car.root.visible = false;
        let active = fx.mirror.visible;
        fx.mirror.visible = false;
        probe.position.copy(p);
        probe.position.y += 1;

        probe.update(renderer, scene);

        fx.mirror.visible = active;
        car.root.visible = true;
        car.paint.envMap = probeTarget.texture;
        car.paint.needsUpdate = true;
      } else if ((budget < 2 || o.reflections !== 2) && car.paint.envMap) {
        car.paint.envMap = null;
        car.paint.needsUpdate = true;
      }
      if (
        (o.photo || o.fxaa || budget > 0) &&
        (o.fxaa ||
          o.post ||
          o.ao ||
          o.focus ||
          o.blur ||
          o.vignette ||
          o.photo ||
          (climate.rain > 0.05 && o.cam === 3)) &&
        renderer.extensions.has("EXT_color_buffer_float")
      )
        post(scene, speed, climate.rain, clock, o, p);
      else renderer.render(scene, camera);
      cost.render = performance.now() - submit;
      if (o.capture) {
        o.capture = false;
        let a = document.createElement("a");
        a.download = "Velocity.png";
        a.href = renderer.domElement.toDataURL();
        a.click();
      }
    }
  }
  let last = performance.now();
  function loop(now) {
    if (stopped) return;
    const frameStart = performance.now();
    if (!paused()) frame(clamp((now - last) / 1000, 0, 0.1));
    cpu += (performance.now() - frameStart - cpu) * 0.07;
    if (o.adaptive && !paused()) {
      windowTime += Math.min((now - last) / 1000, 0.15);
      frames++;
      if (windowTime > 3) {
        let rate = frames / windowTime,
          next = clamp(
            scale + (rate < 26 ? -0.1 : rate > 52 ? 0.04 : 0),
            0.89,
            1,
          );
        const memory = performance.memory;
        const highHeap =
          memory && memory.usedJSHeapSize > memory.jsHeapSizeLimit * 0.72;
        if ((highHeap || cpu > 38 || rate < 24) && budget > 0) {
          budget--;
          quality();
        } else if (!highHeap && rate > 46 && cpu < 19 && budget < 3) {
          budget++;
          quality();
        }
        if (scale !== next) {
          scale = next;
          quality();
        }
        windowTime = frames = 0;
      }
    } else if (!o.adaptive && (scale !== 1 || budget !== 3)) {
      budget = 3;
      scale = 1;
      quality();
    }
    last = now;
    requestAnimationFrame(loop);
  }
  if (import.meta.env.DEV)
    window.game = {
      fx,
      net,
      map,
      traffic,
      graph,
      navigation,
      physics,
      scene,
      get car() {
        return car;
      },
      d,
      o,
      keys,
      camera,
      renderer,
      frame,
      reset,
      route,
    };
  while (!d.ready()) {
    await new Promise((resolve) => setTimeout(resolve, 45));
    if (stopped) return;
    map.update(0, d.body.translation());
    if (map.failed.size) $("#load").textContent = "RETRYING  /  STREET DATA";
  }
  last = performance.now();
  loop(last);
}
boot().catch(fail);
