// Run against the local site, or provide a deployed URL as the first argument.
const { chromium } = require('../work/domqa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const sources = ['Wikimedia Commons', 'Flickr', 'Blender Studio', 'ESA/Hubble'];
const subjects = ['street', 'nature', 'car', 'portrait', 'film', 'city', 'cosmos'];
const base = process.argv[2] || 'http://127.0.0.1:8786/';
(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  const errors = [];
  try {
    for (const width of [1440, 390, 320, 1380]) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        forcedColors: width === 1380 ? 'active' : 'none',
        colorScheme: 'dark',
      });
      page.setDefaultTimeout(15000);
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('response', (r) => {
        if (r.status() >= 400 && r.url().includes('/photos/')) errors.push(r.url());
      });
      const q = (s) => page.locator(s).first();
      const click = (s) => q(s).click();
      const wall = () => page.evaluate(() => window.RizhiDay.backup().wall);
      const wait = async (id = null) =>
        page.waitForFunction((id) => {
          const img = document.querySelector('#wall-photo img');
          return (
            img?.naturalWidth > 0 &&
            img.dataset.key !== id &&
            img.dataset.key === window.RizhiDay.backup().wall.id
          );
        }, id);
      const change = async (f) => {
        const id = (await wall()).id;
        await f();
        await wait(id);
        return wall();
      };
      const fit = async () =>
        assert.ok(
          await page.evaluate(
            () =>
              [
                document.documentElement,
                ...document.querySelectorAll('dialog[open],.top .toolbar,#wall-topics'),
              ].every((el) => el.scrollWidth <= el.clientWidth + 2) &&
              [...document.querySelectorAll('.top .tabs')].every(
                (el) => el.scrollWidth <= el.clientWidth + 2 || getComputedStyle(el).overflowX === 'auto',
              ),
          ),
          'Layout at ' + width,
        );
      // Exercise the packaged fallback with both live endpoints unavailable.
      await page.route('**/live.json*', (route) => route.abort());
      await page.route('https://commons.wikimedia.org/**', (route) => route.abort());
      await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 35000 });
      await q('.cover.starlit #galaxy').waitFor();
      await click('#sky-switch');
      assert.ok(!(await q('#galaxy').isVisible()));
      await wait();
      await fit();
      assert.equal(await page.locator('#wall-topics button').count(), 8);
      const ids = new Set([(await wall()).id]);
      for (const category of subjects) {
        const state = await change(() => click('[data-topic=' + category + ']'));
        assert.equal(state.topic, category);
        assert.equal(await page.evaluate((id) => window.RizhiGallery.get(id).category, state.id), category);
        assert(!ids.has(state.id));
        ids.add(state.id);
      }
      for (const source of sources) {
        const state = await change(() => q('#wall-source').selectOption(source));
        assert.equal(state.source, source);
        assert.equal(await page.evaluate((id) => window.RizhiGallery.get(id).source, state.id), source);
        await fit();
      }
      await click('#wall-library');
      await fit();
      await q('#gallery-source').selectOption('Flickr');
      await q('#gallery-topic').selectOption('car');
      assert.match(await q('#site-more').getAttribute('href'), /flickr/);
      await click('#gallery-next');
      assert.match(await q('#gallery-pages span').textContent(), /^2 /);
      await click('#gallery-grid article>button');
      await q('#day-body>img').waitFor();
      await fit();
      const before = await q('#day-title').textContent(),
        stateBefore = await wall();
      await page.keyboard.press('ArrowRight');
      assert.notEqual(await q('#day-title').textContent(), before);
      assert.equal((await wall()).history.length, stateBefore.history.length);
      const picked = await change(() => click('#day-body button.primary'));
      assert.equal(picked.topic, 'car');
      assert.equal(picked.source, 'Flickr');
      await click('#wall-like');
      assert((await wall()).likes.includes(picked.id));
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 35000 });
      await wait();
      assert.ok(await q('.cover:not(.starlit) #wall-photo img').isVisible());
      assert.equal((await wall()).id, picked.id);
      await click('#wall-history');
      await fit();
      await click('#day-close');
      if (width === 1440 && !process.argv[2]) {
        const sequence = new Set([picked.id]);
        for (let i = 1; i < 49; i++) {
          const item = await change(() => click('#wall-next'));
          assert(!sequence.has(item.id), 'repeated image ' + item.id);
          sequence.add(item.id);
        }
        console.log('PASS complete nonrepeating Flickr car cycle', sequence.size);
      }
      await click('[data-view=archive]');
      await click('#calendar button.day');
      assert.equal(await page.locator('#calendar button.day.active').count(), 1);
      await fit();
      if (width === 1380) {
        await click('#themes');
        await click('#authored-color');
        assert.equal(await page.evaluate(() => getComputedStyle(document.body).forcedColorAdjust), 'none');
      }
      console.log(
        'PASS',
        width,
        'sources, categories, selection, paging, image preview, history, likes, reload, archive',
      );
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
