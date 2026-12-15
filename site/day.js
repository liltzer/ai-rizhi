'use strict';
(() => {
  const { quotes, stories } = window.RizhiReading,
    art = window.RizhiLandscape;
  const node = (id) => document.getElementById(id);
  const make = (tag, text, cls) => {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  const button = (text, action, cls) => {
    const e = make('button', text, cls);
    e.onclick = action;
    return e;
  };
  const storageKey = 'rizhi-day-v1',
    dayMS = 86400000;
  const dateAt = (t) => new Date(t + 8 * 3600000).toISOString().slice(0, 10);
  const dayIndex = () => Math.floor((Date.now() + 8 * 3600000) / dayMS);
  const verseMap = new Map(
    Object.entries(quotes).flatMap(([source, lines]) =>
      lines.map(([text, by]) => [text, { text, by, source }]),
    ),
  );
  const modes = ['wall', 'quote'],
    titles = { wall: '壁纸', quote: '诗词与短句' };
  const dialog = node('day-dialog'),
    body = node('day-body'),
    select = node('quote-source');
  const valid = (type, id) =>
    type === 'wall' ? Number.isInteger(id) && id >= 0 && id < 100000000 : verseMap.has(id);
  const options = ['全部来源', ...Object.keys(quotes)];
  for (const source of options) {
    const o = make('option', source);
    o.value = source;
    select.append(o);
  }
  const empty = () => ({
    source: options[0],
    wall: { likes: [], history: [] },
    quote: { likes: [], history: [] },
  });
  function normalize(raw) {
    const d = empty();
    if (options.includes(raw?.source)) d.source = raw.source;
    for (const type of modes) {
      const r = raw?.[type],
        s = d[type];
      if (!r) continue;
      if (valid(type, r.id) && Number.isInteger(r.day)) {
        s.day = r.day;
        s.id = r.id;
        s.pinned = r.pinned === true;
      }
      if (Array.isArray(r.likes)) s.likes = [...new Set(r.likes.filter((id) => valid(type, id)))].slice(0, 500);
      if (Array.isArray(r.history))
        s.history = r.history
          .filter(
            (x) => x && valid(type, x.id) && Number.isFinite(x.at) && x.at > 0 && x.at <= Date.now() + dayMS,
          )
          .slice(0, 300);
    }
    return d;
  }
  let data = empty(),
    lastDay = -1,
    storageFailed = false;
  try {
    data = normalize(JSON.parse(localStorage.getItem(storageKey)));
  } catch {}
  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
      storageFailed = false;
    } catch {
      storageFailed = true;
    }
  }
  function daily(type, day, step = 0) {
    if (type === 'wall') return day * 800 + (step % 99) * 8 + ((day + step) % 8);
    const lines = [...verseMap.values()].filter((v) => data.source === options[0] || data.source === v.source);
    return lines[(day + step) % lines.length].text;
  }
  function display(type, id, record = true) {
    const s = data[type],
      day = dayIndex();
    s.id = id;
    s.day = day;
    if (record) {
      const latest = s.history[0],
        at = Date.now();
      if (!latest || latest.id !== id || dateAt(latest.at) !== dateAt(at)) {
        s.history.unshift({ id, at });
        s.history = s.history.slice(0, 300);
      }
    }
    if (type === 'wall') {
      art.paint(node('landscape'), id);
      node('landscape').setAttribute('aria-label', art.name(id) + '，山水风景');
      node('wall-name').textContent = (s.pinned ? '已固定' : '每日壁纸') + '  /  ' + art.name(id);
    } else {
      const verse = verseMap.get(id);
      node('quote-text').textContent = verse.text;
      node('quote-by').textContent = verse.by + (s.pinned ? ' · 已固定' : '');
      select.value = data.source;
    }
    save();
  }
  function sync() {
    const day = dayIndex();
    if (day === lastDay) return;
    lastDay = day;
    const date = new Date(day * dayMS);
    node('day-no').textContent = String(date.getUTCDate()).padStart(2, '0');
    node('day-month').textContent = date.getUTCFullYear() + ' 年 ' + (date.getUTCMonth() + 1) + ' 月';
    node('day-name').textContent = '星期' + '日一二三四五六'[date.getUTCDay()];
    for (const type of modes) {
      const s = data[type];
      display(type, s.pinned || s.day === day ? s.id : daily(type, day));
    }
    const [title, story] = stories[day % stories.length];
    node('story-open').replaceChildren(
      make('strong', title),
      make('span', story.split('\n')[0]),
      make('b', '读完这个故事 →'),
    );
    document.dispatchEvent(new CustomEvent('rizhi:day'));
  }
  function change(type) {
    const s = data[type];
    s.pinned = false;
    if (type === 'wall') {
      const step =
        s.id >= dayIndex() * 800 && s.id < dayIndex() * 800 + 800
          ? Math.floor((s.id - dayIndex() * 800) / 8) + 1
          : 0;
      display(type, daily(type, dayIndex(), step));
    } else {
      const list = [...verseMap.values()].filter((v) => data.source === options[0] || data.source === v.source);
      display(type, list[(list.findIndex((v) => v.text === s.id) + 1) % list.length].text);
    }
  }
  function picture(id, large = false) {
    const c = make('canvas');
    c.width = large ? 1600 : 192;
    c.height = large ? 900 : 108;
    c.setAttribute('aria-label', art.name(id));
    art.paint(c, id);
    return c;
  }
  function download(id) {
    const c = make('canvas');
    c.width = 3840;
    c.height = 2160;
    art.paint(c, id);
    c.toBlob((blob) => {
      if (!blob) return;
      const a = make('a');
      a.href = URL.createObjectURL(blob);
      a.download = art.name(id) + '-' + id + '.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }, 'image/png');
  }
  function show(title) {
    node('day-title').textContent = title;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  function preview(id) {
    body.replaceChildren(picture(id, true));
    const actions = make('div', null, 'day-actions');
    actions.append(
      button('下载 4K 壁纸', () => download(id), 'primary'),
      button('设为今天的壁纸', () => use('wall', id)),
      button('壁纸历史', () => historyPanel('wall')),
    );
    body.append(actions);
    show(art.name(id) + ' · 原创壁纸');
  }
  function use(type, id) {
    data[type].pinned = false;
    if (type === 'quote' && data.source !== options[0]) data.source = verseMap.get(id).source;
    display(type, id);
    dialog.close();
  }
  function historyPanel(type, tab = '看过的', amount = 12, filter = '') {
    const s = data[type],
      wall = type === 'wall';
    const top = make('div', null, 'day-actions'),
      tabs = make('div', null, 'day-tabs');
    const favorite = (id) =>
      button(s.likes.includes(id) ? '★ 已喜欢' : '☆ 喜欢', () => {
        s.likes = s.likes.includes(id) ? s.likes.filter((n) => n !== id) : [id, ...s.likes].slice(0, 500);
        save();
        historyPanel(type, tab, amount, filter);
      });
    top.append(
      favorite(s.id),
      button(s.pinned ? '取消固定' : '固定当前', () => {
        s.pinned = !s.pinned;
        display(type, s.id, false);
        historyPanel(type, tab, amount, filter);
      }),
      button('恢复每日轮换', () => use(type, daily(type, dayIndex()))),
    );
    if (wall) top.append(button('查看大图', () => preview(s.id)));
    const current = make('div', null, 'day-current');
    if (wall) current.append(picture(s.id));
    current.append(
      make('b', wall ? art.name(s.id) : s.id),
      make('small', s.pinned ? '已固定，手动切换后解除' : '北京时间零点更新'),
    );
    const date = make('input');
    date.type = 'date';
    date.max = dateAt(Date.now());
    date.value = filter;
    date.setAttribute('aria-label', '按日期查找');
    date.onchange = () => historyPanel(type, tab, 12, date.value);
    for (const label of ['看过的', '往期推荐', '喜欢的']) {
      const b = button(label, () => historyPanel(type, label), tab === label ? 'active' : '');
      b.setAttribute('aria-pressed', String(tab === label));
      tabs.append(b);
    }
    if (tab !== '喜欢的') {
      tabs.append(date);
      if (filter) tabs.append(button('全部日期', () => historyPanel(type, tab)));
    }
    const text =
      tab === '看过的'
        ? '只保存本浏览器实际展示过的最近 300 条，手动切换也会记录。'
        : tab === '往期推荐'
          ? '最近 30 天按日期' + (wall ? '' : '和当前来源') + '生成的推荐，可能与你当时看到的不同。'
          : '在本浏览器保存，导出备份可带走。';
    body.replaceChildren(
      current,
      top,
      tabs,
      make('p', storageFailed ? '本机存储不可用，本次记录只能在本页保留。' : text, 'note'),
    );
    const rows =
      tab === '看过的'
        ? s.history.map(({ id, at }) => ({
            id,
            date: dateAt(at),
            time: new Date(at + 8 * 3600000).toISOString().slice(11, 16),
          }))
        : tab === '喜欢的'
          ? s.likes.map((id) => ({ id }))
          : Array.from({ length: 30 }, (_, i) => ({
              id: daily(type, dayIndex() - i),
              date: dateAt((dayIndex() - i) * dayMS),
            }));
    const matches = rows.filter((x) => !filter || x.date === filter);
    for (const { id, date: day, time } of matches.slice(0, amount)) {
      const row = make('div', null, 'day-row'),
        col = make('div'),
        v = verseMap.get(id);
      if (wall) {
        const b = button('', () => preview(id), 'mini-print');
        b.append(picture(id));
        row.append(b);
      }
      if (day) col.append(make('small', day + ' ' + (time || '')));
      col.append(make('b', wall ? art.name(id) : v.text));
      if (!wall) col.append(make('small', v.by));
      row.append(
        col,
        favorite(id),
        button('用这' + (wall ? '张' : '句'), () => use(type, id)),
      );
      body.append(row);
    }
    if (!matches.length)
      body.append(make('p', tab === '喜欢的' ? '点“喜欢”就能把它留在这里。' : '这个日期还没有记录。'));
    if (matches.length > amount)
      body.append(button('再看一些', () => historyPanel(type, tab, amount + 12, filter)));
    const y = dialog.open ? dialog.scrollTop : 0;
    show(titles[type] + ' · 轮换历史');
    dialog.scrollTop = y;
  }
  select.onchange = () => {
    data.source = select.value;
    data.quote.pinned = false;
    display('quote', daily('quote', dayIndex()));
  };
  for (const mode of modes) {
    node(mode + '-next').onclick = () => change(mode);
    node(mode + '-history').onclick = () => historyPanel(mode);
  }
  node('wall-view').onclick = () => preview(data.wall.id);
  node('day-close').onclick = () => dialog.close();
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)
      dialog.close();
  });
  function storyReader(i) {
    if (!Number.isInteger(i) || !stories[i]) return;
    const [title, text] = stories[i];
    body.replaceChildren(make('small', '日知原创 · 微小说'), make('h2', title));
    for (const part of text.split('\n')) body.append(make('p', part, 'story-paragraph'));
    body.append(button('再读一篇 →', () => storyReader((i + 1) % stories.length)));
    show('每日故事');
  }
  node('story-open').onclick = () => storyReader(dayIndex() % stories.length);
  node('story-shelf').onclick = () => document.dispatchEvent(new CustomEvent('rizhi:stories'));
  window.RizhiDay = {
    storyReader,
    dayIndex,
    backup: () => data,
    restore(raw) {
      if (!raw) return;
      const incoming = normalize(raw);
      for (const type of modes) {
        const own = data[type],
          s = incoming[type];
        own.likes = [...new Set([...s.likes, ...own.likes])].slice(0, 500);
        const entries = new Map([...s.history, ...own.history].map((h) => [h.at + '-' + h.id, h]));
        own.history = [...entries.values()].sort((a, b) => b.at - a.at).slice(0, 300);
        if (valid(type, s.id)) {
          if (type === 'quote') data.source = incoming.source;
          own.id = s.id;
          own.day = s.day;
          own.pinned = s.pinned;
        }
      }
      lastDay = -1;
      sync();
    },
  };
  sync();
  setInterval(sync, 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sync();
  });
})();
