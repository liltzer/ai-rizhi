// DOM logic regression checks; this is not a visual browser or screenshot test.
import { Window } from '../work/domqa/node_modules/happy-dom/lib/index.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const win = new Window({ url: 'https://rizhi.test/' }),
  doc = win.document;
const html = read('site/index.html');
doc.write(
  html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<link[^>]+rel="stylesheet"[^>]*>/gi, ''),
);
const style = doc.createElement('style');
style.textContent = read('site/styles.css');
doc.head.append(style);
win.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
win.HTMLCanvasElement.prototype.getContext = () => null;
win.HTMLElement.prototype.scrollIntoView = function () {};
win.HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '');
  this.open = true;
};
win.HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open');
  this.open = false;
};
win.requestAnimationFrame = () => 0;
win.cancelAnimationFrame = () => {};
win.setInterval = () => 0;
win.fetch = async (url) => {
  const p = String(url).includes('chart-details.json')
    ? 'site/chart-details.json'
    : String(url).includes('charts.json')
      ? 'site/charts.json'
      : String(url).includes('contests.json')
        ? 'site/contests.json'
        : String(url).includes('channels.json')
          ? 'site/channels.json'
          : String(url).includes('discovery.json')
            ? 'site/discovery.json'
            : 'site/library.json';
  const data = JSON.parse(read(p));
  if (p.includes('library')) {
    const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    data.articles.push({
      id: 'fixture-source',
      title: 'Sumitomo regression fixture',
      summary: '原文搜索校验',
      translation: { title: '测试消息', summary: '原文搜索校验' },
      eventDate: today,
      review: { version: 1, basis: 'publisher', pageDate: today },
      company: 'Test newsroom',
      category: '产品动态',
      sources: [{ url: 'https://example.org/test' }],
    });
    data.articles.push({ ...data.articles.at(-1), id: 'unverified', review: undefined });
    data.articles.push({
      id: 'fixture-pending',
      title: 'Fresh news awaiting Chinese',
      summary: 'A public announcement waiting for a readable summary.',
      eventDate: today,
      review: { version: 1, basis: 'publisher', pageDate: today },
      company: 'Test newsroom',
      category: '产品动态',
      sources: [{ url: 'https://example.org/pending' }],
    });
  }
  return { ok: true, status: 200, json: async () => data };
};
const cover = doc.querySelector('.cover');
cover.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 260, right: 360, bottom: 260 });
cover.setPointerCapture = () => {};
cover.releasePointerCapture = () => {};
win.eval(read('site/studio.js'));
win.eval(read('site/content.js'));
win.eval(read('site/catalog.js'));
win.eval(read('site/topics.js'));
for (const module of [
  'plain',
  'reading',
  'shelf',
  'story-texts',
  'editions',
  'books',
  'landscape',
  'day',
  'guide',
  'woodcuts',
  'showcase',
  'folio',
  'charts',
  'search',
  'shelf-list',
  'reader',
  'local-reader',
  'webfiction',
  'library',
  'app',
])
  win.eval(read('site/' + module + '.js'));
