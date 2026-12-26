// Quick page checks, independent of the downloaded news or selected book.
const { chromium } = require('../work/domqa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const start = new URL(process.argv[2] || 'http://127.0.0.1:8801/');
(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    for (const width of (process.env.SIZES || '320,390,768,1024,1200,1440,1920,2560')
      .split(',')
      .map(Number)) {
      const touch = width < 700;
      const dark = [390, 1024, 1920].includes(width);
      const p = await b.newPage({
        viewport: { width, height: width < 768 ? 844 : 960 },
        colorScheme: dark ? 'dark' : 'light',
        isMobile: touch,
        hasTouch: touch,
        locale: 'zh-CN',
      });
      try {
        p.setDefaultTimeout(16000);
        const errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        await p.route('**/*', (r) =>
          /^(data|blob):/.test(r.request().url()) || new URL(r.request().url()).origin === start.origin
            ? r.continue()
            : r.abort(),
        );
        const q = (s) => p.locator(s).first(),
          click = (s) => (touch ? q(s).tap() : q(s).click());
        const widthOK = async () =>
          assert(
            await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            'page overflow',
          );
        const sizing = async () => {
          await widthOK();
          const issues = await p.evaluate(() => {
            const bad = [];
            const row = document.querySelector('.top'),
              banner = document.querySelector('.cover.starlit'),
              bounds = banner.getBoundingClientRect();
            if (
              Math.abs(bounds.left) > 1 ||
              Math.abs(bounds.right - document.documentElement.clientWidth) > 1
            )
              bad.push('banner');
            for (const sel of [
              '.logo',
              '#open-finder',
              '#sync',
              '#themes',
              '.all-sections',
              '#search',
              '#sky-directory',
              '#sky-switch',
              '#quote-next',
            ]) {
              const t = document.querySelector(sel),
                r = t.getBoundingClientRect(),
                under = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
              if (!r.width || !r.height || !t.contains(under))
                bad.push([sel, Math.round(r.left), Math.round(r.top), under?.id || under?.className]);
            }
            return bad;
          });
          assert.deepEqual(issues, [], 'header and sky at ' + width);
        };
        await p.goto(start.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await q('#articles .lead-story').waitFor();
        await sizing();
        await click('#themes');
        await q('#theme-menu').waitFor();
        const r = await q('#theme-menu').boundingBox();
        assert(r.x >= -1 && r.x + r.width <= width + 1, 'theme choices accessible at ' + width);
        await click('#themes');
        await click('#open-finder');
        assert.equal(await p.locator('#desk-finder .find-links .column-art').count(), 4);
        assert((await p.locator('#desk-finder .find-cover').count()) >= 1);
        await click('#desk-finder [data-destination=novels]');
        await q('#native-shelf [data-edition=moon]').waitFor();
        await widthOK();
        await click('#native-shelf [data-edition=moon]');
        await q('#ink-reader .rd-heading').waitFor();
        assert.equal(
          await q('#ink-reader').getAttribute('data-paper'),
          dark ? 'ink' : 'cream',
          'default paper',
        );
        const pos = () => q('.rd-pos').textContent(),
          before = await pos();
        await click('.rd-prefs');
        await click('.rd-sample');
        assert.equal(before, await pos(), 'the sample keeps the actual reading position');
        if (width >= 1080) {
          await click('.rd-scenery [data-value=plain]');
          assert.equal(await q('#ink-reader').getAttribute('data-scenery'), 'plain');
          await click('.rd-scenery [data-value=inkwash]');
        }
        await click('.rd-colors [data-paper=bamboo]');
        await p.keyboard.press('Escape');
        await click('.rd-exit');
        await click('#native-shelf [data-edition=moon]');
        await q('#ink-reader .rd-heading').waitFor();
        assert.equal(
          await q('#ink-reader').getAttribute('data-paper'),
          'bamboo',
          'chosen paper survives reopen',
        );
        await click('.rd-exit');
        await click('#library-nav [data-room=short]');
        await q('#feature-read').waitFor();
        await q('#shelf-search').fill('故事');
        assert.equal(await q('#search').inputValue(), '故事');
        await q('#shelf-search').fill('');
        await q('#feature-read').waitFor();
        await widthOK();
        assert.deepEqual(errors, []);
        console.log(
          'PASS',
          width,
          dark ? 'night' : 'day',
          'header, sky, search, preview and reading preferences',
        );
      } finally {
        await p.close();
      }
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
