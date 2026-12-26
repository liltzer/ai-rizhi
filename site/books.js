'use strict';
(() => {
  const { items, prefaces } = window.RizhiShelf;
  const oldTeasers = [
    '地铁站收到一只会喊爸爸的贝壳。三天后，来认领的是个白发老人。',
    '电影院快关门了。一个总是独自来看电影的女人，照例买了两张票。',
    '小卖部的收据总会多出几样东西。没人买过，也从来不收钱。',
    '她用铅笔改了旧书里的一个错字。隔天，书页的空白处有了回信。',
    '海边小镇唯一的红绿灯，每晚都给一条空路亮足九十秒绿灯。',
    '山顶下了第一场雪。爷爷走后，那部一年只响一次的手机又响了。',
    '师傅每修好一把伞，都要撑着它过一次马路。徒弟接手那天，万里无云。',
    '导演只要十秒钟的空镜头。可在这间搬空的老屋里，镜头怎么都空不下来。',
    '这家花店把折断的花借给路人。一个月后，有人回来还利息。',
    '爸爸的快门永远慢一拍。直到翻开老相册，我才看见他等的是什么。',
    '搬家那天，有人寄来一个空纸箱，特地叮嘱要放在窗边过夜。',
    '这趟末班车有两套站名。其中一套，只有最后一排的乘客听得懂。',
    '停电的夜晚，一栋楼的人跑上天台，用手电向同一架飞机打招呼。',
    '入春时，孩子们把雪人分给邻居保管。到了七月，他们拿着名单来敲门了。',
  ];
  const adult = '荤段子',
    external = '小说',
    legacy = 'AI 旧作';
  const originals = window.RizhiStoryTexts || [];
  const genres = [
    '全部',
    '白话小说',
    '公案推理',
    '志怪传奇',
    '古代笑话',
    '散文随笔',
    '唐传奇',
    external,
    legacy,
    adult,
  ];
  const labels = { 全部: '全部', 小说: '名刊原站', 荤段子: 'AI 18+' };
  const old = window.RizhiReading.stories
    .map(([title, text], i) => ({ title, text, id: 'story-' + i, genre: '治愈短篇', teaser: oldTeasers[i] }))
    .concat(items);
  // Preserve old IDs for currently saved stories, without surfacing generated text
  // in the default feed, daily picks, public rotation or the new source selector.
  const records = originals.concat(
    old.map((r) => ({
      ...r,
      genre: r.genre === adult ? adult : legacy,
      formerGenre: r.genre,
    })),
  );
  const byId = new Map(records.map((r) => [r.id, r]));
  const by = (id) => document.getElementById(id);
  function node(tag, cls = '', text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function button(label, handler, cls = '') {
    const b = node('button', cls, label);
    b.type = 'button';
    b.onclick = handler;
    return b;
  }
  const local = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem('rizhi-books-' + key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const put = (key, value) => {
    try {
      localStorage.setItem('rizhi-books-' + key, JSON.stringify(value));
    } catch {}
  };
  const positions = new Map();
  function loadPositions(state) {
    for (const [id, percent] of Object.entries(state || {}))
      if (byId.get(id)?.author && Number.isInteger(percent) && percent > 0 && percent < 100)
        positions.set(id, percent);
  }
  loadPositions(local('positions', {}));
  const seen = new Set([].concat(local('seen', [])).filter((id) => byId.has(id)));
  let font = Math.max(16, Math.min(26, Number(local('font', 19)) || 19));
  const words = (r) => Array.from(r.text.replace(/[\s\p{P}]/gu, '')).length;
  const seconds = (r) => Math.ceil(words(r) / 5);
  function duration(a) {
    if (!a.seconds) return '原站阅读';
    return a.seconds <= 30 ? '半分钟内' : '约 ' + Math.ceil(a.seconds / 60) + ' 分钟';
  }
  function article(record) {
    const { id, title, genre, teaser, source, url } = record;
    return {
      id,
      category: genre,
      company: record.author || (source ? 'AI 整理 · ' + source : 'AI 旧作'),
      author: record.author,
      collection: record.collection,
      formerGenre: record.formerGenre,
      channel: 'story',
      title,
      summary: teaser,
      seconds: seconds(record),
      characters: words(record),
      // Local catalog date for backup compatibility. Not a publication date.
      eventDate: record.author ? '2026-12-19' : id.startsWith('story-') ? '2026-12-15' : '2026-12-17',
      sources: [{ url: url || new URL('./?view=books#' + id, location.href).href }],
    };
  }
  const rows = records.map(article),
    lookup = new Map(rows.map((a) => [a.id, a]));
  // Rotate across sourced stories only. No external links in a reading session.
  const daily = variety(rows.filter((a) => a.author));
  const launchDay = Date.UTC(2026, 11, 19) / 86400000;
  function today(day) {
    return daily[(((day - launchDay) % daily.length) + daily.length) % daily.length];
  }
  function novels(a) {
    if (a.category !== external) return a;
    const url = a.sources[0].url;
    const summary = prefaces[url];
    const credits =
      url === 'https://www.chinawriter.com.cn/n1/2026/1211/c404017-40849695.html'
        ? { author: '聂鑫森', publication: '《光明日报》' }
        : null;
    const issue = (a.summary || '')
      .replace(/在中国作家网阅读(?:小说|节选)。?/g, '')
      .replace(/^选自|。$/g, '');
    const parts = a.title.split(/\s*\|\s*/);
    const credit = credits?.publication || issue || (parts.length > 1 && parts[0]) || '中国作家网';
    const title =
      credits?.author && !parts.at(-1).includes(credits.author)
        ? credits.author + '：' + parts.at(-1)
        : parts.at(-1);
    return {
      ...a,
      title,
      publication: credit,
      company: '中国作家网',
      summary: summary
        ? 'AI 导读 · ' + summary
        : [credit, /节选|选读/.test(title) ? '作品选读' : '小说原文'].join(' · '),
    };
  }
  const localStory = (a) => a.channel === 'story' && lookup.has(a.id);
  const story = (a) => localStory(a) || a.category === external;
  function variety(list) {
    // Rotate titles within a genre across authors or books, then across genres.
    const groups = genres.slice(1, genres.indexOf(external)).map((g) => {
      const editions = new Map();
      for (const story of list) {
        if (story.category !== g) continue;
        if (!editions.has(story.collection)) editions.set(story.collection, []);
        editions.get(story.collection).push(story);
      }
      const titles = [];
      while ([...editions.values()].some((v) => v.length))
        for (const parts of editions.values()) if (parts.length) titles.push(parts.shift());
      return titles;
    });
    const result = [];
    while (groups.some((g) => g.length))
      for (const group of groups) if (group.length) result.push(group.shift());
    return result;
  }
  let queue = [],
    deck = [],
    cursor = 0,
    key = '',
    api,
    reading,
    teaserIndex,
    openingId;
  const palettes = {
    白话小说: '悬疑推理',
    公案推理: '逸闻趣事',
    志怪传奇: '恐怖小说',
    古代笑话: '笑话',
    散文随笔: '治愈短篇',
    唐传奇: '小说',
  };
  function collection(a) {
    return a.collection?.startsWith(a.author) || a.collection === '唐传奇'
      ? a.collection
      : '《' + a.collection + '》';
  }
  function credit(a) {
    if (!a.author) return a.formerGenre ? 'AI 旧作 · ' + a.formerGenre : '名刊选读';
    return a.collection.startsWith(a.author) ? a.author : a.author + ' · ' + collection(a);
  }
  function cover(a, mini = false) {
    const frame = node('span', 'jacket-art');
    frame.setAttribute('aria-hidden', 'true');
    frame.append(
      window.rizhiArt({ ...a, category: a.formerGenre || palettes[a.category] || a.category }, mini),
    );
    return frame;
  }
  function teaser(a) {
    const host = by('story-open');
    const top = host.closest('.story-teaser');
    top.dataset.genre = a.category;
    const illustration = node('span', 'column-art');
    illustration.dataset.subject = 'story';
    illustration.setAttribute('aria-hidden','true');
    host.replaceChildren(
      illustration,
      node('small', '', credit(a) + '　/　' + duration(a)),
      node('strong', '', a.title),
      node('span', 'teaser-line', '原文摘录　' + a.summary),
      node('b', '', '开始阅读　→'),
    );
    host.onclick = () => open(a.id, daily);
  }
  function initTeaser(day) {
    if (!daily.length) {
      by('story-open').textContent = '原文暂未加载，请刷新页面。';
      by('story-shuffle').disabled = true;
      return;
    }
    const initial = today(day);
    teaserIndex = daily.indexOf(initial);
    teaser(initial);
    by('story-shuffle').onclick = () => {
      teaserIndex = (teaserIndex + 1) % daily.length;
      teaser(daily[teaserIndex]);
    };
  }
  let sourceFilter = '';
  function matches(a, genre) {
    return genre === '全部' ? !!a.author && localStory(a) : a.category === genre;
  }
  function makeFilters(host, list, genre, change) {
    host.setAttribute('aria-label', '故事题材');
    for (const g of genres) {
      const total = list.filter((a) => matches(a, g)).length;
      if (!total) continue;
      const b = button(
        labels[g] || g,
        () => {
          if (g === '全部') reset();
          sourceFilter = '';
          change(g);
        },
        g === genre ? 'active' : '',
      );
      b.dataset.genre = g;
      b.setAttribute('aria-pressed', String(g === genre));
      b.dataset.count = total;
      b.setAttribute('aria-label', (labels[g] || g) + '，共 ' + total + ' 篇');
      host.append(b);
    }
    if (genre === adult || genre === external) return;
    const archive = genre === legacy;
    const choices = [
      ...new Set(list.filter((a) => matches(a, genre)).map((a) => a.collection || a.formerGenre)),
    ];
    const select = node('select', 'story-source');
    select.id = 'story-source';
    select.setAttribute('aria-label', archive ? '筛选 AI 旧作题材' : '按作品来源筛选');
    const all = node('option', '', archive ? '全部旧作' : '全部来源');
    all.value = '';
    if (choices.length > 1) select.append(all);
    for (const key of choices) {
      const option = node('option', '', key);
      option.value = key;
      select.append(option);
    }
    if (choices.length === 1) select.disabled = true;
    else select.value = sourceFilter;
    select.onchange = () => {
      sourceFilter = select.value;
      change(genre);
    };
    if (choices.length) host.append(select);
  }
  const room = by('book-feature'),
    length = by('book-length'),
    fresh = by('fresh-only');
  function filter(list, genre) {
    const values = list.filter(
      (a) =>
        matches(a, genre) &&
        (!sourceFilter || a.collection === sourceFilter || a.formerGenre === sourceFilter),
    );
    return (['全部', '白话小说', '散文随笔'].includes(genre) ? variety(values) : values).filter((a) => {
      if (genre === external) return true;
      if (fresh.checked && (!localStory(a) || seen.has(a.id))) return false;
      if (length.value === 'all') return true;
      return a.seconds && (length.value === 'long' ? a.seconds > 60 : a.seconds <= Number(length.value));
    });
  }
  const scene = by('feature-scene'),
    read = by('feature-read'),
    reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || document.documentElement.dataset.motion === 'off';
  const rich = () => !still() && document.documentElement.dataset.motion !== 'soft';
  let drag = null;
  function clearExit() {
    room.querySelectorAll('.turn-away').forEach((el) => el.remove());
  }
  // Hold only the retiring artwork and label. Keep the single live button and
  // immediately expose the new title, including during consecutive swipes.
  function retire(element, host) {
    element.setAttribute('aria-hidden', 'true');
    element.classList.remove('turn-in');
    element.classList.add('turn-away');
    element.style.setProperty('--pull', room.style.getPropertyValue('--pull') || '0px');
    element.style.setProperty('--strain', room.style.getPropertyValue('--strain') || '0');
    element.style.setProperty('--tilt', room.style.getPropertyValue('--tilt') || '0deg');
    host.append(element);
    const remove = (event) => {
      if (event.target === element && event.animationName === 'jacket-out') element.remove();
    };
    element.addEventListener('animationend', remove);
    element.addEventListener('animationcancel', remove);
  }
  function displayFeature(dir = 0, speed = 0) {
    if (!deck.length || (dir && deck.length === 1)) return;
    clearExit();
    const oldArt = scene.firstElementChild,
      oldCopy = read.firstElementChild;
    const turn = dir && oldCopy && rich();
    if (turn) {
      const { offsetLeft, offsetTop, offsetWidth } = oldCopy;
      oldCopy.style.cssText = 'left:' + offsetLeft + 'px;top:' + offsetTop + 'px;width:' + offsetWidth + 'px';
      room.style.setProperty('--direction', String(dir));
      room.style.setProperty('--turn', Math.round(455 - Math.min(1, speed) * 112) + 'ms');
    }
    cursor = (cursor + dir + deck.length) % deck.length;
    const a = deck[cursor],
      art = cover(a);
    room.dataset.genre = a.category;
    room.style.setProperty('--x', '0px');
    room.style.setProperty('--y', '0px');
    room.classList.remove('dragged');
    scene.replaceChildren(art);
    const tag = credit(a);
    const info = node('div', 'feature-copy');
    const byline = node('small', '');
    byline.append(
      node('span', 'byline-work', tag),
      node('span', 'byline-time', a.characters ? a.characters + ' 字　·　' + duration(a) : a.publication),
    );
    info.append(
      byline,
      node('strong', '', a.title),
      node('span', '', (a.author ? '原文摘录　' : '') + a.summary),
      node('b', '', a.author ? '读原文　→' : localStory(a) ? '查看旧作　→' : '查看作品　↗'),
    );
    read.replaceChildren(info);
    read.onclick = () => api.openArticle(a);
    if (turn) {
      art.classList.add('turn-in');
      info.classList.add('turn-in');
      retire(oldArt, scene);
      retire(oldCopy, room);
    }
    resetDrag();
    by('feature-counter').textContent =
      String(cursor + 1).padStart(2, '0') + ' / ' + String(deck.length).padStart(2, '0');
    by('feature-pager').hidden = deck.length < 2;
  }
  by('story-prev').onclick = () => displayFeature(-1);
  by('story-next').onclick = () => displayFeature(1);
  room.addEventListener('pointerdown', (e) => {
    if (deck.length < 2 || e.target.closest('#feature-pager') || e.button !== 0 || !e.isPrimary) return;
    const width = room.clientWidth;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      width,
      lastX: e.clientX,
      lastAt: e.timeStamp,
      velocity: 0,
      limit: Math.min(145, width * 0.24),
    };
  });
  function resetDrag() {
    if (drag?.active) {
      room.classList.remove('pulling');
      room.style.setProperty('--pull', '0px');
      room.style.setProperty('--strain', '0');
      room.style.setProperty('--tilt', '0deg');
    }
    drag = null;
  }
  room.addEventListener(
    'pointermove',
    (e) => {
      if (drag && e.pointerId === drag.id) {
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (!drag.active) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
          if (Math.abs(dy) > Math.abs(dx)) return resetDrag();
          drag.active = true;
          room.setPointerCapture(e.pointerId);
          clearExit();
          room.classList.add('pulling', 'dragged');
        }
        // Recent velocity distinguishes a light flick from a slow adjustment.
        const dt = Math.max(1, e.timeStamp - drag.lastAt);
        const v = (e.clientX - drag.lastX) / dt;
        drag.velocity += (v - drag.velocity) * (1 - Math.exp(-dt / 23));
        drag.lastAt = e.timeStamp;
        drag.lastX = e.clientX;
        if (!still()) {
          // Unit slope near the finger, then progressive resistance, never a hard stop.
          const strain = Math.tanh(dx / drag.limit),
            full = rich();
          room.style.setProperty('--pull', strain * drag.limit * (full ? 1 : 0.25) + 'px');
          room.style.setProperty('--strain', String(full ? Math.abs(strain) : 0));
          room.style.setProperty('--tilt', (full ? strain * 1.12 : 0) + 'deg');
        }
      } else if (!drag && e.pointerType === 'mouse' && rich()) {
        const rect = room.getBoundingClientRect();
        room.style.setProperty('--x', ((e.clientX - rect.left) / rect.width - 0.5) * -26 + 'px');
        room.style.setProperty('--y', ((e.clientY - rect.top) / rect.height - 0.5) * -12 + 'px');
      }
    },
    { passive: true },
  );
  room.addEventListener('pointerup', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const speed = Math.sign(dx) * drag.velocity * Math.exp(-Math.max(0, e.timeStamp - drag.lastAt) / 65);
    const distance = Math.min(48, Math.max(30, drag.width * 0.09));
    const flick = Math.abs(dx) >= 15 && speed > 0.48;
    if (drag.active && (flick || (Math.abs(dx) >= distance && speed > -0.45))) {
      displayFeature(dx < 0 ? 1 : -1, Math.max(0, speed));
    } else resetDrag();
  });
  room.addEventListener('pointercancel', (e) => {
    if (drag?.id === e.pointerId) resetDrag();
  });
  room.addEventListener('lostpointercapture', (e) => {
    if (e.target === room && drag?.id === e.pointerId) resetDrag();
  });
  room.addEventListener('pointerleave', () => {
    if (!drag?.active) resetDrag();
    room.style.setProperty('--x', '0px');
    room.style.setProperty('--y', '0px');
  });
  room.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      displayFeature(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  function showShelf(list, genre, q) {
    queue = list.filter(localStory);
    by('book-controls').hidden = genre === external;
    const newKey = genre + '|' + list.map((a) => a.id).join('|');
    const prev = deck[cursor]?.id;
    const first = genre === '全部' ? today(window.RizhiDay.dayIndex())?.id : list[0]?.id;
    deck = list;
    cursor =
      key === newKey
        ? Math.max(
            0,
            deck.findIndex((a) => a.id === prev),
          )
        : Math.max(
            0,
            deck.findIndex((a) => a.id === first),
          );
    if (key !== newKey) openingId = deck[cursor]?.id;
    key = newKey;
    room.hidden = !deck.length || !!q;
    if (!room.hidden) displayFeature();
    by('surprise').disabled = !queue.length;
    progress();
    // The opening pick stays in the catalog, after the other titles. Turning a cover does not reorder it.
    if (!room.hidden && list.length > 1)
      return [...list.filter((a) => a.id !== openingId), list.find((a) => a.id === openingId)];
    return list;
  }
  function progress() {
    const read = queue.filter((a) => seen.has(a.id)).length;
    by('book-progress').textContent = queue.length
      ? fresh.checked
        ? '站内未读 ' + queue.length + ' 篇'
        : '站内已读 ' + read + ' / ' + queue.length
      : '';
  }
  function init(context) {
    api = context;
    length.onchange = fresh.onchange = context.refresh;
    by('surprise').onclick = () => {
      if (queue.length) open(pick(queue, reading).id, queue);
    };
  }
  function pick(scope, except) {
    let choices = scope.filter((a) => a.id !== except);
    const unseen = choices.filter((a) => !seen.has(a.id));
    if (unseen.length) choices = unseen;
    return choices[Math.floor(Math.random() * choices.length)] || scope[0];
  }
  function reset() {
    sourceFilter = '';
    length.value = 'all';
    fresh.checked = false;
    key = '';
  }
  function backup() {
    return { seen: [...seen], font, positions: Object.fromEntries(positions) };
  }
  function restore(state) {
    if (!Array.isArray(state?.seen)) return;
    loadPositions(state.positions);
    put('positions', Object.fromEntries(positions));
    for (const id of state.seen) if (byId.has(id)) seen.add(id);
    put('seen', [...seen]);
    if (Number.isInteger(state.font) && state.font >= 16 && state.font <= 26) {
      font = state.font;
      put('font', font);
    }
  }
  function decorate(a, { card, top, save, title }) {
    card.dataset.edition = a.category;
    const local = localStory(a);
    if (local) card.dataset.story = a.id;
    const copy = node('div', 'story-blurb');
    top.replaceChildren(
      node('span', 'category', labels[a.category] || a.category),
      node('small', 'story-time', local ? duration(a) : '原站阅读 ↗'),
      save,
    );
    const row = node('div', 'story-credit');
    row.append(node('span', '', local ? credit(a) : a.publication || a.company));
    if (local) row.append(node('small', 'read-flag', seen.has(a.id) ? '看过' : ''));
    const summary = node('p', 'card-summary', a.summary);
    if (a.author) summary.prepend(node('span', 'source-passage', '原文摘录'));
    copy.append(top, title, summary, row);
    card.replaceChildren(cover(a, true), copy);
  }
  const dialog = by('day-dialog'),
    body = by('day-body');
  // Store only local progress. Offer an explicit jump to it instead of skipping
  // the byline or source note when someone reopens a long story.
  let progressTimer;
  function savePosition() {
    clearTimeout(progressTimer);
    if (!byId.get(reading)?.author || !dialog.classList.contains('story-dialog')) return;
    const range = dialog.scrollHeight - dialog.clientHeight;
    if (range <= 0 || dialog.scrollTop < 120) return;
    const percent = Math.round((dialog.scrollTop * 100) / range);
    if (percent >= 99) positions.delete(reading);
    else if (percent > 0) positions.set(reading, percent);
    put('positions', Object.fromEntries(positions));
  }
  dialog.addEventListener(
    'scroll',
    () => {
      if (!dialog.classList.contains('story-dialog') || !byId.get(reading)?.author) return;
      clearTimeout(progressTimer);
      progressTimer = setTimeout(savePosition, 160);
    },
    { passive: true },
  );
  window.addEventListener('pagehide', savePosition);
  let currentScope = [],
    fromBooks = false;
  function open(id, scope) {
    const r = byId.get(id),
      a = lookup.get(id);
    if (!r) return;
    const active = by('articles').dataset.view;
    fromBooks = active === 'books';
    if (!scope) scope = fromBooks ? queue : daily;
    if (!scope.some((s) => s.id === id)) scope = rows.filter((s) => s.category === a.category);
    currentScope = scope;
    const index = scope.findIndex((s) => s.id === id);
    if (dialog.open) savePosition();
    reading = id;
    seen.add(id);
    put('seen', [...seen]);
    for (const card of document.querySelectorAll('#articles [data-story]')) {
      if (card.dataset.story === id) card.querySelector('.read-flag').textContent = '看过';
    }
    dialog.classList.remove('large-print');
    dialog.classList.add('story-dialog');
    by('day-title').textContent =
      (labels[a.category] || a.category) + '　·　' + a.characters + ' 字　·　' + duration(a);
    const page = node('article', 'reader-page');
    if (r.author) page.dataset.original = 'true';
    const art = node('div', 'reader-art');
    art.append(cover(a));
    const bar = node('div', 'reader-bar');
    const smaller = button('A−', () => resize(-2)),
      larger = button('A＋', () => resize(2));
    function resize(by) {
      font = Math.max(16, Math.min(26, font + by));
      put('font', font);
      page.style.setProperty('--size', font + 'px');
      smaller.disabled = font <= 16;
      larger.disabled = font >= 26;
    }
    resize(0);
    smaller.setAttribute('aria-label', '减小字号');
    larger.setAttribute('aria-label', '增大字号');
    const favorite = button(
      '',
      () => {
        api.save(a);
        update();
      },
      'reader-save',
    );
    function update() {
      favorite.setAttribute('aria-pressed', String(api.saved(a.id)));
      favorite.textContent = api.saved(a.id) ? '★ 已收藏' : '☆ 收藏';
    }
    update();
    bar.append(node('small', '', r.author || 'AI 旧作'), smaller, larger, favorite);
    if (window.RizhiReader && r.author) {
      bar.append(button('翻页与配色', () => window.RizhiReader.story(r,
        dialog.scrollTop / Math.max(1, dialog.scrollHeight - dialog.clientHeight), true), 'read-expanded'));
    }
    const chapter = node('div', 'reader-text');
    const headline = node('h2', '', r.title);
    headline.tabIndex = -1;
    for (const s of r.text.split('\n').filter(Boolean)) chapter.append(node('p', 'story-paragraph', s));
    page.append(art, bar, headline);
    function sourceLink(title, url) {
      const link = node('a', 'origin-link', title + ' ↗');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return link;
    }
    if (r.author) {
      const note = node('div', 'original-note');
      note.append(node('b', '', collection(a) + ' · 正文'), sourceLink('维基文库原页', r.url));
      page.append(note);
      const percent = positions.get(id);
      if (percent) {
        const resume = button(
          '接着读　' + percent + '%　↓',
          () => {
            resume.remove();
            dialog.scrollTop = ((dialog.scrollHeight - dialog.clientHeight) * percent) / 100;
          },
          'resume-original',
        );
        page.append(resume);
      }
      page.append(chapter);
      const credits = node('footer', 'original-credits');
      credits.append(
        node('b', '', r.author + '　' + r.title),
        node('p', '', r.source + '校录。采用简体显示，移除编注与导航，调整段落排版。'),
        sourceLink('来源版本 ' + r.revision, 'https://zh.wikisource.org/w/index.php?oldid=' + r.revision),
        sourceLink('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans'),
      );
      page.append(credits);
    } else {
      page.append(
        node(
          'div',
          'original-note',
          r.source ? '旧版 AI 整理的逸闻，原始资料见文末。' : '旧版 AI 生成的' + a.formerGenre + '。',
        ),
        chapter,
      );
      if (r.source) {
        const link = sourceLink('查阅出处　' + r.source, r.url);
        link.classList.add('fact-source');
        page.append(link);
      }
    }
    const foot = node('div', 'story-turn');
    const move = (delta) => open(scope[(index + delta + scope.length) % scope.length].id, scope);
    if (scope.length > 1)
      foot.append(
        button('← 上一篇', () => move(-1)),
        button('随机一篇', () => open(pick(scope, id).id, scope)),
        button('下一篇 →', () => move(1)),
      );
    else foot.append(button('返回书架', () => dialog.close()));
    page.append(foot);
    body.replaceChildren(page);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    headline.focus({ preventScroll: true });
  }
  dialog.addEventListener('keydown', (e) => {
    if (
      !dialog.classList.contains('story-dialog') ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      currentScope.length < 2
    )
      return;
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (delta) {
      e.preventDefault();
      open(
        currentScope[
          (currentScope.findIndex((a) => a.id === reading) + delta + currentScope.length) %
            currentScope.length
        ].id,
        currentScope,
      );
    }
  });
  dialog.addEventListener('close', () => {
    if (!dialog.classList.contains('story-dialog')) return;
    dialog.classList.remove('story-dialog');
    if (fromBooks && fresh.checked) api.refresh();
    else if (fromBooks) progress();
  });
  window.RizhiBooks = {
    init,
    initTeaser,
    backup,
    restore,
    rows,
    daily,
    novels,
    story,
    localStory,
    makeFilters,
    filter,
    showShelf,
    open,
    decorate,
    reset,
    genres,
    adult,
  };
})();