win.eval(read('site/explore.js'));
win.eval(read('site/galaxy.js'));
assert.ok(cover.classList.contains('starlit'), 'first visit opens the galaxy without canvas support');
assert.equal(doc.querySelector('#sky-switch').getAttribute('aria-pressed'), 'true');
for (let i = 0; i < 40 && !doc.querySelector('.news-card'); i++) await new Promise((r) => setTimeout(r, 10));
const click = (selector) => {
  const n = doc.querySelector(selector);
  assert.ok(n, selector);
  n.click();
  return n;
};
const change = (selector, value) => {
  const n = doc.querySelector(selector);
  n.value = value;
  n.dispatchEvent(new win.Event('change', { bubbles: true }));
};
assert.ok(doc.querySelectorAll('.news-card').length > 0, 'news rendered');
assert.equal(doc.querySelectorAll('[data-theme-choice]').length, 10);
assert.equal(doc.querySelector('#pending-news').hidden, false, 'pending news disclosed');
assert.ok(
  !doc.querySelector('#articles').textContent.includes('Fresh news awaiting Chinese'),
  'raw English never leads the default Chinese homepage',
);
assert.ok(
  [...doc.querySelectorAll('.news-card .company')].every((n) => !n.textContent.endsWith(' 更新')),
  'developer release feeds stay off the news home',
);
click('[data-view="tools"]');
const projects = [...doc.querySelectorAll('.news-card .company')].map((n) => n.textContent);
assert.equal(new Set(projects).size, projects.length, 'one card per project');
assert.ok(projects.some((p) => p === 'n8n 更新'));
const aliases = [
  {
    id: 'floating',
    title: 'stable',
    summary: '2.49.4 Bug Fixes',
    company: 'n8n 更新',
    eventDate: '2026-11-23',
    sources: [{ url: 'https://github.com/n8n-io/n8n/releases/tag/stable' }],
  },
  {
    id: 'fixed',
    title: 'n8n@2.49.4',
    summary: '2.49.4 Bug Fixes',
    company: 'n8n 更新',
    eventDate: '2026-11-23',
    sources: [{ url: 'https://github.com/n8n-io/n8n/releases/tag/n8n@2.49.4' }],
  },
];
const grouped = win.RizhiContent.groupTools(aliases);
assert.equal(grouped.length, 1);
assert.equal(grouped[0].relatedUpdates.length, 1);
assert.equal(grouped[0].id, 'fixed', 'immutable tag preferred');
assert.equal(aliases.length, 2, 'source records remain intact');
const n8n = [...doc.querySelectorAll('.news-card')].find(
  (n) => n.querySelector('.company').textContent === 'n8n 更新',
);
n8n.querySelector('.article-title').click();
assert.match(doc.querySelector('#detail-body').textContent, /自动流程/);
assert.ok(doc.querySelector('.technical-details'));
assert.equal(doc.querySelector('.technical-details').open, false, 'technical details start collapsed');
click('#close-detail');
click('[data-view="archive"]');
assert.ok([...doc.querySelectorAll('.news-card .company')].every((n) => !n.textContent.endsWith(' 更新')));
const archiveQuery = doc.querySelector('#search');
archiveQuery.value = 'n8n 更新';
archiveQuery.dispatchEvent(new win.Event('input', { bubbles: true }));
assert.equal(doc.querySelectorAll('.news-card').length, 0);
const include = doc.querySelector('#archive-tools');
include.checked = true;
include.dispatchEvent(new win.Event('change'));
assert.ok(
  [...doc.querySelectorAll('.news-card .company')].some((n) => n.textContent.endsWith(' 更新')),
  'old release records retained behind explicit filter',
);
click('[data-view="all"]');
click('#themes');
click('[data-theme-choice="cyber"]');
assert.equal(doc.documentElement.dataset.theme, 'cyber');
assert.equal(win.localStorage.getItem('rizhi-theme'), 'cyber');
assert.equal(doc.querySelector('meta[name="theme-color"]').content, '#0a1224');
const pointer = (node, type, x, y) =>
  node.dispatchEvent(
    new win.PointerEvent(type, {
      bubbles: true,
      pointerId: 7,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: type === 'pointerdown' || type === 'pointermove' ? 1 : 0,
      clientX: x,
      clientY: y,
    }),
  );
const assertView = (view) => {
  const active = doc.querySelectorAll('.tabs button.active');
  assert.equal(active.length, 1, 'one active reading tab');
  assert.equal(active[0].dataset.view, view);
  assert.equal(active[0].getAttribute('aria-pressed'), 'true');
  assert.equal(doc.querySelector('#articles').dataset.view, view, 'feed follows the selected tab');
};
const swipe = (dx, dy = 0, end = 'pointerup') => {
  pointer(cover, 'pointerdown', 180, 110);
  pointer(cover, 'pointermove', 180 + dx, 110 + dy);
  pointer(cover, end, 180 + dx, 110 + dy);
};
const channelKey = (view, key) => {
  const channel = doc.querySelector('.sky-rail [data-channel="' + view + '"]');
  channel.focus();
  channel.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
};
change('#motion-mode', 'off');
assertView('all');
swipe(-80);
assertView('ai');
swipe(-12, 95);
assertView('ai');
swipe(-80, 0, 'pointercancel');
assertView('ai');
const wheel = new win.WheelEvent('wheel', { deltaY: 100, cancelable: true, bubbles: true });
cover.dispatchEvent(wheel);
assert.equal(wheel.defaultPrevented, false, 'the page keeps vertical scrolling');
assertView('ai');
swipe(80);
assertView('all');
click('.sky-rail [data-channel="ai"]');
assertView('ai');
channelKey('ai', 'ArrowRight');
assertView('world');
channelKey('world', 'ArrowLeft');
assertView('ai');
click('.tabs button[data-view="films"]');
click('#sky-next');
assertView('books');
click('#sky-prev');
assertView('films');

