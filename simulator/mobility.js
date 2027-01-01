// Distances are metres, headings are clockwise quarter turns from north.
export const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
export const signal = (clock, axis) => {
  let t = (clock + axis * 12) % 24;
  return t < 9 ? "green" : t < 11 ? "amber" : "red";
};
export function fleet() {
  return Array.from({ length: 36 }, (_, i) => {
    let h = i % 4,
      [a, b] = directions[h],
      lane = 3 + 5 * (i % 2),
      road = (((i * 3 + Math.floor(i / 4)) % 5) - 2) * 160;
    if (i === 0) road = 0;
    let s = i === 0 ? -32 : ((i * 147) % 1250) - 625;
    return {
      x: a * s - b * (road - lane),
      z: b * s + a * (road - lane),
      h,
      v: 0,
      lane,
      max: [9, 14, 11, 10, 7, 8, 12, 9, 13][i % 9],
      turn: 0,
      count: 0,
    };
  });
}
export function advance(cars, players, t, clock) {
  for (let [i, c] of cars.entries()) {
    let [a, b] = directions[c.h],
      s = c.x * a + c.z * b;
    let gap = Infinity,
      passingClear = true;
    for (let p of [...cars, ...players]) {
      if (c === p) continue;
      const dx = p.x - c.x,
        dz = p.z - c.z,
        dist = dx * a + dz * b;
      if (dist > -11 && dist < 24 && Math.abs(dx * b - dz * a + 5) < 2.7)
        passingClear = false;
      if (dist > 0 && dist < gap && Math.abs(dx * b - dz * a) < 2.45)
        gap = dist;
    }
    let next = Math.ceil((s + 0.05) / 160) * 160,
      range = next - s;
    if (c.lane === 8 && gap < 19 && range > 65 && range < 130 && passingClear)
      c.passing = true;
    if (c.passing) {
      let shift = Math.min(c.lane - 3, t * 2.5);
      c.x -= b * shift;
      c.z += a * shift;
      c.lane -= shift;
      if (c.lane <= 3) c.passing = false;
      c.turn = 1;
    } else if (c.turn === 1) c.turn = 0;
    let stop = signal(clock, c.h % 2) !== "green" && range > 12 && range < 60;
    let target = Math.min(
      c.max,
      Math.max(0, (gap - 6) * 0.92),
      stop ? Math.sqrt(7 * Math.max(0, range - 16)) : 30,
    );
    c.v += Math.max(-(gap < 11 ? 9 : 4) * t, Math.min(t * 2.35, target - c.v));
    if (range < 38 && range > 10) c.turn = (i + c.count) % 3 === 0 ? -1 : 0;
    let delta = t * c.v;
    c.x += a * delta;
    c.z += b * delta;
    if (range > c.lane && range - delta <= c.lane && c.turn === -1) {
      c.h = (c.h + 3) % 4;
      c.turn = 0;
      c.count++;
    } else if (range <= delta) c.count++;
    if (s > 830) {
      c.x -= a * 1650;
      c.z -= b * 1650;
    }
  }
}
