'use strict';
// One sandbox, loaded only after a reader clicks. Extract IDs and construct
// the URL from supported routes. Never frame an arbitrary link in a feed.
window.RizhiFolio = (() => {
  let directory = {},
    pending,
    loadedAt = 0;
  async function load(force = false) {
    if (pending) return pending;
    if (!force && Date.now() - loadedAt < 60000) return;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 4500);
    pending = fetch('./folio.json?t=' + Date.now(), { cache: 'no-store', signal: abort.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (data?.manman && data['17k']) {
          directory = data;
          loadedAt = Date.now();
        }
      })
      .catch(() => {}) // A missing directory must never hide the regular shelf.
      .finally(() => {
        pending = null;
        clearTimeout(timer);
      });
    return pending;
  }
  function entry(row, selected) {
    const url = row.sources?.[0]?.url;
    if (typeof url !== 'string' || !row.webNovel) return;
    const qm = /^https:\/\/www\.qimao\.com\/shuku\/([0-9]{1,15})\/$/.exec(url);
    if (qm && !row.comic)
      return {
        source: '七猫中文网',
        href: 'https://www.qimao.com/reader/index/' + qm[1] + '/',
        name: 'book_' + qm[1], // Next/previous controls target this window.
      };
    const route = row.comic
      ? /^https:\/\/www\.manmanapp\.com\/comic-([0-9]{1,15})\.html$/
      : /^https:\/\/www\.17k\.com\/book\/([0-9]{1,15})\.html$/;
    const id = route.exec(url)?.[1];
    if (!id) return;
    const listing = directory[row.comic ? 'manman' : '17k']?.[id];
    const menu =
      !row.comic && Array.isArray(listing?.menu)
        ? listing.menu
            .slice(0, 80)
            .filter(
              (v) =>
                Array.isArray(v) &&
                typeof v[0] === 'string' &&
                /^[0-9]{1,20}$/.test(v[0]) &&
                typeof v[1] === 'string',
            )
        : [];
    const chapter = menu.some(([code]) => code === selected) ? selected : listing?.first;
    if (typeof chapter !== 'string' || !/^[0-9]{1,20}$/.test(chapter)) return;
    return row.comic
      ? { source: '漫漫漫画', href: 'https://www.manmanapp.com/comic/detail-' + chapter + '.html' }
      : {
          source: '17K 小说网',
          href: 'https://www.17k.com/chapter/' + id + '/' + chapter + '.html',
          menu,
          chapter,
        };
  }
  function make(tag, cls, text) {
    const n = document.createElement(tag);
    n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function button(text, cls, action) {
    const b = make('button', cls, text);
    b.type = 'button';
    b.onclick = action;
    return b;
  }
  let openPage = null;
  const dialog = make('dialog', 'folio-reader');
  dialog.setAttribute('aria-labelledby', 'folio-title');
  const head = make('div', 'folio-head');
  const label = make('div', 'folio-label');
  const source = make('small', 'folio-source');
  const title = make('strong', 'folio-title');
  title.id = 'folio-title';
  label.append(source, title);
  const outside = make('a', 'folio-out', '去原站 ↗');
  outside.target = '_blank';
  outside.rel = 'noopener noreferrer';
  const focus = button('专注', 'folio-focus', () => setFocused(!dialog.classList.contains('folio-focused')));
  focus.setAttribute('aria-pressed', 'false');
  focus.title = '隐藏原站阅读工具栏';
  function setFocused(value) {
    dialog.classList.toggle('folio-focused', value);
    focus.setAttribute('aria-pressed', String(value));
    focus.textContent = value ? '显示工具' : '专注';
    focus.title = value ? '显示原站阅读工具栏' : '隐藏原站阅读工具栏';
  }
  dialog.addEventListener('cancel', (e) => {
    if (dialog.classList.contains('folio-focused')) {
      e.preventDefault();
      setFocused(false);
    }
  });
  dialog.addEventListener('close', () => setFocused(false));
  const hide = button('收起', 'folio-hide', () => dialog.close());
  hide.title = '在本页保留阅读窗口，切换作品后关闭';
  const close = button('✕', 'folio-close', () => {
    dialog.close();
    release();
  });
  close.setAttribute('aria-label', '关闭阅读并释放原站页面');
  const status = make('div', 'folio-hint');
  const note = make('span', '');
  const retry = button('重试', 'folio-retry', () => {
    if (openPage) open(openPage.row, true, openPage.chapter);
  });
  // 17K's mobile page may omit pagination. Only offer links that the
  // publisher marks as ordinary chapters, each in its own official reader.
  const jump = make('select', 'folio-jump');
  jump.setAttribute('aria-label', '选择 17K 公开章节');
  jump.onchange = () => {
    if (openPage && jump.value) open(openPage.row, true, jump.value);
  };
  const canvas = make('div', 'folio-window');
  const dimmer = make('label', 'folio-light', '亮度');
  const level = make('input', '');
  level.type = 'range';
  level.setAttribute('aria-label', '原站阅读亮度');
  level.min = '50';
  level.max = '100';
  level.step = '5';
  level.value = '100';
  try {
    const saved = Number(localStorage.getItem('rizhi-folio-brightness'));
    if (saved >= 50 && saved <= 100) level.value = String(saved);
  } catch {}
  const setLight = () => {
    canvas.style.filter = level.value === '100' ? 'none' : 'brightness(' + level.value + '%)';
    level.setAttribute('aria-valuetext', level.value + '%');
  };
  setLight();
  level.oninput = setLight;
  level.onchange = () => {
    try {
      localStorage.setItem('rizhi-folio-brightness', level.value);
    } catch {}
  };
  dimmer.append(level);
  status.append(jump, note, dimmer, retry);
  head.append(label, outside, focus, hide, close);
  dialog.append(head, canvas, status);
  document.body.append(dialog);
  function renew() {
    for (const b of document.querySelectorAll('button[data-folio]')) {
      b.textContent = openPage?.row.id === b.dataset.folio ? '接着读' : '原站模式';
    }
    for (const strip of document.querySelectorAll('.folio-pickup')) {
      strip.hidden = !openPage || String(!!openPage.row.comic) !== strip.dataset.comic;
      strip.textContent = strip.hidden ? '' : '接着读《' + openPage.row.title + '》';
    }
  }
  function release() {
    openPage = null;
    canvas.replaceChildren();
    renew();
  }
  function open(row, refresh = false, selected) {
    const target = entry(row, selected);
    if (!target) return;
    if (!dialog.open) dialog.showModal();
    if (!refresh && openPage?.row.id === row.id) return;
    openPage = { ...target, row };
    jump.hidden = !(target.menu?.length > 1);
    jump.replaceChildren();
    if (!jump.hidden) {
      const placeholder = new Option('选章 · ' + target.menu.length + ' 节', '');
      placeholder.disabled = true;
      jump.append(placeholder);
      for (const [code, label] of target.menu) jump.append(new Option(label, code));
      jump.value = '';
    }
    title.textContent = row.title;
    source.textContent = target.source + ' · 原站模式';
    outside.href = row.sources[0].url;
    note.textContent = '正在打开原站…';
    const frame = make('iframe', 'folio-frame');
    if (target.name) frame.name = target.name;
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    frame.title = target.source + '《' + row.title + '》';
    frame.onload = () => {
      if (frame.isConnected) note.textContent = '原站排版，遇到空白或登录提示可点「去原站」。';
    };
    frame.src = target.href;
    canvas.replaceChildren(frame);
    renew();
  }
  function pickup(comic) {
    const b = button('', 'folio-pickup', () => {
      if (openPage) open(openPage.row);
    });
    b.dataset.comic = String(comic);
    b.hidden = !openPage || !!openPage.row.comic !== comic;
    if (!b.hidden) b.textContent = '接着读《' + openPage.row.title + '》';
    return b;
  }
  function launch(row, cls = 'folio-go') {
    const target = entry(row);
    if (!target) return;
    const b = button(openPage?.row.id === row.id ? '接着读' : '原站模式', cls, () => open(row));
    b.title = '在这里打开' + target.source + '的阅读页';
    b.dataset.folio = row.id;
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-label', '在日知使用原站模式读《' + row.title + '》');
    return b;
  }
  function append(root, row) {
    function mount() {
      const b = launch(row);
      if (b) root.append(b);
      const info = root.querySelector('.translation-note');
      if (info)
        info.textContent = b
          ? '站内显示' + entry(row).source + '的官方页面，登录和付费规则与原站相同。'
          : '本书暂只提供原站阅读，章节和收费以原站为准。';
    }
    if (pending) {
      const stamp = root.querySelector('h2');
      pending.then(() => {
        if (stamp && root.contains(stamp)) mount();
      });
    } else mount();
  }
  return { entry, load, launch, pickup, append };
})();