const explore = (kind) => {
  const menu = doc.querySelector('#sky-directory');
  if (menu.getAttribute('aria-expanded') !== 'true') menu.click();
  assert.equal(menu.getAttribute('aria-expanded'), 'true');
  assert.equal(doc.querySelector('#sky-links').hidden, false);
  assert.equal(doc.querySelectorAll('#sky-links [data-explore]').length, 12);
  click('#sky-links [data-explore="' + kind + '"]');
};
explore('workflow');
assertView('discover');
assert.equal(doc.querySelector('[data-kind=workflow]').getAttribute('aria-pressed'), 'true');
change('#resource-origin', 'GitHub');
change('#resource-format', 'nodes');
explore('model');
assert.equal(doc.querySelector('#resource-origin').value, 'all');
assert.equal(doc.querySelector('#resource-format').value, 'all');
assert.equal(doc.querySelector('[data-kind=model]').getAttribute('aria-pressed'), 'true');
explore('films');
assertView('films');
explore('story');
assertView('books');
assert.equal(doc.querySelector('#section-filters .active').textContent, '全部');
explore('space');
assertView('discover');
assert.equal(doc.querySelector('#resource-format').value, 'space');
change('#motion-mode', 'rich');
pointer(doc.querySelector('#themes'), 'pointerdown', 20, 20);
assert.ok(doc.querySelector('#themes .click-wave'), 'click feedback element exists');
assert.equal(
  win.getComputedStyle(doc.querySelector('#themes .click-wave')).zIndex,
  '5',
  'ripple is above the surface',
);
const chips = [...doc.querySelectorAll('.interest-chip')],
  old = chips[1].dataset.topic;
