export const scenic = (x) => 560 + 55 * Math.sin((x * Math.PI) / 400);
export const compounds = {
  asphalt: [1, 0.039],
  "bridge deck": [1, 0.039],
  concrete: [0.95, 0.045],
  dirt: [0.62, 0.32],
  "deep water": [0, 1],
  "shallow water": [0.38, 0.8],
  grass: [0.65, 0.21],
  sand: [0.53, 0.47],
  mud: [0.42, 0.62],
  snow: [0.31, 0.18],
};
export function biome(x, z) {
  if (z < -640) return "snow";
  if (x < -480) return "sand";
  if (x > 480 && z > 160) return "mud";
  return "grass";
}
export function surface(x, z) {
  if (Math.abs(x) < 800 && Math.abs(z - scenic(x)) < 14.5) return "asphalt";
  if (
    Math.min(...[x, z].map((v) => Math.abs(v - 160 * Math.round(v / 160)))) <=
    12
  )
    return "asphalt";
  return Math.max(Math.abs(x), Math.abs(z)) < 320 ? "asphalt" : biome(x, z);
}
// The same samples and triangle diagonal are used for suspension and rendering.
export function sample(x, z) {
  if (surface(x, z) === "asphalt" || Math.abs(z + 560) < 80) return 0;
  const ramp = Math.max(
    0,
    Math.min(
      1,
      (Math.min(...[x, z].map((v) => Math.abs(v - 160 * Math.round(v / 160)))) -
        24) /
        40,
      (Math.abs(z - scenic(x)) - 28) / 36,
    ),
  );
  const height = { snow: 5, sand: 2.6, mud: 0.19, grass: 0.48 }[biome(x, z)];
  return (
    height * ramp * (0.64 + 0.36 * Math.sin(x * 0.087) * Math.cos(z * 0.108))
  );
}
export function elevation(x, z) {
  const a = Math.floor(x / 8) * 8,
    b = Math.floor(z / 8) * 8,
    u = (x - a) / 8,
    v = (z - b) / 8;
  return u + v < 1
    ? sample(a, b) * (1 - u - v) + sample(a + 8, b) * u + sample(a, b + 8) * v
    : sample(a + 8, b + 8) * (u + v - 1) +
        sample(a + 8, b) * (1 - v) +
        sample(a, b + 8) * (1 - u);
}
