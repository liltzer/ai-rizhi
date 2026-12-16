// Build a face-on disc in a worker. All coordinates are local to the galaxy,
// so the camera can tilt and the arms can rotate without recomputing the gas.
'use strict';
self.onmessage = ({ data: size }) => {
  let seed = 71253;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const field = Float32Array.from({ length: 65536 }, () => random() - 0.5);
  function noise(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = (i + 256 * j) & 65535;
    let u = x - i,
      v = y - j;
    u *= u * (3 - 2 * u);
    v *= v * (3 - 2 * v);
    return (
      (field[a] * (1 - u) + field[(a + 1) & 65535] * u) * (1 - v) +
      (field[(a + 256) & 65535] * (1 - u) + field[(a + 257) & 65535] * u) * v
    );
  }
  function cloud(x, y) {
    let n = 0,
      weight = 1;
    for (let i = 0; i < 7; i++) {
      n += noise(x, y) * weight;
      const u = 1.68 * x - 1.22 * y + 13;
      y = 1.22 * x + 1.68 * y - 9;
      x = u;
      weight *= 0.69;
    }
    return n;
  }
  const pixels = new Uint8ClampedArray(size * size * 4);
  const { exp, cos, sin, atan2, sqrt, min, max, log } = Math;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i * 2) / size - 1,
        y = (j * 2) / size - 1;
      const r = sqrt(x * x + y * y);
      if (r > 1) continue;
      const p = (i + j * size) * 4;
      const warp = noise(x * 8, y * 8) * 0.07 + noise(x * 26, y * 26) * 0.018;
      const turn = 3.21 * log(1 + 6 * r) + 1.04 + warp * 6.8;
      const u = x * cos(turn) - y * sin(turn),
        v = x * sin(turn) + y * cos(turn);
      const a = atan2(v, u);
      const fog = cloud(u * 10, v * 10);
      const dust = cloud(x * 19 + 3, y * 19 - 2);
      const phase = a * 2 + fog * 0.65 + sin(6 * r) * 0.35;
      const arm = 0.5 + 0.5 * cos(phase);
      const filament = 0.5 + 0.5 * cos(phase * 2 - 1 + 1.7 * fog);
      const arc = 0.5 + 0.5 * sin(phase * 4 + 2 * dust + 16 * r);
      const rim = min(1, (1 - r) * 3.2);
      const density = exp(-2.75 * r) * rim * rim;
      const spark = random();
      const clumps = exp(fog * 1.25 + dust * 0.8);
      const lanes = exp(-max(0, 2.3 * dust + 0.78 * sin(phase * 2 + 0.15) + 0.34 * arc - 0.23) * 1.62);
      const light =
        density * lanes * (0.16 + 0.68 * arm ** 3 + 0.27 * filament ** 3 + 0.16 * arc ** 4) * clumps;
      const bulge = exp(-10 * r) * (0.26 + 0.74 * lanes);
      const blue = light * min(1, r * 3.3);
      const gold = light * exp(-r * 4.9);
      const grain = light * (spark ** 17 * 370 + spark * 14);
      const pink = blue * max(0, noise(u * 35 + 5, v * 35) * 9 - 2.2);
      pixels[p] = bulge * 180 + gold * 213 + blue * 111 + density * 7 + grain + pink * 155;
      pixels[p + 1] = bulge * 122 + gold * 145 + blue * 178 + density * 12 + grain * 1.09 + pink * 25;
      pixels[p + 2] = bulge * 79 + gold * 91 + blue * 269 + density * 31 + grain * 1.16 + pink * 43;
      pixels[p + 3] = 255;
    }
  self.postMessage(pixels, [pixels.buffer]);
};
