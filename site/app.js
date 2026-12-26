'use strict';
const $ = (s) => document.querySelector(s);
const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const charts = window.RizhiCharts;
let baseProjects = [],
  rankDetails = [],
  leaderboards = {},
  rankProblem = '',
  shuffleCycle = 0,
  browseAll = false;
const books = window.RizhiBooks;
const newsroom = window.RizhiLibrary;
const STORE = 'rizhi-independent-v2',
  PAGE_SIZE = 18;
const rizhiContent = window.RizhiContent,
  guide = window.RizhiGuide;
let channels = [],
  channelHealth = [],
  channelReview = {},
  sectionFilter = '全部',
  library = [],
  resources = [],
  discoveryStatus = {},
  resourceKind = 'all',
  resourceTopic = 'all',
  localArticles = [],
  status = {},
  today = '',
  view = 'all',
  months = 3,
  calendarMonth = '',
  cat = '全部',
  selected = '',
  busy = false,
  shown = PAGE_SIZE,
  language = 'zh',
  toastTimer;
let saved = new Set();
try {
  const b = JSON.parse(localStorage.getItem(STORE) || '{}');
  saved = new Set(Array.isArray(b.saved) ? b.saved : []);
  localArticles = Array.isArray(b.articles) ? b.articles.filter(validArticle) : [];
  language = localStorage.getItem('rizhi-language') === 'original' ? 'original' : 'zh';
} catch {}
function isGuide(a) {
  return (a.guide === 'income' || a.guide === 'contests') && (!a.privateOnly || a.guide === 'contests');
}
function validArticle(a) {
  return (
    a &&
    typeof a.id === 'string' &&
    typeof a.title === 'string' &&
    typeof a.summary === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(a.eventDate) &&
    Array.isArray(a.sources) &&
    a.sources.length &&
    a.sources.every((s) => s && safeURL(s.url))
  );
}
function safeURL(value) {
  try {
    const u = new URL(value);
    return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : '';
  } catch {
    return '';
  }
}
function notice(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => ($('#toast').hidden = true), 4500);
}
// A swipe changes the view, not the underlying library. Sort once per data snapshot.
let cachedRows;
function all() {
  if (
    cachedRows &&
    cachedRows.library === library &&
    cachedRows.guides === guide.items &&
    cachedRows.resources === resources &&
    cachedRows.channels === channels &&
    cachedRows.date === today &&
    cachedRows.local === localArticles &&
    cachedRows.length === localArticles.length
  )
    return cachedRows.rows;
  const m = new Map(localArticles.map((a) => [a.id, { ...a, privateOnly: true, review: undefined }]));
  for (const a of [...library, ...resources, ...channels, ...books.rows, ...guide.items]) m.set(a.id, a);
  const rows = [...m.values()].sort(
    (a, b) =>
      b.eventDate.localeCompare(a.eventDate) || (b.publishedAt || '').localeCompare(a.publishedAt || ''),
  );
  cachedRows = {
    guides: guide.items,
    library,
    resources,
    channels,
    local: localArticles,
    length: localArticles.length,
    date: today,
    rows,
  };
  return rows;
}
function persist() {
  try {
    localStorage.setItem(
      STORE,
      JSON.stringify({ saved: [...saved], articles: all().filter((a) => saved.has(a.id) || a.localImport) }),
    );
  } catch {
    notice('本机存储不可用，请导出备份保存。');
  }
}
function needsChinese(text) {
  const latin = (String(text || '').match(/[A-Za-z]/g) || []).length,
    cjk = (String(text || '').match(/[\u3400-\u9fff]/g) || []).length;
  return latin >= 4 && cjk < Math.max(2, latin * 0.14);
}
function hasTranslation(a) {
  return (
    a.translation &&
    typeof a.translation.title === 'string' &&
    typeof a.translation.summary === 'string' &&
    a.translation.title.trim() &&
    a.translation.summary.trim() &&
    (a.translation.style === 'natural-zh'
      ? /[\u3400-\u9fff]{2}/.test(a.translation.title) && /[\u3400-\u9fff]{2}/.test(a.translation.summary)
      : !needsChinese(a.translation.title) && !needsChinese(a.translation.summary))
  );
}
function display(a, choice = language) {
  if (choice === 'zh' && a.kind === 'model') {
    const plain = modelSummary(a);
    return charts.tips(a, plain) || { title: plain.job, summary: plain.example };
  }
  if (choice === 'original' && a.isResource && a.originalTitle)
    return { ...a, title: a.originalTitle, summary: a.originalSummary || a.summary };
  return choice === 'zh' && hasTranslation(a) ? a.translation : a;
}
function isForeign(a) {
  if (a.channel === 'section' || a.channel === 'story') return false;
  return needsChinese(a.title) || needsChinese(a.summary);
}
const uses = window.RizhiTopics.list;
const byUse = new Map(uses.map(({ id, label }) => [id, label]));
const topicCache = new WeakMap();
const explanationCache = new WeakMap();
function purposeOf(a) {
  if (!topicCache.has(a)) topicCache.set(a, window.RizhiTopics.classify(a));
  return topicCache.get(a);
}
function modelSummary(a) {
  if (!explanationCache.has(a)) explanationCache.set(a, window.RizhiPlain.explain(a));
  return explanationCache.get(a);
}
function resetResources(origin = 'all') {
  clearOrder();
  resourceTopic = 'all';
  $('#resource-origin').value = origin;
  $('#resource-format').value = 'all';
  $('#resource-sort').value = 'curated';
  $('#search').value = '';
  setResourceKind('all', false);
}
// Small, single-stroke wayfinding icons. Labels remain visible in narrow layouts.
const symbols = {
  all: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  tools: 'M8 7V5q0-2 2-2h4q2 0 2 2v2M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2z M2 12h20 M9 11v3m6-3v3',
  games: 'M8 6h8q4 0 5 6l1 5q0 4-4 1l-3-3H9l-3 3q-4 3-4-1l1-5q1-6 5-6z M6 11h4 M8 9v4 M15 11h.3 M17 9h.3',
  workflows: 'M3 3h6v6H3z M15 15h6v6h-6z M12 6h4q2 0 2 2v4m-3-3 3 3 3-3 M12 18H8q-2 0-2-2v-4m-3 3 3-3 3 3',
  image: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2z M3 17l5-5 3 3 5-6 5 6 M8 7a1 1 0 1 0 .01 0',
  video: 'M5 5h9q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2z M16 10l5-3v10l-5-3',
  audio: 'M3 10v4 M7.5 6v12 M12 3v18 M16.5 7v10 M21 10v4',
  chat: 'M7 18l-4 3V7q0-3 3-3h12q3 0 3 3v8q0 3-3 3z M8 9h8M8 13h5',
  coding: 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  deploy: 'M3 4h18v13H3z M12 17v4m-4 0h8 M8 9l2 2-2 2m5 0h3',
  data: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6 M4 12a8 3 0 0 0 16 0',
  robotics: 'M12 3v4 M9 3h3 M7 7h10q3 0 3 3v7q0 3-3 3H7q-3 0-3-3v-7q0-3 3-3z M9 12v3m6-3v3 M2 12v3m20-3v3',
};
for (const { id, label } of [{ id: 'all', label: '全部用途' }, ...uses]) {
  const b = el('button');
  b.dataset.purpose = id;
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS(icon.namespaceURI, 'path');
  path.setAttribute('d', symbols[id]);
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.append(path);
  b.append(icon, el('span', label), el('small', ''));
  b.onclick = () => selectUse(id);
  $('#purpose').append(b);
}
function selectUse(id) {
  resourceTopic = id;
  shown = PAGE_SIZE;
  render();
}
$('#platforms').onclick = (e) => {
  const b = e.target.closest('[data-platform]');
  if (!b) return;
  selectPlatform(b.dataset.platform);
};
function clearOrder() {
  browseAll = false;
  $('#resource-sort').value = 'curated';
  $('#license-filter').checked = false;
}
function selectRank(mode) {
  if (!charts.supported(mode)) return;
  const platform = charts.platform(mode);
  if (platform) {
    $('#resource-origin').value = platform;
    $('#resource-format').value = 'all';
    if (platform !== 'Hugging Face') $('#license-filter').checked = false;
    setResourceKind('all', false);
  }
  $('#resource-sort').value = mode;
  shown = PAGE_SIZE;
  render();
}
function selectPlatform(origin) {
  const order = charts.platform($('#resource-sort').value);
  if (order && order !== origin) clearOrder();
  if (origin !== 'Hugging Face') $('#license-filter').checked = false;

  $('#resource-origin').value = origin;
  const format = $('#resource-format').value;
  if (
    (origin === 'GitHub' && (resourceKind === 'model' || ['weights', 'space'].includes(format))) ||
    (origin === 'Hugging Face' && (resourceKind === 'software' || format === 'nodes'))
  ) {
    $('#resource-format').value = 'all';
    setResourceKind('all', false);
  }
  shown = PAGE_SIZE;
  render();
}
$('#clear-resource').onclick = () => {
  resetResources();
  render();
};
function filterShelf(rows, q) {
  const origin = $('#resource-origin').value;
  const counts = new Map([['all', rows.length]]);
  // Work on model families so a quantized variant doesn't inflate the count.
  for (const a of rows) {
    const tags = a.variants ? [...new Set(a.variants.flatMap(purposeOf))] : purposeOf(a);
    for (const tag of tags) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  for (const b of $('#purpose').children) {
    const id = b.dataset.purpose,
      count = counts.get(id) || 0;
    b.setAttribute('aria-pressed', String(id === resourceTopic));
    b.querySelector('small').textContent = count;
    b.disabled = !count && id !== 'all' && id !== resourceTopic;
  }
  for (const b of $('#platforms').children)
    b.setAttribute('aria-pressed', String(b.dataset.platform === origin));
  $('#clear-resource').hidden = !(
    q ||
    $('#license-filter').checked ||
    resourceTopic !== 'all' ||
    origin !== 'all' ||
    cat !== '全部' ||
    resourceKind !== 'all' ||
    $('#resource-sort').value !== 'curated' ||
    $('#resource-format').value !== 'all'
  );
  return resourceTopic === 'all'
    ? rows
    : rows.filter((a) => (a.variants || [a]).some((item) => purposeOf(item).includes(resourceTopic)));
}
function shelves(rows, headers) {
  const result = [];
  for (const { id, label } of uses) {
    const group = rows.filter((a) => purposeOf(a)[0] === id);
    if (!group.length) continue;
    const heading = el('div', undefined, 'shelf-heading');
    const b = el('button', '查看全部 →', 'text-button');
    b.setAttribute('aria-label', '查看全部' + label);
    b.onclick = () => {
      selectUse(id);
      $('#purpose').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      $('#resource-toolbar').scrollIntoView({ block: 'start' });
    };
    heading.append(el('h3', label), b);
    // Put an immediately usable project beside a related model where both are available.
    const sorted = group
      .slice()
      .sort((a, b) => Number(!!(b.fromChart || b.curated)) - Number(!!(a.fromChart || a.curated)));
    const offset = Math.floor(Date.parse(today) / 86400000) + shuffleCycle;
    const first = sorted[offset % sorted.length];
    let options = sorted.filter((a) => a.platform !== first.platform);
    if (!options.length) options = sorted.filter((a) => a !== first);
    const another = options[offset % options.length];
    headers.set(first, heading);
    result.push(first);
    if (another) result.push(another);
  }
  return result;
}

const reviewLabels = {
  film_material: '片方物料报道',
  publisher: '发布方原文',
  author: '作者原文',
  coverage: '另有报道',
  attributed: '报道引用了消息来源',
};
function checked(a) {
  return !a.privateOnly && a.review?.version === 1 && Object.hasOwn(reviewLabels, a.review.basis);
}
function reviewNote(a, root) {
  if (!checked(a)) {
    if (a.privateOnly) root.append(el('p', '本机保存的内容，未经过本次新闻核对。', 'translation-note'));
    else if (!a.releaseDate && a.category !== '小说')
      root.append(el('p', '历史存档，未经过新版原文核对。', 'translation-note'));
    return;
  }
  const r = a.review,
    box = el('section', undefined, 'review-note');
  const source = {
    film_material: '报道涉及电影的定档、海报或预告等公开物料，具体场次请以影院为准。',
    publisher: '原发布方公开了这篇文章。产品表现和宣传数据未作独立实测。',
    author: '这是作者在社区发布的内容，观点归作者所有。',
    coverage: '另一个网站也报道了这件事。两篇报道可能引用同一信源。',
    attributed: '原文提到消息来源或公开表态。本站尚未找到第二篇符合条件的报道。',
  };
  box.append(
    el('b', reviewLabels[r.basis]),
    el('p', source[r.basis]),
    el('small', '原文日期 ' + r.pageDate + ' · 标题和日期核对时间 ' + time(r.checkedAt)),
  );
  if (r.reference && safeURL(r.reference.url)) {
    const link = el('a', '对照阅读 · ' + r.reference.title + ' ↗', 'source-link');
    link.href = safeURL(r.reference.url);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    box.append(link);
  }
  root.append(box);
}

function label(a) {
  if (a.privateOnly) return '本机保存';
  if (a.channel === 'section')
    return a.releaseDate ? '院线片单' : a.category === '小说' ? '原站阅读' : '来源报道';
  if (a.channel === 'story') return a.company || 'AI 旧作';
  if (a.kind === 'model') return a.gated ? '需申请访问' : '需配套工具';
  if (rizhiContent.isToolUpdate(a)) return a.relatedUpdates ? '合并版本动态' : '工具版本记录';
  if (a.isResource) return a.assetType || '开源发现';
  if (language === 'original') return '来源原文';
  return a.mode === 'explained'
    ? '附通俗解说'
    : hasTranslation(a)
      ? a.translation.style === 'natural-zh'
        ? 'AI 中文整理'
        : '基础机译'
      : isForeign(a)
        ? '待中文翻译'
        : '中文摘要';
}
function ago(n) {
  const [y, m, d] = today.split('-').map(Number),
    date = new Date(Date.UTC(y, m - 1 - n, 1));
  date.setUTCDate(
    Math.min(d, new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()),
  );
  return date.toISOString().slice(0, 10);
}
function time(t) {
  return t && Number.isFinite(Date.parse(t))
    ? new Date(t).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '尚无记录';
}
function updateStats() {
  const start = recentStart();
  $('#stat-news').textContent = library.filter(
    (a) => !rizhiContent.isToolUpdate(a) && currentNews(a, start),
  ).length;
  const news = library.filter((a) => !rizhiContent.isToolUpdate(a)),
    readable = news.filter((a) => !isForeign(a) || hasTranslation(a)).length;
  $('#stat-zh').textContent = news.length ? Math.round((readable / news.length) * 100) + '%' : '—';
  $('#tool-count').textContent = rizhiContent.groupTools(library.filter(rizhiContent.isToolUpdate)).length;
}
function showStatus() {
  const r = status.lastRun || {};
  const title = !status.lastCheckedAt
    ? '等待后台首次检查'
    : r.status === 'failed'
      ? '这次采集失败，已保留历史内容'
      : status.stale
        ? '内容更新已滞后'
        : r.status === 'partial'
          ? '内容已更新，部分来源待恢复'
          : '新闻库已更新，慢慢读就好';
  $('#status-title').textContent = title;
  $('#status-text').textContent = '最近检查：' + time(status.lastCheckedAt);
  $('#latest').textContent = '库内最新新闻日期：' + (status.latestArticleDate || '暂无');
  const warn = !!(status.stale || r.status === 'failed' || r.status === 'partial');
  $('.pulse-bar').classList.toggle('warn', warn);
  $('#notice').hidden = !warn;
  $('#notice').textContent =
    r.status === 'failed'
      ? '本次未能读取新闻来源。这里保留的是已保存内容，不代表今天没有新闻。后台将在后续计划继续尝试。'
      : status.stale
        ? '新闻上次更新于 ' + time(status.lastSuccessfulAt) + '，后台更新可能有延迟。'
        : '部分来源暂时读取失败，当前消息可能不完整，后台将在后续计划重试。';
  updateStats();
}
function resourceArticle(a) {
  const stamp = a.lastActivityAt || a.checkedAt || '';
  return {
    ...a,
    isResource: true,
    eventDate: stamp.slice(0, 10),
    company: a.platform,
    summary: a.summary || '',
    dateLabel: a.lastActivityAt ? '项目更新' : '收录日期',
  };
}
let resourcesCheckedAt = 0;
async function loadResources(force = false) {
  if (!force && resourcesCheckedAt && Date.now() - resourcesCheckedAt < 10 * 60000) return;
  async function get(name) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const r = await fetch('./' + name + '.json?t=' + Date.now(), {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!r.ok) throw Error();
      const v = await r.json();
      if (!Array.isArray(v.items) || (name !== 'chart-details' && !v.items.length)) throw Error();
      return v;
    } finally {
      clearTimeout(timeout);
    }
  }
  const [base, rank, supplement] = await Promise.allSettled([
    get('discovery'),
    get('charts'),
    get('chart-details'),
  ]);
  if (supplement.status === 'fulfilled') rankDetails = supplement.value.items;
  if (base.status === 'fulfilled') {
    discoveryStatus = base.value;
    baseProjects = base.value.items.map(resourceArticle).filter(validArticle);
  } else discoveryStatus.error = '资源目录本次读取失败，可稍后刷新。';
  rankProblem = '';
  if (rank.status === 'fulfilled' && Array.isArray(rank.value.boards)) {
    leaderboards = { ...rank.value, items: rank.value.items.map(resourceArticle).filter(validArticle) };
  } else rankProblem = leaderboards.items ? '榜单刷新失败，保留之前的数据。' : '暂时无法读取独立榜单。';
  resources = charts.merge(baseProjects, leaderboards, rankDetails);
  resourcesCheckedAt =
    rankProblem || base.status !== 'fulfilled' || supplement.status !== 'fulfilled' ? 0 : Date.now();
  for (const [id, type] of [
    ['hf-models-count', 'weights'],
    ['hf-spaces-count', 'space'],
    ['hf-workflows-count', 'workflow-file'],
  ])
    $('#' + id).textContent = window.RizhiCatalog.group(
      resources.filter((a) => a.platform === 'Hugging Face' && window.RizhiCatalog.type(a) === type),
    ).length;
  $('#resource-count').textContent = window.RizhiCatalog.group(resources).length;
}

