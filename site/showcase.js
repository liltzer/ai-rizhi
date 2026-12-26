'use strict';
window.RizhiShowcase = (() => {
  // Public pages which can be visited directly, kept separate from automatic indexes.
  const bookmarks = {
    novels: [
      ['菠萝包', '轻小说', 'https://book.sfacg.com/'],
      ['刺猬猫', '二次元', 'https://www.ciweimao.com/'],
      ['轻之文库', '原创轻小说', 'https://www.linovel.net/'],
      ['爱奇艺小说', '影视原著', 'https://wenxue.iqiyi.com/'],
      ['话本小说', '同人创作', 'https://www.ihuaben.com/'],
      ['飞卢', '穿越与冒险', 'https://b.faloo.com/'],
    ],
    comics: [
      ['漫客栈', '原创国漫', 'https://www.mkzhan.com/'],
      ['LINE WEBTOON', '繁体条漫', 'https://www.webtoons.com/zh-hant/'],
    ],
  };
  function direct({ comic, el, link }) {
    const block = el('aside', null, 'outlets');
    block.append(el('b', '更多平台 · 直达原站'), el('p', '以下站点可直接浏览，作品暂不参与站内搜索。'));
    const grid = el('div');
    for (const [name, tag, url] of bookmarks[comic ? 'comics' : 'novels']) {
      const a = link(name + ' ↗', url);
      a.append(el('small', tag));
      grid.append(a);
    }
    block.append(grid);
    return block;
  }
  // Draw the skyline and ink silhouettes from a title seed. Feed text never enters SVG markup.
  let serial = 0;
  const themes = [
    ['#162841', '#627da6', '#f9b592', '#fdedbd', '#303a64', '#141931'],
    ['#143c43', '#318682', '#e7c683', '#fff5c5', '#165052', '#0f2f34'],
    ['#4a2035', '#b84c4c', '#ffb758', '#fff0bd', '#762839', '#31172c'],
    ['#262443', '#6b5692', '#e8878b', '#fff3ce', '#543361', '#251e3e'],
    ['#183250', '#396797', '#9ddde2', '#e7fff9', '#235078', '#081b32'],
  ];
  function illustration(row, wide = false) {
    let seed = parseInt(row.id.slice(-7), 16) || 17;
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const c = !!row.comic && !['古风穿越', '冒险热血'].includes(row.category);
    const theme = themes[Math.floor(random() * themes.length)];
    const [night, mid, horizon, glow, far, ink] = theme;
    const id = 'horizon' + ++serial;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', wide ? '0 0 810 256' : '420 0 180 256');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    svg.style.setProperty('--hue', night);
    const rect = (x, y, w, h, fill) =>
      '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"/>';
    const line = (d, f, w = 1) =>
      '<path d="' + d + '" fill="none" stroke="' + f + '" stroke-width="' + w + '"/>';
    const shape = (d, f) => '<path d="' + d + '" fill="' + f + '"/>';
    const dot = (x, y, r, f) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"/>';
    const sun = wide ? 465 + Math.floor(random() * 90) : 476 + Math.floor(random() * 68),
      alt = wide ? 94 : 125;
    let art =
      '<defs><linearGradient id="' +
      id +
      '" x2="0" y2="1"><stop stop-color="' +
      night +
      '"/><stop offset=".36" stop-color="' +
      mid +
      '"/><stop offset=".72" stop-color="' +
      horizon +
      '"/><stop offset="1" stop-color="' +
      far +
      '"/></linearGradient><pattern id="' +
      id +
      'p" patternUnits="userSpaceOnUse" width="4" height="4"><circle cx="2" cy="2" r=".8" opacity=".5" fill="' +
      ink +
      '"/></pattern></defs>';
    art += rect(0, 0, 810, 256, 'url(#' + id + ')');
    for (let i = 0; i < (wide ? 90 : 16); i++)
      art += dot(
        Math.floor((wide ? 0 : 420) + random() * (wide ? 810 : 180)),
        Math.floor(random() * 110),
        i % 7 === 2 ? 1 : 0.56,
        glow,
      );
    art +=
      '<g class="distant">' +
      dot(sun, alt, 58, glow + '17') +
      dot(sun, alt, 46, glow + '3b') +
      dot(sun, alt, 42, glow);
    for (let i = 0; i < 16; i++) {
      const x = 320 + Math.floor(random() * 470),
        y = 70 + Math.floor(random() * 88);
      art += shape('M' + x + ' ' + y + 'l37 -1 18 -3 14 2 65 3Z', glow + '50');
    }
    art += '</g>';
    for (let i = 0; i < 3; i++) {
      let d = 'M0 262';
      for (let j = 0; j <= 46; j++) {
        const x = j * 18,
          y = Math.round(171 + i * 27 - 16 * Math.sin(j * 0.41 + i * 2) - random() * 28);
        d += 'L' + x + ' ' + y;
      }
      art += shape(d + 'V262Z', i === 0 ? far + '63' : i === 1 ? far + 'a1' : ink);
    }
    if (c) {
      for (let i = 0; i < 2; i++) {
        for (let x = wide ? 32 : 393; x < (wide ? 825 : 602);) {
          const w = Math.floor(12 + random() * 28),
            y = Math.round((i === 0 ? 148 : 180) + random() * 51);
          const f = i === 0 ? far : ink;
          art += rect(x, y, w, 268 - y, f) + rect(x + 2, y - 6, 6, 7, f);
          for (let a = 0; a < 6; a++)
            if (random() < 0.55)
              art += rect(
                x + 3 + Math.floor(random() * (w - 7)),
                y + 3 + a * 6,
                random() > 0.5 ? 2 : 4,
                2,
                glow,
              );
          x += w + 1;
        }
      }
      const pole = wide ? 654 : 567;
      art += '<g class="foreground">' + rect(pole, 62, 6, 198, ink);
      for (const y of [66, 86, 102]) {
        art += rect(pole - 18, y, 42, 3, ink);
        art += line(
          'M160 -14Q390 ' + (y + 105) + ' ' + pole + ' ' + y + 'Q721 ' + (y + 30) + ' 844 ' + (y - 15),
          ink,
          1.45,
        );
        art += line('M370 -10Q494 ' + (y + 45) + ' ' + (pole + 16) + ' ' + (y - 1), ink, 0.9);
      }
      art += rect(285, 219, 550, 5, ink) + rect(285, 235, 550, 4, ink);
      for (let i = 300; i < 830; i += 24) art += rect(i, 219, 3, 40, ink);
      art += '</g>' + rect(0, 0, 810, 256, 'url(#' + id + 'p)');
    } else {
      const peak = 572;
      art +=
        '<g class="foreground">' +
        shape('M340 264 Q451 233 490 218L555 186L621 183L725 164L786 127L820 139V258Z', ink);
      for (const [x, y, sz] of [
        [peak, 126, 1],
        [611, 148, 0.67],
        [671, 101, 1.3],
        [785, 68, 2],
        [808, 32, 2.5],
        [420, 190, 1.2],
      ]) {
        art += '<g transform="translate(' + x + ' ' + y + ') scale(' + sz + ')">' + rect(-1, 0, 2, 86, ink);
        for (let j = 1; j <= 7; j++)
          art += shape(
            'M0 ' +
              (j * 8 - 12) +
              'l-' +
              (3 + j * 2) +
              ' ' +
              (j + 13) +
              'l' +
              (3 + j * 2) +
              ' -3l' +
              (3 + j * 2) +
              ' 3Z',
            ink,
          );
        art += '</g>';
      }
      for (let i = 0; i < 8; i++)
        art += line(
          'M' +
            Math.round(284 + random() * 193) +
            ' ' +
            Math.round(75 + random() * 49) +
            'q5 -2 10 3q3 -6 9 -7',
          ink,
          1.35,
        );
      art += '</g>';
    }
    svg.innerHTML = art;
    return svg;
  }
  const cursor = {};
  function banner({ list, api, el, btn, comic }) {
    const key = comic ? 'comics' : 'novels';
    const origin = Math.floor((Date.now() + 28800000) / 86400000);
    let at = list.findIndex((a) => a.id === cursor[key]);
    if (at < 0) at = origin % Math.min(35, list.length);
    const box = el('section', null, 'spotlight'),
      stage = el('div', null, 'spot-stage'),
      pages = el('div', null, 'spot-pages');
    box.setAttribute('aria-label', comic ? '漫画推荐' : '网文推荐');
    const previous = btn('←', () => turn(-1), 'spot-prev'),
      next = btn('→', () => turn(1), 'spot-next');
    previous.setAttribute('aria-label', '上一部推荐');
    next.setAttribute('aria-label', '下一部推荐');
    const index = el('span');
    pages.append(previous, index, next);
    box.append(stage, pages);
    const reduced = () =>
      document.documentElement.dataset.motion === 'off' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    function turn(step) {
      at = (at + step + list.length) % list.length;
      const a = list[at];
      cursor[key] = a.id;
      const text = el('div', null, 'spot-text');
      const small = el('span', a.company + '　 /　' + (a.tag || a.category));
      const title = btn(a.title, () => api.openArticle(a), 'spot-open');
      title.title = a.title;
      const read =
        window.RizhiFolio.launch(a, 'spot-more') || btn('查看简介　↗', () => api.openArticle(a), 'spot-more');
      const desc = el('p', a.summary);
      text.append(small, title, desc, read);
      const pic = el('div', null, 'spot-painting');
      pic.setAttribute('aria-hidden', 'true');
      box.dataset.subject = key;
      index.textContent = String(at + 1).padStart(2, '0') + ' / ' + list.length;
      stage.replaceChildren(pic, text);
      if (step && !reduced() && text.animate) {
        text.animate(
          [
            { opacity: 0.1, transform: 'translateX(' + step * 25 + 'px)' },
            { opacity: 1, transform: 'translateX(0)' },
          ],
          { duration: 270, easing: 'cubic-bezier(.2,.75,.26,1)' },
        );
        pic.animate(
          [
            { opacity: 0.34, scale: '1.055' },
            { opacity: 1, scale: '1' },
          ],
          { duration: 460, easing: 'ease-out' },
        );
      }
    }
    turn(0);
    let drag;
    box.onpointerdown = (e) => {
      if (!e.isPrimary || e.button || e.target.closest('button')) return;
      box.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    box.onpointermove = (e) => {
      if (reduced()) return;
      if (drag?.id === e.pointerId) {
        const dx = e.clientX - drag.x;
        stage.style.transform = 'translate3d(' + Math.tanh(dx / 140) * 57 + 'px,0,0)';
        return;
      }
      if (e.pointerType !== 'mouse') return;
      const rect = box.getBoundingClientRect();
      box.style.setProperty('--light-x', ((e.clientX - rect.left) / rect.width - 0.5) * 16 + 'px');
    };
    const finish = (e) => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      drag = null;
      stage.style.transform = '';
      if (e.type === 'pointerup' && Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy) * 1.15)
        turn(dx < 0 ? 1 : -1);
    };
    box.onpointerup = box.onpointercancel = box.onlostpointercapture = finish;
    box.onpointerleave = () => box.style.removeProperty('--light-x');
    box.onkeydown = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        turn(e.key === 'ArrowRight' ? 1 : -1);
      }
    };
    return box;
  }
  return { banner, print: (a) => illustration(a), direct, bookmarks };
})();
