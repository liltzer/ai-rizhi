// Run without browser dependencies so an editorial change can be checked on its own.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const window = {};
for (const file of ['reading', 'shelf']) {
  vm.runInNewContext(readFileSync(new URL('../site/' + file + '.js', import.meta.url), 'utf8'), { window });
}
const { items, prefaces } = window.RizhiShelf;
const classics = window.RizhiReading.stories;
const ids = new Set(classics.map((_, n) => 'story-' + n));
const titles = new Set(classics.map(([title]) => title));
const teasers = new Set();
const urls = new Set();
const counts = new Map();
for (const a of items) {
  assert.match(a.id, /^[a-z0-9-]+$/);
  assert.ok(!ids.has(a.id) && !titles.has(a.title) && !teasers.has(a.teaser), a.id);
  ids.add(a.id);
  titles.add(a.title);
  teasers.add(a.teaser);
  assert.ok(a.title.trim() && a.teaser.length >= 12 && a.teaser.length <= 50 && a.text.length > 40, a.id);
  assert.doesNotMatch(a.text, /<script|^https?:/);
  counts.set(a.genre, (counts.get(a.genre) || 0) + 1);
  if (a.genre === '逸闻趣事') {
    assert.ok(a.source?.trim() && !urls.has(a.url));
    assert.equal(new URL(a.url).protocol, 'https:');
    urls.add(a.url);
  }
}
for (const [genre, min] of Object.entries({ 笑话: 18, 恐怖小说: 8, 悬疑推理: 6, 逸闻趣事: 10, 荤段子: 12 })) {
  assert.ok(counts.get(genre) >= min, genre);
}
assert.ok(items.filter((a) => a.genre === '恐怖小说' && a.text.length >= 500).length >= 3);
const intros = Object.entries(prefaces);
assert.ok(intros.length >= 38);
assert.equal(new Set(Object.values(prefaces)).size, intros.length);
for (const [url, intro] of intros) {
  assert.equal(new URL(url).hostname, 'www.chinawriter.com.cn');
  assert.ok(intro.length >= 22 && intro.length <= 50);
  assert.doesNotMatch(intro, /在中国作家网阅读|点击查看/);
}
console.log(
  'PASS',
  ids.size,
  'local titles,',
  urls.size,
  'source links,',
  intros.length,
  'novel introductions',
);
