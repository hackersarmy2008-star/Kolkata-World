import * as T from "three";
import { Reflector } from "three/addons/objects/Reflector.js";

export const weatherNames = [
  "Clear",
  "Heavy rain",
  "Fog",
  "Dynamic",
  "Cloudy",
  "Light rain",
  "Thunderstorm",
  "Snow",
  "Dust storm",
];
const patterns = [
  [0.08, 0, 0.0017, 0, 0],
  [0.95, 1, 0.005, 0, 0],
  [0.77, 0, 0.015, 0, 0],
  null,
  [0.61, 0, 0.003, 0, 0],
  [0.79, 0.43, 0.004, 0, 0],
  [1, 1, 0.009, 0, 0],
  [0.83, 0, 0.008, 1, 0],
  [0.42, 0, 0.012, 0, 1],
];
export class Climate {
  cloud = 0.08;
  rain = 0;
  fog = 0.0017;
  snow = 0;
  dust = 0;
  wet = 0;
  tick(index, t, time) {
    let code =
      index === 3 ? [0, 4, 5, 1, 6, 2, 7, 8][Math.floor(time / 48) % 8] : index;
    let rate = 1 - Math.exp(-1.25 * t);
    ["cloud", "rain", "fog", "snow", "dust"].forEach(
      (k, j) => (this[k] += (patterns[code][j] - this[k]) * rate),
    );
    this.wet +=
      (this.rain - this.wet) *
      (1 - Math.exp(-t * (this.rain > this.wet ? 0.33 : 0.042)));
    this.flash = code === 6 && time % 9.1 < 0.16 ? 2 : 0;
    this.grip = 1 - 0.28 * this.wet - 0.45 * this.snow - 0.17 * this.dust;
  }
}
export function effects(scene, glow) {
  let climate = new Climate();
  const marks = new T.InstancedMesh(
    new T.PlaneGeometry(0.214, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x170f0b,
      opacity: 0.46,
      transparent: true,
      depthWrite: false,
    }),
    600,
  );
  marks.count = 0;
  marks.frustumCulled = false;
  scene.add(marks);
  let head = 0,
    old = [],
    cursor = 0;
  const n = 720,
    geo = new T.BufferGeometry();
  let xyz = new T.Float32BufferAttribute(new Float32Array(n * 3), 3),
    colors = xyz.clone();
  geo.setAttribute("position", xyz);
  geo.setAttribute("color", colors);
  const dust = new T.Points(
    geo,
    new T.PointsMaterial({
      map: glow,
      vertexColors: true,
      transparent: true,
      size: 0.58,
      opacity: 0.61,
      depthWrite: false,
    }),
  );
  dust.frustumCulled = false;
  scene.add(dust);
  const pool = Array.from({ length: n }, () => ({
    life: 0,
    vel: new T.Vector3(),
  }));
  function emit(p, color, height, weight, duration) {
    let i = cursor++ % n,
      particle = pool[i];
    particle.life = duration;
    particle.weight = weight;
    particle.vel.set(
      Math.random() * 1.8 - 0.5,
      height * (0.5 + Math.random()),
      Math.random() * 2 - 1,
    );
    xyz.setXYZ(i, p.x, p.y + 0.078, p.z);
    new T.Color(color).toArray(colors.array, i * 3);
  }
  const mirror = new Reflector(new T.CircleGeometry(1, 40), {
    color: 0x949494,
    textureWidth: 384,
    textureHeight: 216,
    clipBias: 0.002,
    multisample: 0,
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.material.transparent = true;
  mirror.material.depthWrite = false;
  mirror.material.uniforms.clock = { value: 0 };
  mirror.material.uniforms.wet = { value: 0 };
  mirror.material.fragmentShader =
    "uniform float clock,wet;\n" +
    mirror.material.fragmentShader
      .replace(
        "vec4 base = texture2DProj( tDiffuse, vUv );",
        `
vec4 coord=vUv;
coord.xy+=sin(vUv.yx*44.+clock*7.)*.0017*coord.w;
vec4 base=texture2DProj(tDiffuse,coord);`,
      )
      .replace("color ), 1.0", "color ), wet*.63");
  scene.add(mirror);
  const puddles = new T.InstancedMesh(
    new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({
      color: 0x45536a,
      roughness: 0.09,
      metalness: 0.68,
      transparent: true,
      depthWrite: false,
    }),
    100,
  );
  puddles.frustumCulled = false;
  scene.add(puddles);
  let transform = new T.Object3D();
  function tick(t, p, d, o, clock, peers) {
    const { wet, snow, dust: storm } = climate;
    let speed = Math.abs(d.speed);
    d.wheels.forEach((wheel, j) => {
      if (!wheel.contact) return;
      let point = new T.Vector3().copy(wheel.contact);
      const splash = wheel.surface?.endsWith("water"),
        road = ["asphalt", "bridge deck", "concrete"].includes(wheel.surface),
        sliding = wheel.slip > 2.8;
      if (sliding && road && old[j]) {
        let last = old[j],
          dist = point.distanceTo(last);
        if (dist < 7 && dist > 0.02) {
          transform.position.lerpVectors(point, last, 0.5);
          transform.position.y += 0.047;
          transform.rotation.y = Math.atan2(point.x - last.x, point.z - last.z);
          transform.scale.set(1, 1, dist + 0.045);
          transform.updateMatrix();
          marks.setMatrixAt(head++ % 600, transform.matrix);
          marks.count = Math.min(head, 600);
          marks.instanceMatrix.needsUpdate = true;
        }
      }
      old[j] = sliding ? point : null;
      if (
        !o.particles ||
        speed < 2 ||
        (road && !sliding && Math.max(wet, snow) < 0.07)
      )
        return;
      const type = splash
        ? "water"
        : snow > 0.3
          ? "snow"
          : road
            ? wet > 0.06
              ? "water"
              : "asphalt"
            : wheel.surface === "dirt"
              ? "grass"
              : wheel.surface;
      const [color, height, gravity, life] = {
        asphalt: [0xcdcaca, 1.3, -0.39, 1.3],
        grass: [0x997348, 1.4, 0.5, 0.93],
        water: [0xa9c6dd, 2.5, 6, 0.56],
        mud: [0x58280b, 3.5, 10, 0.66],
        snow: [0xffffff, 1.5, 1, 1],
        sand: [0xe1ad73, 1.7, 0.4, 1.3],
      }[type];
      let count = Math.min(
        10,
        (speed + wheel.slip * 2) *
          t *
          o.particles *
          (type === "water" && !splash ? wet : 1),
      );
      for (let k = Math.random(); k < count; k++)
        emit(point, color, height, gravity, life);
    });
    if (o.particles) {
      for (let m of peers.values())
        if (m.state?.[15] > 3)
          emit(
            m.root.localToWorld(new T.Vector3(0.78, -0.39, 1.42)),
            0xb8babc,
            1,
            0,
            0.7,
          );
      if (Math.random() < t * 11)
        emit(
          new T.Vector3(0.54, -0.39, 2.52)
            .applyQuaternion(d.body.rotation())
            .add(p),
          0x818488,
          0.52,
          0,
          0.36,
        );
      if (Math.random() < t * 4 && Math.abs(p.x) > 320)
        emit(
          p.clone().add(new T.Vector3(Math.random() * 15 - 7, 5, -5)),
          0xa59529,
          -0.7,
          1,
          3,
        );
      for (let n = 0; n < Math.floor(storm * 9); n++)
        emit(
          p
            .clone()
            .add(
              new T.Vector3(
                Math.random() * 30 - 15,
                Math.random() * 6,
                Math.random() * 30 - 15,
              ),
            ),
          0xd69e5b,
          0.25,
          0,
          1,
        );
    }
    pool.forEach(({ vel, weight }, i) => {
      if (pool[i].life <= 0) {
        xyz.setY(i, -500);
        return;
      }
      pool[i].life -= t;
      vel.y -= weight * t;
      xyz.setXYZ(
        i,
        xyz.getX(i) + (vel.x + storm * 9) * t,
        xyz.getY(i) + vel.y * t,
        xyz.getZ(i) + vel.z * t,
      );
    });
    xyz.needsUpdate = colors.needsUpdate = true;
    mirror.visible =
      o.budget > 0 &&
      wet > 0.14 &&
      o.reflections > 0 &&
      d.wheels.some((w) => w.surface === "asphalt");
    mirror.position.set(p.x, d.floor(p.x, p.z, p.y - 0.56) + 0.026, p.z);
    mirror.scale.set(2.2 * wet, 4.4 * wet, 1);
    mirror.material.uniforms.clock.value = clock;
    mirror.material.uniforms.wet.value = wet;
    puddles.visible = wet > 0.05;
    if (puddles.visible) {
      puddles.material.opacity = wet * 0.7;
      let count = 0;
      for (let i = -5; i < 5; i++)
        for (let j = -5; j < 5; j++) {
          let x = Math.floor(p.x / 7) + i,
            z = Math.floor(p.z / 8) + j,
            u = Math.sin(x * 71 + z * 353);
          const y = d.deck(x * 7 + u, z * 8, p.y - 0.56);
          if (y == null) continue;
          transform.position.set(x * 7 + u, y + 0.024, z * 8);
          transform.rotation.y = u;
          transform.scale.set((1.5 + u) * wet, 1, (3 - u) * wet);
          transform.updateMatrix();
          puddles.setMatrixAt(count++, transform.matrix);
        }
      puddles.count = count;
      puddles.instanceMatrix.needsUpdate = true;
    }
  }
  return { tick, climate, marks, mirror, puddles, dust };
}
export const skyShader = `
uniform vec3 sun;uniform float day,wet,clock,dust;varying vec3 v;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 a=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(hash(a),hash(a+vec2(1,0)),u.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1)),u.x),u.y);}
void main(){
vec3 r=normalize(v);float h=max(r.y,0.);float mu=dot(r,sun);
float air=1./(.16+h);vec3 extinction=exp(-air*vec3(.038,.087,.155));
float halo=.003/pow(max(.008,1.01-mu),1.5);
vec3 base=mix(vec3(1.45,.65,.31),vec3(.12,.37,.78),smoothstep(0.,.57,sun.y));
vec3 c=base*(.55+.45*mu*mu)+vec3(1.,.61,.27)*(halo+8.*smoothstep(.9995,.99974,mu));
c=mix(c,vec3(1.85,1.16,.72)*extinction,(1.-smoothstep(0.,.38,h))*.69);
vec2 uv=r.xz/(h+.12)*1.7+clock*.009;
float n=.52*noise(uv)+.27*noise(uv*2.1)+.14*noise(uv*4.3)+.07*noise(uv*8.);
float cloud=smoothstep(.52-wet*.47,.82-wet*.42,n);
c=mix(c,mix(vec3(1.44,1.26,1.15),vec3(.29,.365,.46),wet)*(.58+n),cloud*smoothstep(.0,.13,h));
c=mix(c,vec3(.35,.42,.51),wet*.55);c=mix(c,vec3(1.2,.59,.26),dust*.85);
gl_FragColor=vec4(mix(vec3(.006,.015,.048),c,day),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
