import { weatherNames } from "./climate.js";
import { settings, apply, photo } from "./settings.js";
const mobile =
  import.meta.env.VITE_CORE_ONLY === "1" ||
  matchMedia("(pointer:coarse)").matches ||
  navigator.deviceMemory <= 4;
import { cars } from "./drive";
import { navigation, route } from "./gps.js";
import { start, sound } from "./audio";
export const $ = (s) => document.querySelector(s),
  keys = {},
  options = {
    car: 0,
    debug: location.search.includes("debug") ? 2 : 0,
    chase: 1,
    lift: 1,
    fov: 1,
    fxaa: 0,
    spawn: 0,
    destination: 1,
    indicator: 0,
    horn: false,
    aa: (localStorage.getItem("aa") ?? (mobile ? "0" : "1")) === "0" ? 0 : 1,
    photo: false,
    zoom: 6,
    azimuth: 0.61,
    tilt: 0.27,
    lights: 0,
    cam: 0,
    weather: 0,
    quality: mobile ? 0 : 1,
    time: 0,
    mute: 0,
  };
apply(options);
let pointers = new Map(),
  down = new Set(),
  dialog = $("dialog");
export const paused = () => dialog.open;
function sync() {
  for (let k of ["gas", "brake", "left", "right", "hand"]) {
    keys[k] = [...pointers.values(), ...down].includes(k);
    $("[data-key=" + k + "]").classList.toggle("pressed", keys[k]);
  }
}
function clear() {
  down.clear();
  pointers.clear();
  sync();
}
export function controls(reset, quality, change) {
  photo(options, change);
  function indicate(n) {
    options.indicator = options.indicator === n ? 0 : n;
    $("#signalL").classList.toggle("active", options.indicator === 1);
    $("#signalR").classList.toggle("active", options.indicator === 2);
  }
  $("#signalL").onclick = () => indicate(1);
  $("#signalR").onclick = () => indicate(2);
  $("#horn").onpointerdown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    options.horn = true;
  };
  $("#horn").onlostpointercapture = () => (options.horn = false);
  const codes = {
    KeyW: "gas",
    ArrowUp: "gas",
    KeyS: "brake",
    ArrowDown: "brake",
    KeyA: "left",
    ArrowLeft: "left",
    KeyD: "right",
    ArrowRight: "right",
    Space: "hand",
  };
  let paths = [
    "M3 12L6 6H18L21 12V19H18V17H6V19H3ZM3 12H21M6 14H8M16 14H18",
    "M3 7H7L9 4H15L17 7H21V20H3ZM16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13",
    "M3 7H10M14 7H21M3 17H6M10 17H21M14 7A2 2 0 1 1 10 7A2 2 0 1 1 14 7M10 17A2 2 0 1 1 6 17A2 2 0 1 1 10 17",
    "M9 5H7V19H9ZM15 5H17V19H15Z",
    "M15 5L8 12L15 19",
    "M9 5L16 12L9 19",
    "M9 16V8H13A2 2 0 0 1 13 12H9M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12",
    "M4 7H20V17H4ZM8 10V14M12 10V14M16 10V14",
    "M7 3H17L19 21H5ZM10 7V17M14 7V17",
  ];
  document.querySelectorAll("main button").forEach((b, i) => {
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + paths[i] + '"/></svg>';
    if (i < 4) {
      b.onclick = () => actions[b.id]();
      return;
    }
    b.ariaLabel = b.dataset.key === "hand" ? "Handbrake" : b.dataset.key;
    if (b.dataset.key === "hand")
      b.innerHTML =
        '<svg viewBox="0 0 24 24"><path d="M3 19H21M5 17L16 6L19 9L11 17ZM16 6L18 4L21 7L19 9"/></svg><span>HAND</span>';
    b.onpointerdown = (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, b.dataset.key);
      sync();
    };
    b.onpointerup =
      b.onpointercancel =
      b.onlostpointercapture =
        (e) => {
          pointers.delete(e.pointerId);
          sync();
        };
  });
  function menu(title, items, showSettings = false) {
    clear();
    options.horn = false;
    dialog.innerHTML = "<h1>" + title + "</h1>";
    sound({ rpm: 850, speed: 0, slip: 0 }, false, true);
    if (showSettings)
      for (let [key, values] of Object.entries({
        spawn: navigation.map.spawns.map((p, i) => i + 1 + " · " + p.label),
        destination: navigation.map.spawns.map(
          (p, i) => i + 1 + " · " + p.label,
        ),
        weather: weatherNames,
        time: ["Day cycle", "Golden hour", "Midnight", "Noon"],
        quality: ["Low", "Balanced", "High", "Ultra", "Custom"],
        lights: ["Automatic", "Lights on", "Lights off"],
        mute: ["Sound on", "Sound off"],
        aa: ["MSAA off · reload", "MSAA on · reload"],
        chase: ["6 m", "7.6 m", "9 m", "11 m"],
        lift: ["1.6 m", "2.2 m", "2.8 m", "3.4 m"],
        fov: ["52°", "60°", "68°", "76°"],
        debug: ["Off", "Performance", "Collision overlay"],
        fxaa: ["Off", "On (HDR capable GPU)"],
        ...settings,
      })) {
        let s = document.createElement("select");
        s.id = key;
        s.ariaLabel = key;
        values.forEach((v, i) => s.add(new Option(v, i)));

        if (key === "textures" && import.meta.env.VITE_CORE_ONLY === "1")
          s.options[2].disabled = s.options[3].disabled = true;
        s.selectedIndex = options[key];
        s.onchange = () => {
          options[key] = +s.value;
          if (key === "spawn") return reset();
          if (key === "destination")
            return navigation.guide(navigation.position, options.destination);
          if (key === "aa") {
            localStorage.setItem("aa", s.value);
            location.reload();
            return;
          }
          if (key in settings) {
            options.quality = 4;
            $("#quality").selectedIndex = 4;
          }
          if (key !== "quality" && !(key in settings)) return;
          apply(options);
          if (import.meta.env.VITE_CORE_ONLY === "1")
            options.textures = Math.min(1, options.textures);
          quality();
          for (let k in settings) $("#" + k).selectedIndex = options[k];
        };
        let label = document.createElement("label");
        label.textContent = key;
        label.append(s);
        dialog.append(label);
      }
    for (let [name, fn, active] of items.concat([
      ["Resume", () => dialog.close()],
    ])) {
      let b = document.createElement("button");
      b.textContent = name;
      b.onclick = fn;
      if (active) b.className = "active";
      dialog.append(b);
    }
    if (!dialog.open) dialog.showModal();
  }
  const actions = {
    camera: () => {
      options.cam = (options.cam + 1) % 5;
      document.body.classList.remove("free");
      change();
    },
    garage: () =>
      menu(
        "Garage",
        cars.map(([name], i) => [
          name,
          () => {
            options.car = i;
            reset();
            dialog.close();
          },
          i === options.car,
        ]),
      ),
    settings: () =>
      menu(
        "Settings",
        [
          [
            location.search.includes("room=") ? "Leave convoy" : "Join convoy",
            () => {
              if (location.search.includes("room=")) {
                location.search = "";
                return;
              }
              let name = prompt(
                "Room name · prefix contact_ to enable local player collisions (max 32)",
                "sunset",
              );
              if (name && /^[a-zA-Z0-9_-]{1,32}$/.test(name))
                location.search = "?room=" + name;
            },
          ],
          [
            "Free camera",
            () => {
              options.cam = 5;
              document.body.classList.add("free");
              change();
              dialog.close();
            },
          ],
          [
            "Full screen",
            () =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement
                    .requestFullscreen?.()
                    .catch(() => {}),
          ],
        ],
        true,
      ),
    pause: () =>
      paused()
        ? dialog.close()
        : menu("Paused", [
            [
              "Restart drive",
              () => {
                reset();
                dialog.close();
              },
            ],
            ["Garage", actions.garage],
            ["Settings", actions.settings],
            [
              "Controls",
              () => {
                menu("Controls", []);
                dialog
                  .querySelector("h1")
                  .insertAdjacentHTML(
                    "afterend",
                    "<p>WASD or arrows to drive. Hold brake to reverse. Space for handbrake. C cycles views. F detaches the camera. Drag to aim, drive controls to pan, +/− to zoom. P freezes a photo. Q/E signal. H sounds the horn. G opens the garage. R restarts.<br>Follow the turquoise markers to reach the GPS destination. Pick a start and destination in Settings, or explore freely.</p>",
                  );
              },
            ],
          ]),
  };
  window.onkeydown = (e) => {
    if (e.repeat) return;
    start();
    if (e.code === "Escape" && options.photo) {
      $("#shoot").click();
      return;
    }
    if (e.code === "Escape") {
      e.preventDefault();
      actions.pause();
      return;
    }
    if (paused()) return;
    if (e.code === "Backquote") options.debug = (options.debug + 1) % 3;
    if (e.code === "KeyP") $("#shoot").click();
    if (e.code === "KeyH") options.horn = true;
    if (e.code === "KeyQ") indicate(1);
    if (e.code === "KeyE") indicate(2);
    if (e.code === "KeyF") {
      document.body.classList.toggle("free");
      options.cam = options.cam === 5 ? 0 : 5;
      change();
    }
    if (codes[e.code]) {
      down.add(codes[e.code]);
      sync();
    }
    if (e.code === "KeyC") actions.camera();
    if (e.code === "KeyG") actions.garage();
    if (e.code === "KeyR") reset();
  };
  window.onkeyup = (e) => {
    if (e.code === "KeyH") options.horn = false;
    down.delete(codes[e.code]);
    sync();
  };
  window.onblur = () => {
    clear();
    options.horn = false;
  };
  window.addEventListener("pointerdown", start);
  window.oncontextmenu = (e) => e.preventDefault();
}
let map = $("#map").getContext("2d"),
  rev = $("#rev").getContext("2d");