chips[1].dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true }));
assert.equal(doc.querySelector('.interest-chip').dataset.topic, old);
assert.equal(JSON.parse(win.localStorage.getItem('rizhi-interests'))[0], old);
const current = [...doc.querySelectorAll('.interest-chip')];
current[0].getBoundingClientRect = () => ({ left: 20, width: 120 });
const dt = { setData() {}, effectAllowed: '' };
for (const [node, type] of [
  [current[2], 'dragstart'],
  [current[0], 'dragover'],
  [doc.querySelector('#interest-list'), 'drop'],
]) {
  const event = new win.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: dt });
  Object.defineProperty(event, 'clientX', { value: 0 });
  node.dispatchEvent(event);
}
assert.equal(
  doc.querySelector('.interest-chip').dataset.topic,
  current[2].dataset.topic,
  'mouse drag reorder',
);
click('[data-view="discover"]');
assert.equal(doc.querySelector('#resource-toolbar').hidden, false);
assert.ok(doc.querySelectorAll('.resource-card').length > 0);
click('[data-kind="model"]');
assert.ok([...doc.querySelectorAll('.news-card')].every((n) => n.textContent.includes('Hugging Face')));
click('[data-hf-entry="space"]');
assert.equal(doc.querySelector('#resource-origin').value, 'Hugging Face');
assert.equal(doc.querySelector('#resource-format').value, 'space');
assert.equal(doc.querySelectorAll('.resource-card').length, 8);
click('.resource-card .article-title');
assert.match(doc.querySelector('.resource-launch').href, /huggingface\.co\/spaces\//);
assert.ok(!doc.querySelector('.secondary-launch'));
click('#close-detail');
click('[data-hf-entry="workflow-file"]');
assert.equal(doc.querySelectorAll('.resource-card').length, 6);
click('.resource-card .article-title');
assert.match(doc.querySelector('.secondary-launch').href, /huggingface\.co\/.*\/resolve\/main\/.*\.json$/);
assert.match(doc.querySelector('#detail-body').textContent, /不包含模型权重/);
click('#close-detail');
click('[data-hf-entry="weights"]');
const modelSearch = doc.querySelector('#search');
modelSearch.value = 'WeMM-Embedding-Omni-9B';
modelSearch.dispatchEvent(new win.Event('input', { bubbles: true }));
assert.match(doc.querySelector('#articles').textContent, /用一句话找照片/);
assert.doesNotMatch(doc.querySelector('#articles').textContent, /框架|嵌入|向量|参数|Safetensors/);
click('.resource-card .article-title');
assert.equal(doc.querySelector('#detail-body details').open, false);
click('#close-detail');
modelSearch.value = 'WePocketModel1.0-2B';
modelSearch.dispatchEvent(new win.Event('input', { bubbles: true }));
assert.equal(doc.querySelectorAll('.resource-card').length, 1, 'formats grouped as one model');
click('.resource-card .article-title');
assert.ok(doc.querySelectorAll('.variant-picker button').length >= 2);
const variant = [...doc.querySelectorAll('.variant-picker button')].find((n) =>
  n.textContent.endsWith('-GGUF'),
);
variant.click();
assert.equal(doc.querySelector('#detail-body details').open, true);
assert.match(doc.querySelector('#detail-body').textContent, /1\.98 GB/);
assert.match(doc.querySelector('#detail-body').textContent, /CMake/);
click('#close-detail');
modelSearch.value = 'Wuli-art/Gemma4-for-MiniMax-H3-Prompt-Extend';
modelSearch.dispatchEvent(new win.Event('input', { bubbles: true }));
click('.resource-card .article-title');
assert.equal(
  doc.querySelectorAll('.related-resources button').length,
  2,
  'model opens its actual HF workflow files',
);
click('#close-detail');
modelSearch.value = '';
modelSearch.dispatchEvent(new win.Event('input', { bubbles: true }));
change('#resource-format', 'weights');
change('#resource-origin', 'GitHub');
assert.equal(doc.querySelector('#resource-format').value, 'all', 'incompatible HF filter cleared');
assert.ok(doc.querySelectorAll('.news-card').length > 0);
assert.ok([...doc.querySelectorAll('.news-card .company')].every((b) => b.textContent === 'GitHub'));
click('[data-kind="software"]');
assert.ok(doc.querySelector('.resource-card'));
click('.resource-card .article-title');
assert.equal(doc.querySelector('#detail').open, true);
assert.match(doc.querySelector('.resource-launch').href, /^https:\/\/github.com\//);
click('#close-detail');
change('#resource-origin', 'all');
click('.tabs [data-view="discover"]');
change('#resource-format', 'workflow-file');
const totalFiles = parseInt(doc.querySelector('#count').textContent);
let fileCount = 0;
for (const name of ['GitHub', 'Hugging Face']) {
  click('[data-platform="' + name + '"]');
  assert.equal(doc.querySelector('#resource-format').value, 'workflow-file');
  assert.ok(doc.querySelector('.resource-card'));
  fileCount += parseInt(doc.querySelector('#count').textContent);
}
assert.equal(fileCount, totalFiles);
click('#clear-resource');
assert.equal(doc.querySelectorAll('#purpose button').length, 12);
assert.ok(doc.querySelectorAll('.shelf-heading').length >= 5);
click('.shelf-heading button');
assert.equal(doc.querySelector('#purpose [aria-pressed="true"]').dataset.purpose, 'tools');
click('#clear-resource');
for (const purpose of ['games', 'workflows', 'tools']) {
  click('[data-purpose="' + purpose + '"]');
  for (const origin of ['Hugging Face', 'GitHub', 'all']) {
    click('[data-platform="' + origin + '"]');
    assert.equal(doc.querySelector('#purpose [aria-pressed="true"]').dataset.purpose, purpose);
    const count = Number(doc.querySelector('[data-purpose="' + purpose + '"] small').textContent);
    assert.equal(parseInt(doc.querySelector('#count').textContent), count);
    for (const c of doc.querySelectorAll('.resource-card')) {
      if (origin !== 'all') assert.equal(c.querySelector('.company').textContent, origin);
      assert.equal(c.querySelector('.category').textContent, doc.querySelector('#list-title').textContent);
    }
  }
}
click('#clear-resource');
assert.equal(doc.querySelector('#purpose [aria-pressed="true"]').dataset.purpose, 'all');
click('[data-view="all"]');
const search = doc.querySelector('#search');
search.value = 'Sumitomo regression fixture';
search.dispatchEvent(new win.Event('input', { bubbles: true }));
assert.equal(doc.querySelectorAll('.news-card').length, 1, 'original text remains searchable');
click('.news-card .article-title');
assert.match(doc.querySelector('.review-note').textContent, /发布方原文/);
click('#close-detail');
click('.news-card .save');
assert.equal(doc.querySelector('#save-count').textContent, '1');
click('[data-view="saved"]');
assert.equal(doc.querySelectorAll('.news-card').length, 1);
click('.news-card .save');
assert.equal(doc.querySelectorAll('.news-card').length, 0);
assert.ok(doc.querySelector('.empty'));
click('.tabs [data-view="income"]');
assertView('income');
assert.equal(doc.querySelectorAll('[data-guide=income]').length, 10);
click('.guide-filter button:nth-child(2)');
assert.equal(doc.querySelectorAll('[data-guide=income]').length, 2);
click('[data-guide=income] .article-title');
assert.match(doc.querySelector('.guide-pitch p').textContent, /时间点/);
click('.guide-actions button');
assertView('discover');
assert.equal(doc.querySelector('#purpose [aria-pressed=true]').dataset.purpose, 'video');
click('.tabs [data-view="contests"]');
assertView('contests');
if (win.RizhiGuide.items.some((x) => x.guide === 'contests')) {
  click('[data-guide=contests] .save');
  click('[data-guide=contests] .article-title');
  assert.match(doc.querySelector('.guide-actions a').href, /^https:/);
  click('#close-detail');
  click('.tabs [data-view=saved]');
  assert.ok(doc.querySelector('[data-guide=contests]'));
  click('[data-guide=contests] .save');
}
click('.tabs [data-view=archive]');
assert.equal(doc.querySelector('[data-guide]'), null);
for (const tab of ['world', 'games', 'films', 'books']) {
  click('[data-view="' + tab + '"]');
  assert.ok(doc.querySelector('.news-card'), tab);
}
click('#story-open');
assert.ok(doc.querySelector('.story-paragraph'));
click('#day-close');
click('#sky-switch');
assert.ok(!cover.classList.contains('starlit'));
assert.equal(win.localStorage.getItem('rizhi-cover-v2'), 'off');
swipe(-80);
assertView('books');
const original = doc.querySelector('#quote-text').textContent;
click('#quote-next');
assert.notEqual(doc.querySelector('#quote-text').textContent, original);
click('#quote-history');
assert.equal(doc.querySelectorAll('.day-row').length, 2);
click('#day-close');
click('#wall-next');
click('#wall-history');
assert.equal(doc.querySelectorAll('.day-row').length, 2);
click('#day-close');
click('#sky-switch');
assert.ok(cover.classList.contains('starlit'));
assert.equal(win.localStorage.getItem('rizhi-cover-v2'), 'on');
assert.equal(doc.documentElement.dataset.theme, 'cyber');
change('#motion-mode', 'off');
const before = doc.querySelectorAll('.click-wave').length;
pointer(doc.querySelector('#sky-next'), 'pointerdown', 10, 10);
assert.equal(doc.querySelectorAll('.click-wave').length, before, 'off disables decorative click effects');
console.log(
  'PASS: 10 themes; click feedback; galaxy gestures, keyboard, tabs and directory; photo mode; drag/keyboard sorting and persistence; resource filters and reader; original-language search; bookmarks.',
);
await win.happyDOM.abort();
win.close();
