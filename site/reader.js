'use strict';
/* Independent of the feed: only load a full book when someone starts reading. */
(() => {
  const by = (id) => document.getElementById(id);
  const node = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const button = (cls, text, click, title) => {
    const b = node('button', cls, text);
    b.type = 'button';
    b.onclick = click;
    if (title) {
      b.title = title;
      b.setAttribute('aria-label', title);
    }
    return b;
  };
  const path = {
    back: 'M20 12H4m7-7-7 7 7 7',
    prev: 'm15 5-7 7 7 7',
    next: 'm9 5 7 7-7 7',
    book: 'M12 6C8 4 5 4 2 5v14q5-2 10 1 5-3 10-1V5c-3-1-6-1-10 1v14',
    toc: 'M3 5h1m5 0h12M3 12h1m5 0h12M3 19h1m5 0h12',
    size: 'm2 19 6-15 6 15M4.5 13h7m10.5 6v-8a4 4 0 1 0-1 6.8',
    tune: 'M3 6h8m4 0h6M3 18h3m4 0h11M13 4v4M8 16v4M3 12h12m4 0h2m-4-2v4',
    full: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
    close: 'M6 6l12 12M18 6 6 18',
    mark: 'M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-5-7 5Z',
    info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6m0-10v.1',
    hide: 'M7 7H3M7 7V3m10 4h4m-4 0V3M7 17H3m4 0v4m10-4h4m-4 0v4',
    open: 'M14 4h6v6m0-6-9 9m-2-8H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
    download: 'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',
    up: 'M12 20V4m-6 6 6-6 6 6',
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg',
      s = document.createElementNS(ns, 'svg'),
      p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'rd-glyph');
    s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', path[name] || name);
    s.append(p);
    return s;
  }
  function action(name, text, click, cls = '', label = '') {
    const b = button('rd-action ' + cls, '', click, text);
    b.append(icon(name));
    if (label) b.append(node('span', '', label));
    return b;
  }
  const bound = (v, min = 0, max = 1) => Math.min(max, Math.max(min, Number(v) || 0));
  const STORE = 'rizhi-reader-1';
  function get(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(STORE + key)) ?? fallback;
    } catch {
      return fallback;
    }
  }
  function set(key, value) {
    try {
      localStorage.setItem(STORE + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }
  const papers = {
    cream: ['柔和米色', '#f7f1e3', '#332d23', '#83633a'],
    white: ['白纸', '#fefefe', '#262a30', '#3651bb'],
    bamboo: ['竹青', '#e1ece2', '#1c3531', '#296953'],
    lilac: ['暮紫', '#efeaf6', '#3a3045', '#674691'],
    slate: ['雨夜', '#223042', '#d5e0ea', '#99c7f6'],
    ink: ['墨黑', '#151618', '#d2d1cb', '#dec39a'],
  };
  const turns = { slide: '平移', flip: '仿真', fade: '淡入', snap: '无动画', scroll: '滚动' };
  const turnPaths = {
    slide: 'M3 4h7v16H3zM14 4h7v5m0 6v5h-7m-1-8h9m-3-3 3 3-3 3',
    flip: 'M5 3h14v10l-7 8H5ZM12 21v-8h7M8 7h6M8 10h3',
    fade: 'M3 7h11v14H3zM8 3h11v13m-8-6v8M8 10v8M6 10v8',
    snap: 'M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5',
    scroll: 'M3 4h12v16H3Zm4 4h4m-4 4h4m-4 4h4M20 4v16m-2-3 2 3 2-3',
  };
  const defaults = {
    paper: 'cream',
    custom: '#f6ecd7',
    font: 'serif',
    size: 21,
    spacing: 1.95,
    width: 750,
    mode: 'slide',
    zoom: 100,
    fit: 'page',
    spread: 'single',
    scenery: 'inkwash',
    allowMotion: false,
  };
  let cfg,
    comic,
    book,
    section = 0,
    leaf = 0,
    total = 1,
    ratio = 0,
    closing = false,
    currentSlide,
    geometry,
    request = 0,
    persistTimer,
    resizeTimer,
    toastTimer,
    controlTimer;
  const cache = new Map(),
    index = window.RIZHI_SHELF || [];
  const positions = get('-places', {}),
    marks = get('-marks', {});
  const dlg = node('dialog', '');
  dlg.id = 'ink-reader';
  dlg.setAttribute('aria-labelledby', 'ink-title');
  const head = node('header', 'rd-head'),
    title = node('div', 'rd-caption'),
    label = node('strong'),
    sub = node('span', 'rd-subtitle');
  label.id = 'ink-title';
  const tip = node('span', 'rd-tip');
  tip.hidden = true;
  title.append(label, sub, tip);
  const quit = action('back', '退出阅读', close, 'rd-exit', '返回');
  const contents = action('toc', '目录与书签', () => panel('toc'), 'rd-contents', '目录');
  const prefs = action('tune', '翻页、纸色与排版', () => panel('prefs'), 'rd-prefs', '设置');
  const mark = action('mark', '添加书签', toggleMark, 'rd-mark'),
    full = action('full', '全屏', fullscreen, 'rd-full');
  const about = action('info', '作品来源与授权', () => panel('about'), 'rd-info');
  const tools = node('div', 'rd-tools');
  tools.append(about, mark, full, prefs);
  head.append(quit, contents, title, tools);
  const wide = matchMedia('(min-width:1080px) and (min-height:540px)');
  const stage = node('div', 'rd-stage'),
    view = node('div', 'rd-view'),
    body = node('article', 'rd-body');
  view.tabIndex = 0;
  view.setAttribute('aria-label', '正文。左右键翻页，点击中间收起或显示工具栏');
  view.append(body);
  const sidePrev = action('prev', '向前翻页', () => step(-1), 'rd-edge left');
  const sideNext = action('next', '向后翻页', () => step(1), 'rd-edge right');
  stage.append(view, sidePrev, sideNext);
  const foot = node('footer', 'rd-foot'),
    progress = node('input', 'rd-range'),
    pos = node('output', 'rd-pos');
  pos.setAttribute('aria-live', 'off');
  const prev = action('prev', '上一页', () => step(-1), 'rd-prev'),
    next = action('next', '下一页', () => step(1), 'rd-next');
  const prevChapter = button('rd-skip', '上一章', () => jump(section - 1, 0)),
    nextChapter = button('rd-skip', '下一章', () => jump(section + 1, 0));
  progress.type = 'range';
  progress.min = 0;
  progress.max = 1000;
  progress.step = 1;
  progress.setAttribute('aria-label', '当前章节阅读进度');
  const hide = action('hide', '收起工具栏，点击页面中央恢复', () => toggleBars(), 'rd-hide');
  foot.append(prevChapter, prev, progress, pos, next, nextChapter, hide);
  const veil = button('rd-veil', '', () => panel(''), '关闭面板'),
    drawer = node('aside', 'rd-drawer'),
    notice = node('p', 'rd-note');
  notice.setAttribute('role', 'status');
  drawer.setAttribute('aria-label', '阅读面板');
  const pane = node('div', 'rd-pane'),
    panelTitle = node('h2'),
    top = node('div', 'rd-drawer-head');
  const cancel = action('close', '关闭面板', () => panel(''));
  top.append(panelTitle, cancel);
  drawer.append(top, pane);
  veil.hidden = drawer.hidden = notice.hidden = true;
  const returnBars = button('rd-return', '显示工具栏', () => toggleBars(false));
  dlg.append(head, stage, foot, returnBars, veil, drawer, notice);
  document.body.append(dlg);
  function tell(text, delay = 1800) {
    clearTimeout(toastTimer);
    tip.hidden = true;
    notice.textContent = text;
    notice.hidden = false;
    toastTimer = setTimeout(() => {
      notice.hidden = true;
    }, delay);
  }
  for (const event of ['pointerdown', 'keydown', 'wheel'])
    dlg.addEventListener(
      event,
      () => {
        notice.hidden = tip.hidden = true;
      },
      { capture: true, passive: true },
    );
  function settings() {
    const saved = get(comic ? '-comic' : '-text', {});
    const a = {
      ...defaults,
      paper: getComputedStyle(document.documentElement).colorScheme === 'dark' ? 'ink' : defaults.paper,
      ...(comic ? { paper: 'ink', mode: matchMedia('(max-width: 660px)').matches ? 'scroll' : 'slide' } : {}),
      ...saved,
    };
    a.allowMotion = a.allowMotion === true;
    if (a.scenery !== 'plain') a.scenery = 'inkwash';
    if (a.spread !== 'double') a.spread = 'single';
    if (!Object.hasOwn(turns, a.mode)) a.mode = 'slide';
    if (a.paper !== 'custom' && !Object.hasOwn(papers, a.paper)) a.paper = 'cream';
    if (!/^#[a-f0-9]{6}$/i.test(a.custom)) a.custom = defaults.custom;
    if (!['width', 'page'].includes(a.fit)) a.fit = 'page';
    if (!['serif', 'sans', 'kai'].includes(a.font)) a.font = 'serif';
    a.size = bound(a.size, 15, 36);
    a.width = bound(a.width, 480, 1100);
    a.spacing = bound(a.spacing, 1.4, 2.6);
    a.zoom = bound(a.zoom, 50, 250);
    return a;
  }
  function apply() {
    const color = cfg.custom;
    const rgb = [1, 3, 5]
      .map((k) => parseInt(color.slice(k, k + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    const dark = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 < 0.18;
    const [, paper, fg, accent] =
      cfg.paper === 'custom'
        ? ['', color, dark ? '#fff' : '#080b0f', dark ? '#fff' : '#080b0f']
        : papers[cfg.paper];
    Object.assign(dlg.dataset, {
      font: cfg.font,
      scenery: cfg.scenery,
      paper: cfg.paper,
      mode: cfg.mode,
      fit: cfg.fit,
      kind: comic ? 'comic' : 'text',
      spread: !comic && cfg.mode !== 'scroll' ? cfg.spread : 'single',
    });
    for (const [key, value] of Object.entries({
      paper,
      fg,
      accent,
      measure: cfg.width + 'px',
      size: cfg.size + 'px',
      leading: cfg.spacing,
      zoom: cfg.zoom / 100,
    }))
      dlg.style.setProperty('--rd-' + key, value);
    dlg.classList.toggle('rd-zoomed', comic && (cfg.zoom > 100 || cfg.fit === 'width'));
  }
  function remember() {
    if (!book || !cfg || !dlg.open || !geometry || currentSlide?.from) return;
    const here = {
      id: book.id,
      chapter: book.chapters[section].id,
      index: section,
      ratio,
      at: Date.now(),
      location: anchor(),
    };
    if (!book.local) Object.assign(here, { name: book.title, title: book.chapters[section].title });
    positions[book.id] = here;
    if (!set('-places', positions) && !dlg.dataset.noStorage) {
      dlg.dataset.noStorage = '1';
      tell('浏览器存储不可用，本次进度仅在当前页面保留。');
    }
  }
  function toggleBars(forced) {
    const hide = typeof forced === 'boolean' ? forced : !dlg.classList.contains('rd-focus');
    if (dlg.classList.contains('rd-focus') === hide) return;
    const at = anchor();
    dlg.classList.toggle('rd-focus', hide);
    head.inert = foot.inert = hide;
    layout(ratio, at);
    if (hide) view.focus({ preventScroll: true });
  }
  function fullscreen() {
    const p = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen?.();
    if (!p) tell('浏览器不支持系统全屏，可点击页面中间隐藏工具栏');
    else
      p.then(() => {
        dlg.dataset.ownFull = String(!!document.fullscreenElement);
      }).catch(() => tell('浏览器不支持系统全屏，可点击页面中间隐藏工具栏'));
  }
  function reading() {
    start = null;
    skipClick = 0;
    wheelLock = wheelAt = wheelDistance = 0;
    document.documentElement.classList.add('reading-ink');
    if (!dlg.open) dlg.showModal();
    dlg.classList.remove('rd-focus');
    head.hidden = foot.hidden = false;
    panel('');
    notice.hidden = true;
    clearTimeout(resizeTimer);
    clearTimeout(persistTimer);
    clearTimeout(controlTimer);
    finishSlide();
  }
  function close() {
    if (closing || (!dlg.open && !book)) return;
    closing = true;
    start = null;
    request++;
    remember();
    if (dlg.open) dlg.close();
    if (dlg.dataset.ownFull === 'true' && document.fullscreenElement)
      document.exitFullscreen().catch(() => {});
    dlg.dataset.ownFull = 'false';
    document.documentElement.classList.remove('reading-ink');
    finishSlide();
    body.replaceChildren();
    pane.replaceChildren();
    geometry = null;
    const previous = book;
    book = null;
    clearTimeout(resizeTimer);
    clearTimeout(persistTimer);
    clearTimeout(controlTimer);
    if (previous?.dispose) previous.dispose();
    if (previous?.close) previous.close(positions[previous.id]);
    refreshShelf();
    window.dispatchEvent(new CustomEvent('rizhi-reading-changed'));
    closing = false;
  }
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (!drawer.hidden) panel('');
    else if (dlg.classList.contains('rd-focus')) toggleBars(false);
    else close();
  });
  dlg.addEventListener('close', () => {
    if (!dlg.open && book) close();
  });
  window.addEventListener('pagehide', remember);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) remember();
  });
  function logError(msg, retry) {
    body.replaceChildren();
    const block = node('div', 'rd-error');
    block.append(
      node('h3', '', msg),
      button('rd-option', '重试', retry),
      button('rd-option', '返回书架', close),
    );
    body.append(block);
  }
  async function load(id, opts = {}) {
    if (id.startsWith('story-')) {
      const found = window.RizhiStoryTexts?.find((i) => 'story-' + i.id === id);
      if (found?.author) return story(found);
    }
    const item = index.find((i) => i.id === id);
    if (!item) return;
    const serial = ++request;
    if (cache.has(id)) return launch(cache.get(id), opts);
    reading();
    geometry = null;
    label.textContent = item.title;
    view.scrollTo(0, 0);
    body.style.removeProperty('column-width');
    body.style.removeProperty('width');
    view.style.removeProperty('--rd-stop');
    const spread = wide.matches && dlg.dataset.spread === 'double';
    dlg.classList.remove('rd-zoomed');
    delete dlg.dataset.kind;
    delete dlg.dataset.mode;
    sub.textContent = '正在打开…';
    body.replaceChildren(node('div', 'rd-error', '正在加载目录…'));
    dlg.classList.add('rd-loading');
    quit.focus({ preventScroll: true });
    try {
      const url =
        item.collection === 'classics' ? './classics.json' : './editions/' + encodeURIComponent(id) + '.json';
      const res = await fetch(url + '?v=' + item.version);
      if (!res.ok) throw Error('book');
      let data = await res.json();
      if (item.collection === 'classics')
        data = {
          ...data.books.find((row) => row.title === item.title),
          id,
          licenseURL: 'https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans',
        };
      if (
        data.id !== id ||
        data.chapters?.length !== item.count ||
        data.chapters.some((c) => !c.title || !(item.kind === 'comic' ? c.pages?.length : c.text?.trim()))
      )
        throw Error('empty');
      if (serial !== request) return;
      if (cache.size >= 3) cache.delete(cache.keys().next().value);
      cache.set(id, data);
      launch(data, opts);
    } catch {
      if (serial === request) logError('这本书没有加载成功，请检查网络。', () => load(id, opts));
    }
  }
  function launch(item, options = {}) {
    request++;
    reading();
    dlg.classList.remove('rd-loading');
    book = item;
    comic = Boolean(item.chapters[0].pages);
    cfg = settings();
    const last = positions[item.id];
    const saved = last ? item.chapters.findIndex((c) => c.id === last.chapter) : -1;
    const target = options.index ?? Math.max(0, saved),
      where = options.ratio ?? (target === saved ? last.ratio : 0);
    label.textContent = book.title;
    prevChapter.textContent = comic ? '上一话' : '上一章';
    nextChapter.textContent = comic ? '下一话' : '下一章';
    prevChapter.hidden = nextChapter.hidden = item.chapters.length === 1;
    full.hidden = !document.documentElement.requestFullscreen;
    apply();
    jump(
      bound(target, 0, item.chapters.length - 1),
      where,
      options.ratio === undefined && target === saved ? last.location : null,
    );
    view.focus({ preventScroll: true });
    if (options.panel) panel(options.panel);
    else if (!get('-help', false)) {
      tip.textContent = cfg.mode === 'scroll' ? '上下滚动阅读' : '点两侧翻页';
      tip.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        tip.hidden = true;
      }, 2600);
      set('-help', true);
    }
  }
  function classic(item, i, offset, prefs = false) {
    const match = index.find((b) => b.title === item.title && b.kind === 'novel');
    if (match)
      return load(
        match.id,
        Number.isInteger(i) ? { index: i, ratio: offset || undefined, panel: prefs ? 'prefs' : '' } : {},
      );
    launch(
      {
        ...item,
        id: 'volume-' + (item.id || item.title),
        license: 'CC BY-SA 4.0',
        licenseURL: 'https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans',
      },
      { index: i, ratio: offset, panel: prefs ? 'prefs' : '' },
    );
  }
  function story(item, offset, prefs = false) {
    if (!item?.author) return;
    launch(
      {
        ...item,
        id: 'story-' + item.id,
        chapters: [item],
        license: 'CC BY-SA 4.0',
        licenseURL: 'https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans',
      },
      { ratio: offset || undefined, panel: prefs ? 'prefs' : '' },
    );
  }
  const isScroll = () => cfg.mode === 'scroll';
  function jump(i, where = 0, location = null) {
    if (!book || i < 0 || i >= book.chapters.length) return;
    clearTimeout(persistTimer);
    finishSlide();
    panel('');
    section = i;
    const ch = book.chapters[section];
    sub.textContent = ch.title === book.title ? book.author : ch.title;
    geometry = null;
    body.replaceChildren();
    if (!comic) {
      const heading = node('div', 'rd-heading');
      heading.append(
        node(
          'small',
          '',
          (ch.author || book.author) +
            (book.chapters.length > 1 ? '　·　' + (i + 1) + ' / ' + book.chapters.length : ''),
        ),
        node('h1', '', ch.title),
      );
      const pieces = ch.title.split('　');
      if (pieces.length > 1 && pieces.length <= 4 && pieces.every((s) => s && s.length <= 13)) {
        const title = heading.querySelector('h1');
        title.replaceChildren();
        for (const [index, piece] of pieces.entries()) {
          if (index) title.append('　');
          title.append(node('span', 'rd-clause', piece));
        }
      }
      body.append(heading);
      const fragment = document.createDocumentFragment();
      for (const part of ch.text.split(/\n+/)) {
        if (part.trim()) fragment.append(node('p', '', part.trim()));
      }
      body.append(fragment);
      const end = node('div', 'rd-end');
      end.append(
        button(
          'rd-more',
          i + 1 < book.chapters.length
            ? '下一章　' + book.chapters[i + 1].title + ' →'
            : '本篇读完了　返回书架',
          i + 1 < book.chapters.length ? () => jump(section + 1) : close,
        ),
      );
      body.append(end);
    }
    layout(where, location);
    if (!drawer.hidden) panel('');
  }
  function pageImage(info, i) {
    const frame = node('figure', 'rd-image'),
      image = node('img');
    image.alt = book.chapters[section].title + '　第 ' + (i + 1) + ' 页';
    image.width = info.w;
    image.height = info.h;
    image.decoding = 'async';
    frame.style.setProperty('--rd-aspect', info.w + ' / ' + info.h);
    if (isScroll() && i > 1) image.loading = 'lazy';
    image.onerror = () => {
      frame.classList.add('rd-broken');
      frame.append(
        button('rd-retry', '这页未载入，点击重试', (e) => {
          e.target.remove();
          frame.classList.remove('rd-broken');
          image.src = src;
        }),
      );
    };
    image.draggable = false;
    const src = info.local || './editions/' + info.file;
    image.src = src;
    frame.append(image);
    return frame;
  }
  function showImage(p) {
    const pages = book.chapters[section].pages;
    body.replaceChildren(pageImage(pages[p], p));
    if (pages[p + 1]) {
      const img = new Image();
      img.src = pages[p + 1].local || './editions/' + pages[p + 1].file;
    }
    view.scrollTo(0, 0);
  }
  // Keep the same passage across a series of layout changes. Remeasuring the
  // first line of every newly sized page progressively walks back in the book.
  // Only explicit navigation (or an actual scroll) replaces this anchor.
  let pinnedPoint = null,
    pinnedTop = 0;
  function anchor() {
    if (!book || !geometry) return null;
    if (pinnedPoint && (!isScroll() || Math.abs(view.scrollTop - pinnedTop) < 1)) return pinnedPoint;
    if (comic) return { page: leaf, t: comicScrollFraction() };
    const bounds = view.getBoundingClientRect(),
      scale = isScroll();
    const inside = (r) => r.bottom > bounds.top + 1 && r.left < bounds.right - 1 && r.right > bounds.left + 1;
    for (const [i, x] of Array.from(body.children).entries()) {
      if (!Array.from(x.getClientRects()).some(inside)) continue;
      if (x.tagName !== 'P' || !x.firstChild) return { para: i, letter: 0 };
      const range = document.createRange(),
        n = x.firstChild;
      let lo = 0,
        hi = n.length - 1;
      while (lo < hi) {
        const middle = Math.floor((lo + hi) / 2);
        range.setStart(n, middle);
        range.setEnd(n, middle + 1);
        const r = range.getBoundingClientRect();
        if (scale ? r.bottom <= bounds.top + 1 : r.right <= bounds.left + 1) lo = middle + 1;
        else hi = middle;
      }
      return { para: i, letter: lo };
    }
    return null;
  }
  function anchorRatio(a) {
    const p = body.children[a?.para];
    if (!p || (total <= 1 && !isScroll())) return null;
    let rect = p.getClientRects()[0];
    if (p.tagName === 'P' && p.firstChild && Number.isFinite(a.letter)) {
      const range = document.createRange(),
        k = bound(a.letter, 0, p.firstChild.length - 1);
      range.setStart(p.firstChild, k);
      range.setEnd(p.firstChild, k + 1);
      rect = range.getBoundingClientRect();
    }
    if (!rect) return null;
    const bounds = view.getBoundingClientRect();
    if (isScroll())
      return bound(
        (view.scrollTop + rect.top - bounds.top - 6) / Math.max(1, view.scrollHeight - view.clientHeight),
      );
    return bound(
      Math.floor((rect.left - bounds.left + view.scrollLeft + 2) / geometry.stride) / Math.max(1, total - 1),
    );
  }
  function comicScrollFraction() {
    if (!isScroll() || !body.children[leaf]) return 0;
    const img = body.children[leaf];
    return bound(
      (view.getBoundingClientRect().top - img.getBoundingClientRect().top) / Math.max(1, img.clientHeight),
    );
  }
  function layout(where = ratio, at = null) {
    clearTimeout(resizeTimer);
    if (!book || !dlg.open) return;
    finishSlide();
    geometry = null;
    view.scrollTo(0, 0);
    body.style.removeProperty('column-width');
    body.style.removeProperty('width');
    view.style.removeProperty('--rd-stop');
    const spread = wide.matches && dlg.dataset.spread === 'double';
    if (comic) {
      const pages = book.chapters[section].pages;
      total = pages.length;
      if (isScroll()) {
        const end = node('div', 'rd-end');
        end.append(
          button(
            'rd-more',
            section + 1 < book.chapters.length
              ? '下一话　' + book.chapters[section + 1].title + ' →'
              : '读完了，返回书架',
            section + 1 < book.chapters.length ? () => jump(section + 1) : close,
          ),
        );
        body.replaceChildren(...pages.map(pageImage), end);
      }
    }
    const width = view.clientWidth,
      height = view.clientHeight;
    if (!width || !height) {
      requestAnimationFrame(() => {
        if (book && dlg.open && !geometry) layout(where, at);
      });
      return;
    }
    const gap = parseFloat(getComputedStyle(body).columnGap) || 32;
    if (!comic) {
      if (!isScroll()) {
        // The viewport can be a fractional CSS pixel wide, but scrollLeft is set
        // from an integer clientWidth. Give each column exactly that integer
        // width so the rounding error cannot accumulate across many pages.
        body.style.width = width + 'px';
        body.style.columnWidth = (spread ? (width - gap) / 2 : width) + 'px';
      }
      if (isScroll()) total = Math.max(1, Math.ceil(view.scrollHeight / height));
      else {
        const across = spread ? 2 : 1,
          columns = Math.round(((view.scrollWidth + gap) * across) / (width + gap));
        total = Math.max(1, Math.ceil(columns / across));
        // Leave the facing page blank on an odd last spread. Without this
        // stop the browser clamps scrollLeft half a sheet early.
        if (spread && columns % 2)
          view.style.setProperty('--rd-stop', total * (width + gap) - gap - 1 + 'px');
      }
    }
    geometry = { width, height, stride: width + gap, section, spread };
    if (at && comic) {
      const i = bound(at.page, 0, total - 1);
      if (isScroll()) {
        const frame = body.children[i];
        const top = frame.getBoundingClientRect().top - view.getBoundingClientRect().top + view.scrollTop;
        where = bound((top + frame.clientHeight * (at.t || 0)) / Math.max(1, view.scrollHeight - height));
      } else where = i / Math.max(1, total - 1);
    } else if (at) where = anchorRatio(at) ?? where;
    seek(where, at);
  }
  function seek(to, point = null) {
    if (!book || !geometry) return;
    pinnedPoint = null;
    ratio = bound(to);
    if (isScroll()) {
      view.scrollTop = ratio * Math.max(0, view.scrollHeight - view.clientHeight);
      pinnedPoint = point;
      pinnedTop = view.scrollTop;
      scrollPosition();
    } else {
      leaf = Math.round(ratio * (total - 1));
      if (comic) showImage(leaf);
      else view.scrollLeft = leaf * geometry.stride;
      ratio = leaf / Math.max(1, total - 1);
      pinnedPoint = point || anchor();
      report();
    }
  }
  function scrollPosition() {
    if (!geometry || !book || !isScroll()) return;
    if (Math.abs(view.scrollTop - pinnedTop) >= 1) pinnedPoint = null;
    const height = view.clientHeight;
    ratio = bound(view.scrollTop / Math.max(1, view.scrollHeight - height));
    if (comic) {
      const top = view.getBoundingClientRect().top + Math.min(height * 0.28, 160);
      leaf = Array.from(body.children)
        .slice(0, total)
        .findIndex((el) => el.getBoundingClientRect().bottom > top);
      if (leaf === -1) leaf = total - 1;
    } else leaf = Math.round(ratio * (total - 1));
    report();
  }
  function report() {
    const first = section === 0,
      last = section === book.chapters.length - 1;
    const start = isScroll() ? view.scrollTop <= 1 : leaf === 0;
    const end = isScroll() ? view.scrollTop + view.clientHeight >= view.scrollHeight - 1 : leaf === total - 1;
    prev.disabled = sidePrev.disabled = first && start;
    next.disabled = sideNext.disabled = last && end;
    prevChapter.disabled = first;
    nextChapter.disabled = last;
    progress.value = Math.round(1000 * ratio);
    progress.disabled = (!isScroll() && total === 1) || (isScroll() && end && start);
    progress.style.setProperty('--completion', Math.round(100 * ratio) + '%');
    const where = isScroll() ? Math.round(100 * ratio) + '%' : leaf + 1 + ' / ' + total;
    pos.textContent = where;
    progress.setAttribute('aria-valuetext', where);
    const real = markIndex() >= 0;
    mark.setAttribute('aria-pressed', String(real));
    mark.title = real ? '移除本页书签' : '添加书签';
    mark.setAttribute('aria-label', mark.title);
    clearTimeout(persistTimer);
    persistTimer = setTimeout(remember, 180);
  }
  view.addEventListener('scroll', scrollPosition, { passive: true });
  progress.oninput = () => {
    finishSlide();
    seek(Number(progress.value) / 1000);
  };
  function finishSlide() {
    if (!currentSlide) return;
    currentSlide.anim?.cancel();
    currentSlide.under?.cancel();
    for (const sheet of currentSlide.leaves || []) sheet.remove();
    currentSlide.el.remove();
    currentSlide = null;
  }
  const prefersStill = matchMedia('(prefers-reduced-motion: reduce)');
  const noMotion = () => prefersStill.matches && !cfg.allowMotion;
  function copySheet(source) {
    const el = source.cloneNode(true);
    el.inert = true;
    el.setAttribute('aria-hidden', 'true');
    el.classList.add('rd-turn');
    stage.append(el);
    el.scrollLeft = source.scrollLeft;
    el.scrollTop = source.scrollTop;
    return el;
  }
  function snapshot() {
    finishSlide();
    if (noMotion() || ['snap', 'scroll'].includes(cfg.mode)) return;
    currentSlide = { el: copySheet(view) };
  }
  // On a spread the two faces of the loose leaf pivot at the binding.
  // The outer pages stay in place and the incoming face is never mirrored.
  function foldSpread(s, dir, easing) {
    const left = 'inset(0 50% 0 0)',
      right = 'inset(0 0 0 50%)';
    const front = copySheet(s.el),
      back = copySheet(view);
    s.leaves = [front, back];
    s.el.style.clipPath = back.style.clipPath = dir > 0 ? left : right;
    front.style.clipPath = dir > 0 ? right : left;
    const turn = (angle, light, offset) => ({
      transform: 'perspective(2150px) rotateY(' + dir * angle + 'deg)',
      filter: 'brightness(' + light + ')',
      offset,
    });
    const timing = { duration: s.duration, easing, fill: 'both' };
    s.anim = front.animate([turn(0, 1, 0), turn(-90, 0.8, 0.5), turn(-90, 0.8, 1)], timing);
    s.under = back.animate([turn(90, 0.78, 0), turn(90, 0.78, 0.5), turn(0, 1, 1)], timing);
  }
  function transition(direction, scrubbing) {
    if (!currentSlide) return;
    const s = currentSlide,
      el = s.el;
    const duration = cfg.mode === 'flip' ? (geometry?.spread ? 455 : 385) : cfg.mode === 'fade' ? 200 : 265;
    const easing = scrubbing ? 'linear' : 'cubic-bezier(.22,.64,.22,1)';
    Object.assign(s, { duration, scrubbing, direction });
    const flip = cfg.mode === 'flip';
    if (flip && geometry?.spread) foldSpread(s, direction, easing);
    else {
      el.style.transformOrigin = direction > 0 ? 'left center' : 'right center';
      const frames = flip
        ? [
            { transform: 'perspective(1900px) rotateY(0deg)', filter: 'brightness(1)' },
            {
              transform: 'perspective(1900px) rotateY(' + -direction * 55 + 'deg)',
              filter: 'brightness(.87)',
              opacity: 1,
              offset: 0.62,
            },
            {
              transform: 'perspective(1900px) rotateY(' + -direction * 92 + 'deg)',
              filter: 'brightness(.72)',
              opacity: 0,
            },
          ]
        : cfg.mode === 'fade'
          ? [{ opacity: 1 }, { opacity: 0 }]
          : [{ transform: 'translateX(0)' }, { transform: 'translateX(' + -direction * 100 + '%)' }];
      s.anim = el.animate(frames, { duration, easing, fill: 'both' });
      if (flip)
        s.under = view.animate(
          [
            { filter: 'brightness(.78)', transform: 'translateX(' + direction * 3 + '%)' },
            { filter: 'brightness(1)', transform: 'translateX(0)' },
          ],
          { duration, easing },
        );
      if (!flip && cfg.mode === 'slide')
        s.under = view.animate(
          [{ transform: 'translateX(' + direction * 100 + '%)' }, { transform: 'translateX(0)' }],
          { duration, easing },
        );
    }
    s.anim.onfinish = () => {
      if (currentSlide === s) finishSlide();
    };
    if (scrubbing) scrub(s, 0);
  }
  function step(direction, scrubbing = false) {
    if (!book || !geometry || !drawer.hidden || currentSlide?.scrubbing) return;
    if (currentSlide?.from) {
      const old = currentSlide.from;
      finishSlide();
      if (old.chapter === section) seek(old.ratio, old.point);
      else jump(old.chapter, old.ratio, old.point);
    }
    if (direction < 0 ? prev.disabled : next.disabled) {
      tell(direction < 0 ? '已经在开头了' : '已经读完了');
      return;
    }
    if (isScroll()) {
      const h = view.clientHeight,
        top = view.scrollTop;
      if (direction < 0 ? top > 1 : top + h < view.scrollHeight - 1) {
        view.scrollBy({ top: direction * h * 0.88, behavior: noMotion() ? 'instant' : 'smooth' });
        return;
      }
    }
    if (isScroll() || leaf + direction < 0 || leaf + direction >= total) {
      snapshot();
      const old = currentSlide;
      currentSlide = null;
      jump(section + direction, direction > 0 ? 0 : 1);
      currentSlide = old;
      transition(direction, scrubbing);
      return;
    }
    snapshot();
    seek((leaf + direction) / Math.max(1, total - 1));
    transition(direction, scrubbing);
  }
  const watch = new ResizeObserver(() => {
    if (
      !book ||
      !geometry ||
      !dlg.open ||
      (view.clientWidth === geometry.width &&
        view.clientHeight === geometry.height &&
        geometry.spread === (wide.matches && dlg.dataset.spread === 'double'))
    )
      return;
    clearTimeout(resizeTimer);
    const last = positions[book.id],
      at =
        pinnedPoint ??
        (last?.index === section && Math.abs(last.ratio - ratio) < 0.002 ? last.location : null);
    resizeTimer = setTimeout(() => layout(ratio, at), 80);
  });
  watch.observe(view);
  wide.addEventListener('change', () => {
    if (book && geometry && dlg.open && dlg.dataset.spread === 'double') {
      const last = positions[book.id];
      layout(
        ratio,
        pinnedPoint ??
          (last?.index === section && Math.abs(last.ratio - ratio) < 0.002 ? last.location : null),
      );
    }
  });
  // Keep native vertical scrolling, text selection and zoom. In a paginated
  // layout the old sheet follows the pointer and snaps back on a short drag.
  let start = null,
    skipClick = 0,
    wheelLock = 0,
    wheelAt = 0,
    wheelDistance = 0;
  function scrub(s, fraction) {
    if (!s?.scrubbing) return;
    s.fraction = bound(fraction);
    for (const a of [s.anim, s.under]) {
      if (a) {
        a.pause();
        a.currentTime = s.fraction * s.duration;
      }
    }
  }
  function settle(s, commit) {
    if (!s?.scrubbing) return;
    s.scrubbing = false;
    const old = s.from;
    if (!commit) {
      // Restore the actual reading position regardless of when the animation ends.
      const restore = () => {
        if (currentSlide !== s) return;
        finishSlide();
        if (old.chapter === section) seek(old.ratio, old.point);
        else jump(old.chapter, old.ratio, old.point);
      };
      if (s.fraction < 0.015) {
        restore();
        return;
      }
      s.anim.onfinish = restore;
    } else {
      s.from = null;
      report();
    }
    for (const a of [s.anim, s.under]) {
      if (!a) continue;
      a.playbackRate = commit ? 1.5 : -2.3;
      a.play();
    }
  }
  view.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !book || !geometry || e.target.closest('button,a,input')) return;
    const edge = (e.clientX - view.getBoundingClientRect().left) / view.clientWidth;
    const enabled =
      !isScroll() &&
      (!comic || (view.scrollWidth <= view.clientWidth + 1 && view.scrollHeight <= view.clientHeight + 1)) &&
      (e.pointerType !== 'mouse' || comic || edge < 0.28 || edge > 0.72);
    start = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, enabled };
    if (enabled && e.pointerType === 'mouse') e.preventDefault();
  });
  view.addEventListener('pointermove', (e) => {
    if (!start?.enabled || start.id !== e.pointerId || !book || !geometry) return;
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    if (!start.dir) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        start.enabled = false;
        return;
      }
      if (Math.abs(dx) < 11 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      start.dir = dx < 0 ? 1 : -1;
      if ((start.dir > 0 ? next : prev).disabled) return;
      if (e.buttons)
        try {
          view.setPointerCapture(e.pointerId);
        } catch {}
      if (cfg.mode === 'snap' || noMotion()) return;
      const from = { chapter: section, ratio, point: pinnedPoint };
      step(start.dir, true);
      if (!currentSlide) return;
      start.sheet = currentSlide;
      start.sheet.from = from;
    }
    if (start.sheet && currentSlide === start.sheet) scrub(start.sheet, (-start.dir * dx) / view.clientWidth);
  });
  function endSwipe(e, cancelled = false) {
    const gesture = start;
    if (!gesture || e.pointerId !== gesture.id) return;
    start = null;
    const dx = e.clientX - gesture.x,
      dy = e.clientY - gesture.y,
      ms = e.timeStamp - gesture.t;
    if (gesture.dir || Math.abs(dx) > 8 || Math.abs(dy) > 8) skipClick = performance.now() + 360;
    if (!gesture.enabled || !book) return;
    const direction = gesture.dir || (dx < 0 ? 1 : -1);
    const distance = -direction * dx;
    const commit =
      !cancelled &&
      distance > Math.abs(dy) * 1.15 &&
      (distance > Math.min(120, view.clientWidth * 0.22) ||
        (distance > 32 && distance / Math.max(1, ms) > 0.32));
    if (gesture.sheet) {
      if (gesture.sheet === currentSlide) settle(gesture.sheet, commit);
    } else if (commit) step(direction);
  }
  view.addEventListener('pointerup', (e) => endSwipe(e));
  view.addEventListener('pointercancel', (e) => endSwipe(e, true));
  // Touch capture transfers from the paragraph to the viewport on a drag.
  // Its old target also emits a bubbling lostpointercapture. Ignore that one.
  view.addEventListener('lostpointercapture', (e) => {
    if (e.target === view) endSwipe(e, true);
  });
  view.addEventListener('click', (e) => {
    if (
      !book ||
      performance.now() < skipClick ||
      e.target.closest('a,button,input') ||
      document.getSelection()?.toString()
    )
      return;
    const bounds = view.getBoundingClientRect(),
      side = (e.clientX - bounds.left) / bounds.width;
    if (side < 0.27 || side > 0.73) step(side > 0.73 ? 1 : -1);
    else toggleBars();
  });
  view.addEventListener(
    'wheel',
    (e) => {
      if (!book || isScroll() || e.ctrlKey || e.metaKey || !drawer.hidden) return;
      if (comic && (view.scrollHeight > view.clientHeight + 2 || view.scrollWidth > view.clientWidth + 2))
        return;
      e.preventDefault();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const now = performance.now();
      if (!delta || now < wheelLock) return;
      if (now - wheelAt > 150 || Math.sign(wheelDistance) !== Math.sign(delta)) wheelDistance = 0;
      wheelAt = now;
      wheelDistance += delta * (e.deltaMode === 2 ? view.clientHeight : e.deltaMode === 1 ? 18 : 1);
      if (Math.abs(wheelDistance) < 18) return;
      wheelLock = now + 340;
      wheelDistance = 0;
      step(Math.sign(delta));
    },
    { passive: false },
  );
  dlg.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (!book || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!drawer.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        panel('');
      }
      return;
    }
    if (e.target.closest('input,select,textarea')) return;
    if (
      ['ArrowRight', 'ArrowLeft', 'PageUp', 'PageDown'].includes(e.key) ||
      (e.code === 'Space' && !e.target.closest('button'))
    ) {
      e.preventDefault();
      step(['ArrowLeft', 'PageUp'].includes(e.key) || e.shiftKey ? -1 : 1);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      seek(e.key === 'Home' ? 0 : 1);
    } else if (e.key.toLowerCase() === 't') panel('toc');
    else if (e.key.toLowerCase() === 's') panel('prefs');
  });
  function markIndex() {
    return (marks[book.id] || []).findIndex((m) => {
      if (m.i !== section) return false;
      if (pinnedPoint && m.location) {
        if (
          comic &&
          pinnedPoint.page === m.location.page &&
          (!isScroll() || Math.abs(pinnedPoint.t - m.location.t) < 0.01)
        )
          return true;
        if (!comic && pinnedPoint.para === m.location.para && pinnedPoint.letter === m.location.letter)
          return true;
      }
      if (!isScroll() && m.location) {
        if (comic) return m.location.page === leaf;
        return total === 1 || Math.round((anchorRatio(m.location) ?? m.r) * (total - 1)) === leaf;
      }
      return Math.abs(m.r - ratio) < (isScroll() ? 0.012 : 0.49 / Math.max(1, total - 1));
    });
  }
  function toggleMark() {
    const i = markIndex(),
      items = (marks[book.id] ??= []);
    if (i < 0 && items.length >= 500) {
      tell('这本书已有 500 个书签，请先移除一部分。');
      return;
    }
    if (i >= 0) items.splice(i, 1);
    else
      items.push({
        i: section,
        r: ratio,
        location: anchor(),
        text: book.local ? String(section + 1) : book.chapters[section].title,
      });
    tell(!set('-marks', marks) ? '未能保存到浏览器' : i >= 0 ? '已移除书签' : '已收藏此页，在目录里找书签');
    report();
  }
  function panel(type) {
    drawer.hidden = veil.hidden = !type;
    head.inert = foot.inert = Boolean(type) || dlg.classList.contains('rd-focus');
    stage.inert = Boolean(type);
    if (!type) {
      if (dlg.open && book) view.focus({ preventScroll: true });
      return;
    }
    drawer.dataset.type = type;
    panelTitle.textContent = { toc: '目录与书签', prefs: '阅读设置', about: '作品信息' }[type];
    pane.replaceChildren();
    if (type === 'toc') showList();
    if (type === 'prefs') showPrefs();
    if (type === 'about') credits();
    pane.scrollTop = 0;
    cancel.focus({ preventScroll: true });
    if (type === 'toc')
      pane.querySelector('[aria-current]')?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  function showList() {
    const list = node('div', 'rd-list'),
      saved = node('div', 'rd-list');
    const items = marks[book.id] || [];
    const tabs = node('div', 'rd-options');
    const all = button('rd-option', '章节 ' + book.chapters.length, () => switchTo(false));
    const pinned = button('rd-option', '书签 ' + items.length, () => switchTo(true));
    const filter = node('input', 'rd-filter');
    filter.type = 'search';
    filter.placeholder = '搜章节名或序号';
    filter.setAttribute('aria-label', '筛选章节');
    const empty = node('small', 'rd-empty', '没有匹配的章节');
    filter.oninput = () => {
      const term = filter.value.trim().toLowerCase();
      let n = 0;
      for (const b of list.children) {
        b.hidden = !b.textContent.toLowerCase().includes(term);
        if (!b.hidden) n++;
      }
      empty.hidden = n > 0;
    };
    function switchTo(flag) {
      list.hidden = filter.hidden = flag;
      empty.hidden = true;
      saved.hidden = !flag;
      all.setAttribute('aria-pressed', String(!flag));
      pinned.setAttribute('aria-pressed', String(flag));
      if (!flag) filter.oninput();
    }
    tabs.append(all, pinned);
    book.chapters.forEach((ch, i) => {
      const b = button('', '', () => jump(i));
      b.append(
        node('small', '', String(i + 1).padStart(2, '0')),
        node('span', '', ch.title + (ch.author && ch.author !== book.author ? '　·　' + ch.author : '')),
      );
      if (i === section) b.setAttribute('aria-current', 'true');
      list.append(b);
    });
    if (!items.length) saved.append(node('p', 'rd-empty', '读到喜欢的地方，点右上角的书签就能记下这一页。'));
    for (const item of [...items].sort((a, b) => a.i - b.i || a.r - b.r)) {
      const b = button('', '', () => jump(item.i, item.r, item.location));
      b.append(icon('mark'), node('span', '', item.text + ' · ' + Math.round(item.r * 100) + '%'));
      saved.append(b);
    }
    const info = button('rd-credits-btn', book.local ? '本地文件信息' : '查看作者、原作和授权　↗', () =>
      panel('about'),
    );
    pane.append(tabs, info, filter, list, saved, empty);
    switchTo(false);
    filter.hidden = book.chapters.length <= 5;
  }
  function credits() {
    const ch = book.chapters[section];
    pane.append(
      node('h3', '', book.title),
      node('p', '', book.author),
      node(
        'p',
        'rd-credit-copy',
        ch.credits ||
          book.note ||
          (book.local
            ? '仅在你的浏览器里打开。'
            : '原作已进入公版。本站采用维基文库的简体显示，略去导航和校注，重新分段排版。'),
      ),
    );
    function external(label, url) {
      if (!/^https:\/\//.test(url || '')) return;
      const a = node('a', 'rd-external', label);
      a.target = '_blank';
      a.href = url;
      a.rel = 'noopener noreferrer';
      a.append(icon('open'));
      pane.append(a);
    }
    const link = readingLink();
    if (link) {
      const share = button('rd-share', '复制本章阅读链接', async () => {
        try {
          await navigator.clipboard.writeText(link);
          tell('已复制本章链接');
        } catch {
          const field = node('input', 'rd-filter');
          field.value = link;
          field.readOnly = true;
          field.setAttribute('aria-label', '本章链接');
          share.replaceWith(field);
          field.focus();
          field.select();
        }
      });
      pane.append(share);
    }
    external((book.source || '原作') + ' · 当前篇目', ch.url);
    if (ch.revision)
      external('校录版本 ' + ch.revision, 'https://zh.wikisource.org/w/index.php?oldid=' + ch.revision);
    external(book.id === 'pepper' ? '本话署名与素材' : '原作链接', ch.creditURL);
    if (book.url !== ch.url) external('来源网站', book.url);
    external(book.license, book.licenseURL);
    if (book.local || book.license === 'CC BY-NC 2.5')
      pane.append(
        node(
          'small',
          'rd-empty',
          book.local ? '文件未上传。下次请重新选择原文件。' : '仅限署名、非商业使用。',
        ),
      );
  }
  function savePrefs(reflow) {
    const location = reflow ? anchor() : null;
    set(comic ? '-comic' : '-text', cfg);
    apply();
    if (reflow) layout(ratio, location);
  }
  // Preview on a scaled leaf. It shares the chosen palette, never the book's scroll position.
  function demoTurn(sample) {
    const leaf = sample.querySelector('.rd-demo-front');
    for (const animation of leaf.getAnimations()) animation.cancel();
    const label = sample.querySelector('small');
    label.textContent = noMotion() ? '系统已减少动效' : cfg.mode === 'snap' ? '立即换页' : '点此试看';
    if (noMotion()) return;
    const next = {
      flip: { transform: 'perspective(480px) rotateY(-110deg)', filter: 'brightness(.77)' },
      fade: { opacity: 0 },
      slide: { transform: 'translateX(-102%)' },
      scroll: { transform: 'translateY(-102%)' },
      snap: { opacity: 0 },
    }[cfg.mode];
    leaf.animate(
      [
        { opacity: 1, transform: 'none', offset: 0 },
        { ...next, offset: 0.67 },
        { ...next, offset: 1 },
      ],
      {
        duration: cfg.mode === 'snap' ? 440 : 930,
        easing: cfg.mode === 'snap' ? 'steps(1,end)' : 'ease-out',
      },
    );
  }
  function showPrefs() {
    const heading = (text) => pane.append(node('h3', '', text));
    const sample = button('rd-sample', '', () => demoTurn(sample), '预览当前翻页效果');
    const leaf = node('span', 'rd-demo');
    leaf.setAttribute('aria-hidden', 'true');
    for (const [name, caption] of [
      ['back', '二'],
      ['front', '一'],
    ]) {
      const sheet = node('span', 'rd-demo-' + name);
      sheet.append(node('i', '', caption));
      leaf.append(sheet);
    }
    sample.append(leaf, node('small', '', noMotion() ? '系统已减少动效' : '点此试看'));
    function options(key, choices, reflow = true) {
      const row = node('div', 'rd-options rd-' + key);
      const select = () => {
        for (const item of row.children)
          item.setAttribute('aria-pressed', String(item.dataset.value === cfg[key]));
      };
      for (const [value, text] of Object.entries(choices)) {
        const b = button('rd-option', text, () => {
          if (cfg[key] === value) {
            if (key === 'mode') demoTurn(sample);
            return;
          }
          // Capture the old layout before changing between page and continuous mode.
          const pos = reflow ? anchor() : null;
          cfg[key] = value;
          select();
          savePrefs(false);
          if (reflow) layout(ratio, pos);
          if (key === 'mode') demoTurn(sample);
        });
        b.dataset.value = value;
        if (key === 'mode') {
          b.prepend(icon(turnPaths[value]));
          b.title = value === 'scroll' ? '连续滚动' : text + '翻页';
        }
        row.append(b);
      }
      select();
      pane.append(row);
    }
    function slider(key, title, min, max, step, suffix = '') {
      const group = node('label', 'rd-slider'),
        s = node('input'),
        value = node('span');
      s.type = 'range';
      s.min = min;
      s.max = max;
      s.step = step;
      s.value = cfg[key];
      s.setAttribute('aria-label', title);
      value.textContent = cfg[key] + suffix;
      s.oninput = () => {
        cfg[key] = Number(s.value);
        value.textContent = cfg[key] + suffix;
        savePrefs(true);
      };
      group.append(node('b', '', title), s, value);
      pane.append(group);
    }
    heading('翻页方式');
    pane.lastChild.classList.add('rd-sample-title');
    pane.lastChild.append(sample);
    options('mode', turns);
    pane.append(
      node('p', 'rd-help', '点两侧或左右滑动翻页，点中间收起工具栏。电脑上也可从两侧拖动或滚动滚轮。'),
    );
    if (prefersStill.matches) {
      const label = node('label', 'rd-motion'),
        allow = node('input');
      allow.type = 'checkbox';
      allow.checked = cfg.allowMotion;
      allow.onchange = () => {
        cfg.allowMotion = allow.checked;
        savePrefs(false);
        demoTurn(sample);
      };
      label.append(allow, '系统已减少动态效果，仍播放翻页动画');
      pane.append(label);
    }
    heading(comic ? '画布颜色' : '纸张颜色');
    const colors = node('div', 'rd-colors');
    function selectColor(key) {
      cfg.paper = key;
      savePrefs(false);
      for (const el of colors.children) el.setAttribute('aria-pressed', String(el.dataset.paper === key));
    }
    for (const [key, [title, color, fg]] of Object.entries(papers)) {
      const b = button('rd-swatch', '', () => selectColor(key), title);
      b.dataset.paper = key;
      b.append(node('span', '', key === 'cream' ? '米色' : title));
      b.style.backgroundColor = color;
      b.style.color = fg;
      colors.append(b);
    }
    const custom = node('label', 'rd-picker'),
      color = node('input');
    color.type = 'color';
    color.value = cfg.custom;
    color.title = '自定义颜色';
    color.setAttribute('aria-label', '自定义颜色');
    color.oninput = () => {
      cfg.custom = color.value;
      selectColor('custom');
    };
    custom.dataset.paper = 'custom';
    custom.append(color, node('span', '', '自定'));
    custom.title = '自定义颜色';
    colors.append(custom);
    pane.append(colors);
    selectColor(cfg.paper);
    if (comic) {
      heading('画面大小');
      options('fit', { page: '整页', width: '适合宽度' });
      slider('zoom', '缩放', 50, 250, 5, '%');
      pane.append(node('p', 'rd-help', '放大后可以上下、左右查看细节。画布颜色只改变留白，保留原作色彩。'));
    } else {
      const spreadTitle = node('h3', 'rd-spread-label', '宽屏排版');
      pane.append(spreadTitle);
      options('spread', { single: '单页', double: '双页' });
      const sceneryLabel = node('h3', 'rd-scenery-label', '书页背景');
      pane.append(sceneryLabel);
      options('scenery', { inkwash: '水墨山景', plain: '纯色' }, false);
      heading('正文字体');
      options('font', { serif: '宋体', sans: '黑体', kai: '楷体' });
      slider('size', '字号', 15, 36, 1, ' px');
      slider('spacing', '行距', 1.4, 2.6, 0.05);
      slider('width', '行宽', 480, 1100, 10, ' px');
      pane.lastChild.classList.add('rd-measure');
      pane.append(node('p', 'rd-help rd-measure', '行宽决定每行最多能排多宽。窗口缩窄时会自动改成单页。'));
    }
    pane.append(
      button('rd-reset', '恢复默认设置', () => {
        const at = anchor();
        set(comic ? '-comic' : '-text', {});
        cfg = settings();
        apply();
        layout(ratio, at);
        panel('prefs');
      }),
    );
  }
  function bookTile(item, chapter) {
    const b = button('shelf-item', '', () =>
      load(item.id, chapter === undefined ? {} : { index: chapter, ratio: 0 }),
    );
    b.dataset.edition = item.id;
    b.classList.toggle('has-progress', Boolean(positions[item.id]));
    const art = node('span', 'shelf-cover');
    if (item.cover) {
      const img = node('img');
      img.src = './editions/' + item.cover;
      img.alt = '';
      img.loading = 'lazy';
      art.append(img);
    } else {
      art.append(node('span', 'shelf-spine'), node('span', 'book-ink', item.title), node('i', '', '日知'));
    }
    const text = node('span', 'shelf-tile-copy');
    const saved = positions[item.id],
      count = item.count + ' ' + item.unit;
    text.append(
      node('strong', '', item.title),
      node(
        'small',
        '',
        chapter === undefined ? item.author.replace(/（.+?）$/, '').split(' 著 /')[0] : item.titles[chapter],
      ),
      node('span', 'shelf-genre', item.genre + ' · ' + count),
      node(
        'span',
        'shelf-read',
        chapter !== undefined
          ? '读这篇'
          : saved
            ? '接着读　第 ' + (saved.index + 1) + ' ' + item.unit
            : '打开阅读',
      ),
    );
    b.append(art, text);
    b.title = item.title + '　' + item.author + '　' + item.summary;
    return b;
  }
  let state;
  function shelf(room, query = '') {
    const area = by('native-shelf');
    const kind =
      room === 'novels'
        ? 'novel'
        : room === 'comics'
          ? 'comic'
          : room === 'short'
            ? 'short'
            : room === 'classics'
              ? 'classic'
              : '';
    if (!area) return;
    const q = query.trim().toLowerCase();
    if (state?.room === room && state.q === q) return;
    area.hidden = !kind;
    state = { room, q, kind };
    if (kind) refreshShelf();
  }
  function refreshShelf() {
    const area = by('native-shelf');
    if (!state?.kind || !area) return;
    const { kind, q } = state,
      comic = kind === 'comic';
    const matches = index.filter(
      (b) =>
        (kind === 'short'
          ? b.id === 'micro'
          : kind === 'classic'
            ? b.kind === 'novel' && !b.collection && !['micro', 'xiyou'].includes(b.id)
            : b.kind === kind) && window.RizhiSearch.edition(b, q).match,
    );
    area.hidden = !matches.length;
    if (area.hidden) return;
    if (kind === 'short') {
      const micro = matches[0],
        last = positions.micro;
      const date = new Date();
      const start =
        last?.index ??
        Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000) % micro.count;
      const match = window.RizhiSearch.edition(micro, q).chapter ?? -1;
      const k = match < 0 ? start : match;
      const strip = node('div', 'micro-issue');
      const reading = button('micro-start', '', () => load('micro', { index: k }));
      const author = node('span', 'micro-label', '科幻微小说');
      const caption = node('span', 'micro-caption');
      caption.append(
        node('strong', '', '《' + micro.titles[k] + '》'),
        node('small', '', micro.bylines[k] + ' · SCP 中文分部'),
      );
      reading.append(author, caption, icon('next'));
      const all = button('micro-all', '全 ' + micro.count + ' 篇', () => load('micro', { panel: 'toc' }));
      all.append(icon('toc'));
      strip.append(reading, all);
      area.dataset.kind = kind;
      area.replaceChildren(strip);
      return;
    }
    const offset = area.querySelector('.shelf-track')?.scrollLeft || 0;
    const heading = node('div', 'native-title'),
      section = node('div', 'native-intro');
    section.append(
      node('h2', '', q ? '可直接阅读' : kind === 'classic' ? '长篇连读' : comic ? '漫画连读' : '站内书架'),
      node('span', '', matches.length + (comic ? ' 部 · 可整页翻阅或连续滚动' : ' 本 · 点击封面开始阅读')),
    );
    const file = button('shelf-import', '打开本地' + (comic ? '漫画' : '书籍'), () =>
      window.RizhiLocal?.pick(comic),
    );
    file.title = comic
      ? '打开 CBZ、ZIP 或多张图片，也可以拖进书架'
      : '打开 TXT 或无加密的文字 EPUB，也可以拖进书架';
    file.prepend(icon('book'));
    file.hidden = !window.RizhiLocal;
    const platform = button(
      'shelf-platform',
      comic ? '看平台连载 ↓' : kind === 'classic' ? '看经典选篇 ↓' : '看网文榜单 ↓',
      () => by('library-panel').scrollIntoView({ block: 'start' }),
    );
    heading.append(section, file, platform);
    const track = node('div', 'shelf-track');
    for (const b of matches) track.append(bookTile(b, window.RizhiSearch.edition(b, q).chapter));
    const prev = action('prev', '书架左移', () =>
      track.scrollBy({ left: -track.clientWidth * 0.8, behavior: 'smooth' }),
    );
    const next = action('next', '书架右移', () =>
      track.scrollBy({ left: track.clientWidth * 0.8, behavior: 'smooth' }),
    );
    const arrows = node('div', 'shelf-arrows');
    arrows.append(prev, next);
    heading.append(arrows);
    function update() {
      arrows.hidden = track.scrollWidth <= track.clientWidth + 1;
      prev.disabled = track.scrollLeft <= 1;
      next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
    }
    track.addEventListener('scroll', update, { passive: true });
    area.dataset.kind = comic ? kind : 'novel';
    area.replaceChildren(heading, track);
    track.scrollLeft = offset;
    if (area.observer) area.observer.disconnect();
    area.observer = new ResizeObserver(update);
    area.observer.observe(track);
    update();
  }
  function recent() {
    const history = index
      .filter((item) => positions[item.id])
      .map((item) => ({ ...item, ...positions[item.id] }));
    for (const row of window.RizhiStoryTexts || []) {
      const here = positions['story-' + row.id];
      if (here && row.author)
        history.push({
          ...here,
          kind: 'story',
          title: row.author + ' · ' + Math.round(here.ratio * 100) + '%',
        });
    }
    return history.sort((a, b) => b.at - a.at);
  }

  // A portable backup only refers to titles available to other readers. Never
  // include local files, their names, their saved positions, or any book's text.
  function knownTitles() {
    const map = new Map(index.map((b) => [b.id, b]));
    for (const r of window.RizhiStoryTexts || [])
      if (r.author) map.set('story-' + r.id, { title: r.title, count: 1, titles: [r.title] });
    return map;
  }
  function backup() {
    const keys = knownTitles();
    const project = (data) => Object.fromEntries(Object.entries(data).filter(([id]) => keys.has(id)));
    return {
      places: project(positions),
      marks: project(marks),
      novel: get('-text', {}),
      comic: get('-comic', {}),
    };
  }
  function restore(value) {
    if (!value || typeof value !== 'object') return;
    const location = (a) => {
      if (!a || typeof a !== 'object') return null;
      if (Number.isInteger(a.page) && a.page >= 0) return { page: a.page, t: bound(a.t) };
      if (Number.isInteger(a.para) && a.para >= 0)
        return { para: a.para, letter: Math.floor(bound(a.letter, 0, 200000)) };
      return null;
    };
    for (const [id, b] of knownTitles()) {
      const val = value.places?.[id];
      const good = (k) => Number.isInteger(k) && k >= 0 && k < b.count;
      if (
        val &&
        good(val.index) &&
        typeof val.chapter === 'string' &&
        val.chapter.length < 180 &&
        Number.isFinite(val.at)
      ) {
        const at = bound(val.at, 0, Date.now());
        if (!positions[id] || at > positions[id].at)
          positions[id] = {
            id,
            chapter: val.chapter,
            index: val.index,
            at,
            name: b.title,
            title: b.titles[val.index],
            ratio: bound(val.ratio),
            location: location(val.location),
          };
      }
      const list = value.marks?.[id];
      if (!Array.isArray(list)) continue;
      const saved = (marks[id] ??= []);
      for (const x of list.slice(0, 500)) {
        if (
          !good(x?.i) ||
          !Number.isFinite(x.r) ||
          saved.length >= 500 ||
          saved.some((s) => s.i === x.i && s.r === x.r)
        )
          continue;
        saved.push({ i: x.i, r: bound(x.r), text: b.titles[x.i], location: location(x.location) });
      }
    }
    for (const [key, pref] of [
      ['-text', value.novel],
      ['-comic', value.comic],
    ]) {
      if (!pref || typeof pref !== 'object' || !Object.keys(pref).length) continue;
      const fields = Object.keys(defaults).filter(
        (n) => typeof pref[n] === typeof defaults[n] && String(pref[n]).length < 30,
      );
      set(key, Object.fromEntries(fields.map((n) => [n, pref[n]])));
    }
    set('-places', positions);
    set('-marks', marks);
    refreshShelf();
    window.dispatchEvent(new CustomEvent('rizhi-reading-changed'));
  }
  function readingLink() {
    const entry = index.find((b) => b.id === book.id);
    if (!entry) return;
    const u = new URL('./', location.href);
    u.searchParams.set('view', 'books');
    u.searchParams.set('room', entry.kind === 'comic' ? 'comics' : 'novels');
    u.searchParams.set('edition', entry.id);
    u.searchParams.set('chapter', section + 1);
    return u.href;
  }
  function openLink() {
    const params = new URLSearchParams(location.search);
    const row = index.find((x) => x.id === params.get('edition'));
    if (!row) return;
    const n = Number(params.get('chapter'));
    load(row.id, Number.isInteger(n) && n >= 1 && n <= row.count ? { index: n - 1, ratio: 0 } : {});
  }
  window.RizhiReader = {
    backup,
    restore,
    openLink,
    index,
    load,
    launch,
    classic,
    story,
    icon,
    shelf,
    recent,
    action,
  };
})();
