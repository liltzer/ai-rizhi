// Run with node tests/folio.cjs [site URL]. A test fixture replaces third-party pages.
const { chromium } = require('../work/domqa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || 'http://127.0.0.1:8786/');
base.searchParams.set('view', 'books');
base.searchParams.set('read', 'inline');
(async () => {
  const b = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    for (const width of [1440, 390, 320]) {
      const page = await b.newPage({
        viewport: { width, height: 850 },
        hasTouch: width < 500,
        isMobile: width < 500,
      });
      try {
        const external = [];
        page.setDefaultTimeout(8000);
        await page.route(/^https:\/\/(?:www\.(?:17k|manmanapp|qimao)\.com)\//, async (route) => {
          const url = route.request().url();
          external.push(url);
          await route.fulfill({
            contentType: 'text/html',
            body: '<h1>Official page fixture</h1><button onclick="this.textContent=2">1</button>',
          });
        });
        for (const room of ['comics', 'novels']) {
          const url = new URL(base);
          url.searchParams.set('room', room);
          external.length = 0;
          await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
          const $ = (s) => page.locator(s).first();
          const ready = async () => {
            const modal = $('.folio-reader[open]');
            await modal.waitFor();
            await modal.evaluate(async (n) => {
              await Promise.allSettled(n.getAnimations().map((a) => a.finished));
            });
          };
          await $('.web-card').waitFor();
          await page.evaluate(() => (document.documentElement.style.scrollBehavior = 'auto'));
          const tap = async (selector) => {
            const node = $(selector);
            await node.evaluate((e) => e.scrollIntoView({ behavior: 'instant', block: 'center' }));
            if (width < 500) await node.tap();
            else await node.click();
          };
          assert.equal(await $('.folio-tabs button:last-child').getAttribute('aria-pressed'), 'true');
          assert.equal(
            await page.locator('.web-card').count(),
            await page.locator('.web-card .folio-go').count(),
          );
          assert.equal(await page.locator('.folio-frame').count(), 0);
          assert.equal(external.length, 0);
          await tap('.web-card .folio-go');
          await ready();
          const test = page.frameLocator('.folio-frame').locator('button');
          await test.click();
          assert.equal(await test.textContent(), '2');
          assert.equal(external.length, 1);
          assert.match(
            external[0],
            /^https:\/\/www\.(manmanapp\.com\/comic\/detail-\d+\.html|17k\.com\/chapter\/\d+\/\d+\.html|qimao\.com\/reader\/index\/\d+\/)$/,
          );
          assert.equal(await $('.folio-frame').getAttribute('sandbox'), 'allow-scripts allow-same-origin');
          assert.equal(await $('.folio-frame').getAttribute('referrerpolicy'), 'no-referrer');
          assert.equal(
            await $('.folio-out').getAttribute('href'),
            await $('.web-card .web-foot a').getAttribute('href'),
          );
          assert.ok(await $('.folio-reader').evaluate((d) => d.clientWidth + 1 >= d.scrollWidth));
          assert.equal(await $('.folio-reader').evaluate((d) => d.offsetHeight), 850);
          await $('.folio-light input').fill('75');
          assert.equal(
            await $('.folio-window').evaluate((d) => getComputedStyle(d).filter),
            'brightness(0.75)',
          );
          const before = (await $('.folio-frame').boundingBox()).height;
          await tap('.folio-focus');
          assert((await $('.folio-frame').boundingBox()).height > before);
          assert.equal(await $('.folio-hint').isVisible(), false);
          await tap('.folio-focus');
          assert.equal(await $('.folio-hint').isVisible(), true);
          const menu = $('.folio-jump');
          if (await menu.isVisible()) {
            const next = await $('.folio-jump option:nth-child(3)').getAttribute('value');
            await menu.selectOption({ index: 2 });
            await ready();
            await test.waitFor();
            assert.ok((await $('.folio-frame').getAttribute('src')).endsWith('/' + next + '.html'));
            assert.equal(external.length, 2);
            await test.press('Enter');
            assert.equal(await test.textContent(), '2');
            external.shift();
          }
          const savedURL = await $('.folio-frame').getAttribute('src');
          await $('.folio-hide').click();
          await tap('.folio-pickup');
          await ready();
          assert.equal(await $('.folio-frame').getAttribute('src'), savedURL);
          assert.equal(external.length, 1);
          assert.equal(await test.textContent(), '2');
          await $('.folio-close').click();
          assert.equal(await page.locator('.folio-frame').count(), 0);
          await $('.web-title').click();
          await $('#detail .folio-go').click();
          await ready();
          await test.waitFor();
          assert.equal(external.length, 2);
          await $('.folio-close').click();
          await $('#close-detail').click();
          await $('.folio-tabs button').click();
          await $('.web-foot a:has-text("仅原站")').waitFor();
          assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth + 1));
          const invalid = await page.evaluate(() =>
            [
              'https://www.17k.com.evil.test/book/123.html',
              'https://www.manmanapp.com/comic-1.html?x=1',
              'https://www.qimao.com/shuku/1/../2/',
              'https://user@www.qimao.com/shuku/1/',
              'javascript:void(0)',
            ].some((url) => window.RizhiFolio.entry({ webNovel: true, sources: [{ url }] })),
          );
          assert.equal(invalid, false);
        }
        console.log(
          'PASS',
          width,
          'px reader filter, URL validation, lazy loading, minimize, close and detail dialog',
        );
      } finally {
        await page.close();
      }
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
