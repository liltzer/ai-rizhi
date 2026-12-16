import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import schema from '../site/photo-schema.js';

const read = (path) => JSON.parse(readFileSync(new URL('../site/' + path, import.meta.url), 'utf8'));
const collections = ['commons', 'open', 'film', 'sky'].map((key) => read('photos/' + key + '.json'));
const [commons, flickr, film, sky] = collections.map(([first]) => first);
const { clean } = schema;

test('accepts catalogue and synchronized entries and returns only portable metadata', () => {
  const rows = [...collections.flat(), ...read('live.json').items];
  for (const p of rows) {
    const result = clean({ ...p, preview: 'file:///private/image', injected: 'untrusted' });
    assert.ok(result, p.id);
    assert.equal(result.id, p.id);
    assert.equal(result.url, p.url);
    assert.equal(result.licenseUrl, p.licenseUrl);
    assert.ok(!('local' in result || 'preview' in result || 'injected' in result));
    assert.deepEqual(clean(result), result);
  }
});

test('source, ids, author credits, pages and image paths must agree', () => {
  for (const row of [commons, flickr, film, sky]) {
    for (const key of ['url', 'thumb', 'page', 'licenseUrl']) {
      for (const link of [
        row[key].replace('https:', 'http:'),
        row[key].replace('https://', 'https://account@'),
        row[key].replace(/^(https:\/\/[^/]+)/, '$1.invalid'),
        row[key] + '?next=https://example.org',
        row[key] + '#fragment',
        'javascript:alert(1)',
        'data:image/png;base64,',
        'file:///tmp/test.jpg',
      ])
        assert.equal(clean({ ...row, [key]: link }), null, key + ' ' + link);
    }
    for (const patch of [
      { source: 'Unknown' },
      { category: 'all' },
      { id: 'constructor' },
      { id: '../../photos' },
      { id: row.id + 'x' },
      { title: '  ' },
      { author: '' },
      { author: 1 },
      { license: 'CC BY-NC 4.0' },
      { license: 'CC0 1.0' },
      { position: 'center;display:none' },
      { position: '120% 10%' },
      { published: '2026-02-29' },
      { published: '2026-33-01' },
      { published: '2026-01-02T00:00:00Z' },
      { originalTitle: 'a'.repeat(5000) },
      { title: 'a\u202eb' },
      { author: '\0' },
      { url: 'https://example.com/photo.jpg' },
    ])
      assert.equal(clean({ ...row, ...patch }), null, JSON.stringify(patch));
  }
  assert.equal(clean({ ...sky, id: 'hst-potm2612z' }), null);
  assert.equal(clean({ ...film, id: 'film-sintel-12345' }), null);
  assert.equal(clean({ ...flickr, id: 'op-12345' }), null);
  assert.equal(clean({ ...commons, thumb: collections[0][1].thumb }), null);
  assert.equal(clean({ ...commons, page: collections[0][1].page }), null);
});

test('malformed Commons filenames do not escape into attribution rendering', () => {
  for (const name of ['%.jpg', '%E0%A4.jpg', '%00.jpg', '..%2Fname.jpg', 'Bad%5cName.jpg']) {
    const row = { ...commons };
    const original = row.page.split('File:')[1];
    for (const key of ['page', 'url', 'thumb']) row[key] = row[key].replaceAll(original, name);
    assert.equal(clean(row), null);
  }
  const allowed = clean({ ...commons, published: '2024-02-29', position: '0% 100%' });
  assert.equal(allowed.published, '2024-02-29');
  assert.doesNotThrow(() => decodeURIComponent(allowed.page.split('/wiki/File:').pop()));
});

test('handles broken imports and strips non-schema properties in the browser', () => {
  const window = {};
  vm.runInNewContext(readFileSync(new URL('../site/photo-schema.js', import.meta.url), 'utf8'), { window });
  const browserClean = window.RizhiPhotoSchema.clean;
  for (const value of [
    null,
    1,
    [],
    false,
    'test',
    Object.create(commons),
    {},
    {
      get id() {
        throw new Error('bad input');
      },
    },
  ])
    assert.equal(browserClean(value), null);
  const data = JSON.parse(JSON.stringify(commons));
  data.title = '  <text>  ';
  data.constructor = 'unexpected';
  const output = browserClean(data);
  assert.equal(output.title, '＜text＞');
  assert.ok(!Object.hasOwn(output, 'constructor'));
  assert.equal(output.local, undefined);
  assert.equal(data.title, '  <text>  ');
});