const sections = {
  world: ['国内要闻', '国际要闻'],
  games: ['电脑与主机', '主机游戏'],
  films: ['电影新闻', '影院热映', '即将上映'],
  books: books.genres.slice(1),
};
async function loadChannels() {
  try {
    const r = await fetch('./channels.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw Error();
    const v = await r.json();
    if (!Array.isArray(v.articles) || !Array.isArray(v.sources)) throw Error();
    channels = v.articles.filter((a) => validArticle(a) && a.channel === 'section').map(books.novels);
    channelHealth = v.sources;
    channelReview = v.review || {};
  } catch {
    channelHealth = [{ name: '要闻、电影、游戏与小说', ok: false }];
  }
}
function usableBrief(a) {
  const t = display(a);
  return t.summary?.length > 12 && !/未提供摘要|没有提供摘要|请打开原文阅读/.test(t.summary);
}
function mix(items, groups) {
  const buckets = groups.map((fn) => items.filter(fn)),
    out = [];
  while (buckets.some((b) => b.length)) for (const b of buckets) if (b.length) out.push(b.shift());
  return out;
}
function subnav() {
  const host = $('#section-filters');
  host.hidden = !sections[view];
  host.replaceChildren();
  $('#filters').hidden = !host.hidden;
  if (view === 'books') {
    books.makeFilters(host, [...books.rows, ...channels.filter(books.story)], sectionFilter, (g) => {
      sectionFilter = g;
      shown = PAGE_SIZE;
      render();
    });
    return;
  }
  if (!host.hidden)
    for (const name of ['全部', ...sections[view]]) {
      const b = el('button', name, sectionFilter === name ? 'active' : '');
      b.setAttribute('aria-pressed', String(sectionFilter === name));
      b.onclick = () => {
        sectionFilter = name;
        shown = PAGE_SIZE;
        render();
      };
      host.append(b);
    }
}
let loading = false,
  lastRevision;
async function load(force = false) {
  if (loading) return false;
  loading = true;
  let success = false;
  if (force || view === 'books') newsroom.load(force);
  const extra = Promise.all([loadResources(force), loadChannels(), guide.load()]);
  try {
    const r = await fetch('./library.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw Error('无法读取新闻，其他栏目仍可使用。');
    const v = await r.json();
    if (!Array.isArray(v.articles)) throw Error('新闻库格式异常');
    library = v.articles.filter(validArticle).map((a) => ({ ...a, category: normalizedCategory(a) }));
    status = { ...(v.status || {}), running: false };
    status.stale = !status.lastSuccessfulAt || Date.now() - Date.parse(status.lastSuccessfulAt) > 3600000;
    success = true;
  } catch (err) {
    $('#status-title').textContent = '新闻库暂时不可用';
    $('#status-text').textContent = '请检查网络后重试';
    $('#notice').hidden = false;
    $('#notice').textContent = err.message;
  }
  try {
    await extra;
    today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    if (success) showStatus();
    const revision = JSON.stringify([
      today,
      status.lastCheckedAt,
      discoveryStatus.generatedAt,
      discoveryStatus.error,
      leaderboards.generatedAt,
      rankProblem,
      channelHealth,
      guide.revision,
    ]);
    if (force || revision !== lastRevision) render();
    lastRevision = revision;
    return success;
  } finally {
    loading = false;
  }
}
$('#sync').onclick = async () => {
  window.RizhiLive?.sync(true);
  if (busy) return;
  busy = true;
  $('#sync').disabled = true;
  $('#sync').textContent = '正在读取…';
  try {
    if (await load(true)) notice('已读取最新发布内容。');
  } finally {
    busy = false;
    $('#sync').disabled = false;
    $('#sync').textContent = '刷新';
    window.RizhiGallery?.icon($('#sync'), 'refresh');
  }
};
function toggleSave(a, button) {
  const was = saved.has(a.id);
  was ? saved.delete(a.id) : saved.add(a.id);
  if (!was && !localArticles.some((x) => x.id === a.id)) localArticles.push(a);
  persist();
  $('#save-count').textContent = saved.size;
  button.textContent = was ? '☆' : '★';
  button.setAttribute('aria-pressed', String(!was));
  button.setAttribute('aria-label', (was ? '收藏：' : '取消收藏：') + display(a).title);
  button.classList.remove('saved-pop');
  void button.offsetWidth;
  button.classList.add('saved-pop');
  document.dispatchEvent(new CustomEvent('rizhi:save', { detail: { button, saved: !was } }));
  notice(was ? '已取消收藏' : '已收藏，稍后在「我的收藏」里继续读');
  if (view === 'saved') render();
}
function recentStart() {
  return new Date(Date.parse(today + 'T00:00:00Z') - 6 * 86400000).toISOString().slice(0, 10);
}
function currentNews(a, start) {
  return a.eventDate >= start && a.eventDate <= today && checked(a);
}
let density = 'cards',
  digest = '全部';
const adultSwitch = $('#saved-adult');
adultSwitch.onclick = () => {
  adultSwitch.setAttribute('aria-pressed', String(adultSwitch.getAttribute('aria-pressed') !== 'true'));
  shown = PAGE_SIZE;
  render();
};
try {
  if (localStorage.getItem('rizhi-density') === 'list') density = 'list';
} catch {}
function applyDensity(value) {
  density = value;
  $('#articles').dataset.density = value;
  for (const button of document.querySelectorAll('[data-density]'))
    if (button.tagName === 'BUTTON')
      button.setAttribute('aria-pressed', String(button.dataset.density === value));
}
applyDensity(density);
$('#density').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  applyDensity(b.dataset.density);
  try {
    localStorage.setItem('rizhi-density', density);
  } catch {}
};
function filterDigest(pool) {
  const root = $('#digest-tabs');
  // The front page already has channel navigation. Keep its narrower weekly
  // filters with language and topics. AI subtopics stay visible in that channel.
  if (view === 'all' && root.parentElement !== $('#filters')) $('#filters .filter-bar').before(root);
  if (view !== 'all' && root.parentElement === $('#filters')) $('#saved-adult').before(root);
  root.hidden = !['all', 'ai'].includes(view);
  if (root.hidden) return pool;
  const lane = (a) => {
    if (view === 'all') {
      if (sections.games.includes(a.category)) return '主机与 PC';
      if (sections.world.includes(a.category)) return '要闻';
      if (sections.films.includes(a.category)) return '电影';
      return a.category === '小说' ? '小说' : 'AI 资讯';
    }
    if (['视频与动画', '图像与设计', '音频与语音', 'ComfyUI 工作流'].includes(a.category)) return '创作';
    if (['开源模型', '模型进展', '本地部署', '数据与训练'].includes(a.category)) return '模型';
    if (['编程与 Agent', 'GitHub 软件', '自动化工作流'].includes(a.category)) return '开发与自动化';
    if (a.category === '论文与研究') return '研究';
    return '产品与行业';
  };
  const order =
    view === 'all'
      ? ['AI 资讯', '要闻', '主机与 PC', '电影', '小说']
      : ['创作', '模型', '开发与自动化', '研究', '产品与行业'];
  const available = new Set(pool.map(lane));
  const groups = ['全部', ...order.filter((name) => available.has(name))];
  if (!groups.includes(digest)) digest = '全部';
  root.replaceChildren();
  for (const name of groups) {
    const b = el('button', name);
    b.setAttribute('aria-pressed', String(digest === name));
    b.onclick = () => {
      digest = name;
      cat = '全部';
      setActive($('#categories').querySelectorAll('button'), $('#categories').querySelector('button'));
      shown = PAGE_SIZE;
      render();
      Array.from(root.children)
        .find((x) => x.textContent === name)
        ?.focus({ preventScroll: true });
    };
    root.append(b);
  }
  return pool.filter((a) => digest === '全部' || lane(a) === digest);
}
function usefulIntro(title, summary) {
  const simple = (t) => t.replace(/[\s\p{P}]/gu, '').toLowerCase();
  const headline = simple(title),
    brief = simple(summary);
  return (
    !!brief && !headline.includes(brief) && !(brief.includes(headline) && brief.length - headline.length < 22)
  );
}

function render() {
  if (!today) return;
  subnav();
  adultSwitch.hidden = true;
  const guiding = ['income', 'contests'].includes(view);
  const guideItems = guide.filters(view, {
    el,
    render: () => {
      shown = PAGE_SIZE;
      render();
    },
  });
  if (guiding) $('#filters').hidden = true;
  let start = ago(months),
    pool =
      view === 'saved' ? all() : all().filter((a) => !isGuide(a) && (view === 'archive' || !a.privateOnly)),
    pending = 0;
  const q = $('#search').value.trim().toLowerCase();
  const shelfHeaders = new Map();
  const weekStart = recentStart();
  if (['all', 'ai', 'games', 'world', 'films'].includes(view)) {
    pool = pool.filter((a) => a.releaseDate || a.category === '小说' || currentNews(a, weekStart));
  }
  if (view === 'books') pool = books.filter([...books.rows, ...channels.filter(books.story)], sectionFilter);
  else if (guiding) pool = guideItems;
  else if (view === 'discover') pool = pool.filter((a) => a.isResource);
  else if (view === 'saved') {
    pool = pool.filter((a) => saved.has(a.id)).map(newsroom.current);
    const privateCount = pool.filter((a) => a.category === books.adult).length;
    const reveal = adultSwitch.getAttribute('aria-pressed') === 'true';
    adultSwitch.hidden = !privateCount;
    adultSwitch.textContent = (reveal ? '隐藏' : '显示') + ' 18+ 收藏（' + privateCount + ' 篇）';
    if (!reveal) pool = pool.filter((a) => a.category !== books.adult);
  } else if (sections[view]) {
    pool = pool.filter(
      (a) =>
        ['section', 'story'].includes(a.channel) &&
        sections[view].includes(a.category) &&
        (sectionFilter === '全部' || sectionFilter === a.category),
    );
    if (view === 'films') {
      pool.sort((a, b) =>
        a.category !== b.category
          ? a.category.localeCompare(b.category)
          : a.releaseDate && b.releaseDate
            ? a.category === '即将上映'
              ? a.releaseDate.localeCompare(b.releaseDate)
              : b.releaseDate.localeCompare(a.releaseDate)
            : 0,
      );
    }
    if (sectionFilter === '全部')
      pool = mix(
        pool,
        sections[view].map((c) => (a) => a.category === c),
      );
  } else {
    pool = pool.filter((a) => !a.isResource && a.channel !== 'story' && !a.releaseDate);
    if (view === 'all' || view === 'ai') {
      pool = pool.filter((a) => !rizhiContent.isToolUpdate(a) && (view === 'all' || a.channel !== 'section'));
      start = weekStart;
    }
    if (view === 'tools') pool = pool.filter(rizhiContent.isToolUpdate);
    if (view === 'archive' && !$('#archive-tools').checked)
      pool = pool.filter((a) => !rizhiContent.isToolUpdate(a));
    pool = pool.filter((a) => a.eventDate >= start && a.eventDate <= today);
    if (['all', 'ai'].includes(view) && language === 'zh') {
      pending = pool.filter((a) => isForeign(a) && !hasTranslation(a)).length;
      pool = pool.filter((a) => !isForeign(a) || hasTranslation(a));
    }
    if (view === 'all') {
      const ai = pool
        .filter((a) => a.channel !== 'section')
        .sort((a, b) => Number(!usableBrief(a)) - Number(!usableBrief(b)));
      const lanes = [
        ai.filter((_, i) => i % 2 === 0),
        ...['国内要闻', '电影新闻'].map((c) => pool.filter((a) => a.category === c)),
        ai.filter((_, i) => i % 2 === 1),
        pool.filter((a) => sections.games.includes(a.category)),
        pool.filter((a) => a.category === '国际要闻'),
        pool.filter((a) => a.category === '小说'),
      ];
      pool = [];
      while (lanes.some((x) => x.length)) for (const lane of lanes) if (lane.length) pool.push(lane.shift());
    }
  }
  $('#reading').dataset.section = view;
  $('#book-controls').hidden = $('#book-feature').hidden = view !== 'books';
  pool = filterDigest(pool);
  const datePool = pool;
  if (view === 'tools') pool = rizhiContent.groupTools(pool);
  $('#pending-news').hidden = !pending;
  $('#pending-news').textContent = pending + ' 条外文消息正在整理，切换原文可查看。';
  const info = {
    films: '片单来自 1905 电影网，标注的是上映日。排片可能调整。',
    books: sectionFilter === '小说' ? '名刊选篇来自中国作家网，点击查看导读与原文入口。' : '',
    tools: '同一个工具的多个版本已放在一起。',
  };
  const missing = channelHealth.filter((x) => !x.ok);
  const extra =
    missing.length && (sections[view] || view === 'all') ? '部分来源暂未更新，可以在页尾查看状态。' : '';
  $('#reading-context').textContent = guiding ? guide.context(view) : (info[view] || '') + extra;
  $('#reading-context').hidden = !$('#reading-context').textContent;
  if (view === 'discover') {
    const origin = $('#resource-origin').value,
      sort = $('#resource-sort').value,
      format = $('#resource-format').value;
    pool = pool.filter(
      (a) =>
        (resourceKind === 'all' || a.kind === resourceKind) &&
        (origin === 'all' || a.platform === origin) &&
        (format === 'all' || window.RizhiCatalog.type(a) === format),
    );
    $('#license-choice').hidden = origin !== 'Hugging Face';
    if (origin === 'Hugging Face' && $('#license-filter').checked)
      pool = pool.filter(
        (a) =>
          a.kind === 'model' &&
          !a.gated &&
          /^(?:apache-2\.0|mit|bsd-[23]-clause|cc0-1\.0)$/i.test((a.license || '').split(' · ')[0]),
      );
    pool = charts.sort(pool, sort, leaderboards);
    charts.paintFilters(sort, origin, leaderboards, rankProblem, selectRank);
  }
  pool = pool.filter(
    (a) =>
      (!selected || view !== 'archive' || a.eventDate === selected) &&
      (cat === '全部' || a.category === cat) &&
      window.RizhiSearch.contains(a, q),
  );
  if (view === 'discover') {
    pool = filterShelf($('#resource-sort').value === 'curated' ? window.RizhiCatalog.group(pool) : pool, q);
    if ($('#resource-sort').value === 'curated') {
      const seen = new Set(),
        first = [],
        other = [];
      for (const a of pool) {
        const p = a.kind === 'model' ? modelSummary(a) : null;
        const key = p?.job || a.title;
        if (seen.has(key) || (p && !p.known) || (!p && !a.curated && !hasTranslation(a) && isForeign(a)))
          other.push(a);
        else {
          first.push(a);
          seen.add(key);
        }
      }
      const priority = (a) =>
        a.curated && a.platform === 'GitHub'
          ? 2
          : a.kind === 'model'
            ? Number(modelSummary(a).specific)
            : Number(a.resourceType === 'workflow-file' || a.resourceType === 'space');
      first.sort((a, b) => priority(b) - priority(a));
      pool = [...first, ...other];
    }
  }
  if (view === 'books') pool = books.showShelf(pool, sectionFilter, q);
  $('#articles').dataset.view = view;
  $('#filters summary').textContent =
    (cat === '全部' ? view === 'all' && digest !== '全部' ? digest : '筛选主题' : cat) +
    ' · ' + (language === 'zh' ? '中文优先' : '原文');
  $('#save-count').textContent = saved.size;
  $('#count').textContent =
    pool.length +
    (view === 'income'
      ? ' 条路径'
      : view === 'books'
        ? ' 篇'
        : view === 'contests'
          ? ' 个赛项'
          : view === 'discover'
            ? ' 项资源'
            : view === 'tools'
              ? ' 个项目'
              : ' 条内容');
  const headings = {
    all: '近七日精选',
    income: 'AI 变现路径',
    contests: 'AI 比赛盘点',
    ai: 'AI 新鲜事',
    world: '国内外要闻',
    games: '主机与 PC 游戏',
    films: '电影资讯与片单',
    books: sectionFilter === '全部' ? '故事馆' : sectionFilter === '小说' ? '名刊小说' : sectionFilter,
    tools: '工具更新',
    saved: '我的收藏',
    archive: selected ? selected + ' 的消息' : '往期回看',
    discover:
      byUse.get(resourceTopic) ||
      {
        all: '按用途发现项目',
        model: '这些模型能帮你做什么？',
        software: '好用的软件',
        workflow: '工作流与在线体验',
      }[resourceKind],
  };
  const order = view === 'discover' ? $('#resource-sort').value : 'curated';
  $('#list-title').textContent =
    order === 'curated'
      ? headings[view]
      : charts.modes[order][3] + (byUse.has(resourceTopic) ? ' · ' + byUse.get(resourceTopic) : '');
  $('#archive').hidden = view !== 'archive';
  $('#resource-toolbar').hidden = view !== 'discover';
  const customFilters = ['format', 'sort']
    .map((k) => $('#resource-' + k))
    .filter((s) => !['all', 'curated'].includes(s.value))
    .map((s) => s.options[s.selectedIndex].textContent);
  $('#resource-extra summary').textContent =
    (discoveryStatus.error ? '资源更新异常 · ' : '') +
    (customFilters.length || resourceKind !== 'all'
      ? [
          '更多筛选',
          resourceKind === 'all'
            ? ''
            : document.querySelector('[data-kind="' + resourceKind + '"]').textContent,
          ...customFilters,
        ]
          .filter(Boolean)
          .join(' · ')
      : '模型、软件、在线体验和排序');
  const ds = discoveryStatus.status || {};
  $('#resource-status').textContent =
    discoveryStatus.error ||
    '已收录 ' +
      $('#resource-count').textContent +
      ' 个项目（同一模型的不同格式合并显示） · 最近检查 ' +
      time(discoveryStatus.generatedAt) +
      (ds.state === 'failed'
        ? ' · 来源更新失败，显示保留的资源'
        : ds.state === 'partial'
          ? ' · 部分来源暂不可用'
          : '');
  const list = document.createDocumentFragment();
  const mayRotate =
    view === 'discover' &&
    !q &&
    cat === '全部' &&
    resourceTopic === 'all' &&
    resourceKind === 'all' &&
    $('#resource-format').value === 'all' &&
    $('#resource-origin').value === 'all' &&
    $('#resource-sort').value === 'curated';
  const showcase = mayRotate && !browseAll;
  $('#browse-projects').hidden = !mayRotate;
  $('#browse-projects').textContent = showcase ? '全部项目' : '回到分组';
  const visible = showcase ? shelves(pool, shelfHeaders) : pool.slice(0, shown);
  $('#rotate-shelf').hidden = !showcase;
  $('#articles').classList.toggle('ranked', order !== 'curated');
  const picks = showcase
    ? pool.filter(
        (a) =>
          (a.kind === 'software' &&
            (a.curated || a.fromChart) &&
            a.summary?.length > 16 &&
            /[一-龥]{3}/.test(a.summary)) ||
          (a.kind === 'model' &&
            (a.fromChart || modelSummary(a).specific) &&
            !a.gated &&
            !/lora|gguf/i.test(a.originalTitle)),
      )
    : [];
  const streams = [
    picks.filter((a) => a.kind === 'software' && !a.title.includes('/')),
    picks.filter((a) => a.kind === 'model'),
    picks.filter((a) => a.kind === 'software' && a.title.includes('/')),
  ];
  const deck = [];
  for (let i = 0; i < Math.max(...streams.map((group) => group.length)); i++)
    for (const group of streams) if (group[i]) deck.push(group[i]);
  charts.setPicks(deck, $('#resource-origin').value, today, display, openArticle);
  $('#articles').classList.toggle('showcase', showcase);
  if (!pool.length) {
    const box = el('div', undefined, 'empty');
    box.append(
      el(
        'h3',
        view === 'saved'
          ? adultSwitch.hidden
            ? '把感兴趣的内容，留在这里'
            : '收藏已收起'
          : '暂时没有符合条件的内容',
      ),
      el(
        'p',
        view === 'saved'
          ? adultSwitch.hidden
            ? '点击星标，保存喜欢的新闻、故事或资源。'
            : '点上方的「显示 18+ 收藏」查看。'
          : '试试更换分类、来源、日期或搜索词。',
      ),
    );
    if (
      view === 'books' &&
      (sectionFilter !== '全部' || q || $('#fresh-only').checked || $('#book-length').value !== 'all')
    ) {
      const clear = el('button', '查看全部故事', 'text-button');
      clear.onclick = () => {
        $('#search').value = '';
        chooseView('books');
      };
      box.append(clear);
    }
    if (view === 'discover' && $('#resource-origin').value !== 'all') {
      const button = el('button', '在全部平台查找', 'text-button');
      button.onclick = () => selectPlatform('all');
      box.append(button);
    }
    list.append(box);
  }
  visible.forEach((a, i) => {
    if (shelfHeaders.has(a)) list.append(shelfHeaders.get(a));
    const text = rizhiContent.isToolUpdate(a) && language === 'zh' ? rizhiContent.toolText(a) : display(a),
      card = el('article', undefined, 'news-card' + (a.isResource ? ' resource-card' : ''));
    if (a.kind === 'model' && language === 'zh') card.dataset.model = 'true';
    card.dataset.category = a.category;
    card.dataset.channel =
      Object.keys(sections).find((k) => sections[k].includes(a.category)) ||
      (a.isResource ? 'resource' : 'ai');
    card.style.setProperty('--delay', Math.min(i, 6) * 25 + 'ms');
    const top = el('div', undefined, 'card-top'),
      save = el('button', saved.has(a.id) ? '★' : '☆', 'save');
    save.setAttribute('aria-label', (saved.has(a.id) ? '取消收藏：' : '收藏：') + text.title);
    save.setAttribute('aria-pressed', String(saved.has(a.id)));
    save.onclick = () => toggleSave(a, save);
    const badge = a.isResource ? byUse.get(resourceTopic) || byUse.get(purposeOf(a)[0]) : a.category;
    top.append(el('span', badge || a.category, 'category'), save);
    const meta = el('div', undefined, 'meta');
    meta.append(
      el('span', a.company, 'company'),
      el(
        'span',
        (rizhiContent.isToolUpdate(a)
          ? a.relatedUpdates
            ? '最近记录 '
            : '版本日期 '
          : a.isResource
            ? a.dateLabel + ' '
            : '') + a.eventDate,
      ),
    );
    if (a.releaseDate) meta.lastChild.textContent = a.releaseDate + ' 上映';
    if (a.channel === 'story') meta.lastChild.textContent = a.collection || 'AI 旧作';
    if (a.kind === 'model' && language === 'zh') {
      meta.lastChild.textContent = a.originalTitle;
      meta.lastChild.title = a.originalTitle;
    }
    const title = el('button', text.title, 'article-title');
    title.onclick = () => openArticle(a);
    const bottom = el('div', undefined, 'card-bottom'),
      mode = el('span', label(a), 'mode'),
      read = el(
        'button',
        a.channel === 'story'
          ? '读故事 →'
          : a.category === '小说'
            ? '去阅读 ↗'
            : a.isResource
              ? '怎么用 →'
              : '阅读 →',
        'text-button',
      );
    read.onclick = () => openArticle(a);
    top.insertBefore(meta, save);
    if (checked(a)) {
      mode.textContent = reviewLabels[a.review.basis];
      if (hasTranslation(a) && language === 'zh') mode.textContent += ' · AI 中文整理';
    }
    bottom.append(mode, read);
    card.append(top, title);
    const takeaway = !a.isResource && language === 'zh' && (a.translation?.simple || a.simple);
    const brief = [takeaway, text.summary].find(
      (b) =>
        typeof b === 'string' &&
        b &&
        usefulIntro(text.title, b) &&
        !/未提供摘要|请打开原文阅读/.test(b) &&
        (b !== takeaway || /[\u3400-\u9fff]{2}/.test(b)),
    );
    if (brief) card.append(el('p', brief, 'card-summary'));
    if (a.isResource) charts.decorate(a, top, card, order, i);
    if (a.resourceType === 'space') mode.textContent = window.RizhiCatalog.state(a);
    if (a.resourceType === 'workflow-file') mode.textContent = '可下载流程文件';
    if (a.relatedUpdates) mode.textContent = (a.recordCount || a.relatedUpdates.length) + ' 条版本记录';
    if (a.kind === 'model' && a.variants) mode.textContent += ' · ' + a.variants.length + ' 个版本';
    if (isGuide(a)) guide.card(a, { card, meta, mode, read, el });
    card.append(bottom);
    if (books.story(a)) books.decorate(a, { card, top, save, title });
    card.addEventListener('click', (event) => {
      if (!event.target.closest('button,a,input,select') && !window.getSelection()?.toString())
        openArticle(a);
    });
    if (i === 0 && !q && !a.isResource && !books.story(a) && !a.releaseDate && ['all','ai','films','games','world'].includes(view)) {
      card.classList.add('lead-story');
      window.RizhiDesk?.feature(card);
    }
    list.append(card);
  });
  $('#articles').replaceChildren(list);
  newsroom.render(view, q);
  $('#load-more').hidden = showcase || pool.length <= shown;
  $('#load-more').textContent = '再看 ' + Math.min(PAGE_SIZE, Math.max(0, pool.length - shown)) + ' 项内容';
  const cal = $('#calendar');
  cal.replaceChildren();
  if (view === 'archive') {
    const counts = new Map();
    datePool.forEach((a) => counts.set(a.eventDate, (counts.get(a.eventDate) || 0) + 1));
    const dates = [...counts.keys()].sort();
    const monthsHere = [...new Set(dates.map((d) => d.slice(0, 7)))].reverse();
    if (!monthsHere.includes(calendarMonth)) calendarMonth = monthsHere[0] || '';
    if (calendarMonth) {
      const nav = el('div', undefined, 'month-picker');
      for (const m of monthsHere) {
        const btn = el('button', m.slice(0, 4) + ' 年 ' + Number(m.slice(5)) + ' 月');
        btn.setAttribute('aria-pressed', String(m === calendarMonth));
        btn.onclick = () => {
          if (selected && selected.slice(0, 7) !== m) {
            selected = '';
            $('#date').value = '';
            shown = PAGE_SIZE;
          }
          calendarMonth = m;
          render();
        };
        nav.append(btn);
      }
      const group = el('div', undefined, 'month');
      group.append(nav);
      const days = el('div', undefined, 'days');
      for (const day of '一二三四五六日') days.append(el('span', '周' + day, 'weekday'));
      const first = new Date(calendarMonth + '-01T00:00:00Z');
      const offset = (first.getUTCDay() + 6) % 7;
      const end = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
      for (let i = 1; i <= end; i++) {
        const d = calendarMonth + '-' + String(i).padStart(2, '0');
        if (!counts.has(d)) {
          const empty = el('span', i, 'idle-day');
          if (i === 1) empty.style.gridColumnStart = String(offset + 1);
          days.append(empty);
          continue;
        }
        const b = el('button', undefined, selected === d ? 'day active' : 'day');
        if (i === 1) b.style.gridColumnStart = String(offset + 1);
        b.style.setProperty('--heat', Math.min(19, 4 + Math.sqrt(counts.get(d)) * 1.4) + '%');
        b.append(el('b', Number(d.slice(8))), el('small', counts.get(d) + ' 条'));
        b.setAttribute('aria-label', d + ' 的消息');
        b.setAttribute('aria-pressed', String(selected === d));
        b.onclick = () => {
          selected = d;
          shown = PAGE_SIZE;
          $('#date').value = d;
          render();
        };
        days.append(b);
      }
      group.append(days);
      cal.append(group);
    }
  }
  $('#date').min = start;
  $('#date').max = today;
}
$('#load-more').onclick = () => {
  const oldCount = $('#articles').children.length;
  shown += PAGE_SIZE;
  render();
  $('#articles').children[oldCount]?.querySelector('.article-title')?.focus({ preventScroll: true });
};
function section(parent, title, text) {
  if (!text) return;
  const s = el('section', undefined, 'detail-section');
  s.append(el('h3', title), el('p', text));
  parent.append(s);
}
const GLOSSARY = [
  ['大模型', '用大量资料训练的 AI 模型，能处理语言、图像等任务；回答仍可能出错。'],
  ['Agent', '能按目标调用工具、执行多个步骤的 AI 助手。能做到哪一步，取决于权限、工具和任务。'],
  ['多模态', '能处理不止一种信息，例如同时理解文字、图片和声音。'],
  ['推理', '模型为解决问题进行的分析过程；“推理更强”不代表每次回答都正确。'],
  [
    '开源 / 开放权重',
    '开源通常涉及代码和许可；开放权重允许下载模型参数，两者并不完全相同，使用前要看许可证。',
  ],
  ['上下文窗口', '模型一次能参考的信息容量。可以想成它做这次任务时桌面上能摊开的资料。'],
  ['Token', '模型处理文字时使用的小片段，可能是一个字、词的一部分或标点；常用于计算容量和费用。'],
  ['API', '软件调用另一个服务的接口。例如把文本交给 AI，再把结果接回自己的程序。'],
];
function addGlossary(root) {
  const s = el('section', undefined, 'detail-section');
  s.append(el('h3', '随手查 · AI 小词典'));
  const chips = el('div', undefined, 'glossary-chips'),
    definition = el('p', undefined, 'glossary-definition');
  definition.hidden = true;
  definition.setAttribute('aria-live', 'polite');
  GLOSSARY.forEach(([word, text]) => {
    const b = el('button', word);
    b.onclick = () => {
      definition.textContent = word + '：' + text;
      definition.hidden = false;
    };
    chips.append(b);
  });
  s.append(chips, definition);
  root.append(s);
}
function openArticle(a, choice = language) {
  $('#detail-label').textContent = '读懂这条消息';
  if (isGuide(a))
    return guide.open(a, {
      el,
      safeURL,
      browse: (id) => {
        resetResources();
        chooseView('discover');
        selectUse(id);
        $('#reading').scrollIntoView();
      },
    });
  if (books.localStory(a)) return books.open(a.id);
  if (a.channel === 'section') {
    const d = $('#detail'),
      r = $('#detail-body'),
      link = el(
        'a',
        a.comic
          ? '去原站看漫画 ↗'
          : a.webNovel
            ? '去原站看目录 ↗'
            : a.category === '声音故事'
              ? '去原站收听 ↗'
              : a.category === '小说' && !a.id.startsWith('press-')
                ? '到中国作家网阅读 ↗'
                : a.releaseDate
                  ? '查看电影介绍 ↗'
                  : '到来源网站阅读全文 ↗',
        'resource-launch',
      );
    link.href = safeURL(a.sources[0].url);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    r.replaceChildren(
      el(
        'div',
        a.webNovel
          ? a.publication
          : (a.publication || a.company) +
              ' · ' +
              (a.releaseDate ? a.releaseDate + ' 上映' : a.eventDate + (a.undated ? ' 收录' : '')),
        'meta',
      ),
      el('h2', a.title),
    );
    if (a.summary) r.append(el('p', a.summary, 'lead'));
    if (a.webNovel) {
      $('#detail-label').textContent = a.comic ? '漫画馆' : '网文追更';
      r.append(el('p', [a.tag, a.status, a.length, a.dateNote].filter(Boolean).join('　·　'), 'meta'));
      if (a.latest) r.append(el('p', (a.comic ? '最近一话　' : '目录最近一章　') + a.latest));
      const origin = el('a', '查看书源 ↗', 'text-button');
      if (safeURL(a.listUrl)) {
        origin.href = safeURL(a.listUrl);
        origin.target = '_blank';
        origin.rel = 'noopener noreferrer';
        r.append(origin);
      }
      r.append(el('p', '收录时的目录信息，更新及收费以原站为准。', 'translation-note'));
      window.RizhiFolio?.append(r, a);
    } else if (a.id.startsWith('press-')) $('#detail-label').textContent = '书刊上新';
    else reviewNote(a, r);
    r.append(link);
    if (!d.open) d.showModal();
    d.scrollTop = 0;
    return;
  }
  if (rizhiContent.isToolUpdate(a)) {
    openTool(a, choice);
    return;
  }
  if (a.isResource) {
    openResource(a, choice);
    return;
  }
  const dialog = $('#detail'),
    root = $('#detail-body'),
    text = display(a, choice),
    wasOpen = dialog.open,
    oldScroll = dialog.scrollTop;
  root.replaceChildren();
  const controls = el('div', undefined, 'reader-controls');
  if (hasTranslation(a)) {
    for (const [value, title] of [
      ['zh', '中文整理'],
      ['original', '来源原文'],
    ]) {
      const b = el('button', title, choice === value ? 'active' : '');
      b.setAttribute('aria-pressed', String(choice === value));
      b.onclick = () => {
        openArticle(a, value);
        root.querySelector('.reader-controls .active')?.focus({ preventScroll: true });
      };
      controls.append(b);
    }
  } else
    controls.append(
      el(
        'span',
        a.mode === 'explained' ? '中文解说' : isForeign(a) ? '原文 · 等待翻译' : '中文来源摘要',
        'mode',
      ),
    );
  const save = el('button', saved.has(a.id) ? '已收藏' : '收藏这条');
  save.onclick = () => {
    const was = saved.has(a.id);
    was ? saved.delete(a.id) : saved.add(a.id);
    if (!was && !localArticles.some((x) => x.id === a.id)) localArticles.push(a);
    persist();
    save.textContent = was ? '收藏这条' : '已收藏';
    render();
  };
  controls.append(save);
  root.append(
    controls,
    el('div', a.company + ' · ' + a.eventDate + ' · ' + a.category, 'meta'),
    el('h2', text.title),
    el('p', text.summary, 'lead'),
  );
  if (hasTranslation(a))
    root.append(
      el(
        'p',
        'AI 中文整理 · 根据来源标题与摘要生成，产品名和版本号保留，可切换原文核对。',
        'translation-note',
      ),
    );
  else if (isForeign(a))
    root.append(
      el('p', '这条消息还在等待中文翻译，原始内容已保留；后续后台更新会继续补译。', 'translation-note'),
    );
  if (choice === 'zh' && hasTranslation(a) && a.translation?.simple && a.mode !== 'explained')
    section(root, '一句话看懂', a.translation.simple);
  if (a.mode === 'explained') {
    section(root, '一句话看懂', a.simple);
    section(root, '与你有什么关系', a.impact);
    section(root, '打个熟悉的比方', a.analogy);
    if (a.changes?.length) {
      const s = el('section', undefined, 'detail-section');
      s.append(el('h3', '前后有什么变化'));
      const table = el('table'),
        head = el('tr');
      head.append(el('th', '原来的方式'), el('th', '这次的变化'));
      table.append(head);
      a.changes.forEach((c) => {
        const tr = el('tr');
        tr.append(el('td', c.before), el('td', c.after));
        table.append(tr);
      });
      s.append(table);
      root.append(s);
    }
    if (a.diagram?.length) {
      const flow = el('div', undefined, 'flow');
      flow.append(el('strong', '工作流程 · 原创示意'));
      const nodes = el('div', undefined, 'nodes');
      a.diagram.forEach((n) => {
        const node = el('div', undefined, 'node');
        node.append(el('b', n.label), el('p', n.detail));
        nodes.append(node);
      });
      flow.append(nodes, el('small', '帮助理解的示意图，非产品实测截图。'));
      root.append(flow);
    }
    section(root, '工作里怎么用', a.example);
    if (a.steps?.length) {
      const s = el('section', undefined, 'detail-section');
      s.append(el('h3', '可以从这里开始'));
      const list = el('ol');
      a.steps.forEach((t) => list.append(el('li', t)));
      s.append(list);
      root.append(s);
    }
    section(root, '开放情况', a.availability);
    section(root, '需要留意', a.limits);
    if (a.explanationNote) root.append(el('small', a.explanationNote, 'note'));
  } else
    section(
      root,
      '接下来怎么看',
      '以上是来源提供的摘要' +
        (hasTranslation(a) ? '的中文整理' : '') +
        '。要确认完整功能、使用条件和开放范围，可以打开文末来源继续阅读。',
    );
  addGlossary(root);
  reviewNote(a, root);
  const sources = el('section', undefined, 'detail-section');
  sources.append(el('h3', '原始来源'));
  for (const s of a.sources) {
    const url = safeURL(s.url);
    if (!url) continue;
    const link = el('a', s.title || a.company + ' · 原文', 'source-link');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    sources.append(link);
    if (isForeign(a)) {
      const translatedLink = el('a', '用中文阅读这篇原文', 'source-link');
      translatedLink.href =
        'https://translate.google.com/translate?sl=auto&tl=zh-CN&u=' + encodeURIComponent(url);
      translatedLink.target = '_blank';
      translatedLink.rel = 'noopener noreferrer';
      sources.append(translatedLink);
    }
  }
  root.append(sources, el('small', '收录／检查：' + time(a.checkedAt || a.collectedAt), 'note'));
  if (!wasOpen) {
    dialog.showModal();
    dialog.scrollTop = 0;
  } else dialog.scrollTop = oldScroll;
}
function openTool(a, choice = language) {
  const dialog = $('#detail'),
    root = $('#detail-body'),
    text = rizhiContent.toolText(a),
    g = text.guide;
  root.replaceChildren();
  const controls = el('div', undefined, 'reader-controls');
  for (const [value, title] of [
    ['zh', '中文说明'],
    ['original', '开发者原文'],
  ]) {
    const b = el('button', title, value === choice ? 'active' : '');
    b.setAttribute('aria-pressed', String(value === choice));
    b.onclick = () => openTool(a, value);
    controls.append(b);
  }
  const save = el('button', saved.has(a.id) ? '已收藏' : '收藏这条');
  save.onclick = () => toggleSave(a, save);
  controls.append(save);
  root.append(
    controls,
    el('div', a.eventDate + ' · 工具版本记录', 'meta'),
    el('h2', choice === 'original' ? a.title : text.title),
  );
  if (choice === 'original') root.append(el('p', a.summary, 'lead'));
  else {
    section(root, '它是什么', g.what);
    section(root, '和我有什么关系', g.who);
    section(root, '这次先了解什么', text.nature.note);
    if (g.steps) {
      const flow = el('div', undefined, 'flow'),
        nodes = el('div', undefined, 'nodes');
      flow.append(el('strong', '工作方式 · 通用示意'));
      for (const label of g.steps) {
        const node = el('div', undefined, 'node');
        node.append(el('b', label));
        nodes.append(node);
      }
      flow.append(nodes);
      root.append(flow);
    }
    const details = el('details', undefined, 'technical-details');
    details.append(el('summary', '查看具体改动（偏技术）'));
    details.append(el('p', '记录版本：' + a.title));
    details.append(
      el(
        'p',
        hasTranslation(a)
          ? a.translation.summary
          : '这份发布说明还没有可读的中文细节，可以打开官方原文核对。',
      ),
    );
    root.append(details);
  }
  const related =
    a.relatedUpdates ||
    all().filter(
      (x) =>
        !x.isResource &&
        rizhiContent.isToolUpdate(x) &&
        rizhiContent.projectKey(x) === rizhiContent.projectKey(a),
    );
  if (related.length > 1) {
    const history = el('details', undefined, 'technical-details');
    history.append(el('summary', '这个项目的其他版本（' + related.length + ' 条）'));
    for (const row of related.slice(0, 12)) {
      const b = el('button', row.eventDate + ' · ' + row.title, 'version-row');
      b.onclick = () => openTool(row, 'zh');
      history.append(b);
    }
    root.append(history);
  }
  const key = rizhiContent.projectKey(a);
  if (/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(key)) {
    const intro = el('a', '查看官方项目介绍', 'source-link');
    intro.href = 'https://github.com/' + key;
    intro.target = '_blank';
    intro.rel = 'noopener noreferrer';
    root.append(intro);
  }
  const link = el('a', '打开官方发布说明', 'source-link');
  link.href = safeURL(a.sources[0].url);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  root.append(link, el('p', '项目介绍说明的是工具的一般用途；具体版本改动以官方发布说明为准。', 'note'));
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function openResource(a, choice = language, keepAdvanced = false) {
  const plain = a.kind === 'model' ? modelSummary(a) : null;
  const advanced = el('details', undefined, 'technical-details');
  advanced.open = keepAdvanced;
  advanced.append(el('summary', '查看参数、版本区别与安装说明'));

  const root = $('#detail-body'),
    text = display(a, choice),
    dialog = $('#detail'),
    p = window.RizhiCatalog.profile(a);
  root.replaceChildren();
  const controls = el('div', undefined, 'reader-controls');
  for (const [value, title] of [
    ['zh', '中文整理'],
    ['original', '项目原文'],
  ]) {
    const b = el('button', title, value === choice ? 'active' : '');
    b.setAttribute('aria-pressed', String(value === choice));
    b.onclick = () => openResource(a, value);
    controls.append(b);
  }
  root.append(
    controls,
    el('div', a.platform + ' · ' + a.category + ' · ' + (a.assetType || '资源'), 'meta'),
    el('h2', text.title),
    el('p', text.summary, 'lead'),
  );
  charts.details(a, plain, root);
  if (plain) {
    if (choice === 'zh') root.append(el('p', plain.limit, 'plain-limit'));
    root.append(el('p', a.originalTitle, 'model-id'));
    if (a.variants) {
      const variants = el('section', undefined, 'variant-picker');
      variants.append(el('h3', '切换版本'));
      for (const v of a.variants) {
        const b = el('button', v.originalTitle.split('/').pop(), a.id === v.id ? 'active' : '');
        b.setAttribute('aria-pressed', String(a.id === v.id));
        b.onclick = () => openResource({ ...v, variants: a.variants }, choice, true);
        variants.append(b);
      }
      advanced.append(variants);
    }
    if (p) {
      section(advanced, '详细介绍', p.summary);
      section(advanced, '这个版本有什么不同', p.difference);
      section(advanced, '实际例子', p.example);
      section(advanced, '安装和使用', p.start);
      section(advanced, '需要准备什么', p.requirements);
    } else {
      section(advanced, '从哪里开始', a.start);
      section(advanced, '使用准备', a.requirements);
    }
    if (a.modelFacts?.length) {
      const specs = el('dl', undefined, 'model-specs');
      for (const fact of a.modelFacts) {
        specs.append(el('dt', fact.label), el('dd', fact.value));
      }
      advanced.append(specs, el('p', '文件大小和运行所需的内存可能不同。', 'note'));
    }

    section(advanced, '许可与访问条件', a.license + (a.gated ? ' · 模型需要申请访问。' : ''));
    if (a.gated) root.append(el('p', '需先申请访问。', 'note'));
  } else {
    if (a.fit && !a.fit.startsWith('按仓库说明') && !text.summary.includes(a.fit))
      section(root, '适合谁', a.fit);
    section(root, '怎样开始', a.start);
    section(root, '需要准备什么', a.requirements);
    section(root, '使用条件', a.license);
  }
  if (a.resourceType === 'space')
    section(
      root,
      '在线体验状态',
      window.RizhiCatalog.state(a) + '；这是最近检查时的服务状态，打开后可能仍需登录、排队或等待唤醒。',
    );
  if (a.resourceType === 'workflow-file') {
    section(
      root,
      '文件与配套环境',
      a.workflowFormat + ' · ' + a.nodeCount + ' 个节点。JSON 保存流程连接，不包含模型权重。',
    );
    const nodes = el('details', undefined, 'technical-details');
    nodes.append(el('summary', '查看流程使用的节点类型'), el('p', (a.nodeTypes || []).join(' · ')));
    root.append(nodes);
  }
  function link(label, url, cls) {
    const href = safeURL(url);
    if (!href) return;
    const b = el('a', label, cls);
    b.href = href;
    b.target = '_blank';
    b.rel = 'noopener noreferrer';
    root.append(b);
  }
  link(
    a.resourceType === 'space'
      ? '打开在线体验'
      : a.resourceType === 'workflow-file'
        ? '查看流程原文件'
        : a.platform === 'GitHub'
          ? '打开 GitHub 项目'
          : '到 Hugging Face 看模型',
    a.url,
    'resource-launch',
  );
  if (a.downloadURL) {
    link('下载工作流 JSON', a.downloadURL, 'resource-launch secondary-launch');
    const download = root.querySelector('.secondary-launch');
    if (
      download &&
      download.href.startsWith('https://raw.githubusercontent.com/Comfy-Org/workflow_templates/')
    ) {
      download.onclick = async (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        if (download.getAttribute('aria-busy') === 'true') return;
        download.setAttribute('aria-busy', 'true');
        download.textContent = '正在获取流程…';
        try {
          const file = await fetch(download.href, {
            credentials: 'omit',
            signal: AbortSignal.timeout(16000),
          });
          if (!file.ok) throw Error();
          const payload = await file.text(),
            graph = JSON.parse(payload);
          if (!Array.isArray(graph.nodes) || !graph.nodes.length || !Array.isArray(graph.links))
            throw Error();
          const a = el('a');
          a.download = download.href.split('/').pop();
          a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 30000);
          download.textContent = '下载工作流 JSON';
        } catch {
          download.textContent = '直接打开 JSON，另存到本机 ↗';
          download.onclick = null;
        } finally {
          download.removeAttribute('aria-busy');
        }
      };
    }
  }
  for (const source of (a.sources || []).slice(1))
    link(source.title || '官方说明', source.url, 'source-link');
  if (a.kind === 'model') {
    const names = new Set([a.originalTitle, ...(a.variants || []).map((v) => v.originalTitle)]);
    const related = resources.filter(
      (r) => r.kind === 'workflow' && r.relatedModels?.some((n) => names.has(n)),
    );
    if (related.length) {
      const box = el('section', undefined, 'related-resources');
      box.append(el('h3', '配套工作流与在线体验'));
      for (const r of related) {
        const b = el('button', r.title + ' · ' + r.assetType);
        b.onclick = () => openResource(r, 'zh');
        box.append(b);
      }
      root.append(box);
    }
  }
  if (a.tags?.length) (plain ? advanced : root).append(el('p', '项目标签：' + a.tags.join(' · '), 'note'));
  if (plain) {
    root.append(advanced);
    addGlossary(advanced);
  }
  (plain ? advanced : root).append(
    el('p', a.verification, 'translation-note'),
    el(
      'p',
      (a.lastActivityAt ? '项目最近更新：' + time(a.lastActivityAt) : '项目未提供更新时间') +
        ' · 本站检查：' +
        time(a.checkedAt),
      'note',
    ),
  );
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function setActive(nodes, current) {
  nodes.forEach((n) => {
    const active = n === current;
    n.classList.toggle('active', active);
    n.setAttribute('aria-pressed', String(active));
  });
}
function chooseView(value) {
  newsroom.reset();
  digest = '全部';
  books.reset();
  adultSwitch.setAttribute('aria-pressed', 'false');
  resourceTopic = 'all';
  sectionFilter = '全部';
  if (value !== view) $('#search').value = '';
  view = value;
  calendarMonth = '';
  selected = '';
  cat = '全部';
  shown = PAGE_SIZE;
  $('#date').value = '';
  setActive(document.querySelectorAll('.tabs button'), document.querySelector('[data-view="' + value + '"]'));
  setActive($('#categories').querySelectorAll('button'), $('#categories').querySelector('button'));
  document.dispatchEvent(new CustomEvent('rizhi:view', { detail: value }));
  render();
}
$('.tabs').onclick = (ev) => {
  const b = ev.target.closest('[data-view]');
  if (!b) return;
  if (b.dataset.view === 'discover') resetResources();
  const pinned = $('#reading').getBoundingClientRect().top < 0;
  chooseView(b.dataset.view);
  if (pinned) $('#reading').scrollIntoView({ behavior: 'instant' });
};
document.addEventListener('rizhi:stories', () => {
  chooseView('books');
  $('#reading').scrollIntoView();
});
document.addEventListener('rizhi:day', () => {
  today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  render();
});

$('#hero-archive').onclick = () => {
  chooseView('archive');
  $('#reading').scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
};
function chooseCategory(value) {
  digest = '全部';
  cat = value;
  shown = PAGE_SIZE;
  setActive(
    $('#categories').querySelectorAll('button'),
    [...$('#categories').querySelectorAll('button')].find((n) => n.dataset.category === value),
  );
  render();
}
$('#categories').onclick = (ev) => {
  const b = ev.target.closest('button');
  if (b) chooseCategory(b.dataset.category);
};
$('.discovery').onclick = (ev) => {
  const b = ev.target.closest('[data-resource-kind]');
  if (b) {
    clearOrder();
    $('#search').value = '';
    $('#resource-origin').value = 'all';
    $('#resource-format').value = 'all';
    setResourceKind(b.dataset.resourceKind, false);
    chooseView('discover');
    $('#reading').scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }
};
$('#search').oninput = () => {
  shown = PAGE_SIZE;
  render();
};
$('#date').onchange = (ev) => {
  selected = ev.target.value;
  calendarMonth = selected.slice(0, 7);
  shown = PAGE_SIZE;
  render();
};
$('#clear-date').onclick = () => {
  selected = '';
  $('#date').value = '';
  shown = PAGE_SIZE;
  render();
};
document.querySelectorAll('[data-months]').forEach(
  (b) =>
    (b.onclick = () => {
      months = Number(b.dataset.months);
      selected = '';
      shown = PAGE_SIZE;
      $('#date').value = '';
      setActive(document.querySelectorAll('[data-months]'), b);
      render();
    }),
);
$('#archive-tools').onchange = () => {
  shown = PAGE_SIZE;
  render();
};

$('#language').value = language;
$('#language').onchange = (ev) => {
  language = ev.target.value;
  try {
    localStorage.setItem('rizhi-language', language);
  } catch {}
  render();
};
function themeUI() {
  window.RizhiStudio?.syncTheme();
  const theme = document.documentElement.dataset.theme;
  document
    .querySelectorAll('[data-theme-choice]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeChoice === theme)));
  const color = theme === 'night' ? '#101521' : theme === 'forest' ? '#edf4f0' : '#f3f6fc';
  if (!window.RizhiStudio) document.querySelector('meta[name="theme-color"]').content = color;
}
$('#themes').onclick = () => {
  const open = $('#theme-menu').hidden;
  $('#theme-menu').hidden = !open;
  $('#themes').setAttribute('aria-expanded', String(open));
};
$('#theme-menu').onclick = (ev) => {
  const b = ev.target.closest('[data-theme-choice]');
  if (!b) return;
  document.documentElement.dataset.theme = b.dataset.themeChoice;
  try {
    localStorage.setItem('rizhi-theme', b.dataset.themeChoice);
  } catch {}
  themeUI();
  $('#theme-menu').hidden = true;
  $('#themes').setAttribute('aria-expanded', 'false');
  $('#themes').focus();
};
document.addEventListener('click', (ev) => {
  if (!ev.target.closest('.theme-control')) {
    $('#theme-menu').hidden = true;
    $('#themes').setAttribute('aria-expanded', 'false');
  }
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && !$('#theme-menu').hidden) {
    $('#theme-menu').hidden = true;
    $('#themes').setAttribute('aria-expanded', 'false');
    $('#themes').focus();
  }
});
themeUI();
$('#show-status').onclick = () => {
  const body = $('#health-body');
  body.replaceChildren();
  body.append(
    el('p', '最近检查：' + time(status.lastCheckedAt)),
    el('p', '最近一次成功读取来源：' + time(status.lastSuccessfulAt)),
    el('p', '库内最新消息日期：' + (status.latestArticleDate || '暂无')),
  );
  section(
    body,
    '新闻怎么筛选',
    '新闻栏目保留最近七个自然日的报道。后台会打开原文，核对发布网站、标题和日期，过滤传闻、推广、重复消息和缺少出处的报道。高风险消息还需要找到另一家网站的相关报道。自动核对无法证明每项说法属实。片单、小说、软件版本和本机导入分开处理。',
  );
  const reasons = {
    date: '日期超出范围或缺失',
    redated: '同一链接更改日期',
    domain: '非原站链接',
    short: '标题信息不足',
    duplicate: '标题重复',
    low_priority: '不属重点要闻',
    limit: '超过本轮限额',
    unconfirmed_or_promo: '传闻或营销',
    no_second_report: '缺少第二篇报道',
    no_attribution: '出处不足',
    title_mismatch: '标题不同',
    body_mismatch: '正文与标题关联不足',
    page_date: '原文日期不可用',
    figure_mismatch: '摘要数字缺乏支持',
    date_mismatch: '日期冲突',
    no_body: '正文不足',
    fetch_failed: '原文读取失败',
    http_error: '原站不可用',
    reused: '沿用近期核对',
    cached_offline: '暂用上次核对',
  };
  for (const s of [...(status.sources || []), ...channelHealth]) {
    const outcome = status.review?.[s.name] || channelReview[s.name];
    const box = el('div', undefined, 'source-status');
    box.append(
      el('strong', (s.ok ? '✓ ' : '! ') + s.name),
      el(
        'p',
        s.ok
          ? outcome
            ? '候选 ' + outcome.examined + ' 条 · 保留 ' + outcome.kept + ' 条'
            : '读取 ' + s.count + ' 条。'
          : s.error || '未能更新',
      ),
      el('small', time(s.checkedAt)),
    );
    if (outcome) {
      const stats = Object.entries(outcome.reasons || {}).map(
        ([k, n]) => (reasons[k] || '原文核对未通过') + ' ' + n,
      );
      if (stats.length) box.append(el('p', stats.join(' · '), 'screen-report'));
    }
    body.append(box);
  }
  const foreign = library.filter((a) => !rizhiContent.isToolUpdate(a) && isForeign(a)),
    translatedCount = foreign.filter(hasTranslation).length;
  section(
    body,
    '中文翻译',
    '已翻译 ' +
      translatedCount +
      ' / ' +
      foreign.length +
      ' 条外文消息。' +
      (foreign.length > translatedCount
        ? '待翻译内容会随后台更新继续处理；失败时保留原文。'
        : '当前库内外文标题与摘要已完成翻译。'),
  );
  if (status.translation)
    section(
      body,
      '新版中文整理',
      '已整理 ' +
        status.translation.translated +
        ' / ' +
        status.translation.total +
        ' 条外文消息。' +
        (status.translation.pending
          ? '其余旧稿会在免费后台继续处理；检查未通过时保留原文或早期译文。'
          : '当前外文标题和来源摘要已完成本轮整理。'),
    );
  const resourceHealth = discoveryStatus.status || {};
  section(
    body,
    '开源发现',
    '目录 ' +
      resources.length +
      ' 项；来源检查 ' +
      (resourceHealth.sourcesOk || 0) +
      ' / ' +
      (resourceHealth.sourcesTotal || 0) +
      ' 成功。最近一次成功：' +
      time(discoveryStatus.lastSuccessfulAt),
  );
  for (const item of resourceHealth.sources || []) {
    if (!item.ok) body.append(el('p', item.name + '：本次读取失败，已保留之前的资源。', 'note'));
  }
  const modelLink = el('a', '中文整理：Qwen 文字模型 · 模型与许可', 'source-link');
  modelLink.href = 'https://huggingface.co/Qwen/Qwen3-4B-GGUF';
  modelLink.target = '_blank';
  modelLink.rel = 'noopener noreferrer';
  body.append(modelLink);
  section(
    body,
    '更新方式',
    '后台约每 30 分钟采集公开新闻源，并使用离线 AI 翻译包处理英文标题与摘要。翻译完成后随网站发布；运行失败时会在后续计划重试。这里的刷新按钮只读取已发布数据。',
  );
  if (status.translation?.state === 'unavailable')
    body.append(el('p', '最近一次翻译服务未能完成运行，将在后续计划重试。'));
  $('#health').showModal();
};
$('#health-footer').onclick = () => $('#show-status').click();
$('#open-glossary').onclick = () => {
  const body = $('#glossary-body');
  body.replaceChildren();
  body.append(el('p', '几个常见词，用日常话说明白。'));
  GLOSSARY.forEach(([word, text]) => {
    const s = el('section', undefined, 'glossary-entry');
    s.append(el('h3', word), el('p', text));
    body.append(s);
  });
  $('#glossary').showModal();
};
for (const id of ['detail', 'health', 'glossary']) {
  $('#close-' + id).onclick = () => $('#' + id).close();
  const d = $('#' + id);
  d.addEventListener('click', (ev) => {
    if (ev.target === d) {
      const r = d.getBoundingClientRect();
      if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom)
        d.close();
    }
  });
}
$('#export').onclick = () => {
  const data = {
      format: 'ai-rizhi-independent',
      version: 2,
      articles: all(),
      daily: window.RizhiDay.backup(),
      books: books.backup(),
      chapters: newsroom.backup(),
      reader: window.RizhiReader?.backup(),
      saved: [...saved],
      exportedAt: new Date().toISOString(),
    },
    a = el('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'AI日知-完整备份.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('#import').onchange = async (ev) => {
  try {
    const f = ev.target.files[0];
    if (!f) return;
    if (f.size > 12 * 1024 * 1024) throw Error('备份超过 12MB');
    const b = JSON.parse(await f.text()),
      items =
        b.format === 'ai-rizhi-independent'
          ? b.articles
          : b.format === 'ai-rizhi' && Array.isArray(b.issues)
            ? b.issues.flatMap((i) => i.articles)
            : null;
    if (!Array.isArray(items) || items.length > 10000 || !items.every(validArticle))
      throw Error('请选择有效的 AI 日知备份');
    const m = new Map(localArticles.map((a) => [a.id, a]));
    items.forEach((a) => m.set(a.id, { ...a, mode: a.mode || 'explained', localImport: true }));
    localArticles = [...m.values()];
    books.restore(b.books);
    newsroom.restore(b.chapters);
    window.RizhiReader?.restore(b.reader);
    window.RizhiDay.restore(b.daily);
    for (const id of b.saved || b.bookmarks || []) if (typeof id === 'string') saved.add(id);
    persist();
    shown = PAGE_SIZE;
    render();
    notice('已导入本机，网站公共新闻不受影响。');
  } catch (err) {
    notice(err.message);
  } finally {
    ev.target.value = '';
  }
};
$('.file-button').onkeydown = (ev) => {
  if (ev.key === 'Enter' || ev.key === ' ') {
    ev.preventDefault();
    $('#import').click();
  }
};
const CATEGORIES = [
  '全部',
  '开源模型',
  '模型进展',
  'GitHub 软件',
  '图像与设计',
  '视频与动画',
  '音频与语音',
  '编程与 Agent',
  'ComfyUI 工作流',
  '自动化工作流',
  '本地部署',
  '数据与训练',
  '论文与研究',
  '产品动态',
  '行业观察',
];
function normalizedCategory(a) {
  if (a.category === '创作工具') {
    const t = (a.title + ' ' + a.summary).toLowerCase();
    return /video|视频|动画/.test(t)
      ? '视频与动画'
      : /audio|music|speech|语音|音频|音乐/.test(t)
        ? '音频与语音'
        : '图像与设计';
  }
  return a.category;
}
for (const value of CATEGORIES) {
  const b = el('button', value, value === '全部' ? 'active' : '');
  b.dataset.category = value;
  b.setAttribute('aria-pressed', String(value === '全部'));
  $('#categories').append(b);
}
function setResourceKind(value, refresh = true) {
  resourceKind = value;
  cat = '全部';
  shown = PAGE_SIZE;
  setActive(document.querySelectorAll('[data-kind]'), document.querySelector('[data-kind="' + value + '"]'));
  setActive($('#categories').querySelectorAll('button'), $('#categories').querySelector('button'));
  if (refresh) render();
}
$('.resource-kinds').onclick = (event) => {
  const b = event.target.closest('[data-kind]');
  if (b) {
    clearOrder();
    const source = $('#resource-origin');
    if (
      (source.value === 'Hugging Face' && b.dataset.kind === 'software') ||
      (source.value === 'GitHub' && b.dataset.kind === 'model')
    )
      source.value = 'all';
    $('#resource-format').value = 'all';
    setResourceKind(b.dataset.kind);
  }
};
$('#resource-format').onchange = (ev) => {
  clearOrder();
  const value = ev.target.value;
  if (value === 'nodes' && $('#resource-origin').value === 'Hugging Face')
    $('#resource-origin').value = 'GitHub';
  if ((value === 'weights' || value === 'space') && $('#resource-origin').value === 'GitHub')
    $('#resource-origin').value = 'Hugging Face';
  setResourceKind(value === 'all' ? 'all' : value === 'weights' ? 'model' : 'workflow');
};
$('#resource-origin').onchange = (ev) => selectPlatform(ev.target.value);
$('#resource-sort').onchange = (ev) => selectRank(ev.target.value);
$('#license-filter').onchange = () => {
  shown = PAGE_SIZE;
  render();
};
$('#browse-projects').onclick = () => {
  browseAll = !browseAll;
  shown = PAGE_SIZE;
  render();
};
$('#rotate-shelf').onclick = () => {
  shuffleCycle += 1;
  render();
  charts.next();
};
document.addEventListener('rizhi:topic', (event) => {
  const topic = event.detail;
  clearOrder();
  $('#search').value = '';
  $('#resource-origin').value = 'all';
  $('#resource-format').value = 'all';
  if (['开源模型', 'GitHub 软件', 'ComfyUI 工作流', '自动化工作流', '本地部署'].includes(topic)) {
    chooseView('discover');
    setResourceKind('all');
  } else chooseView('ai');
  if (topic === 'GitHub 软件') {
    $('#resource-origin').value = 'GitHub';
    setResourceKind('all');
  } else chooseCategory(topic);
  $('#reading').scrollIntoView({
    behavior: document.documentElement.dataset.motion === 'off' ? 'auto' : 'smooth',
  });
});
books.init({
  openArticle,
  saved: (id) => saved.has(id),
  save: (a) => {
    const card = Array.from(document.querySelectorAll('#articles [data-story]')).find(
      (c) => c.dataset.story === a.id,
    );
    toggleSave(a, card?.querySelector('.save') || el('button'));
  },
  refresh() {
    shown = PAGE_SIZE;
    render();
  },
});
$('#web-comics-link').onclick = () => {
  chooseView('books');
  newsroom.go('comics');
  $('#reading').scrollIntoView();
};
$('#web-novels-link').onclick = () => {
  chooseView('books');
  newsroom.go('novels');
  $('#reading').scrollIntoView();
};
newsroom.init({ openArticle, toggleSave, saved: (id) => saved.has(id), render });
const initialGuide = new URLSearchParams(location.search).get('view');
load().then(() => {
  if (
    view === 'all' &&
    Array.from(document.querySelectorAll('.tabs [data-view]')).some((b) => b.dataset.view === initialGuide)
  ) {
    chooseView(initialGuide);
    if (initialGuide === 'discover') {
      const params = new URLSearchParams(location.search);
      if (['GitHub', 'Hugging Face'].includes(params.get('platform'))) selectPlatform(params.get('platform'));
      if (charts.supported(params.get('rank'))) selectRank(params.get('rank'));
    }
    if (initialGuide === 'books') {
      newsroom.go(new URLSearchParams(location.search).get('room'));
      if (!location.hash) window.RizhiReader?.openLink();
    }
    const requested = new URLSearchParams(location.search).get('genre');
    if (initialGuide === 'books' && books.genres.includes(requested) && requested !== books.adult) {
      sectionFilter = requested;
      render();
    }
    if (
      initialGuide === 'books' &&
      books.rows.some((s) => s.category !== books.adult && s.id === location.hash.slice(1))
    )
      books.open(location.hash.slice(1));
    $('#reading').scrollIntoView({ behavior: 'instant' });
  }
});
setInterval(() => {
  if (!document.hidden && !busy && !document.querySelector('dialog[open]')) load();
}, 60000);

// The map and the regular tabs share one directory and one set of filters.
function mapItems(id) {
  if (!today) return [];
  const start = recentStart();
  const allItems = all().filter(
    (a) =>
      !a.privateOnly &&
      a.category !== books.adult &&
      (a.isResource ||
        a.category === '小说' ||
        a.releaseDate ||
        a.channel === 'story' ||
        currentNews(a, start)),
  );
  if (['income', 'contests'].includes(id))
    return guide.items.filter((a) => a.guide === id && (id === 'income' || guide.state(a) === 'current'));
  if (id === 'space') return allItems.filter((a) => a.resourceType === 'space');
  if (['model', 'workflow', 'software'].includes(id)) {
    return allItems.filter(
      (a) =>
        a.kind === id &&
        (id !== 'workflow' || a.resourceType === 'workflow-file') &&
        (id !== 'model' || modelSummary(a).known) &&
        (a.curated || !isForeign(a) || hasTranslation(a)),
    );
  }
  if (id === 'story') return books.daily;
  if (id === 'novel') return allItems.filter((a) => a.category === '小说');
  if (sections[id]) return allItems.filter((a) => sections[id].includes(a.category));
  return allItems.filter(
    (a) =>
      !a.channel &&
      !a.isResource &&
      !rizhiContent.isToolUpdate(a) &&
      (!isForeign(a) || hasTranslation(a)) &&
      a.eventDate <= today &&
      usableBrief(a),
  );
}
let lastPick = '';
window.RizhiAtlas = {
  preview(id) {
    const item = mapItems(id)[0];
    return item ? { title: display(item).title, open: () => openArticle(item) } : null;
  },
  random() {
    const pool = ['model', 'space', 'workflow', 'software', 'ai', 'games', 'world', 'films', 'story', 'novel']
      .map((k) =>
        mapItems(k)
          .slice(0, k === 'story' ? books.daily.length : 16)
          .filter((a) => a.id !== lastPick),
      )
      .filter((group) => group.length);
    if (!pool.length) {
      notice('还在读取内容，请稍后再试。');
      return;
    }
    const group = pool[Math.floor(Math.random() * pool.length)];
    const article = group[Math.floor(Math.random() * group.length)];
    lastPick = article.id;
    openArticle(article);
  },
};
document.addEventListener('rizhi:explore', (event) => {
  const kind = event.detail?.kind;
  clearOrder();
  $('#search').value = '';
  $('#resource-origin').value = 'all';
  $('#resource-format').value = 'all';
  if (['model', 'software', 'workflow'].includes(kind)) {
    setResourceKind(kind, false);
    chooseView('discover');
  } else if (kind === 'space') document.querySelector('[data-hf-entry=space]').click();
  else if (['story', 'novel'].includes(kind)) {
    chooseView('books');
    if (kind === 'novel') newsroom.go('novels');
  } else if (['ai', 'games', 'films', 'world', 'income', 'contests'].includes(kind)) chooseView(kind);
  else return;
  $('#reading').scrollIntoView({
    behavior:
      document.documentElement.dataset.motion === 'off' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
  });
  const destination = kind === 'novel' ? $('#library-nav [data-room=novels]') : $('#list-title');
  if (kind !== 'novel') destination.setAttribute('tabindex', '-1');
  destination.focus({ preventScroll: true });
});

document.querySelectorAll('[data-hf-entry]').forEach((b) =>
  b.addEventListener('click', () => {
    clearOrder();
    $('#search').value = '';
    $('#resource-origin').value = 'Hugging Face';
    $('#resource-format').value = b.dataset.hfEntry;
    setResourceKind(b.dataset.hfEntry === 'weights' ? 'model' : 'workflow', false);
    chooseView('discover');
  }),
);
