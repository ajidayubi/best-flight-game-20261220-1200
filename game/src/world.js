// The frozen fjord of Northlight Ferry: terrain height, villages, the lantern
// rings and the ice strip at Kittiwake Village. Pure data and maths — the
// renderer and the flight model both read from here, nothing here draws.
//
// World axes: x east, y north along the fjord, z up. All units are metres.
// The route runs north from y=0 to the ice strip near y=4800.

export const WORLD = {
  routeLength: 5200,
  ringRadius: 47,
  runway: { x: 120, y0: 4520, y1: 5060, halfWidth: 34, z: 2 },
};

// The fjord bends gently; its centre line is a slow sine in y.
export function fjordCentre(y) {
  return 300 * Math.sin(y / 1500) + 90 * Math.sin(y / 613 + 1.7);
}

// Small deterministic hash noise so every visit sees the same mountains.
function hashNoise(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function smoothNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hashNoise(xi, yi), b = hashNoise(xi + 1, yi);
  const c = hashNoise(xi, yi + 1), d = hashNoise(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Terrain height. The channel itself is flat sea-ice at z=0; the banks climb
// into pine slopes and then bare snow peaks, higher the further from the ice.
export function terrainHeight(x, y) {
  const d = Math.abs(x - fjordCentre(y));
  const shore = 300;                       // half-width of the frozen channel
  let h = 0;
  if (d > shore) {
    const t = (d - shore) / 900;
    h = 420 * Math.pow(Math.min(t, 1.6), 1.55);
    h += 130 * smoothNoise(x / 420, y / 420) * Math.min(t * 2, 1);
    h += 46 * smoothNoise(x / 130, y / 130) * Math.min(t * 3, 1);
    h += 26 * Math.sin(y / 260 + x / 510) * Math.min(t, 1);
  }
  // A named landmark: Mother Peak rears over the east bank mid-route.
  const px = x - 1380, py = y - 2650;
  h += 560 * Math.exp(-(px * px + py * py) / (2 * 430 * 430));
  // Flatten the ice strip and its approach so the landing is fair.
  const r = WORLD.runway;
  const rx = Math.abs(x - r.x), ry = y < r.y0 - 500 ? r.y0 - 500 - y
    : y > r.y1 + 160 ? y - (r.y1 + 160) : 0;
  const flat = Math.max(0, 1 - Math.max(rx - 190, ry) / 420);
  if (flat > 0) h = h * (1 - flat) + r.z * flat;
  return h;
}

// The lantern rings: a slalom down the fjord, each one offset from the last so
// the pilot has to bank, climb and dive rather than fly a ruler line.
export const RINGS = [
  { x: -40,  y: 760,  z: 250 },
  { x: 210,  y: 1280, z: 310 },
  { x: -190, y: 1820, z: 205 },
  { x: 130,  y: 2360, z: 345 },
  { x: -260, y: 2920, z: 230 },
  { x: 60,   y: 3480, z: 300 },
  { x: -150, y: 3980, z: 215 },
  { x: 120,  y: 4380, z: 190 },
];

// Villages hug the shore where the ground is gentle. Each house is a box with
// a pitched roof and lit windows; the renderer draws them as they come.
export const VILLAGES = [
  { name: "Seal Cove",       y: 1420, side: -1, houses: 9 },
  { name: "Lantern Point",   y: 2580, side: 1,  houses: 7 },
  { name: "Kittiwake Village", y: 4720, side: -1, houses: 14 },
];

export const LIGHTHOUSE = { x: 430, y: 2580, height: 64 };

// Seeded scatter: pines on the lower slopes, houses in the villages, moored
// fishing boats frozen into the ice. Built once, identical every load.
function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildScatter() {
  const rnd = mulberry(20261220);
  const trees = [], houses = [], boats = [];
  for (let i = 0; i < 2600 && trees.length < 900; i++) {
    const y = -300 + rnd() * 5900;
    const side = rnd() < 0.5 ? -1 : 1;
    const x = fjordCentre(y) + side * (330 + rnd() * 780);
    const z = terrainHeight(x, y);
    if (z > 9 && z < 215) trees.push({ x, y, z, s: 0.75 + rnd() * 0.9, lean: rnd() * 0.06 });
  }
  for (const v of VILLAGES) {
    for (let i = 0; i < v.houses; i++) {
      const y = v.y + (rnd() - 0.5) * 340;
      const x = fjordCentre(y) + v.side * (355 + rnd() * 150);
      houses.push({
        x, y, z: terrainHeight(x, y), w: 15 + rnd() * 9, d: 13 + rnd() * 7,
        h: 8 + rnd() * 4, rot: (rnd() - 0.5) * 0.7,
        paint: ["#b8452e", "#c96a2c", "#7d94a8", "#a83a3a", "#d8cfc0"][i % 5],
      });
    }
  }
  for (let i = 0; i < 16; i++) {
    const y = 500 + rnd() * 4200;
    const x = fjordCentre(y) + (rnd() - 0.5) * 380;
    boats.push({ x, y, z: 0, rot: rnd() * Math.PI, hue: rnd() });
  }
  return { trees, houses, boats };
}

// Is a point over the ice strip (with a little margin for the skis)?
export function overRunway(x, y) {
  const r = WORLD.runway;
  return Math.abs(x - r.x) < r.halfWidth && y > r.y0 && y < r.y1;
}
