export const settings = {
  resolution: ["65%", "85%", "100%", "125%", "150%"],
  shadows: ["Off", "1024", "2048"],
  reflections: ["Sky", "Planar puddles", "Local probe + planar"],
  particles: ["Off", "Light", "Normal", "Dense"],
  traffic: ["Empty", "Light", "Regular", "Busy", "Rush hour"],
  people: ["Off", "Sparse", "Normal", "Busy", "Crowded"],
  vegetation: ["Off", "Low", "Medium", "Full"],
  distance: ["Short", "Medium", "Long"],
  ao: ["Off", "Contact shading"],
  blur: ["Off", "Speed blur"],
  focus: ["Off", "Dynamic focus"],
  vignette: ["Off", "On"],
  adaptive: ["Fixed", "Adaptive"],
  textures: ["Economy", "Standard", "Sharp"],
  relief: ["Flat asphalt", "Fine grain", "Deep grain"],
};
const presets = [
  [0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 1],
  [1, 1, 0, 2, 2, 2, 2, 1, 0, 0, 0, 0, 1, 1, 1],
  [2, 2, 1, 2, 3, 3, 3, 2, 1, 1, 0, 1, 0, 2, 1],
  [3, 2, 2, 3, 4, 4, 3, 2, 1, 1, 1, 1, 0, 2, 2],
];
export function apply(o) {
  if (o.quality !== 4)
    Object.keys(settings).forEach((k, j) => (o[k] = presets[o.quality][j]));
  o.range = [420, 640, 1050][o.distance];
}
export function photo(o, change) {
  let drag;
  const area = document.querySelector("main");
  const btn = document.querySelector("#shoot");
  btn.onclick = () => {
    o.photo = !o.photo;
    document.body.classList.toggle("photo", o.photo);
    change();
  };
  area.addEventListener("pointerdown", (e) => {
    if ((o.photo || o.cam === 5) && !e.target.closest("button")) {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      area.setPointerCapture(e.pointerId);
    }
  });
  area.addEventListener("pointermove", (e) => {
    if (e.pointerId !== drag?.id) return;
    o.azimuth += (drag.x - e.clientX) * 0.009;
    o.tilt = Math.min(
      1.45,
      Math.max(0.045, o.tilt + (e.clientY - drag.y) * 0.008),
    );
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  area.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId) drag = null;
  };
  function zoom(n) {
    o.zoom = Math.max(3, Math.min(65, o.zoom + n));
  }
  area.onwheel = (e) => {
    if (o.photo || o.cam === 5) zoom(e.deltaY * 0.012);
  };
  document.querySelector("#near").onclick = () => zoom(-1);
  document.querySelector("#far").onclick = () => zoom(1);
  document.querySelector("#save").onclick = () => (o.capture = true);
}
