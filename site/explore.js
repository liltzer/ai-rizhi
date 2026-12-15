'use strict';
(() => {
  const stage = document.querySelector('.signal-art'),
    lucky = document.querySelector('#explore-enter');
  const name = document.getElementById('explore-name'),
    copy = document.getElementById('explore-copy'),
    hint = document.getElementById('interaction-hint');
  // Each polyline and its anchor lights are drawn in the same 100 x 70 view.
  const sky = [
    [
      'model',
      '开源模型',
      '#8ff5ff',
      'M20 20 50 5 80 20 80 50 50 65 20 50Z M20 20 50 35 80 20 M50 35V65 M50 5 50 35 20 50 M50 35 80 50',
      [
        [20, 20],
        [50, 5],
        [80, 20],
        [80, 50],
        [50, 65],
        [20, 50],
        [50, 35],
      ],
    ],
    [
      'workflow',
      '工作流',
      '#ffceb1',
      'M14 24 25 13 36 24 25 35Z M36 24H54L65 13 76 24 65 35 54 24 M65 35V52H46 M24 52 35 41 46 52 35 63Z',
      [
        [25, 13],
        [14, 24],
        [36, 24],
        [54, 24],
        [65, 13],
        [76, 24],
        [65, 35],
        [65, 52],
        [46, 52],
        [35, 41],
        [24, 52],
        [35, 63],
      ],
    ],
    [
      'software',
      'GitHub 工具',
      '#d7c5ff',
      'M30 14 8 34 30 55 M70 14 92 34 70 55 M60 5 40 63',
      [
        [30, 14],
        [8, 34],
        [30, 55],
        [70, 14],
        [92, 34],
        [70, 55],
        [60, 5],
        [40, 63],
      ],
    ],
    [
      'ai',
      'AI 资讯',
      '#ffe1a3',
      'M41 4 50 26 73 35 50 44 41 66 32 44 9 35 32 26Z M77 3 81 12 91 16 81 20 77 29 73 20 63 16 73 12Z',
      [
        [41, 4],
        [50, 26],
        [73, 35],
        [50, 44],
        [41, 66],
        [32, 44],
        [9, 35],
        [32, 26],
        [77, 3],
        [91, 16],
        [77, 29],
        [63, 16],
      ],
    ],
    [
      'space',
      '在线体验',
      '#a3e8ff',
      'M15 11H85V51H15Z M15 22H85 M38 62H62 M50 51V62 M43 30 60 37 43 44Z',
      [
        [15, 11],
        [85, 11],
        [15, 51],
        [85, 51],
        [15, 22],
        [85, 22],
        [50, 51],
        [38, 62],
        [62, 62],
        [43, 30],
        [60, 37],
        [43, 44],
      ],
    ],
    [
      'games',
      '主机与 PC',
      '#b4eacf',
      'M22 15 39 15 46 21 55 21 62 15 78 15 88 36 91 56 81 60 65 45 35 45 19 60 9 56 12 36Z M21 31H37 M29 23V39 M65 34 75 27',
      [
        [22, 15],
        [39, 15],
        [46, 21],
        [55, 21],
        [62, 15],
        [78, 15],
        [88, 36],
        [91, 56],
        [81, 60],
        [65, 45],
        [35, 45],
        [19, 60],
        [9, 56],
        [12, 36],
        [21, 31],
        [37, 31],
        [29, 23],
        [29, 39],
        [65, 34],
        [75, 27],
      ],
    ],
    [
      'films',
      '电影',
      '#ffb997',
      'M17 28 78 4 82 15 21 37 17 28 M21 37H84V63H21Z M21 46H84 M34 21 45 28 M53 14 64 21 M40 37 32 46 M63 37 55 46 M80 37 72 46',
      [
        [17, 28],
        [78, 4],
        [82, 15],
        [21, 37],
        [84, 37],
        [84, 63],
        [21, 63],
        [21, 46],
        [84, 46],
        [34, 21],
        [45, 28],
        [53, 14],
        [64, 21],
        [40, 37],
        [32, 46],
        [63, 37],
        [55, 46],
      ],
    ],
    [
      'world',
      '国内外要闻',
      '#9edcff',
      'M50 4 71 13 80 34 71 56 50 65 29 56 20 34 29 13Z M50 4 36 18 34 34 36 50 50 65 64 50 66 34 64 18Z M20 34H80 M29 13 36 18H64L71 13 M29 56 36 50H64L71 56',
      [
        [50, 4],
        [71, 13],
        [80, 34],
        [71, 56],
        [50, 65],
        [29, 56],
        [20, 34],
        [29, 13],
        [36, 18],
        [34, 34],
        [36, 50],
        [64, 50],
        [66, 34],
        [64, 18],
      ],
    ],
    [
      'novel',
      '小说',
      '#ffd9a0',
      'M8 13 30 9 50 20 70 9 92 13V54L69 51 50 61 31 51 8 54Z M50 20V61 M20 24 30 23 40 28 M60 28 70 23 80 24',
      [
        [8, 13],
        [30, 9],
        [50, 20],
        [70, 9],
        [92, 13],
        [92, 54],
        [69, 51],
        [50, 61],
        [31, 51],
        [8, 54],
        [20, 24],
        [40, 28],
        [60, 28],
        [80, 24],
      ],
    ],
    [
      'story',
      '每日故事',
      '#ffeabf',
      'M53 5 34 13 24 30 27 50 43 62 62 63 80 51 61 51 46 41 42 24Z M72 8 76 19 88 23 76 27 72 38 68 27 56 23 68 19Z',
      [
        [53, 5],
        [34, 13],
        [24, 30],
        [27, 50],
        [43, 62],
        [62, 63],
        [80, 51],
        [61, 51],
        [46, 41],
        [42, 24],
        [72, 8],
        [88, 23],
        [72, 38],
        [56, 23],
      ],
    ],
  ];
  const buttons = sky.map(([id, label, color, path, lights], i) => {
    const button = document.createElement('button');
    button.className = 'waypoint';
    button.dataset.explore = id;
    button.setAttribute('aria-label', label);
    button.style.setProperty('--star', color);
    button.style.setProperty('--aura', color + 'ac');
    button.style.setProperty('--wash', color + '19');
    // Geometry is local artwork only. News and titles are added using textContent.
    button.innerHTML =
      '<svg viewBox="0 0 100 70" aria-hidden="true"><path d="' +
      path +
      '"/>' +
      lights
        .map(([x, y], n) => '<circle cx="' + x + '" cy="' + y + '" r="' + (n % 3 ? 1.5 : 2.5) + '"/>')
        .join('') +
      '<path class="flare" transform="translate(' +
      lights[0].join(' ') +
      ')" d="M0 -9 1.4 -1.4 8 0 1.4 1.4 0 9 -1.4 1.4 -8 0 -1.4 -1.4Z"/></svg>';
    const caption = document.createElement('span');
    caption.textContent = label;
    button.append(caption);
    stage.append(button);
    return button;
  });
  let selected = 0,
    drag = null,
    offset = 0,
    columns = 5,
    raf = 0,
    skipUntil = 0,
    delta = 0,
    lastWheel = 0,
    lastInput = 0;
  const modulo = (n, max) => ((n % max) + max) % max;
  const rich = () =>
    document.documentElement.dataset.motion === 'rich' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;
  function place() {
    buttons.forEach((button, i) => {
      const col = modulo((i % 5) + offset + 0.5, 5) - 0.5;
      const x = ((col + 0.5) * 100) / columns;
      const top = [27, 20, 29, 21, 26, 72, 65, 76, 68, 73][i];
      const y = columns < 4 ? (i < 5 ? 25 : 73) + (i % 2 ? 2 : -2) : top;
      button.style.left = x + '%';
      button.style.top = y + '%';
      button.tabIndex = x > 0 && x < 100 ? 0 : -1;
    });
    stage.dataset.offset = String(Math.round(offset * 100) / 100);
    stage.dispatchEvent(new CustomEvent('mapmove', { detail: { offset, columns } }));
  }
  function size() {
    const w = stage.getBoundingClientRect().width;
    if (!w) return;
    columns = w < 420 ? 3 : w < 555 ? 4 : 5;
    stage.style.setProperty('--hit-size', 88 / columns + '%');
    place();
  }
  if (window.ResizeObserver) new ResizeObserver(size).observe(stage);
  else window.addEventListener('resize', size);
  size();
  function slide(to) {
    cancelAnimationFrame(raf);
    const start = performance.now(),
      from = offset;
    function step(now) {
      const k = rich() ? Math.min(1, Math.max(0, (now - start) / 390)) : 1;
      offset = from + (to - from) * (1 - (1 - k) ** 3);
      place();
      if (k < 1) raf = requestAnimationFrame(step);
    }
    if (!rich()) {
      offset = to;
      place();
    } else raf = requestAnimationFrame(step);
  }
  function select(i) {
    selected = modulo(i, sky.length);
    const [id, label] = sky[selected];
    stage.dataset.scene = id;
    buttons.forEach((b, n) => b.classList.toggle('explore-selected', n === selected));
    const preview = window.RizhiAtlas?.preview(id);
    name.textContent = label;
    copy.textContent = preview ? preview.title + ' ↗' : '进入' + label + ' ↗';
    copy.onclick = preview?.open || (() => navigate(selected));
    hint.textContent = '已选中' + label;
  }
  function navigate(i) {
    select(i);
    document.dispatchEvent(new CustomEvent('rizhi:explore', { detail: { kind: sky[selected][0] } }));
  }
  function shift(direction) {
    const end = Math.round(offset) - direction;
    slide(end);
    select(modulo(-end, 5) + (selected >= 5 ? 5 : 0));
  }
  document.getElementById('sky-next').onclick = () => shift(1);
  document.getElementById('sky-prev').onclick = () => shift(-1);
  copy.onclick = () => shift(1);
  const random = () => window.RizhiAtlas?.random();
  lucky.onclick = (e) => {
    if (!e.detail || performance.now() >= skipUntil) random();
  };
  buttons.forEach((b, i) => {
    b.addEventListener('pointerenter', (e) => {
      if (
        e.pointerType === 'mouse' &&
        !drag &&
        !stage.classList.contains('swirling') &&
        performance.now() >= skipUntil
      )
        select(i);
    });
    b.onfocus = () => select(i);
    b.onclick = (e) => {
      if (!e.detail || performance.now() >= skipUntil) navigate(i);
    };
    b.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const n =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? 9
            : ['ArrowUp', 'ArrowDown'].includes(e.key)
              ? (i + 5) % 10
              : modulo((i % 5) + (e.key === 'ArrowRight' ? 1 : -1), 5) + (i >= 5 ? 5 : 0);
      if (buttons[n].tabIndex < 0) {
        cancelAnimationFrame(raf);
        offset = -(n % 5);
        place();
      }
      buttons[n].focus({ preventScroll: true });
    };
  });
  function start(e, star) {
    if (drag || e.button !== 0) return;
    cancelAnimationFrame(raf);
    skipUntil = 0;
    const target = star ? lucky : e.target.closest('.waypoint') || stage;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      origin: offset,
      initial: selected,
      star,
      target,
      moved: false,
      hit: -1,
    };
    target.setPointerCapture?.(e.pointerId);
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 7) return;
    drag.moved = true;
    if (drag.star) {
      lucky.classList.add('dragging');
      lucky.style.setProperty('--orb-x', dx + 'px');
      lucky.style.setProperty('--orb-y', dy + 'px');
      const box = stage.getBoundingClientRect();
      let distance = Infinity,
        index = -1;
      if (e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom)
        buttons.forEach((b, i) => {
          if (b.tabIndex < 0) return;
          const r = b.getBoundingClientRect();
          const d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
          if (d < distance) {
            index = i;
            distance = d;
          }
        });
      if (drag.hit !== index && index >= 0) select(index);
      drag.hit = index;
    } else {
      stage.classList.add('swirling');
      offset = drag.origin + (dx * columns) / stage.getBoundingClientRect().width;
      place();
    }
  }
  function end(e, aborted) {
    if (!drag || drag.id !== e.pointerId) return;
    const old = drag;
    drag = null;
    stage.classList.remove('swirling');
    lucky.classList.remove('dragging');
    if (!old.moved) {
      if (offset !== Math.round(offset)) slide(Math.round(offset));
      return;
    }
    skipUntil = performance.now() + 270;
    if (old.star) {
      if (!aborted && old.hit >= 0) navigate(old.hit);
      else select(old.initial);
      return;
    }
    const end = aborted ? Math.round(old.origin) : Math.round(offset);
    slide(end);
    if (!aborted) select(modulo(-end, 5));
  }
  for (const target of [stage, lucky]) {
    target.addEventListener('pointerdown', (e) => start(e, target === lucky));
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', (e) => end(e, false));
    for (const event of ['pointercancel', 'lostpointercapture'])
      target.addEventListener(event, (e) => end(e, true));
  }
  // Keep the page's vertical wheel behavior. One deliberate gesture advances one column.
  stage.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || drag) return;
      const now = performance.now();
      if (now - lastInput > 280) delta = 0;
      lastInput = now;
      delta += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 16 : 1);
      if (Math.abs(delta) < 32 || (lastWheel && now - lastWheel < 460)) return;
      shift(Math.sign(delta));
      lastWheel = now;
      delta = 0;
    },
    { passive: true },
  );
})();