export function hud(d, p, yaw, index, elapsed, finished, target) {
  let speed = Math.round(Math.abs(d.speed) * 3.6);
  $("#speed").textContent = String(speed).padStart(3, "0");
  $("#gear").textContent = d.gear < 0 ? "R" : d.gear;
  $("#label").textContent = cars[options.car][0].toUpperCase();
  $("#road").textContent =
    (d.stalled
      ? "STALLED · DEEP WATER"
      : keys.hand
        ? "HANDBRAKE"
        : d.slip > 3
          ? "SLIDE"
          : (
              d.wheels[0].surface ||
              navigation.map.getSurfaceType(p.x, p.z, p.y)
            ).toUpperCase()) +
    "   ·   " +
    weatherNames[options.weather].toUpperCase();
  $("#area").textContent = (
    navigation.map.roadAt(p.x, p.z, 45)?.name || "KOLKATA"
  ).slice(0, 24);
  $("#timer").textContent = finished
    ? "FINISH   " + elapsed.toFixed(2) + " s"
    : index
      ? index + " / " + route.length + "   •   " + elapsed.toFixed(1) + " s"
      : "";
  let [x, z] = route[index],
    dist = Math.hypot(x - p.x, z - p.z);
  $("#distance").textContent = Math.round(dist) + " M";
  let way = $("#way");
  way.hidden = finished || !navigation.valid;
  if (!navigation.valid) $("#timer").textContent = "NO ROUTE";
  way.style.left =
    Math.min(92, Math.max(8, 50 + target.x * 50 * (target.z > 1 ? -6 : 1))) +
    "%";
  way.style.top = Math.min(68, Math.max(41, 50 - target.y * 50)) + "%";
  map.fillStyle = "#0c192bef";
  map.fillRect(0, 0, 360, 360);
  map.save();
  map.translate(180, 180);
  map.rotate(yaw);
  map.scale(0.86, 0.86);
  map.translate(-p.x, -p.z);
  navigation.draw(map, p, index);
  map.restore();
  map.fillStyle = "white";
  map.beginPath();
  map.moveTo(180, 156);
  map.lineTo(197, 202);
  map.lineTo(180, 194);
  map.lineTo(163, 202);
  map.fill();
  map.font = "bold 24px sans-serif";
  map.fillText("N", 171 + 147 * Math.sin(yaw), 188 - 147 * Math.cos(yaw));
  rev.clearRect(0, 0, 500, 500);
  for (let j = 0; j < 80; j++) {
    rev.beginPath();
    let a = 2.29 + j * 0.061;
    rev.strokeStyle =
      j > 68 ? "#ff5244" : j < d.rpm / 100 ? "#44ffdf" : "#ffffff77";
    rev.lineWidth = 8;
    rev.arc(250, 250, 220, a, a + 0.044);
    rev.stroke();
    if (j % 10 === 0) {
      rev.fillStyle = "white";
      rev.font = "italic bold 26px Barlow";
      rev.fillText(j / 10, 242 + 181 * Math.cos(a), 260 + 181 * Math.sin(a));
    }
  }
}
