'use strict';
(() => {
  const get = (id) => document.getElementById(id);
  function el(tag, text, cls) {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function btn(label, click, cls) {
    const button = el('button', label, cls);
    button.type = 'button';
    button.onclick = click;
    return button;
  }
  function safe(value) {
    try {
      const u = new URL(value);
      return u.protocol === 'https:' && !u.username && !u.password ? u : null;
    } catch {
      return null;
    }
  }
  function link(label, url) {
    const anchor = el('a', label);
    if (safe(url)) {
      anchor.href = url;
      anchor.rel = 'noopener noreferrer';
      anchor.target = '_blank';
    }
    return anchor;
  }
  const nav = get('library-nav'),
    panel = get('library-panel'),
    incoming = get('incoming'),
    modal = get('periodical-info');
  const storage = 'rizhi-volume-v1',
    vol = get('volume'),
    page = get('volume-page');
  let room = 'short',
    api,
    active = false,
    search = '',
    publisher = '',
    kind = '',
    pageSize = 18;
  let sources = [],
    entries = [],
    titles = [],
    catalogPending = false,
    classicPending = false,
    checked = 0,
    offline = false,
    classicError = false;
  const state = { marks: {}, size: 19 };
  function restore(raw) {
    if (!raw) return;
    if (Number.isInteger(raw.size)) state.size = Math.max(16, Math.min(raw.size, 28));
    for (const [key, item] of Object.entries(raw.marks || {})) {
      if (!key.startsWith('classic-') || typeof item?.id !== 'string' || !Number.isFinite(item.offset))
        continue;
      state.marks[key] = { id: item.id, offset: Math.min(1, Math.max(0, item.offset)) };
    }
    persist();
  }
  function persist() {
    try {
      localStorage.setItem(storage, JSON.stringify(state));
    } catch {}
  }
  try {
    restore(JSON.parse(localStorage.getItem(storage)));
  } catch {}
  const when = (t) =>
    t
      ? new Date(t).toLocaleString('zh-CN', {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Shanghai',
        })
      : '尚未成功';

  let novels,
    comics,
    savedPage = false;
  function init(context) {
    api = context;
    const shelf = (key) =>
      window.RizhiNovels({
        comic: key === 'comics',
        el,
        btn,
        link,
        safe,
        when,
        panel,
        notice,
        mix,
        api: { ...api, clear: () => go(key) },
        active: () => active && room === key,
        isSavedPage: () => savedPage,
        refreshStats: () => {
          if (modal.open) stats();
        },
      });
    novels = shelf('novels');
    comics = shelf('comics');
  }
  // Keep publisher text as plain text. Never insert feed markup into the page.
  async function load(force = false) {
    if (force || room === 'novels' || savedPage) novels.load(force);
    if (force || room === 'comics' || savedPage) comics.load(force);
    if (catalogPending || (!force && Date.now() - checked < 60000)) return;
    catalogPending = true;
    try {
      const res = await fetch('./serials.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (!Array.isArray(data.sources) || !data.sources.length) throw Error();
      const ids = new Set(),
        items = [];
      const all = data.sources.filter(
        (src) => safe(src.url) && typeof src.name === 'string' && Array.isArray(src.items),
      );
      for (const src of all) {
        for (const row of src.items) {
          const addr = safe(row.url);
          if (
            !addr ||
            addr.hostname !== safe(src.url).hostname ||
            !/^press-[0-9a-f]{20}$/.test(row.id) ||
            !row.title ||
            !row.summary ||
            ids.has(row.id)
          )
            continue;
          ids.add(row.id);
          const date = row.date || row.addedAt?.slice(0, 10);
          if (!/^\d{4}-\d\d-\d\d$/.test(date)) continue;
          items.push({
            id: row.id,
            title: row.title,
            summary: row.summary,
            category: row.kind,
            company: src.name,
            channel: 'section',
            sources: [{ url: row.url }],
            publication: [src.name, row.author].filter(Boolean).join(' · '),
            eventDate: date,
            addedAt: row.addedAt,
            undated: !row.date,
            author: row.author,
          });
        }
      }
      if (!all.length) throw Error();
      sources = all;
      entries = items.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
      offline = false;
    } catch {
      offline = true;
    } finally {
      checked = Date.now();
      catalogPending = false;
      if (active) {
        renderIncoming();
        if (room === 'press') renderPress();
      }
      if (modal.open) stats();
    }
  }
  const finder = get('shelf-search');
  finder.oninput = () => {
    get('search').value = finder.value;
    if (room === 'short') get('search').dispatchEvent(new Event('input'));
    else render('books', finder.value.trim().toLowerCase());
  };
  function reset() {
    room = 'short';
    publisher = '';
    kind = '';
    pageSize = 18;
  }
  function go(next, source = '') {
    if (!['short', 'novels', 'comics', 'press', 'classics'].includes(next)) return;
    room = next;
    publisher = source;
    kind = '';
    pageSize = 18;
    get('search').value = '';
    search = '';
    if (next === 'novels') novels.reset(source);
    if (next === 'comics') comics.reset(source);
    if (next === 'short') window.RizhiBooks.reset();
    api.render();
  }
  function render(view, q) {
    active = view === 'books';
    savedPage = view === 'saved';
    if (savedPage) {
      novels.load();
      comics.load();
    }
    nav.hidden = !active;
    window.RizhiReader?.shelf(active ? room : '', q);
    get('reading').dataset.room = active ? room : '';
    panel.hidden = !active || room === 'short';
    finder.hidden = !active;
    if (!finder.hidden) {
      if (finder.value !== get('search').value) finder.value = get('search').value;
      finder.placeholder =
        room === 'short' ? '搜故事标题或关键词' : room === 'comics'
          ? '搜漫画、作者或题材'
          : room === 'novels'
            ? '搜书名、作者或题材'
            : room === 'classics'
              ? '搜书名、章节或作者'
              : '搜篇名、作者或书源';
    }
    if (!active) return;
    if (search !== q) pageSize = 18;
    search = q;
    for (const b of nav.querySelectorAll('button[data-room]'))
      b.setAttribute('aria-pressed', String(b.dataset.room === room));
    if (!checked) load();
    if (room === 'short') renderIncoming();
    if (room === 'press') renderPress();
    if (room === 'novels') novels.render(search);
    if (room === 'comics') comics.render(search);
    if (room === 'classics') renderClassics();
  }
  nav.onclick = (e) => {
    const b = e.target.closest('[data-room]');
    if (b && nav.contains(b)) go(b.dataset.room);
  };
  function mix(list, perSource = Infinity) {
    const groups = new Map(),
      out = [];
    for (const row of list) {
      if (!groups.has(row.company)) groups.set(row.company, []);
      const group = groups.get(row.company);
      if (group.length < perSource) group.push(row);
    }
    const batches = Array.from(groups.values());
    for (let i = 0; batches.some((g) => g.length > i); i++) for (const g of batches) if (g[i]) out.push(g[i]);
    return out;
  }
  function renderIncoming() {
    incoming.hidden = !entries.length || get('book-feature').hidden;
    if (incoming.hidden) return;
    const top = el('div', null, 'incoming-head');
    top.append(
      el('strong', '新到书架'),
      btn('全部上新  ↗', () => go('press')),
    );
    incoming.replaceChildren(top);
    for (const [index, row] of mix(entries, 1).slice(0, 3).entries()) {
      const b = btn('', () => api.openArticle(row), 'incoming-item');
      const byline = el('small', row.company + '　·　' + row.category);
      b.append(el('i', '0' + (index + 1)), byline, el('strong', row.title));
      incoming.append(b);
    }
  }
  function stats() {
    const body = get('press-stats');
    body.replaceChildren(
      el(
        'p',
        '后台每隔约四小时检查一次书刊，运行时间可能延后。未标发布日期的作品显示收录日。各站的会员与阅读条件以原站为准。',
      ),
    );
    if (offline) body.prepend(el('p', '暂时无法获取新目录。请稍后重试。'));
    const web = room === 'novels' ? novels : room === 'comics' ? comics : null;
    if (web)
      body.replaceChildren(
        el('p', '约每四小时检查一次公开榜单与分类。来源暂时打不开时保留上次结果。各平台的排名独立计算。'),
      );
    for (const src of web ? web.sources() : sources) {
      const row = el('section');
      row.append(
        link(src.name + ' ↗', src.url),
        el('span', src.items.length + (room === 'comics' ? ' 部' : web ? ' 本' : ' 篇')),
        el('small', (src.ok ? '上次成功 ' : '本次未更新 · 上次成功 ') + when(src.lastGood)),
        btn('只看这家', () => {
          modal.close();
          go(web ? room : 'press', src.name);
        }),
      );
      body.append(row);
    }
    if (web) body.append(web.direct());
    const refresh = btn(
      catalogPending ? '读取中…' : '重新读取已发布目录',
      () => {
        load(true);
        stats();
      },
      'press-refresh',
    );
    refresh.disabled = catalogPending;
    body.append(refresh);
  }
  get('press-health').onclick = () => {
    stats();
    modal.showModal();
    modal.scrollTop = 0;
  };
  get('close-press').onclick = () => modal.close();
  function notice(text, handler) {
    panel.replaceChildren(el('p', text, 'library-empty'));
    if (handler) panel.append(btn('重新读取', handler, 'press-refresh'));
  }
  function radio(label, selected, handler) {
    const b = btn(label, handler, 'source-chip');
    b.setAttribute('aria-pressed', String(selected));
    return b;
  }
  function renderPress() {
    if (!entries.length)
      return notice(
        catalogPending ? '正在打开书刊目录…' : '暂时没有可用目录，站内故事与经典连读仍可使用。',
        catalogPending
          ? null
          : () => {
              load(true);
              renderPress();
            },
      );
    const header = el('div', null, 'library-caption');
    const names = sources.filter((s) => s.items.length).map((s) => s.name);
    if (!names.includes(publisher)) publisher = '';
    const filtered = entries.filter((a) => !publisher || a.company === publisher);
    const kinds = Array.from(new Set(filtered.map((a) => a.category)));
    const status = offline
      ? '目录读取失败，显示上次结果'
      : sources.some((s) => !s.ok)
        ? '部分书源暂未更新'
        : '最近检查 ' +
          when(
            sources
              .map((s) => s.checkedAt)
              .sort()
              .at(-1),
          );
    header.append(el('h2', '书刊上新'), el('span', names.length + ' 个来源　·　' + status));
    const chips = el('div', null, 'source-chips');
    for (const name of ['', ...names])
      chips.append(
        radio(name || '全部来源', publisher === name, () => {
          publisher = name;
          kind = '';
          pageSize = 18;
          renderPress();
        }),
      );
    const choice = el('select');
    choice.setAttribute('aria-label', '书刊题材');
    choice.id = 'press-kind';
    for (const k of ['', ...kinds]) {
      const option = el('option', k || '全部题材');
      option.value = k;
      choice.append(option);
    }
    if (!kinds.includes(kind)) kind = '';
    choice.value = kind;
    choice.onchange = () => {
      kind = choice.value;
      pageSize = 18;
      renderPress();
    };
    header.append(choice);
    const matches = filtered.filter(
      (a) =>
        (!kind || a.category === kind) &&
        window.RizhiSearch.match(window.RizhiSearch.fields(a),search),
    );
    const grid = el('div', null, 'press-grid');
    const list = publisher ? matches : mix(matches);
    for (const row of list.slice(0, pageSize)) {
      const card = el('article', null, 'press-entry');
      const head = el('header');
      const save = btn(api.saved(row.id) ? '★' : '☆', () => api.toggleSave(row, save), 'save');
      save.setAttribute('aria-label', (api.saved(row.id) ? '取消收藏' : '收藏') + ' ' + row.title);
      save.setAttribute('aria-pressed', String(api.saved(row.id)));
      head.append(el('strong', row.category), el('span', row.company), save);
      const title = btn(row.title, () => api.openArticle(row), 'press-title');
      const foot = el('footer');
      foot.append(
        el('span', [row.author, row.eventDate + (row.undated ? ' 收录' : '')].filter(Boolean).join('　')),
        link(row.category === '声音故事' ? '原站收听 ↗' : '原站阅读 ↗', row.sources[0].url),
      );
      if (!grid.childElementCount) {
        const art = el('div', null, 'press-art');
        art.append(
          window.rizhiArt(
            { id: row.id, category: row.category === '科幻小说' ? '逸闻趣事' : '治愈短篇' },
            true,
          ),
        );
        card.append(art);
      }
      card.append(head, title);
      if (row.summary !== row.title) card.append(el('p', row.summary));
      card.append(foot);
      card.onclick = (e) => {
        if (!e.target.closest('button,a') && !window.getSelection()?.toString()) api.openArticle(row);
      };
      grid.append(card);
    }
    panel.replaceChildren(header, chips, grid);
    if (!matches.length) panel.append(el('p', '没找到匹配的作品，试试其他题材或搜索词。', 'library-empty'));
    if (matches.length > pageSize)
      panel.append(
        btn(
          '再看 ' + Math.min(18, matches.length - pageSize) + ' 篇',
          () => {
            pageSize += 18;
            renderPress();
          },
          'press-more',
        ),
      );
  }
  let current = null,
    observer = 0;
  async function fetchClassic() {
    if (classicPending) return;
    classicPending = true;
    try {
      const res = await fetch('./classics.json?v=20261217-r17');
      if (!res.ok) throw Error();
      const data = await res.json();
      titles = data.books.filter(
        (book) =>
          safe(book.url) &&
          book.title &&
          book.chapters.length &&
          book.chapters.every((c) => safe(c.url) && c.id && typeof c.text === 'string' && c.title),
      );
      if (!titles.length) throw Error();
    } catch {
      classicError = true;
    } finally {
      classicPending = false;
      if (room === 'classics' && active) renderClassics();
    }
  }
  const idOf = (b) => b.chapters[0].id;
  const markFor = (b) => state.marks[idOf(b)];
  const chapterIndex = (b) =>
    Math.max(
      0,
      b.chapters.findIndex((c) => c.id === markFor(b)?.id),
    );
  const two = (n) => String(n).padStart(2, '0');
  function renderClassics() {
    if (!titles.length) {
      if (classicError)
        return notice('本次没能打开书库，请检查网络后重试。', () => {
          classicError = false;
          renderClassics();
        });
      notice('正在打开经典书架…');
      fetchClassic();
      return;
    }
    const head = el('div', null, 'library-caption');
    head.append(el('h2', '经典连读'), el('span', '站内选读　·　自动记住上次读到的位置'));
    const grid = el('div', null, 'volume-grid');

    const colors = { 呐喊: '#7c2a28', 西游记: '#824625', 聊斋志异: '#182341', 笑林广记: '#153935' };
    for (const book of titles) {
      const found = book.chapters.findIndex((c) => c.title.toLowerCase().includes(search));
      if (
        search &&
        found < 0 &&
        ![book.title, book.author, book.genre, book.summary].join(' ').toLowerCase().includes(search)
      )
        continue;
      const index = search && found >= 0 ? found : chapterIndex(book);
      const start = () => read(book, index, !!markFor(book) && index === chapterIndex(book));
      const card = el('article', null, 'volume-card');
      const cover = btn('', start, 'binding');
      cover.style.setProperty('--cover', colors[book.title] || '#163535');
      cover.append(
        window.rizhiWoodcut(book),
        el('strong', book.title),
        el('small', book.author.split('（')[0]),
      );
      const text = el('div', null, 'volume-meta'),
        count = book.chapters.length;
      const title = el('h3', book.title);
      text.append(el('small', book.genre + '　·　选收 ' + count + ' 篇章'), title, el('p', book.summary));
      const actions = el('div', null, 'volume-actions');
      const expanded = () => window.RizhiReader.classic(book, search && found >= 0 ? found : undefined);
      actions.append(
        btn('沉浸读', expanded, 'volume-immersive'),
        btn(markFor(book) && index === chapterIndex(book) ? '接着读' : '速览', start, 'volume-start'),
        btn('目录', () => contents(book), 'volume-contents'),
      );
      text.append(
        el('span', two(index + 1) + '    ' + book.chapters[index].title, 'volume-progress'),
        actions,
      );
      card.append(cover, text);
      grid.append(card);
    }
    panel.replaceChildren(head, grid);
    if (!grid.childElementCount) panel.append(el('p', '没有匹配的书名、作者或篇名。', 'library-empty'));
  }
  function showVolume(name) {
    get('volume-heading').replaceChildren(el('strong', name));
    get('chapter-progress').style.transform = 'scaleX(0)';
    if (!vol.open) vol.showModal();
    vol.scrollTop = 0;
  }
  function contents(book) {
    savePlace();
    current = null;
    showVolume(book.title + '　·　目录');
    const toc = el('div', null, 'chapter-list');
    book.chapters.forEach((c, i) => {
      const selected = c.id === markFor(book)?.id;
      const b = btn('', () => read(book, i, selected));
      b.append(el('span', two(i + 1)), el('strong', c.title), el('small', selected ? '上次读到' : '→'));
      if (selected) b.setAttribute('aria-current', 'true');
      toc.append(b);
    });
    page.replaceChildren(toc);
    vol.scrollTop = 0;
    get('volume-close').focus({ preventScroll: true });
  }
  function savePlace() {
    if (!current || !vol.open || !current.ready) return;
    const { book, index } = current;
    const offset = Math.min(1, Math.max(0, vol.scrollTop / Math.max(vol.scrollHeight - vol.clientHeight, 1)));
    state.marks[idOf(book)] = { id: book.chapters[index].id, offset };
    persist();
  }
  function indicator() {
    if (!current) return;
    const d = vol.scrollHeight - vol.clientHeight;
    get('chapter-progress').style.transform = 'scaleX(' + (d > 0 ? Math.min(1, vol.scrollTop / d) : 1) + ')';
  }
  vol.addEventListener(
    'scroll',
    () => {
      if (!current?.ready) return;
      indicator();
      clearTimeout(observer);
      observer = setTimeout(savePlace, 220);
    },
    { passive: true },
  );
  function typeSize() {
    page.style.setProperty('--copy-size', state.size + 'px');
    get('font-minus').disabled = state.size <= 16;
    get('font-plus').disabled = state.size >= 28;
  }
  function read(book, index, resume = false) {
    if (index < 0 || index >= book.chapters.length) return;
    savePlace();
    const chapter = book.chapters[index];
    const offset = resume && markFor(book)?.id === chapter.id ? markFor(book).offset : 0;
    current = { book, index, ready: false };
    const opened = current;
    showVolume(book.title);
    get('volume-heading').append(
      btn(
        '目录　' + two(index + 1) + ' / ' + two(book.chapters.length),
        () => contents(book),
        'chapter-menu',
      ),
    );
    if (window.RizhiReader) {
      get('volume-heading').append(btn('翻页与配色', () =>
        window.RizhiReader.classic(book, index, vol.scrollTop / Math.max(1, vol.scrollHeight - vol.clientHeight), true),
      'read-expanded'));
    }
    const body = el('div', null, 'chapter-body');
    body.append(el('small', book.author + '　/　' + book.genre), el('h2', chapter.title));
    for (const line of chapter.text.split(/\n+/)) {
      if (line.trim()) body.append(el('p', line.trim()));
    }
    const credit = el('aside', null, 'chapter-credit');
    credit.append(
      link('《' + book.title + '》', book.url),
      link(chapter.title + ' ↗', chapter.url),
      ' · ' +
        book.author +
        '。原作公版，' +
        book.source +
        '校录。本站选篇、采用简体显示、整理分段并略去注释。校录整理部分按 ',
      link('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans'),
      ' 共享。',
    );
    const foot = el('div', null, 'chapter-turn');
    const prev = btn('← 上一篇', () => read(book, index - 1));
    prev.disabled = index === 0;
    const final = index === book.chapters.length - 1;
    foot.append(
      prev,
      btn('目录', () => contents(book)),
      final ? link('原站全书 ↗', book.url) : btn('下一篇 →', () => read(book, index + 1)),
    );
    body.append(credit, foot);
    page.replaceChildren(body);
    typeSize();
    const anchor = body.querySelector('h2');
    anchor.tabIndex = -1;
    anchor.focus({ preventScroll: true });
    vol.scrollTop = offset * Math.max(0, vol.scrollHeight - vol.clientHeight);
    opened.ready = true;
    indicator();
    savePlace();
  }
  for (const [id, step] of [
    ['font-minus', -2],
    ['font-plus', 2],
  ])
    get(id).onclick = () => {
      const ratio = vol.scrollTop / Math.max(1, vol.scrollHeight - vol.clientHeight);
      state.size = Math.max(16, Math.min(28, state.size + step));
      typeSize();
      vol.scrollTop = ratio * Math.max(0, vol.scrollHeight - vol.clientHeight);
      persist();
    };
  vol.onkeydown = (e) => {
    if (!current || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      read(current.book, current.index + (e.key === 'ArrowRight' ? 1 : -1));
    }
  };
  function close() {
    savePlace();
    vol.close();
  }
  get('volume-close').onclick = close;
  vol.addEventListener('cancel', savePlace);
  for (const d of [vol, modal])
    d.addEventListener('click', (e) => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        d === vol ? close() : d.close();
    });
  vol.addEventListener('close', () => {
    current = null;
    if (active && room === 'classics') renderClassics();
  });
  window.addEventListener('pagehide', savePlace);
  window.RizhiLibrary = {
    async searchable() {
      await Promise.all([load(), novels.load(), comics.load()]);
      return [...novels.rows(), ...comics.rows(), ...entries];
    },
    current: (a) => (a.comic ? comics : novels)?.current(a) || a,
    init,
    load,
    render,
    go,
    reset,
    backup: () => state,
    restore,
  };
})();
