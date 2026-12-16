'use strict';
// A coordinate catalogue, not a raster cache. Even on devices without WebGL,
// every star and cloud is projected again when the camera or clock changes.
window.createGalaxyFallback = (canvas) => {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  const { PI, sin, cos, min, log1p } = Math;
  let seed = 310071;
  const rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const normal = () => rand() + rand() + rand() - 1.5;
  function glow(rgb, alpha) {
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [at, k] of [
      [0, 1],
      [0.18, 0.68],
      [0.45, 0.22],
      [0.72, 0.055],
      [1, 0],
    ]) {
      gradient.addColorStop(at, 'rgba(' + rgb + ',' + alpha * k + ')');
    }
    return gradient;
  }
  const sky = glow('22,37,81', 0.62);
  const envelope = glow('68,105,178', 0.37);
  const arm = glow('99,130,229', 0.21);
  const young = glow('146,193,255', 0.38);
  const rose = glow('237,104,157', 0.36);
  const dust = glow('5,8,20', 0.63);
  const halo = glow('235,139,60', 0.62);
  const core = glow('255,194,124', 0.84);
  const spark = glow('202,226,255', 0.56);
  const near = glow('151,174,230', 0.15);
  const pointer = glow('57,127,255', 0.37);

  function layer(count, style, make, cloud = false) {
    return { points: Array.from({ length: count }, make), style, cloud };
  }
  // Clumps sit along two logarithmic density waves. Faster stars drift through
  // them; a bounded phase offset keeps the arms from winding up over time.
  function orbit(size, spread = 1, offset = 0) {
    const r = 0.04 + 0.955 * rand();
    const side = rand() < 0.5 ? 0 : PI;
    const a =
      side +
      3.63 -
      4.96 * log1p(8 * r) +
      0.085 * sin(15 * r + side) +
      0.032 * sin(41 * r) +
      normal() * 0.326 * spread +
      offset;
    return {
      r,
      a,
      h: normal() * (0.015 + 0.049 * r) * spread,
      phase: rand() * 2 * PI,
      size: size * (0.44 + rand() ** 1.85) * (1 - r ** 3),
    };
  }
  function field() {
    return {
      u: rand(),
      v: rand(),
      depth: rand() ** 2,
      phase: rand() * 2 * PI,
      size: 0.3 + rand() ** 5 * 1.35,
    };
  }
  // A trailing stream peels away and rejoins each main arm.
  function spur(size) {
    const p = orbit(size, 1.15);
    p.a += 0.45 + 0.46 * sin(9 * p.r + 1.6);
    return p;
  }
  const background = layer(2600, '#5f7494', field);
  const beacons = layer(68, spark, field, true);
  const clouds = [
    layer(170, arm, () => orbit(0.072, 1.28), true),
    layer(185, young, () => orbit(0.042, 0.71), true),
    layer(73, arm, () => spur(0.049), true),
    layer(69, rose, () => orbit(0.032, 1.04), true),
  ];
  const lanes = layer(165, dust, () => orbit(0.052, 0.55, -0.234), true);
  const stars = [
    layer(4400, '#3f537d', () => orbit(1.05, 4.65)),
    layer(3800, '#6282bd', () => orbit(1.17, 1.19)),
    layer(2350, '#576e9a', () => spur(1.06)),
    layer(1100, '#e2bda6', () => orbit(1.0, 1.23)),
    layer(2500, '#dae2ff', () => orbit(1.14, 0.48)),
    layer(67, spark, () => orbit(0.022, 0.78), true),
  ];
  const lens = layer(23, near, field, true);

  return ({ width, height, dpr, cx, cy, radius, roll, pitch, spin, time, mx, my, px, py, force, mobile }) => {
    const c = cos(roll),
      s = sin(roll),
      tilt = sin(pitch),
      face = cos(pitch);
    const reach = min(155, width * 0.29);
    const density = mobile ? 0.48 : 1;
    function haze(style, x, y, size, flat = 1) {
      const k = size * dpr;
      ctx.setTransform(k * c, k * s, -k * s * flat, k * c * flat, dpr * x, dpr * y);
      ctx.fillStyle = style;
      ctx.fillRect(-1, -1, 2, 2);
    }
    function base() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function render(batch, skyLayer = false) {
      const { style, cloud, points } = batch;
      if (!cloud) {
        base();
        ctx.fillStyle = style;
      }
      const n = points.length * density;
      for (let i = 0; i < n; i++) {
        const p = points[i];
        let x, y, z, size;
        if (skyLayer) {
          z = p.depth * (batch === lens ? 1.85 : 1.1);
          const w = width + 160;
          x = ((((p.u * w + z * (time * 3 - mx * 85 - spin * 140)) % w) + w) % w) - 80;
          y = p.v * (height + 180) - 90 - z * my * 62;
          size = p.size * (batch === lens ? 15 : cloud ? 6 : 1) * (1 + 0.24 * sin(time + p.phase));
        } else {
          const phase = (time * 0.078) / (p.r + 0.12) + p.phase;
          const turn = p.a + spin + sin(phase) * (cloud ? 0.049 : 0.123);
          const u = p.r * cos(turn),
            v = p.r * sin(turn);
          const h = p.h + 0.026 * p.r * p.r * sin(2 * turn + 4 * p.r);
          z = v * face + h * tilt;
          const k = radius / (1 - z * 0.3);
          const sx = u - z * mx * 0.115,
            sy = v * tilt - h * face - z * my * 0.082;
          x = cx + k * (sx * c - sy * s);
          y = cy + k * (sx * s + sy * c);
          size = p.size * (cloud ? k * min(1, p.r * 5.2) : (1 + z * 0.27) * (1 + 0.18 * cos(phase * 2)));
        }
        if (size < 0.18 || x < -size || y < -size || x > width + size || y > height + size) continue;
        if (force > 0) {
          const dx = x - px,
            dy = y - py,
            t = 1 - (dx * dx + dy * dy) / (reach * reach);
          if (t > 0) {
            const pull = force * t * t * (1 + z * 0.48);
            x += (dx - dy * 0.78) * pull * 0.52;
            y += (dy + dx * 0.78) * pull * 0.52;
            if (!cloud) size *= 1 + pull * 0.8;
          }
        }
        if (cloud) haze(style, x, y, size, skyLayer ? 1 : 0.68);
        else ctx.fillRect(x, y, size, size);
      }
    }
    base();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#030715';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    haze(sky, cx, cy, width, 0.58);
    render(background, true);
    render(beacons, true);
    haze(envelope, cx, cy, radius, tilt + 0.056);
    for (const batch of clouds) render(batch);
    render(stars[0]);
    ctx.globalCompositeOperation = 'source-over';
    render(lanes);
    ctx.globalCompositeOperation = 'lighter';
    haze(halo, cx, cy, radius * 0.285, tilt + 0.075);
    haze(core, cx, cy, radius * 0.116, tilt + 0.18);
    haze(core, cx, cy, radius * 0.05, tilt + 0.29);
    haze(core, cx, cy, radius * 0.019, tilt + 0.33);
    for (let i = 1; i < stars.length; i++) render(stars[i]);
    render(lens, true);
    if (force > 0) {
      ctx.globalAlpha = force;
      haze(pointer, px, py, reach);
      ctx.globalAlpha = 1;
    }
    base();
    ctx.globalCompositeOperation = 'source-over';
  };
};
