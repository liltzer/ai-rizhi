'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const stack = $('stack'),
    quiet = $('quiet'),
    cover = stack.closest('.cover'),
    gallery = window.RizhiGallery,
    live = window.RizhiLive;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = () => !reduced.matches && document.documentElement.dataset.motion !== 'off';
  const labels = {
    nature: '自然风光',
    street: '人文摄影',
    city: '城市建筑',
    cosmos: '浩瀚宇宙',
    car: '跑车',
    portrait: '女性人像',
    film: '电影静帧',
  };
  const offset = () => window.RizhiDay.dayIndex() - Date.UTC(2026, 11, 16) / 86400000;
  // Start the first spread with three contrasting subjects from the local fallback.
  const opening = ['wm-179962435', 'wm-82633682', 'op-9688668869'];
  let key = '',
    list = [],
    start = 0,
    grab = null,
    blockClick = false;
  function mode(hide) {
    cover.classList.toggle('quiet', hide);
    quiet.setAttribute('aria-pressed', String(hide));
    quiet.querySelector('span').textContent = hide ? '相片' : '纯净';
    quiet.title = hide ? '显示相片' : '隐藏相片';
    quiet.setAttribute('aria-label', quiet.title);
  }
  try {
    mode(localStorage.getItem('rizhi-quiet') === 'yes');
  } catch {}
  quiet.onclick = () => {
    const hide = !cover.classList.contains('quiet');
    mode(hide);
    try {
      localStorage.setItem('rizhi-quiet', hide ? 'yes' : 'no');
    } catch {}
  };
  const print = (id, index) => {
    const p = gallery.get(id);
    const button = document.createElement('button');
    const img = gallery.image(p, true);
    img.alt = '';
    img.loading = 'eager';
    img.draggable = false;
    button.dataset.id = p.id;
    button.dataset.place = index;
    button.className = 'print';
    const name = document.createElement('span');
    name.textContent = labels[p.category];
    const number = document.createElement('small');
    number.textContent = 'Nº ' + String(((start + index) % list.length) + 1).padStart(2, '0');
    button.title = p.title + ' · ' + p.author + ' / ' + p.source + ' · ' + p.license;
    button.setAttribute('aria-label', '设为壁纸 · ' + button.title);
    button.append(img, name, number);
    button.onclick = (e) => {
      if (blockClick && e.detail) return;
      gallery.apply(p.id);
    };
    img.addEventListener('unavailable', () => {
      if (button.isConnected && list.length > 3) {
        list = list.filter((other) => other !== id);
        start %= list.length;
        draw(0);
      }
    });
    return button;
  };
  function draw(dir) {
    if (!list.length) return;
    const group = [0, 1, 2].slice(0, list.length).map((i) => print(list[(start + i) % list.length], i));
    stack.replaceChildren(...group);
    if (dir && motion())
      for (const [i, b] of group.entries()) {
        b.animate(
          [
            { translate: dir * 62 + 'px 8px', opacity: 0.15 },
            { translate: '0px 0px', opacity: 1 },
          ],
          {
            duration: 340,
            delay: (dir === 1 ? 2 - i : i) * 45,
            fill: 'backwards',
            easing: 'cubic-bezier(.18,.75,.25,1)',
          },
        );
      }
  }
  function extend() {
    list = list.filter((id) => gallery.get(id));
    const seen = new Set(list);
    const loaded = live.candidates().filter((id) => !seen.has(id));
    if (loaded.length) list.splice(start + 3, 0, ...loaded);
  }
  function flip(dir) {
    extend();
    if (list.length < 2) return;
    start = (start + dir * 3 + list.length * 3) % list.length;
    draw(dir);
  }
  function update(filter) {
    const name = filter + '|' + offset();
    if (name === key) return;
    const items = live.current();
    if (!items.length) return;
    key = name;
    start = 0;
    const today = offset() === 0 ? opening : [];

    const ids = items.filter((x) => x.local).map((p) => p.id);
    const group = today.filter((id) => ids.includes(id));
    const rest = ids.filter((id) => !group.includes(id));
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    const available = live.candidates().filter((id) => !ids.includes(id));
    list = [...new Set([...group, ...available, ...rest])];
    draw(0);
  }
  $('print-prev').onclick = () => flip(-1);
  $('print-next').onclick = () => flip(1);
  stack.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    flip(e.key === 'ArrowLeft' ? -1 : 1);
    stack.children[1]?.focus({ preventScroll: true });
  };
  stack.onpointerdown = (e) => {
    if (e.button !== 0 || grab) return;
    const b = e.target.closest('.print');
    if (!b) return;
    blockClick = false;
    grab = { id: e.pointerId, x: e.clientX, button: b };
    b.setPointerCapture(e.pointerId);
  };
  stack.onpointermove = (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    const delta = e.clientX - grab.x;
    if (Math.abs(delta) < 5 && !blockClick) return;
    blockClick = true;
    const b = grab.button;
    b.classList.add('held');
    b.style.setProperty('--swipe', delta + 'px');
    b.style.setProperty('--twist', Math.max(-20, Math.min(20, delta * 0.07)) + 'deg');
  };
  function release(e) {
    if (!grab || grab.id !== e.pointerId) return;
    const delta = e.clientX - grab.x;
    grab.button.classList.remove('held');
    grab = null;
    if (e.type === 'pointerup' && Math.abs(delta) > 32) flip(delta > 0 ? -1 : 1);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    stack.addEventListener(type, release);
  window.RizhiAlbum = { update };
  if ($('reel').children.length) {
    const s = window.RizhiDay.backup().wall;
    update(s.source + '|' + s.topic);
  }
})();
