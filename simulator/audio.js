let shiftEnd = 0;
let ac, engine, noise, volume, gear, hornGain, pan;
export function start() {
  if (ac) return ac.resume();
  ac = new AudioContext();
  volume = ac.createGain();
  volume.gain.value = 0;
  volume.connect(ac.destination);
  const filter = ac.createBiquadFilter();
  filter.frequency.value = 480;
  filter.connect(volume);
  engine = [1, 2.01, 3, 4.02, 6].map((n) => {
    let o = ac.createOscillator();
    o.type = n === 1 ? "sawtooth" : "triangle";
    o.connect(filter);
    o.start();
    return o;
  });
  let data = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  let a = data.getChannelData(0);
  for (let j = 0; j < a.length; j++) a[j] = Math.random() * 2 - 1;
  pan = ac.createStereoPanner();
  hornGain = ac.createGain();
  hornGain.gain.value = 0;
  hornGain.connect(pan).connect(ac.destination);
  [340, 420].map((f) => {
    let osc = ac.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = f;
    osc.connect(hornGain);
    osc.start();
    return osc;
  });
  noise = [300, 1560, 122, 3700, 780, 2770, 545, 180].map((f) => {
    let src = ac.createBufferSource(),
      g = ac.createGain(),
      b = ac.createBiquadFilter();
    b.type = "bandpass";
    b.frequency.value = f;
    b.Q.value = f === 1560 ? 7 : 1;
    src.buffer = data;
    src.loop = true;
    g.gain.value = 0;
    src.connect(b).connect(g).connect(ac.destination);
    src.start();
    return g.gain;
  });
}
export function sound(
  d,
  gas,
  muted,
  weather = {},
  o = {},
  keys = {},
  horn = 0,
) {
  if (!ac) return;
  const t = ac.currentTime,
    k = muted ? 0 : 1;
  if (gear && gear !== d.gear) shiftEnd = t + 0.11;
  const cut = t < shiftEnd ? 0.68 : 1;
  engine.forEach((o, j) =>
    o.frequency.setTargetAtTime(
      ([1, 2.01, 3, 4.02, 6][j] * d.rpm) / 60,
      t,
      0.05,
    ),
  );
  volume.gain.setTargetAtTime(
    d.stalled ? 0 : k * cut * (gas ? 0.055 : 0.023),
    t,
    0.06,
  );
  noise[0].setTargetAtTime(k * (0.028 + Math.abs(d.speed) * 0.003), t, 0.08);
  noise[1].setTargetAtTime(
    k * Math.min(0.42, Math.max(0, d.slip - 2) * 0.07),
    t,
    0.03,
  );
  noise[2].setTargetAtTime(
    k * (d.impact > 1 ? 1 : t < shiftEnd ? 0.33 : 0),
    t,
    0.028,
  );
  let speed = Math.abs(d.speed),
    road = d.wheels?.[0]?.surface;
  noise[3].setTargetAtTime(k * (weather.rain || 0) * 0.14, t, 0.09);
  noise[4].setTargetAtTime(
    k *
      Math.min(
        0.32,
        speed *
          (["asphalt", "bridge deck", "concrete"].includes(road)
            ? 0.002 * (weather.wet || 0)
            : 0.012),
      ),
    t,
    0.08,
  );
  noise[5].setTargetAtTime(
    k *
      (gas && [0, 1, 2, 5].includes(o.car)
        ? Math.max(0, d.rpm - 3500) * 0.000013
        : 0),
    t,
    0.06,
  );
  noise[6].setTargetAtTime(k * (keys.hand ? 0.15 : 0), t, 0.02);
  noise[7].setTargetAtTime(k * Math.min(0.043, (o.city || 0) * 0.004), t, 0.65);
  pan.pan.setTargetAtTime(
    o.horn ? 0 : Math.max(-1, Math.min(1, horn / 12)),
    t,
    0.06,
  );
  hornGain.gain.setTargetAtTime(
    k * (o.horn ? 0.091 : horn ? 0.038 : 0),
    t,
    0.012,
  );
  gear = d.gear;
}
