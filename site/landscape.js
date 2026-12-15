'use strict';
// Seeded panoramic prints. The same seed redraws the same composition at any size.
(() => {
  const palettes = [
    [
      '云山落照',
      '#6585ab',
      '#ffb180',
      '#ffdeab',
      '#fff6cf',
      '#c48070',
      '#835672',
      '#403859',
      '#172039',
      '#4c6085',
    ],
    [
      '碧海浮光',
      '#4593ae',
      '#a9dcda',
      '#fff1c9',
      '#fffce3',
      '#8dc4bf',
      '#46979d',
      '#155767',
      '#0b313e',
      '#4caaad',
    ],
    [
      '星河入海',
      '#111736',
      '#4c548b',
      '#e89e90',
      '#fdf1d1',
      '#935f7d',
      '#504570',
      '#242c51',
      '#0b132c',
      '#384278',
    ],
    [
      '杏花渡口',
      '#8b99b2',
      '#fcc7b7',
      '#ffeecc',
      '#fffce1',
      '#d7958e',
      '#915b77',
      '#4a3858',
      '#241934',
      '#906879',
    ],
    [
      '雨后空山',
      '#608287',
      '#b7cbc2',
      '#fcf1c9',
      '#fffedc',
      '#91a79e',
      '#597e7a',
      '#234c4c',
      '#112f34',
      '#6f9c94',
    ],
    [
      '暮色灯塔',
      '#544577',
      '#e47d76',
      '#ffd48e',
      '#fff1c5',
      '#b26964',
      '#764761',
      '#382c4c',
      '#191935',
      '#87566c',
    ],
    [
      '月下松涛',
      '#0e2538',
      '#22688b',
      '#9cd9de',
      '#edffff',
      '#5799a6',
      '#2d6b81',
      '#153951',
      '#081c30',
      '#22567a',
    ],
    [
      '长风过岭',
      '#387995',
      '#f8be6b',
      '#ffdd9c',
      '#fff7cc',
      '#d99a53',
      '#99554a',
      '#593843',
      '#211f2e',
      '#b16a51',
    ],
  ];
  function name(id) {
    return palettes[id % palettes.length][0];
  }
  function paint(canvas, id) {
    const c = canvas.getContext('2d');
    if (!c) return;
    const w = 1600,
      h = 900,
      small = canvas.width < 400;
    c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    let seed = (id * 11939 + 14729) >>> 0;
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const pick = (a, b) => a + (b - a) * random();
    const [_, top, mid, light, sun, far, hill, mountain, ink, lake] = palettes[id % 8],
      night = [2, 6].includes(id % 8);
    function fill(color, x, y, width, height) {
      c.fillStyle = color;
      c.fillRect(x, y, width, height);
    }
    function linear(a, b, y, z) {
      const g = c.createLinearGradient(0, y, 0, z);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      return g;
    }
    function disc(x, y, r, color) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
    }
    function shape(points, color) {
      c.fillStyle = color;
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.closePath();
      c.fill();
    }
    const x = pick(950, 1130),
      y = pick(346, 408),
      r = night ? 48 : pick(62, 83),
      line = 553;
    fill(linear(top, mid, 110, 450), 0, 0, w, 500);
    fill(linear(mid, light, 450, line), 0, 450, w, 160);
    const glow = c.createRadialGradient(x, y, 0, x, y, 450);
    glow.addColorStop(0, sun + '94');
    glow.addColorStop(1, sun + '00');
    fill(glow, 0, 0, w, line);
    if (night)
      for (let j = 0; j < 420; j++) {
        c.globalAlpha = pick(0.15, 0.88);
        disc(random() * w, pick(0, 415), pick(0.3, 1.5), sun);
      }
    c.globalAlpha = 1;
    disc(x, y, r, sun);
    for (let j = 0; j < 55; j++) {
      const cx = random() * w,
        cy = pick(156, 500),
        v = pick(16, 147);
      c.globalAlpha = pick(0.035, 0.26);
      shape(
        [
          [cx - v, cy],
          [cx, cy - pick(2, 10)],
          [cx + v * 0.4, cy - 4],
          [cx + 1.6 * v, cy + 2],
          [cx + 0.3 * v, cy + 5],
        ],
        sun,
      );
    }
    c.globalAlpha = 1;
    // Recursively subdivide the ridges to keep fine, irregular silhouettes.
    function ridge(x0, y0, x1, y1, a, out) {
      if (x1 - x0 < 3) {
        out.push([x0, y0]);
        return;
      }
      const xm = (x0 + x1) / 2,
        ym = (y0 + y1) / 2 + pick(-a, a);
      ridge(x0, y0, xm, ym, a * 0.56, out);
      ridge(xm, ym, x1, y1, a * 0.56, out);
    }
    for (let i = 0; i < 4; i++) {
      const points = [],
        color = [far, hill, mountain, ink][i];
      const center = x + pick(-100, 80),
        alt = pick(260, 405) + i * 17;
      ridge(0, alt, center, 474 + i * 36, 118 - i * 6, points);
      ridge(center, 474 + i * 36, w, alt + pick(-80, 75), 100, points);
      const back = linear(color, [light, far, hill, mountain][i], 320, line + 75);
      shape([...points, [w, 590], [0, 590]], back);
      c.globalAlpha = 0.18;
      for (let j = 0; j < points.length; j += 13) {
        const [a, b] = points[j],
          next = points.slice(j, j + 13);
        shape([...next, [a - 75, b + 97]], light + '55');
      }
      c.globalAlpha = 1;
    }
    fill(linear(mid, lake, line, 740), 0, line, w, 350);
    fill(linear(lake, ink, 740, 900), 0, 740, w, 160);
    for (let j = 0; j < 1600; j++) {
      const yy = pick(line, 900),
        xx = random() * w;
      c.globalAlpha = pick(0.09, 0.44);
      fill(j % 3 ? hill : light, xx, yy, pick(2, 70), pick(0.35, 1.6));
    }
    for (let j = 0; j < 320; j++) {
      const yy = pick(line, 810),
        xx = x + pick(-1, 1) * (30 + (yy - line) * 0.55) * random();
      c.globalAlpha = pick(0.25, 0.96) * (1 - (yy - line) / 330);
      fill(sun, xx, yy, pick(2, 52), pick(0.7, 2.8));
    }
    c.globalAlpha = 1;
    function pine(px, py, size) {
      fill(ink, px - size * 0.012, py - size, size * 0.024, size + 3);
      for (let z = 1; z < 13; z++) {
        const yy = py - size + size * z * 0.066,
          b = (z + 2) * size * 0.011;
        shape(
          [
            [px, yy - size * 0.16],
            [px - b * pick(0.6, 1.2), yy],
            [px, yy - 1],
            [px + b * pick(0.6, 1.2), yy + 3],
          ],
          ink,
        );
      }
    }
    for (const side of [0, 1]) {
      c.save();
      if (side) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      const pts = [],
        end = side ? pick(282, 384) : pick(550, 800);
      ridge(0, pick(365, 465), end, 626, 43, pts);
      shape([[0, 690], ...pts, [end, 626], [0, 699]], ink);
      for (let i = 0; i < pts.length; i += 2) {
        const [u, v] = pts[i];
        pine(u, v + 2, pick(18, 140) * (1 - u / end) + 4);
      }
      if (side && id % 2) {
        const [a, b] = pts[Math.floor(pts.length * 0.61)];
        shape(
          [
            [a - 14, b + 10],
            [a - 7, b - 67],
            [a + 7, b - 67],
            [a + 14, b + 10],
          ],
          sun,
        );
        fill(ink, a - 10, b - 84, 20, 17);
        fill(light, a - 6, b - 81, 12, 10);
        shape(
          [
            [a - 14, b - 84],
            [a, b - 96],
            [a + 14, b - 84],
          ],
          ink,
        );
        fill(ink, a - 13, b - 67, 26, 4);
        fill(mountain, a - 3, b - 48, 6, 8);
      }
      c.restore();
    }
    const ship = x + pick(-155, -70),
      sy = pick(596, 633);
    shape(
      [
        [ship - 30, sy],
        [ship + 26, sy - 1],
        [ship + 18, sy + 6],
        [ship - 21, sy + 6],
      ],
      ink,
    );
    fill(ink, ship, sy - 54, 1.6, 55);
    shape(
      [
        [ship - 2, sy - 53],
        [ship - 3, sy - 6],
        [ship - 22, sy - 6],
      ],
      sun,
    );
    shape(
      [
        [ship + 3, sy - 40],
        [ship + 18, sy - 6],
        [ship + 3, sy - 6],
      ],
      light,
    );
    c.globalAlpha = 0.48;
    for (let i = 0; i < 11; i++) fill(ink, ship - pick(7, 20), sy + 8 + i * 2, pick(8, 40), 1);
    c.globalAlpha = 1;
    for (let i = 0; i < 8; i++) {
      const a = x - 208 - i * 30 + pick(-12, 12),
        b = y - 8 + Math.sin(i * 0.69) * 29 + pick(-15, 15),
        size = pick(5, 13);
      c.beginPath();
      c.moveTo(a - size, b - 3);
      c.quadraticCurveTo(a - size * 0.3, b - 4, a, b + 3);
      c.quadraticCurveTo(a + size * 0.4, b - 5, a + size, b - 5);
      c.strokeStyle = ink;
      c.lineWidth = 1.8;
      c.stroke();
    }
    // One seeded grain tile prevents banding in the sky without a continuous render loop.
    if (!small) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 180;
      const t = tile.getContext('2d'),
        data = t.createImageData(180, 180);
      for (let i = 0; i < data.data.length; i += 4) {
        data.data[i] = data.data[i + 1] = data.data[i + 2] = random() > 0.5 ? 255 : 0;
        data.data[i + 3] = random() * 18;
      }
      t.putImageData(data, 0, 0);
      c.resetTransform();
      fill(c.createPattern(tile, 'repeat'), 0, 0, canvas.width, canvas.height);
    }
  }
  window.RizhiLandscape = { name, paint };
})();
