import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import feed from '../site/commons-feed.js';

function file(id, title = 'Mountain landscape') {
  const name = title.replaceAll(' ', '_') + '.jpg';
  return {
    ns: 6,
    pageid: id,
    title: 'File:' + name,
    imageinfo: [
      {
        width: 3500,
        height: 2100,
        mime: 'image/jpeg',
        timestamp: '2026-04-19T19:31:02Z',
        thumburl:
          'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/' +
          name +
          '/1920px-' +
          name +
          '?utm_source=test',
        extmetadata: {
          Categories: { value: 'Featured pictures of mountains|Mountains of France' },
          Artist: { value: '<a href="https://example.org">Albert &amp; Bea</a>' },
          LicenseShortName: { value: 'CC BY-SA 4.0' },
          LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
        },
      },
    ],
  };
}
const answer = (pages) =>
  Response.json({
    query: { pages },
    continue: { gcmcontinue: '20260102030405|102' },
  });

test('loads newest reviewed category members, keeps source credit, deduplicates and advances', async (t) => {
  const requests = [];
  const signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    requests.push({ url: new URL(url), opts });
    return answer([file(17), file(18, 'Mountain landscape (2)')]);
  });
  const photos = await feed.fetch({ topic: 'nature', signal });
  assert.equal(photos.length, 1);
  assert.deepEqual(photos[0], {
    id: 'wm-17',
    category: 'nature',
    source: 'Wikimedia Commons',
    title: 'Mountain landscape',
    originalTitle: 'Mountain_landscape.jpg',
    author: 'Albert & Bea',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    page: 'https://commons.wikimedia.org/wiki/File:Mountain_landscape.jpg',
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/Mountain_landscape.jpg/1920px-Mountain_landscape.jpg',
    thumb:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/Mountain_landscape.jpg/500px-Mountain_landscape.jpg',
    published: '2026-04-19',
  });
  assert.ok(requests.length > 0 && requests.length <= 3);
  for (const { url, opts } of requests) {
    assert.equal(url.origin, 'https://commons.wikimedia.org');
    assert.equal(url.searchParams.get('origin'), '*');
    assert.equal(url.searchParams.get('gcmsort'), 'timestamp');
    assert.equal(url.searchParams.get('gcmdir'), 'desc');
    assert.match(url.searchParams.get('gcmtitle'), /^Category:(Featured pictures|Quality images) of /);
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.signal, signal);
  }
  requests.length = 0;
  await feed.fetch({ topic: 'nature' });
  assert.ok(!requests.some(({ url }) => url.searchParams.get('gcmtitle')?.endsWith('mountains')));
});

test('filters unsafe content, malformed hosts, license mismatches, small or vertical images', async (t) => {
  const items = [
    file(1, 'Nudity'),
    file(2, 'AI generated'),
    file(3, 'Child'),
    file(4),
    file(5),
    file(6),
    file(7),
    file(8),
  ];
  items[3].imageinfo[0].thumburl = items[3].imageinfo[0].thumburl.replace('.org/', '.org.evil.example/');
  items[4].imageinfo[0].extmetadata.LicenseShortName.value = 'CC BY 4.0';
  items[5].imageinfo[0].width = 2000;
  items[6].imageinfo[0].extmetadata.Categories.value = 'Partially nude people with body painting';
  items[7].imageinfo[0].width = 1000;
  t.mock.method(globalThis, 'fetch', async () => answer(items));
  await assert.rejects(feed.fetch({ topic: 'nature' }), /Commons/);
  await assert.rejects(feed.fetch({ topic: 'portrait' }), /Commons/);
});

test('aborts and propagates total failures, preserves results from a working category', async (t) => {
  let count = 0;
  t.mock.method(globalThis, 'fetch', async () =>
    ++count === 1 ? answer([file(7)]) : new Response(null, { status: 429 }),
  );
  await assert.rejects(feed.fetch({ topic: 'constructor' }), /Unsupported/);
  await assert.rejects(feed.fetch({ signal: AbortSignal.abort() }), { name: 'AbortError' });
  assert.equal((await feed.fetch({ topic: 'city' }))[0].id, 'wm-7');
  await assert.rejects(feed.fetch({ topic: 'street' }), /429/);
});

test('browser entry point rotates all topics without credentials or custom headers', async () => {
  const window = {};
  const names = [];
  vm.runInNewContext(readFileSync(new URL('../site/commons-feed.js', import.meta.url), 'utf8'), {
    window,
    URLSearchParams,
    fetch: async (url, opts) => {
      assert.equal(opts.headers, undefined);
      assert.equal(opts.credentials, 'omit');
      names.push(new URL(url).searchParams.get('gcmtitle'));
      return answer([file(names.length)]);
    },
  });
  await window.RizhiCommonsFeed.fetch({});
  await window.RizhiCommonsFeed.fetch({});
  assert.equal(names.length, 6);
  assert.notDeepEqual(names.slice(0, 3), names.slice(3));
});

test('portrait results require positive context and advance the secondary category cursor', async (t) => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests.push(new URL(url));
    const good = file(701, 'Woman reading in the park');
    good.imageinfo[0].extmetadata = {
      Categories: { value: 'Featured pictures of women|Reading in parks' },
      Artist: { value: 'Author' },
      Attribution: { value: 'Preferred credit' },
      LicenseShortName: { value: 'CC0' },
      LicenseUrl: { value: 'http://creativecommons.org/publicdomain/zero/1.0/deed.en' },
    };
    const blocked = structuredClone(good);
    blocked.pageid = 702;
    blocked.imageinfo[0].extmetadata.Categories.value += '|Nudity';
    return answer([good, blocked, file(703, 'Unrelated scenery')]);
  });
  const photos = await feed.fetch({ topic: 'portrait' });
  assert.deepEqual(
    photos.map((p) => p.id),
    ['wm-701'],
  );
  assert.equal(photos[0].author, 'Preferred credit');
  assert.equal(photos[0].licenseUrl, 'https://creativecommons.org/publicdomain/zero/1.0/');
  requests.length = 0;
  await feed.fetch({ topic: 'portrait' });
  assert.ok(requests.some((url) => url.searchParams.get('gcmcontinue') === '20260102030405|102'));
  assert.ok(requests.some((url) => !url.searchParams.has('gcmcontinue')));
});
