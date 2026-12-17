// Small, seeded landscape illustrations for the reading room. All geometry is local.
'use strict';
(() => {
  const palettes = {
    恐怖小说: ['#101629', '#293e63', '#ad8c96', '#fff1c7', '#354766', '#1c283e', '#0c1124'],
    悬疑推理: ['#061b28', '#186471', '#f7ca85', '#fff9cb', '#256275', '#123648', '#061c2a'],
    笑话: ['#c2442a', '#fa8146', '#ffe99f', '#fff2b4', '#dc683e', '#ab3c32', '#5a1c2d'],
    逸闻趣事: ['#122c58', '#396faa', '#edba94', '#ffe6ac', '#354e75', '#202d58', '#111837'],
    荤段子: ['#311330', '#97365a', '#ff9167', '#ffdcad', '#962453', '#581437', '#270e28'],
    治愈短篇: ['#113e46', '#448983', '#ffcb8b', '#fff1c3', '#508277', '#265659', '#102f39'],
    小说: ['#362549', '#92648a', '#facca3', '#fff3c4', '#9a6078', '#5b415f', '#291e40'],
  };
  // Keep the same art for a title in the shelf, the carousel, and the reader.
  const plates = {
    恐怖小说: ['house', 'garage', 'city', 'house', 'train', 'light', 'sky', 'city'],
    悬疑推理: ['train', 'light', 'city', 'garage', 'house', 'sky'],
    逸闻趣事: ['sky', 'lake', 'city', 'light', 'air', 'house', 'lake', 'sky', 'train', 'city'],
    治愈短篇: ['lake', 'city', 'train', 'house', 'light', 'sky', 'air'],
    笑话: ['air', 'lake', 'train', 'city', 'light', 'house'],
    荤段子: ['city', 'lake', 'house', 'train', 'light', 'air'],
    小说: ['lake', 'house', 'train', 'light', 'air', 'city', 'sky'],
  };
  const alternate = [
    ['#200f26', '#673448', '#f18768', '#ffda91', '#793642', '#451935', '#210d20'],
    ['#0c232d', '#246460', '#ecd69b', '#ffe3a4', '#326466', '#163538', '#091f24'],
    ['#2e2153', '#68538e', '#ef9c7f', '#ffedb6', '#5a416d', '#382856', '#211b39'],
    ['#12192a', '#465658', '#bed4ce', '#fcf7dc', '#415d58', '#1f363c', '#0b1a20'],
    ['#8d3733', '#e6775b', '#ffd59d', '#fff1bf', '#bd584c', '#832f40', '#411633'],
  ];
  const numbers = new Map(),
    offsets = new Map();
  for (const item of window.RizhiShelf.items) {
    const index = offsets.get(item.genre) || 0;
    numbers.set(item.id, index);
    offsets.set(item.genre, index + 1);
  }
  let next = 0;
  function art(a, mini = false) {
    let seed = 17;
    for (const c of a.id) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const index = numbers.get(a.id) ?? (a.id.startsWith('story-') ? Number(a.id.slice(6)) : seed);
    const motif = (plates[a.category] || plates['治愈短篇'])[index % (plates[a.category]?.length || 7)];
    const variant =
      a.category === '恐怖小说' ? [0, 1, 2, 3, 4, 2, 4, 1][index % 8] : index % 3 === 0 ? 0 : (index % 5) + 1;
    const [top, mid, base, gold, far, near, ink] =
      alternate[variant - 1] || palettes[a.category] || palettes['治愈短篇'];
    const id = 'print' + ++next,
      dawn = motif === 'air',
      sun = 375 + Math.floor(rnd() * 125),
      sy = 70 + Math.floor(rnd() * 37);
    const shift = Math.floor(rnd() * 48) - 24;
    const view = mini ? '327 0 214 284' : '0 0 680 284';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', view);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    const path = (d, fill) => '<path fill="' + fill + '" d="' + d + '"/>';
    const stroke = (d, color, w = 1) =>
      '<path fill="none" stroke="' + color + '" stroke-width="' + w + '" d="' + d + '"/>';
    const circle = (x, y, r, color, opacity = 1) =>
      '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + color + '" opacity="' + opacity + '"/>';
    const rect = (x, y, w, h, fill) =>
      '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"/>';
    const group = (x, y, s, children) =>
      '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' + children + '</g>';
    const loop = (n, cb) => Array.from({ length: n }, (_, i) => cb(i)).join('');
    const ri = (n) => Math.floor(rnd() * n);
    const glow = (x, y, r) => circle(x, y, r, 'url(#' + id + 'g)');
    function hills(y, c, amp) {
      let v = ri(17);
      return path(
        'M-30 330' +
          loop(79, (i) => {
            v = 0.76 * v + ri(15) - 7;
            return (
              'L' +
              (i * 10 - 30) +
              ' ' +
              Math.round(y + v + amp * Math.sin(i / 5) + amp * 0.51 * Math.cos(i / 2.8))
            );
          }) +
          'V330Z',
        c,
      );
    }
    function fir(x, y, s, fill) {
      return group(
        x,
        y,
        s,
        path(
          'M-1 8L-1 -6L-12 -3L-5 -14L-10 -11L-4 -23L-7 -21L-2 -34L-4 -33L0 -49L4 -32L2 -34L7 -20L4 -23L10 -10L5 -14L13 -2L1 -6L1 8Z',
          fill,
        ),
      );
    }
    function balloon(x, y, s) {
      return group(
        x,
        y,
        s,
        path('M0 10L-5 10L-19 -9C-41 -53 41 -53 19 -9L5 10Z', ink) +
          path('M-3 10L-14 -10C-23 -49 23 -49 14 -10L3 10Z', base) +
          path('M-1 10L-6 -10C-10 -49 10 -49 6 -10L1 10Z', near) +
          rect(-4, 14, 8, 6, ink) +
          stroke('M-5 9L-3 16M5 9L3 16', ink, 0.8),
      );
    }
    let back =
      '<defs><linearGradient id="' +
      id +
      '" x2="0" y2="1"><stop stop-color="' +
      top +
      '"/><stop offset=".45" stop-color="' +
      mid +
      '"/><stop offset=".75" stop-color="' +
      base +
      '"/><stop offset="1" stop-color="' +
      near +
      '"/></linearGradient><radialGradient id="' +
      id +
      'g"><stop stop-color="' +
      gold +
      '" stop-opacity=".66"/><stop offset="1" stop-color="' +
      gold +
      '" stop-opacity="0"/></radialGradient></defs>';
    back += rect(-60, -40, 820, 380, 'url(#' + id + ')');
    if (!dawn)
      back += loop(mini ? 32 : 115, () =>
        circle(ri(680), ri(140), 0.25 + ri(11) / 10, '#fffce6', 0.2 + ri(8) / 10),
      );
    back += glow(sun, sy, 120) + circle(sun, sy, dawn ? 51 : 24 + ri(17), gold);
    back += loop(18, () =>
      group(
        ri(700),
        ri(161) + 23,
        0.5 + ri(12) / 10,
        path('M-95 0Q-54 -2 -30 -6T4 -5L21 -2Q46 -3 75 0Z', gold + '26'),
      ),
    );
    back += hills(149, far, 19) + hills(180, near, 15);
    let scene = '',
      front = '';
    if (['lake', 'air', 'light'].includes(motif)) {
      scene += rect(-20, 192, 730, 140, 'url(#' + id + ')') + rect(-20, 192, 730, 140, mid + 'be');
      scene += loop(mini ? 35 : 125, () => {
        const y = ri(91);
        return rect(sun - 20 - ri(y + 10) + ri(y + 10), 192 + y, 2 + ri(43), 1, gold + '8e');
      });
      scene += path('M130 215L304 164L349 181L408 215Z M515 200L600 153L700 143V200Z', near);
      if (motif === 'lake') {
        scene += group(
          440 + shift,
          216,
          0.86,
          path('M-27 -3H26L15 3H-16Z', ink) +
            path('M0 -7V-60L-24 -7Z M4 -48V-7H22Z', gold) +
            stroke('M2 0V-68', ink, 1.4) +
            path('M3 -68L16 -65L3 -62Z', '#df663c'),
        );
      } else if (motif === 'light') {
        scene += group(
          423 + shift,
          198,
          1,
          path('M-102 6L-59 -12L-39 -5L-17 -12H16L40 1L48 6Z', ink) +
            path('M-19 0L-11 -83H11L19 0Z', ink) +
            path('M-15 -26L-13 -43H13L15 -26Z', far) +
            rect(-15, -90, 30, 6, ink) +
            rect(-10, -109, 20, 19, ink) +
            rect(-7, -105, 14, 13, gold) +
            path('M-14 -109L0 -120L14 -109Z', ink) +
            glow(0, -99, 52) +
            path('M5 -100L228 -145V-72Z', gold + '4f'),
        );
      } else
        scene += balloon(407 + shift, 115, 1.24) + balloon(491 + shift, 87, 0.67) + balloon(361, 146, 0.39);
      front += path('M-30 174Q176 188 263 218L420 287L642 220L736 215V324H-30Z', ink);
    } else if (motif === 'train' || motif === 'city') {
      scene += loop(27, (i) => {
        const x = i * 26,
          y = 97 + ri(91);
        return (
          rect(x, y, 25, 185, near) +
          rect(x + 8, y - 7, 10, 8, near) +
          loop(5, (j) => rect(x + 4 + ri(3) * 6, y + 6 + ri(7) * 9, 3, 5, gold + '99'))
        );
      });
      if (motif === 'train') {
        scene +=
          rect(-25, 196, 770, 9, ink) +
          loop(9, (i) => group(i * 90 - 35, 205, 1, path('M0 0H94Q52 8 52 48V100H39V48Q39 8 0 0Z', ink))) +
          group(
            480 + shift,
            193,
            1,
            loop(3, (i) =>
              group(
                i * -98,
                0,
                1,
                path('M-95 0V-20Q-95 -26 -87 -26H-13Q0 -26 0 -12V0Z', ink) +
                  loop(10, (j) => rect(-88 + j * 8, -20, 5, 9, j % 3 === 1 ? base : gold)) +
                  rect(-96, -6, 96, 2, '#fb7148'),
              ),
            ) +
              glow(-2, -8, 23) +
              circle(-2, -8, 2, gold),
          );
        front +=
          stroke('M289 10Q405 146 550 58T740 28 M310 56Q450 146 570 95T790 80', ink, 1.6) +
          rect(540, 37, 5, 249, ink) +
          rect(523, 58, 38, 4, ink);
      } else {
        scene += path('M302 296V144L375 110L518 144V296Z', ink) + rect(373, 110, 10, 43, ink);
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 3; j++) {
            const x = 366 + i * 38,
              y = 157 + j * 49;
            scene +=
              rect(x, y, 25, 35, i === 2 && j === 0 ? gold : rnd() < 0.7 ? near : far) +
              rect(x + 12, y, 1, 35, ink) +
              rect(x, y + 14, 25, 1, ink);
          }
        scene += glow(454, 171, 29) + stroke('M230 78Q467 180 660 26', ink);
      }
      front += path('M-40 211L305 226L403 296H538L574 218L760 190V340H-40Z', ink);
    } else {
      if (motif === 'garage') {
        scene += group(
          438 + shift,
          204,
          1,
          path('M-86 0V-74H82V0Z', ink) +
            rect(-91, -78, 178, 6, near) +
            rect(-77, -73, 51, 73, near) +
            rect(-18, -73, 90, 73, near) +
            rect(-14, -69, 82, 68, ink) +
            stroke('M-16 -3V-69H69V-3 M-73 -60H-29 M-73 -55H-29', gold, 2) +
            rect(6, -94, 59, 12, gold) +
            glow(33, -87, 49) +
            path('M-3 -5V-29L8 -31L18 -48H45L55 -30L63 -28V-5Z', far) +
            path('M13 -31L21 -44H42L51 -31Z', near) +
            rect(2, -24, 12, 5, gold) +
            rect(47, -24, 12, 5, gold) +
            glow(52, -22, 19) +
            glow(8, -22, 19),
        );
        front +=
          path('M-20 202H710V319H-20Z', ink) +
          path('M442 202L458 202L439 282H353Z M482 202H494L560 282H504Z', gold + '40');
        front += loop(100, () => stroke('M' + ri(680) + ' ' + ri(285) + 'l-2 12', gold + '42', 0.7));
      } else if (motif === 'house') {
        scene += group(
          429 + shift,
          199,
          1,
          path(
            'M-82 7L-66 -35H-59V-73H-67L-37 -119L-36 -143L-34 -119L-8 -81L3 -81V-99H12V-81L37 -81L62 -45H53V11Z',
            ink,
          ) +
            path('M-52 -4V-73L-37 -97L-20 -72V-5 M-10 0V-44L19 -80L47 -44V0Z', near) +
            path('M-15 -42L19 -90L55 -42L19 -76Z', ink) +
            rect(-44, -66, 12, 20, ink) +
            rect(-44, -36, 12, 20, gold) +
            glow(-38, -28, 29) +
            rect(-39, -36, 2, 22, ink) +
            rect(-44, -28, 12, 2, ink) +
            rect(11, -33, 14, 36, ink) +
            circle(18, -50, 6, ink) +
            rect(30, -30, 9, 14, ink),
        );
        front +=
          path('M-10 225L298 222L395 189L488 188L685 239V318H-10Z', ink) +
          path('M417 196Q391 213 457 220T398 289H497Q534 248 462 231T419 196Z', near);
      } else {
        back +=
          stroke('M198 178Q358 -115 648 96 M252 144Q449 -77 641 124', gold + '75', 0.7) +
          stroke('M285 45L380 70L399 31L336 42L285 45', gold + '8f', 0.7) +
          circle(380, 70, 3, gold) +
          circle(399, 31, 2, gold);
        scene += group(
          438 + shift,
          207,
          1,
          path('M-53 4V-55H-45A45 45 0 0 1 45 -55H53V4Z', ink) +
            stroke('M-56 -50H56 M-37 -56A37 43 0 0 1 32 -76', far, 2) +
            path('M13 -86L64 -132L72 -120L20 -77Z', ink) +
            rect(-39, -35, 7, 21, gold) +
            rect(-26, -35, 7, 21, gold) +
            rect(-13, -35, 7, 21, gold) +
            glow(-22, -25, 31),
        );
        front += path('M-60 143L193 224L432 185L722 227V323H-60Z', ink);
      }
    }
    front += loop(mini ? 9 : 28, (i) => {
      const x = i % 2 ? 330 - ri(110) : 520 + ri(190);
      return fir(x, 232 + ri(38), 0.5 + ri(17) / 10, ink);
    });
    front += fir(300, 283, 3.9, ink) + fir(571, 263, 3.6, ink) + fir(635, 249, 4.4, ink);
    front += loop(6, (i) =>
      group(326 + ri(100), 45 + ri(57), 0.35 + ri(7) / 10, stroke('M-7 -2Q-1 -1 0 3Q1 -1 8 -5', ink, 1.6)),
    );
    // Only the illustration's internally generated coordinates and palette enter the SVG.
    svg.innerHTML = back + '<g class="scene-middle">' + scene + '</g><g class="scene-near">' + front + '</g>';
    return svg;
  }
  window.rizhiArt = art;
})();
